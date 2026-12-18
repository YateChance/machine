import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFile, mkdir } from 'node:fs/promises'
import { sourceHash } from './source-hash.mjs'
import { Box3, Vector3 } from 'three'
import { exportAuditScene, systems } from '../src/model.js'
import { units, seq } from '../src/geometry.js'
import { dimensions, solveKinematics, stages, turntable } from '../src/kin.js'
import { density } from '../src/parts/machinery.js'
import { checkGeometryIntegrity } from '../templates/kit/qa/verifier.js'
import { initManifold, geometryToManifold } from '../templates/kit/hs/wasm-manifold.js'
import { auditSpatial, loadProfile, validateCoaxialPairs, trackWithdrawal } from '../templates/spatial-audit.mjs'
import { auditSceneMetricUV0 } from '../templates/check-metric-uv.mjs'

const started = performance.now()
const profile = loadProfile('spacecraft-starship')
const model = exportAuditScene(), { root, parts, registry, stats, sites } = model
const options = { profile }
const output = 'captures/final'
await mkdir(output, { recursive: true })
function json(name, value) { return writeFile(`${output}/${name}.json`, JSON.stringify(value, null, 2) + '\n') }
const get = key => registry.get(`BC09.${key}`)
const pose = (explode = 0, input = {}, standalone = null) => model.pose({ input, standalone, explode })
const audit = (assembled = false, final = false, selection = parts) => auditSpatial(selection, { ...options, assembled, final })
const matrices = () => parts.map(item => [...item.object.matrixWorld.elements])
pose()
const original = matrices(), ships = {}
for (const prefix of ['BC09', 'FF04', 'IC02-A', 'IC02-B']) {
  const members = parts.filter(item => item.instanceId.startsWith(`${prefix}.`))
  const bounds = members.reduce((box, item) => box.expandByObject(item.object, true), new Box3())
  ships[prefix] = { parts: members.length, envelopeXYZ: bounds.getSize(new Vector3()).toArray() }
  const nominalLength = prefix === 'BC09' ? 180 : prefix === 'FF04' ? 75.64 : 19.8
  assert.ok(Math.abs(ships[prefix].envelopeXYZ[0] - nominalLength) < .00001, `${prefix}: ${ships[prefix].envelopeXYZ}`)
}
const dims = ships.BC09.envelopeXYZ
assert.ok(stats.partCount >= 550 && stats.partCount <= 750)
assert.equal(registry.size, parts.length)
assert.equal(new Set(parts.map(part => part.subassemblyId)).size, 11)
assert.equal(model.coaxialInsertPairs.length, 48)
assert.deepEqual(validateCoaxialPairs(model, options), [])
const wasm = await initManifold(), checked = new Set()
let genus = 0, minVolume = Infinity
root.traverse(mesh => {
  if (!mesh.isMesh || checked.has(mesh.geometry)) return
  const geometry = mesh.geometry
  checked.add(geometry)
  const result = checkGeometryIntegrity(geometry, { ...units, flatPanelDistortionMaxDeg: geometry.userData.flat ? 1 : undefined })
  assert.equal(result.status, 'PASS', `${mesh.userData.instanceId} ${JSON.stringify(result.metrics)}`)
  const solid = geometryToManifold(wasm, geometry, units)
  try {
    assert.ok(solid.volume() > 0)
    minVolume = Math.min(minVolume, solid.volume())
    genus += solid.genus()
    if (geometry.userData.manifoldStats) assert.equal(solid.genus(), geometry.userData.flat ? 7 : 13)
  } finally { solid.delete() }
})
const uv = auditSceneMetricUV0(root, { minGeoAreaMm2: 0 })
assert.ok(uv.ok, JSON.stringify(uv))
assert.ok(stats.flatFaces && stats.maxFlatPanelDistortionDeg < 1)
assert.equal(stats.pipes.filter(pipe => pipe.id.includes('fusion.line')).length, 6)
for (const pipe of stats.pipes) {
  assert.equal(pipe.bendViolation, false)
  assert.ok(pipe.minBendRadius_m >= pipe.radius_m * 4)
}
function checkSites() {
  return sites.filter(site => {
    const current = registry.get(site.id).object.getWorldPosition(new Vector3()).toArray()
    return [site.center, ...site.corners].some(point => density(...point.map((value, index) => value - site.center[index] + current[index])) <= .6)
  })
}
assert.ok(sites.length > 0)
assert.deepEqual(checkSites(), [])
const base = audit(true)
assert.deepEqual(base.roots, Object.keys(ships).map(prefix => `${prefix}.keel`))
assert.deepEqual(base.overlapPairs, [])
assert.deepEqual(base.disconnectedParts, [])
assert.equal(Object.keys(base.supports).length, parts.length)
const modes = {}
for (const fleetMode of ['flagship_only', 'fleet']) {
  model.pose({ fleetMode })
  const active = parts.filter(item => item.object.visible), measured = audit(true, false, active)
  assert.deepEqual(measured.roots, fleetMode === 'fleet' ? base.roots : ['BC09.keel'])
  assert.deepEqual(measured.overlapPairs, [])
  assert.deepEqual(measured.disconnectedParts, [])
  assert.equal(active.length, fleetMode === 'fleet' ? parts.length : ships.BC09.parts)
  modes[fleetMode] = { parts: active.length, roots: measured.roots, overlaps: measured.overlapPairs.length,
    floating: measured.disconnectedParts.length, candidates: measured.candidates, totalPairs: measured.totalPairs, contacts: measured.contacts.length }
}
const quiet = parts.filter(item => item.subassemblyId === 'quiet_armor_plates')
const point = new Vector3()
let quietVertices = 0
for (const panel of quiet) panel.object.traverse(mesh => {
  if (!mesh.isMesh) return
  const positions = mesh.geometry.attributes.position
  for (let index = 0; index < positions.count; index++) {
    point.fromBufferAttribute(positions, index).applyMatrix4(mesh.matrixWorld)
    assert.ok(density(...point.toArray()) < .35, panel.instanceId)
    quietVertices++
  }
})
let minLength = Infinity, maxLength = 0, maxResidual = 0
for (const sample of seq(601)) {
  const solution = solveKinematics({ turretPitch: -5 + .1 * sample })
  const { length, overlap, residual } = solution.hydraulic
  assert.ok(overlap > 0)
  minLength = Math.min(minLength, length)
  maxLength = Math.max(maxLength, length)
  maxResidual = Math.max(maxResidual, residual)
}
assert.ok(maxResidual < 1e-9 && dimensions.piston <= .85 * minLength)
const hydraulic = { minLength, maxLength, cylinderLen: dimensions.piston, rodLen: dimensions.piston, maxResidual, minOverlap: 2 * dimensions.piston - maxLength }
console.log('Solids, UVs, contact graph and hydraulic stroke:', checked.size, base.contacts.length, hydraulic)
const faults = []
function inject(name, mutate, observe) {
  pose()
  const undo = mutate()
  try {
    root.updateMatrixWorld(true)
    assert.ok(observe(), `Undetected fault: ${name}`)
    faults.push(name)
  } finally {
    undo()
    pose()
    assert.deepEqual(matrices(), original)
  }
}
inject('missing-keel', () => {
  const keel = get('keel'), tags = keel.tags
  keel.tags = []
  keel.object.userData.supportRoot = false
  return () => { keel.tags = tags; keel.object.userData.supportRoot = true }
}, () => audit(true).disconnectedParts.includes('BC09.keel'))
for (const prefix of ['FF04', 'IC02-A', 'IC02-B']) inject(`missing-keel-${prefix}`, () => {
  const keel = registry.get(`${prefix}.keel`), tags = keel.tags
  keel.tags = []
  keel.object.userData.supportRoot = false
  return () => { keel.tags = tags; keel.object.userData.supportRoot = true }
}, () => audit(true).disconnectedParts.length === ships[prefix].parts)
function shift(key, axis, offset) {
  const node = get(key).object, saved = node.position.clone()
  node.position[axis] += offset
  return () => node.position.copy(saved)
}
for (const [key, name] of [['armor.SD.1', 'floating-plate'], ['antenna.0', 'floating-antenna']]) {
  inject(name, () => shift(key, 'y', 39), () => audit(true).disconnectedParts.includes(`BC09.${key}`))
}
inject('quiet-zone-leak', () => shift('trench.S0', 'y', 7), () => checkSites().length === 1)
inject('gimbal-interference', () => shift('gun.A.drive', 'y', -.31), () => audit().overlapPairs.some(pair => pair.includes('BC09.gun.A.drive')))
inject('journal-offset', () => shift('engine.1.bolt.1', 'y', .024), () => validateCoaxialPairs(model, options).length === 1)
for (const name of profile.requiredFaultInjections) assert.ok(faults.includes(name))
assert.deepEqual(audit(true).disconnectedParts, [])
const path = new Map(), inputs = []
for (const pitch of [-5, 6, 27, 55]) for (const yaw of [-150, -107, -88, -45, 0, 36, 75, 110, 150]) {
  const fraction = (yaw + 150) / 300
  inputs.push({ turretPitch: pitch, turretYaw: yaw, recoil: pitch === -5 || pitch === 55 ? 1 : fraction,
    hangarDoor: fraction, radarAngle: yaw * 1.2, radarTilt: pitch === 55 ? 35 : -20 })
}
inputs.push({ turretPitch: -5, turretYaw: 0, recoil: 0 }, { turretPitch: 55, turretYaw: 150, recoil: 0 })
for (const input of inputs) {
  pose(0, input)
  const measured = audit()
  assert.deepEqual(measured.overlapPairs, [], JSON.stringify({ input, pairs: measured.overlapPairs }))
  assert.equal(get('gun.A.ring').object.matrixWorld.elements[0], 1)
  const jack = get('gun.A.jack.S').object, rod = get('gun.A.rod.S').object
  const reach = jack.getWorldPosition(new Vector3()).distanceTo(rod.getWorldPosition(new Vector3()))
  assert.ok(Math.abs(reach - solveKinematics(input).hydraulic.length) < 1e-7)
}
console.log('Fault injections and coupled poses:', faults.join(', '), inputs.length)
const animation = seq(120).map(index => turntable(index / 119))
assert.deepEqual(animation[0], animation.at(-1))
for (const { input, explode } of animation) {
  pose(explode, input)
  const hits = audit().overlapPairs
  assert.deepEqual(hits, [], JSON.stringify({ input, explode, hits }))
}
console.log('All turntable poses passed')
const risk = [...new Set([0, .001, .003, .006, .015, .046, .087, .93, 1, ...stages.flat().flatMap(bound => [bound - .001, bound, bound + .001])])]
  .filter(value => value >= 0 && value <= 1).sort((first, second) => first - second)
for (const factor of risk) {
  pose(factor)
  assert.deepEqual(trackWithdrawal(model, path, null, options), [])
  assert.deepEqual(audit().overlapPairs, [])
}
for (const mate of model.coaxialInsertPairs) assert.ok(path.get(mate) >= mate.insertionDepth)
const finish = audit(false, true)
assert.deepEqual(finish.gapViolations, [])
pose(.8)
const savedPose = matrices()
pose(.1)
pose(.8)
assert.deepEqual(matrices(), savedPose)
const domainAudits = {}
for (const { id } of systems) {
  const selection = parts.filter(item => item.subassemblyId === id)
  const withdrawals = new Map()
  const times = [...new Set([...seq(16).map(index => index / 15), ...stages.flat(), .006, .048])].sort((left, right) => left - right)
  for (const fraction of times) {
    pose(fraction, {}, id)
    assert.equal(parts.filter(item => item.object.visible).length, selection.length)
    const measured = audit(false, fraction === 1, selection)
    assert.deepEqual(measured.overlapPairs, [])
    assert.deepEqual(measured.gapViolations, [])
    assert.deepEqual(trackWithdrawal(model, withdrawals, id, options), [])
  }
  domainAudits[id] = { parts: selection.length, samples: times.length, hits: 0, gapViolations: 0 }
}
pose()
assert.deepEqual(matrices(), original)
assert.ok(parts.every(part => part.object.visible))
console.log('All independent domains passed. Running 101 full-ship samples…')
const trace = JSON.parse(execFileSync(process.execPath, ['templates/trace-sweep.mjs', '.', 'all', '0', '100', '--profile', profile.id], { encoding: 'utf8' }))
assert.deepEqual(trace.hits, {})
assert.equal(trace.samples, 101)
assert.equal(trace.focused, parts.length)
assert.deepEqual(trace.noContacts, [])
assert.deepEqual(trace.gaps, [])
assert.deepEqual(trace.withdrawal, [])
const summary = { modelSourceHash: await sourceHash(), profile: profile.id, version: profile.version, unitToMm: profile.unitToMm, envelopeXYZ: dims, parts: parts.length,
  overlaps: base.overlapPairs.length, exemptPairs: 0, floating: base.disconnectedParts.length, explodeHits: Object.keys(trace.hits).length,
  roots: base.roots, ships, modes, quietVertices, animation, candidates: base.candidates, totalPairs: base.totalPairs, contacts: base.contacts.length,
  triangles: base.triangles, minTerminalGapMm: finish.minGapMm, gapSearchCapped: finish.gapSearchCapped,
  uniqueSolids: checked.size, minVolume, genus, uv, boreCount: path.size, pipeCount: stats.pipes.length,
  flatFaces: stats.flatFaces, maxFlatPanelDistortionDeg: stats.maxFlatPanelDistortionDeg, hydraulic, faults, trace, risk, inputs, domainAudits,
  peakRssMiB: process.resourceUsage().maxRSS / 1024, elapsedSeconds: (performance.now() - started) / 1000 }
await json('mechanical-verification', summary)
await json('interfaces', { supports: base.supports, contacts: base.contacts, sockets: model.sockets, sites, pipes: stats.pipes })
await json('bom', parts.map(({ object, frame, ...item }) => ({ ...item, support: base.supports[item.instanceId],
  mates: base.contacts.filter(pair => pair.includes(item.instanceId)).map(([first, second, gapMm]) => ({ id: first === item.instanceId ? second : first, gapMm })) })))
console.log('PASS', { parts: summary.parts, floating: summary.floating, overlaps: summary.overlaps, explodeHits: summary.explodeHits,
  terminalGapMm: summary.minTerminalGapMm, elapsedSeconds: summary.elapsedSeconds })
