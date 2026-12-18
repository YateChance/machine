import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createModel, systems } from '../src/model.js'
import { design, rad, solveKinematics, sliderCrank, turn, validateDAG } from '../src/kin.js'
import { sampleFilm } from '../src/film.js'
import { auditSceneMetricUV0 } from '../templates/check-metric-uv.mjs'
import { auditSpatial, worldParts, inspectPair, validateCoaxialPairs, trackWithdrawal, loadProfile } from '../templates/spatial-audit.mjs'
import { measureOffAxisRotationRad, measurePrismaticTravel, verifyReversibleDAG, measureContinuousRatioError, verifyFaultInjectionClearsBore } from '../templates/verify-mechanics.test.mjs'

const profile = loadProfile('appliance-thermal'), config = { profile, terminalGapMm: 3 }
const model = createModel(), get = id => model.registry.get(id), report = {}
const close = (actual, expected, tolerance = 1e-6) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance, `${actual} not within ${tolerance} of ${expected}`)
const matrix = id => get(id).frame.matrixWorld.clone()
const point = (id, position) => new THREE.Vector3(...position).applyMatrix4(get(id).frame.matrixWorld)
const up = new THREE.Vector3(0, 1, 0), identity = new THREE.Quaternion()
const separation = (first, second, limit = 100) => inspectPair(...worldParts([get(first), get(second)], config), limit)
const output = 'captures/audit'
mkdirSync(output, { recursive: true })

test('405-class unique manufacturing instances, datums, six bearing roots and physical shell envelope', () => {
  model.pose({})
  const size = new THREE.Box3().setFromObject(model.root, true).getSize(new THREE.Vector3())
  ;[912, 1785, 760].forEach((value, index) => close(size.getComponent(index), value))
  assert.equal(model.registry.size, model.parts.length)
  const codes = new Set(model.parts.map(part => part.partNumber))
  assert.ok(model.parts.length >= 360 && codes.size >= 130)
  assert.equal(systems.length, 8); verifyReversibleDAG(model.parts)
  const meshes = new Set()
  for (const part of model.parts) {
    assert.ok(part.dimensions.every(value => Number.isFinite(value) && value > 0))
    assert.ok(part.object.parent === model.root && part.frame.parent === part.object)
    for (const mesh of part.frame.children) { assert.ok(!meshes.has(mesh)); meshes.add(mesh) }
  }
  const spatial = auditSpatial(model.parts, config)
  assert.deepEqual(spatial.overlapPairs, []); assert.deepEqual(spatial.disconnectedParts, []); assert.deepEqual(spatial.islands, [])
  assert.equal(spatial.roots.filter(id => id.includes('shoe')).length, 4)
  assert.equal(spatial.roots.filter(id => id.includes('wheel')).length, 2)
  assert.equal(Object.keys(spatial.supports).length, model.parts.length)
  assert.ok(model.coaxialInsertPairs.length >= 11); assert.deepEqual(validateCoaxialPairs(model, config), [])
  const uv = auditSceneMetricUV0(model.root)
  assert.equal(uv.ok, true, JSON.stringify(uv.badSamples))
  Object.assign(report, { profile: profile.id, dimensionsMm: size.toArray(), parts: model.parts.length, uniquePN: codes.size, systems: systems.map(group => [group.id, model.parts.filter(part => part.subassemblyId === group.id).length]),
    exemptPairs: 0, contacts: spatial.contacts.length, overlaps: spatial.overlapPairs.length, floating: spatial.disconnectedParts.length,
    totalPairs: spatial.totalPairs, candidates: spatial.candidates, triangles: spatial.triangles, roots: spatial.roots, uv, coaxialPairs: model.coaxialInsertPairs.length })
  writeFileSync(`${output}/contacts.json`, JSON.stringify({ contacts: spatial.contacts, supports: spatial.supports }))
})

test('both refrigerant branches have physical continuity at all declared port pairs', () => {
  model.pose({})
  const interfaces = new Map()
  for (const branch of ['fresh', 'frozen']) {
    const run = ['comp.upper', 'plant.discharge', 'cond.coil', 'plant.return', 'plant.filter', 'plant.liquid', 'plant.diverter',
      `loop.${branch}.supply`, `loop.${branch}.eev`, `loop.${branch}.capillary`, `${branch}.coil`, `loop.${branch}.return`,
      'loop.collector', 'plant.accumulator', 'plant.low', 'comp.upper']
    for (let index = 1; index < run.length; index++) {
      const pair = run.slice(index - 1, index + 1), gap = separation(...pair).distance
      assert.ok(gap <= profile.spatialAudit.contactToleranceMm, `${pair}: ${gap}`)
      interfaces.set(pair.join(' → '), gap)
    }
  }
  report.portGapsMm = Object.fromEntries(interfaces)
})

test('mullion engages in the guide, clears the mouth and folds on the spring', () => {
  const gaps = []
  for (let step = 0; step <= 50; step++) {
    model.pose({ input: { leftDoor: step / 1050 } })
    const gap = separation('mullion.follower', 'mullion.track').distance
    assert.ok(gap > 0, `guide at ${step / 10} degrees`)
    gaps.push(gap)
  }
  close(gaps[0], .35, .002); assert.ok(gaps.at(-1) > 5)
  close(solveKinematics({ leftDoor: 12.5 / 105 }).mullion, 87.1875)
  report.guide = { stepDeg: .1, seatedGapMm: gaps[0], minGapMm: Math.min(...gaps), releasedGapMm: gaps.at(-1) }
})

test('full crank revolution: geometric eye closure, axial twist, guided drawer and stationary casings', () => {
  const movement = [], gears = []
  let worst = 0
  for (let degree = 0; degree <= 360; degree++) {
    const fraction = degree / 360
    const kin = solveKinematics({ crankAngle: degree * rad, leftDoor: fraction, rightDoor: 1 - fraction, freezerDrawer: fraction, iceHarvest: fraction })
    model.update(kin)
    const bigEnd = point('comp.rod', [113, 154, -229]), smallEnd = point('comp.rod', [159, 154, -229])
    const pin = point('comp.pin', [113, 154, -229]), wrist = point('comp.piston', [159, 154, -229])
    worst = Math.max(worst, bigEnd.distanceTo(pin), smallEnd.distanceTo(wrist), Math.abs(pin.distanceTo(wrist) - design.rod))
    close(wrist.y, 154); close(wrist.x, 103 + kin.piston.wrist)
    close(kin.left + kin.right, 105)
    for (const side of [-1, 1]) {
      const tag = side < 0 ? 'L' : 'R', hinge = [side * 440, 1744, 378]
      close(point(`${tag}.face`, hinge).distanceTo(new THREE.Vector3(...hinge)), 0)
      close(measureOffAxisRotationRad(get(`${tag}.face`).frame, identity, up), 0)
      for (const [rail, ratio] of [['fixed', 0], ['mid', .5], ['inner', 1], ['cage0', .25], ['cage1', .75]]) {
        const travel = measurePrismaticTravel(get(`${tag}.rail.${rail}`).frame, [0, 0, 0], [0, 0, 1])
        close(travel.travelMm, fraction * 380 * ratio); close(travel.lateralMm, 0)
      }
      assert.ok(matrix(`${tag}.seal`).equals(matrix(`${tag}.bin1`)))
    }
    for (const prefix of ['cond', 'fresh', 'frozen']) assert.ok(matrix(`${prefix}.air.shroud`).equals(new THREE.Matrix4()))
    movement.push(kin.middle); gears.push(kin.gear)
  }
  close(worst, 0, 1e-8); close(measureContinuousRatioError(movement, gears, 1 / 14), 0)
  close(sliderCrank(Math.PI / 2).wrist, Math.sqrt(2016)); close(sliderCrank(0).travel, 20); close(sliderCrank(Math.PI).travel, 0)
  close(solveKinematics({ leftDoor: 25 / 105 }).mullion, 90)
  report.maxClosureErrorMm = worst; report.crankSamples = 361
})

test('bounded R600a estimate, branch, defrost, loss of feed and stability sensitivity', () => {
  const cold = solveKinematics({ rpm: 1200, ambientTempC: 16 }), hot = solveKinematics({ rpm: 4500, ambientTempC: 43 })
  assert.ok(cold.thermal.cop > hot.thermal.cop && hot.thermal.powerW > cold.thermal.powerW)
  assert.ok(hot.thermal.capacityW > cold.thermal.capacityW)
  for (const { thermal } of [cold, hot]) {
    assert.deepEqual(thermal.points[0], thermal.points.at(-1))
    assert.equal(thermal.points[2][0], thermal.points[3][0]); assert.ok(thermal.highBar > thermal.lowBar && thermal.lowBar > 0)
    close(thermal.heatRejectedW - thermal.capacityW, thermal.powerW)
  }
  for (const fault of [{ feed: false }, { power: false }, { defrost: true }, { airflow: false }]) {
    const kin = solveKinematics({ ...fault, crankAngle: 1.5 })
    assert.equal(kin.rpm, 0); assert.equal(kin.thermal.capacityW, 0); assert.ok(Object.values(kin.fan).every(value => !value))
  }
  assert.equal(solveKinematics({ branch: 'fresh', crankAngle: 1 }).fan.frozen, 0)
  assert.equal(solveKinematics({ branch: 'frozen', crankAngle: 1 }).fan.fresh, 0)
  assert.equal(solveKinematics({ branch: 'fresh', damper: 0 }).thermal.state, '风门关闭')
  const running = solveKinematics({ crankAngle: 87 })
  const fanDatum = { crankAngle: running.crankAngle, ...running.fan }
  const switched = solveKinematics({ branch: 'fresh', crankAngle: 91, fanDatum })
  assert.equal(switched.fan.frozen, running.fan.frozen)
  assert.notEqual(switched.fan.fresh, running.fan.fresh)
  assert.deepEqual(solveKinematics({ defrost: true, crankAngle: 99, fanDatum }).fan, running.fan)
  assert.ok(solveKinematics({ freezerDrawer: 1, loadKg: 120 }).tippingMargin < 0)
  assert.ok(solveKinematics({ freezerDrawer: 1, loadKg: 24 }).tippingMargin > 0)
  assert.equal(solveKinematics({ crisperDrawer: 1 }).crisper, 0)
})

test('seek and ownership are absolute, no duplicated pickup or residual transform', () => {
  const poseAt = time => { model.pose({ input: sampleFilm(time).input }); return model.parts.map(part => part.frame.matrixWorld.toArray()) }
  const baseline = poseAt(.8); poseAt(.1); assert.deepEqual(poseAt(.8), baseline)
  assert.deepEqual(poseAt(1), poseAt(0))
  model.pose({}); const home = model.parts.map(part => part.frame.matrixWorld.toArray())
  for (const group of systems) {
    model.pose({ standalone: group.id, explode: .86 })
    for (const part of model.parts) assert.equal(part.object.visible, part.subassemblyId === group.id)
    model.pose({}); assert.deepEqual(model.parts.map(part => part.frame.matrixWorld.toArray()), home)
  }
  model.pose({ input: { rightDoor: 1, freezerDrawer: .8 } })
  assert.ok(matrix('R.liner').equals(matrix('hmi.screen'))); assert.ok(matrix('ice.bucket').equals(matrix('drawer.tray')))
  model.pose({ explode: .36 }); assert.ok(matrix('R.liner').equals(matrix('hmi.screen')))
})

test('negative fixtures: singular errors on live geometry, restored independently', () => {
  const faults = []
  function detect(name, trial) {
    model.pose({})
    try { assert.ok(trial(), `Missed ${name}`); faults.push(name) } finally { model.pose({}) }
    assert.deepEqual(validateCoaxialPairs(model, config), [])
  }
  detect('sine-piston', () => Math.abs(Math.hypot(46, 10) - 46) > .05 && Math.abs(sliderCrank(Math.PI / 2).wrist - 46) > .05)
  detect('door-swing', () => { get('L.face').frame.rotateX(.05); return measureOffAxisRotationRad(get('L.face').frame, identity, up) > .001 })
  detect('parallel-off-axis', () => { get('L.Top.pin').object.position.x += 1; return validateCoaxialPairs(model, config).length > 0 })
  detect('blocked-slide', () => { get('L.rail.mid').frame.position.x += 5; return measurePrismaticTravel(get('L.rail.mid').frame, [0, 0, 0], [0, 0, 1]).lateralMm > 1 })
  detect('rotating-housing', () => { get('fresh.air.shroud').frame.rotateZ(.23); return get('fresh.air.shroud').frame.quaternion.angleTo(identity) > .2 })
  detect('seal-gap', () => { get('R.seal').object.position.z += 6; return separation('R.seal', 'case.R.fresh').distance > .7 })
  detect('early-latch', () => {
    const frozen = solveKinematics({ leftDoor: .08 }); frozen.mullion = 0; model.update(frozen)
    const result = auditSpatial(model.parts, { ...config, assembled: false, focus: new Set(['mullion.panel']) })
    return result.overlapPairs.some(pair => pair.some(id => id.startsWith('R.')))
  })
  detect('detached-feed', () => {
    const before = separation('plant.diverter', 'loop.fresh.supply').distance
    get('loop.fresh.supply').object.position.z -= 40
    const distance = separation('plant.diverter', 'loop.fresh.supply').distance
    return before < .7 && distance > .7 && !solveKinematics({ feed: distance <= .7 }).active
  })
  detect('lateral-withdrawal', () => { get('comp.crank').object.position.x += 1; return trackWithdrawal(model, new Map()).some(error => error.includes('lateral')) })
  detect('deep-bore-pullout', () => {
    const mate = model.coaxialInsertPairs.find(row => row.pin === 'comp.crank')
    const travelMm = 810
    assert.throws(() => verifyFaultInjectionClearsBore({ travelMm: 8, insertionDepthMm: mate.insertionDepth, contactToleranceMm: .7, measuredGapMm: 0 }))
    get(mate.pin).object.position.z -= travelMm
    const measuredGapMm = separation(mate.host, mate.pin, travelMm).distance
    verifyFaultInjectionClearsBore({ travelMm, insertionDepthMm: mate.insertionDepth, contactToleranceMm: .7, measuredGapMm })
    return auditSpatial(model.parts, config).disconnectedParts.includes(mate.pin)
  })
  detect('NaN', () => { assert.throws(() => solveKinematics({ crankAngle: NaN })); get('comp.pin').object.position.x = NaN; assert.throws(() => worldParts([get('comp.pin')], config)); return true })
  detect('dependency-cycle', () => { assert.throws(() => validateDAG([{ instanceId: 'host', blockedBy: ['pin'] }, { instanceId: 'pin', blockedBy: ['host'] }])); return true })
  detect('wrong-ratio', () => measureContinuousRatioError([0, 190, 380], [0, 190, 380], .5) > 1)
  const restored = auditSpatial(model.parts, config)
  assert.deepEqual(restored.disconnectedParts, []); assert.deepEqual(restored.overlapPairs, [])
  report.faults = faults; report.restored = true
  writeFileSync(`${output}/mechanics.json`, JSON.stringify(report, null, 2))
})
