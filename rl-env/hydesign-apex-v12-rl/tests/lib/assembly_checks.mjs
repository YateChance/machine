import {Box3, Vector3} from 'three'
import {finiteWorld, groups, point, visible} from './geometry_checks.mjs'
import {roll} from './mechanics_checks.mjs'

const delta = (first, second) => Math.abs(Math.atan2(Math.sin(first - second), Math.cos(first - second)))

function acyclic(byId) {
  const active = new Set(), done = new Set()
  function visit(id) {
    if (active.has(id) || !byId.has(id)) return false
    if (done.has(id)) return true
    active.add(id)
    const edges = byId.get(id).blockedBy
    if (!Array.isArray(edges) || !edges.every(visit)) return false
    active.delete(id)
    done.add(id)
    return true
  }
  return [...byId.keys()].every(visit)
}

export async function serviceChecks({app, command, parts, matrix, byId}) {
  command('setLabView', true, false)
  const installed = id => parts.get(id).every(visible)
  const change = async (id, install = false, auto = false) => {
    await command(install ? 'reassemblePart' : 'disassemblePart', id, {instant: true, autoPrerequisites: auto})
    finiteWorld(app.root)
  }
  const checks = {acyclic: acyclic(byId)}
  await change('FL-tire')
  checks.lock = installed('FL-tire') && installed('FL-lock')
  await change('FL-tire', false, true)
  checks.sequence = !installed('FL-tire') && !installed('FL-lock') && installed('FR-tire')
  await change('FL-lock', true)
  checks.reverse = !installed('FL-lock')
  await change('FL-tire', true, true)
  await change('FL-lock', true, true)
  checks.installed = installed('FL-tire') && installed('FL-lock')
  const drive = ratio => {
    command('setActuatorValue', 'crank', ratio)
    finiteWorld(app.root)
    return [roll(matrix('RL-tire')), roll(matrix('RR-tire')), roll(matrix('differential')), Math.atan2(matrix('crankshaft').elements[1], matrix('crankshaft').elements[0])]
  }
  drive(.08)
  await change('axle-L', false, true)
  checks.extracted = !installed('axle-L') && !installed('cv-outer-L')
  const start = drive(.12), end = drive(.31)
  const angles = end.map((angle, index) => delta(angle, start[index]))
  checks.frozen = angles[0] < .002 && angles.slice(1).every(value => value > .15)
  checks.reported = !!document.querySelector('#report')?.textContent.trim()
  await change('cv-outer-L', true, true)
  const returned = drive(.48)
  checks.resumed = installed('axle-L') && installed('cv-outer-L') && delta(returned[0], end[0]) > .15 && delta(returned[0], returned[1]) < .002
  await command('assembleAll', {instant: true})
  command('selectPart', null)
  command('setMotionPreset', 'still')
  command('setLabView', true, true)
  return {checks, values: {branchAngles: angles}}
}

function guideCount(scene, vectors) {
  const lines = []
  scene.traverseVisible(node => {
    if (!node.isLine || !node.material.isLineDashedMaterial || !node.material.visible || node.material.opacity < .05) return
    const position = node.geometry.attributes.position
    if (!position || position.count < 2) return
    const vertex = index => new Vector3().fromBufferAttribute(position, index).applyMatrix4(node.matrixWorld)
    lines.push(vertex(position.count - 1).sub(vertex(0)))
  })
  let matched = 0
  for (const vector of vectors.values()) {
    const index = lines.findIndex(line => line.distanceToSquared(vector) < .25)
    if (index >= 0) { lines.splice(index, 1); matched++ }
  }
  return matched
}

export function explodeChecks({app, parts, meshes, matrix, command, byId}) {
  command('setMotionPreset', 'still')
  command('setExplode', 0)
  finiteWorld(app.root)
  const home = new Map(meshes.map(mesh => [mesh, mesh.matrixWorld.clone()]))
  const origin = new Map([...parts.keys()].map(id => [id, point(matrix(id))]))
  const vector = id => point(matrix(id)).sub(origin.get(id))
  let drift = 0, rotationDrift = 0, offLine = 0, reversal = 0, crossTalk = 0, centre = 0, missing = 0
  function restore() {
    command('setStandaloneExplode', null, 0)
    command('setExplode', 0)
    finiteWorld(app.root)
    for (const mesh of meshes) {
      drift = Math.max(drift, point(mesh.matrixWorld).distanceTo(point(home.get(mesh))))
      for (let index = 0; index < 12; index++) rotationDrift = Math.max(rotationDrift, Math.abs(mesh.matrixWorld.elements[index] - home.get(mesh).elements[index]))
      if (!visible(mesh)) missing++
    }
  }
  const samples = []
  for (const ratio of [.1, .2, .31, .42, .53, .65, .75, .85, .93, 1]) {
    command('setExplode', ratio)
    finiteWorld(app.root)
    samples.push(new Map([...parts.keys()].map(id => [id, vector(id)])))
  }
  app.scene.updateMatrixWorld(true)
  const full = samples.at(-1), guides = guideCount(app.scene, full)
  const stages = [0, 0, 0, 0, 0]
  let moved = 0, ordered = 0, aligned = 0
  for (const [id, displacement] of full) {
    const length = displacement.length(), stage = byId.get(id)?.explodeStage
    if (length < 1 || !Number.isInteger(stage) || stage < 1 || stage > 5) continue
    const unit = displacement.clone().normalize()
    let previous = 0
    for (const sample of samples) {
      const current = sample.get(id), projected = current.dot(unit)
      offLine = Math.max(offLine, current.clone().addScaledVector(unit, -projected).length())
      reversal = Math.max(reversal, previous - projected)
      previous = projected
    }
    moved++
    const start = stage > 1 ? samples[2 * stage - 3].get(id).length() : 0
    const finish = samples[2 * stage - 1].get(id).length()
    if (start < .15 * length && finish > .8 * length) { stages[stage - 1]++; ordered++ }
    if (/^[FR][LR]-(tire|rim|lock|disc|spokes)$/.test(id) && unit.x * (id[1] === 'L' ? 1 : -1) > .999) aligned++
  }
  const checks = {
    fiveStages: stages.every(count => count > 10) && ordered >= parts.size * .96,
    progressive: moved === parts.size && reversal < .5 && offLine < .5,
    axial: aligned === 20 && full.get('crankshaft').y < -50 && full.get('FL-lock').x > full.get('FL-tire').x,
    paths: guides >= parts.size * .95
  }
  restore()
  let isolated = 0, localMoves = 0
  for (const group of groups) {
    const selected = id => byId.get(id)?.subassemblyId === group
    command('setExplode', 1, 'SUB:' + group)
    finiteWorld(app.root)
    for (const id of parts.keys()) {
      if (selected(id)) { if (vector(id).length() > 1) localMoves++ }
      else crossTalk = Math.max(crossTalk, vector(id).length())
    }
    command('setExplode', 0)
    let correct = true
    const previous = new Map()
    for (const amount of [0, .5, 1]) {
      command('setStandaloneExplode', group, amount)
      finiteWorld(app.root)
      const bounds = new Box3(), shift = point(app.root.matrixWorld)
      for (const [id, list] of parts) {
        const match = selected(id)
        if (!list.every(mesh => visible(mesh) === match)) correct = false
        const motion = vector(id).sub(shift).length()
        if (!match) { crossTalk = Math.max(crossTalk, motion); continue }
        for (const mesh of list) bounds.expandByObject(mesh)
        if (motion + .5 < (previous.get(id) ?? 0) || (amount === 0 && motion > .5) || (amount === 1 && motion < 1)) correct = false
        previous.set(id, motion)
      }
      const midpoint = bounds.getCenter(new Vector3())
      centre = Math.max(centre, Math.abs(midpoint.x), Math.abs(midpoint.z), Math.abs(bounds.min.y))
      if (bounds.isEmpty()) correct = false
    }
    if (correct) isolated++
    restore()
  }
  checks.independent = isolated === 8 && localMoves === parts.size && crossTalk < .5 && centre < 3
  checks.return = drift < .5 && rotationDrift < .002 && missing === 0
  return {checks, values: {stages, guides, aligned, isolated, localMoves, crossTalk, centre, offLine, reversal, drift, rotationDrift, missing}}
}
