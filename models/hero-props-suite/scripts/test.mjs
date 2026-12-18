import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdirSync, writeFileSync } from 'node:fs'
import { Box3 } from 'three'
import { createModel } from '../src/model.js'
import { solveKinematics, limits } from '../src/kin.js'
import { auditSpatial, validateCoaxialPairs, trackWithdrawal, clearGeometryCache, loadProfile } from '../templates/spatial-audit.mjs'
import { auditSceneMetricUV0 } from '../templates/check-metric-uv.mjs'
import { checkGeometryIntegrity } from '../templates/kit/qa/verifier.js'
import { filmPose, timeline } from '../src/film.js'
import { geometryHash } from './evidence.mjs'

const started = performance.now()
const model = await createModel(), profile = loadProfile('hero-prop-kit')
const { parts, registry, root, props } = model
const result = { profile: profile.id, version: profile.version, scope: {}, routes: model.routes, partCount: parts.length, geometryCount: 0, maxFlatPanelDistortionDeg: 0, panelFaces: 0, faults: [] }
const options = { profile }
result.geometryHash = geometryHash()
const all = ['lineup', ...props.keys()]
const equal = (actual, expected, key) => assert.deepEqual(actual, expected, `${key}: ${JSON.stringify(actual).slice(0, 1600)}`)
const snapshots = () => parts.map(({ frame }) => frame.matrixWorld.elements.slice())
const baseline = snapshots()
assert.equal(props.size, 10)
assert(parts.length >= 550 && parts.length <= 740)
assert.equal(parts.filter(record => props.get(record.propId).group === 'industrial').length, 364)
assert.equal(registry.size, parts.length)
assert.equal(model.routes.length, 5)
for (const route of model.routes) assert.equal(route.bendViolation, false)
const boundsByProp = new Map(), gaps = []
for (const prop of props.values()) {
  const bounds = new Box3().setFromObject(prop.root, true)
  assert(Math.abs(bounds.min.y) < .001)
  assert(prop.parts.some(part => part.object.userData.supportRoot && Math.abs(new Box3().setFromObject(part.object, true).min.y) < .001))
  for (const [id, other] of boundsByProp) {
    const gap = Math.hypot(...['x','y','z'].map(axis => Math.max(0, other.min[axis] - bounds.max[axis], bounds.min[axis] - other.max[axis])))
    assert(gap >= 320, `${prop.id}/${id} AABB clearance ${gap}`)
    gaps.push(gap)
  }
  boundsByProp.set(prop.id,bounds)
}
result.adjacentGapMm = gaps
result.minimumBoxGapMm = Math.min(...gaps)
for (const group of ['industrial','fantasy']) {
  assert(model.pose({ standalone: group }))
  for (const prop of props.values()) assert.equal(prop.root.visible, prop.group === group)
}
model.pose()
assert.equal(solveKinematics({chestLidAngle: 7}).lidTravel,0)
assert.equal(solveKinematics({chestLidAngle: 7}).release,1)
assert.throws(() => solveKinematics({spigotTurn: 91}), RangeError)
const scanned = new Set()
root.traverse(mesh => {
  if (!mesh.isMesh) return
  assert(props.has(mesh.userData.propId) && registry.has(mesh.userData.instanceId))
  if (scanned.has(mesh.geometry)) return
  scanned.add(mesh.geometry)
  const gate = checkGeometryIntegrity(mesh.geometry, { unitToMm: 1 })
  if (gate.status !== 'PASS') throw Error(`${mesh.name}: ${JSON.stringify(gate.metrics)}`)
  const panel = mesh.geometry.userData.panel
  if (panel) {
    assert(panel.checkedFaces > 0 && panel.maxPullDeg <= profile.visualPolicy.flatPanelDistortionMaxDeg, `${mesh.name} ${JSON.stringify(panel)}`)
    result.maxFlatPanelDistortionDeg = Math.max(result.maxFlatPanelDistortionDeg, panel.maxPullDeg)
    result.panelFaces += panel.checkedFaces
  }
})
result.geometryCount = scanned.size
result.uv = auditSceneMetricUV0(root)
assert(result.uv.ok, JSON.stringify(result.uv))
const traversed = new Set()
function visit(id, stack = []) {
  if (traversed.has(id)) return
  assert(!stack.includes(id) && registry.has(id), id)
  for (const blocker of registry.get(id).blockedBy) visit(blocker, [...stack, id])
  traversed.add(id)
}
for (const id of registry.keys()) visit(id)
assert.equal(model.pose({ standalone: 'not-a-prop' }), false)
equal(snapshots(), baseline, 'unknown prop reset')
result.faults.push('unknown-prop')
const removed = registry.get('treasure_chest.hinge-pin-0')
try {
  registry.delete(removed.instanceId)
  assert(validateCoaxialPairs(model, options).some(error => error.includes('missing part')))
  result.faults.push('missing-hinge-pin')
} finally { registry.set(removed.instanceId, removed) }
const isolated = id => parts.every((record, index) => record.propId === id || record.frame.matrixWorld.elements.every((value, axis) => Math.abs(value - baseline[index][axis]) < 1e-7))
try {
  removed.object.position.x += 12
  root.updateMatrixWorld(true)
  assert(!isolated('oil_drum'))
  result.faults.push('cross-prop-motion')
} finally { model.pose() }
const cableSeated = (connection, contacts) => connection.terminals.every(terminal => contacts.some(([first, second]) => [first, second].includes(terminal.instanceId) && [first, second].includes(connection.mesh.name)))
for (const id of ['pipe_manifold','camp_tent']) {
  const hose = model.cables.find(item => item.mesh.userData.propId === id)
  try {
    registry.get(hose.mesh.name).object.position.z += 120
    const moved = auditSpatial(parts, { ...options, activePropId: id })
    assert(!cableSeated(hose, moved.contacts))
    result.faults.push(`${id}:detached-cable`)
  } finally { model.pose() }
}
for (const id of all) {
  const standalone = id === 'lineup' ? null : id
  const params = { ...options, activePropId: standalone, filterSubassemblies: standalone }
  model.pose({ standalone })
  const audited = auditSpatial(parts, params)
  equal(audited.overlapPairs, [], id)
  equal(audited.disconnectedParts, [], id)
  equal(validateCoaxialPairs(model, options), [], `${id}: coaxial`)
  for (const connection of model.cables) if (!standalone || connection.mesh.userData.propId === id) assert(cableSeated(connection, audited.contacts), connection.mesh.name)
  const count = standalone ? props.get(id).parts.length : parts.length
  assert.equal(audited.totalPairs, count * (count - 1) / 2)
  for (const [left,right] of audited.contacts) assert.equal(registry.get(left).propId, registry.get(right).propId)
  const summary = result.scope[id] = { count, candidates: audited.candidates, totalPairs: audited.totalPairs, triangles: audited.triangles, contacts: audited.contacts.length, roots: audited.roots, overlaps: audited.overlapPairs.length, floating: audited.disconnectedParts.length, motionSamples: 0, exemptPairs: count * (count - 1) / 2 - audited.totalPairs }
  const progress = new Map()
  for (const explode of [0, .002, .01, .025, .059, .09, .225, .265, .305, .455, .645, 1]) {
    model.pose({ standalone, explode })
    if (standalone) assert(isolated(standalone), 'cross-prop movement')
    equal(trackWithdrawal(model, progress, standalone, options), [], `withdrawal ${id} ${explode}`)
    if (!explode) continue
    const check = auditSpatial(parts, { ...params, assembled: false, final: explode === 1 })
    equal(check.overlapPairs, [], `sweep ${id} ${explode}`)
    if (explode === 1) {
      equal(check.gapViolations, [], `terminal ${id}`)
      summary.minTerminalGapMm = check.minGapMm
    }
  }
  for (const [mate, distance] of progress) assert(distance >= mate.insertionDepth, mate.pin)
  const control = props.get(id)?.control
  if (!standalone || control) {
    const fractions = [0, .001, .006, .01, .03, .05, .08, .115, .16, .24, .35, .5, .73, .87, .96, 1]
    for (const fraction of [...fractions, .99, .58, .005, 0]) {
      const input = control ? { [control]: fraction * limits[control] } : Object.fromEntries(Object.entries(limits).map(([key, end]) => [key, fraction * end]))
      model.pose({ standalone, input })
      const check = auditSpatial(parts, { ...params, assembled: [0, .005, .5, 1].includes(fraction) })
      equal(check.overlapPairs, [], `${id} motion ${fraction}`)
      equal(check.disconnectedParts, [], `${id} support ${fraction}`)
      if (input.valveTurn) assert(Math.abs(solveKinematics(input).lift - fraction * 8) < 1e-9)
      summary.motionSamples++
    }
  }
  model.pose()
  equal(snapshots(), baseline, `restore ${id}`)
  console.log(`${id} · ${summary.count} parts · ${summary.triangles} triangles · assembled, withdrawal, motion and restoration OK`)
}
result.film = []
const visitedPoses = new Map()
for (let frame = 0; frame < timeline.frames; frame++) {
  const { id, input } = filmPose(frame / (timeline.frames - 1))
  const key = JSON.stringify({ id,input })
  if (!visitedPoses.has(key)) {
    const standalone = id === 'lineup' ? null : id
    model.pose({ standalone, input })
    const inspected = auditSpatial(parts,{ ...options,activePropId: standalone })
    equal(inspected.overlapPairs, [], `film ${frame}: ${key}`)
    equal(inspected.disconnectedParts, [], `film ${frame} support: ${key}`)
    visitedPoses.set(key, frame)
  }
  result.film.push({frame,id,input,sampledAt:visitedPoses.get(key)})
}
model.pose()
equal(snapshots(), baseline, 'restore after film')
clearGeometryCache()
const execute = promisify(execFile)
const queue = [...all]
async function trace() {
  while (queue.length) {
    const id = queue.shift(), scope = id === 'lineup' ? 'all' : id
    const { stdout } = await execute(process.execPath, ['templates/trace-sweep.mjs', '.', scope, '0', '100', '--profile', profile.id, '--model', 'src/model.js'])
    const checked = JSON.parse(stdout)
    equal(checked.hits, {}, `${scope} hits`)
    equal(checked.gaps, [], `${scope} clearance`)
    equal(checked.withdrawal, [], `${scope} pin`)
    equal(checked.noContacts, [], `${scope} contacts`)
    assert.equal(checked.samples, profile.spatialAudit.sweepStepsDev + 1)
    assert.equal(checked.focused, result.scope[id].count)
    Object.assign(result.scope[id], { explodeHits: Object.keys(checked.hits).length, trace: checked })
    console.log(`${id} · ${checked.samples} trace-sweep samples OK`)
  }
}
await Promise.all([trace(), trace()])
result.elapsedMs = performance.now() - started
result.peakRssBytes = process.resourceUsage().maxRSS * 1024
assert.equal(geometryHash(), result.geometryHash)
mkdirSync('captures/final', { recursive: true })
writeFileSync('captures/final/spatial.json', JSON.stringify(result, null, 2))
console.log(`Verified ${parts.length} parts · ${scanned.size} closed geometries · ${result.maxFlatPanelDistortionDeg}° max flat-panel pull · ${(result.elapsedMs / 1000).toFixed(1)} s`)
