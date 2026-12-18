import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3, Box3 } from 'three'
import { createModel, systems } from '../src/model.js'
import { diagnose } from '../src/diagnostics.js'
import { solveKinematics, auxiliaries, bankVector, gearPairs, radians, tireRadius, corners, crankRadius, rodLength } from '../src/kin.js'
import { render } from '../src/film.js'
import { auditSceneMetricUV0 } from '../skills/mechanical-assembly-cad/templates/check-metric-uv.mjs'

const model = createModel(), part = id => model.registry.get(id)
const initial = solveKinematics()

test('physical millimetres, wheelbase, contact patches and symmetric tracks', () => {
  const footprint = new Box3().setFromObject(model.root, true)
  assert.ok(Math.abs(footprint.getSize(new Vector3()).z - 4560) < 70)
  for (const corner of corners) {
    const tire = part(`tire_${corner}`), center = tire.frame.getWorldPosition(new Vector3())
    assert.ok(Math.abs(center.y - tireRadius(corner)) <= 2)
    assert.ok(Math.abs(Math.abs(center.z) - 1350) < 1e-6)
    assert.ok(Math.abs(new Box3().setFromObject(tire.object, true).min.y) <= 2)
  }
  assert.equal(part('tire_FL').frame.position.x - part('tire_FR').frame.position.x, 1660)
  assert.equal(part('tire_RL').frame.position.x - part('tire_RR').frame.position.x, 1640)
})

test('1,081 sampled poses: analytical V12, 1:2 cams, DCT, link closure, positive Ackermann and pure twists', async () => {
  assert.doesNotMatch(await readFile('src/kin.js', 'utf8'), /from\s+['"]three/)
  for (let index = 0; index <= 1080; index++) {
    const input = { crank: index * 2 * radians, bump: 28 * Math.sin(index * .031), steer: index / 540 - 1, gear: index % 7 + 1, door: index / 1080, wing: index / 1080 }
    const kin = solveKinematics(input)
    model.update(kin)
    const report = diagnose(kin, model.parts)
    assert.deepEqual(report.errors, [])
    assert.ok(report.maxOffAxisJointAngle_rad < 1e-5 && report.maxLinkagePinError_mm < .05)
    for (const [number, cylinder] of kin.cylinders.entries()) {
      const rod = part(`rod${number}`).frame, pin = part(`pin${number}`).frame
      const wrist = new Vector3(0, rodLength, 0).applyMatrix4(rod.matrixWorld)
      assert.ok(wrist.distanceTo(pin.position) < 1e-6)
      assert.ok(Math.abs(Math.hypot(rod.position.x, rod.position.y - 305) - crankRadius) < 1e-6)
      assert.ok(cylinder.travel >= -1e-6 && cylinder.travel <= 2 * crankRadius + 1e-6)
    }
    for (const side of ['L', 'R']) for (const cam of [0, 1]) {
      const frame = part(`cam${cam}_${side}`).frame
      assert.ok(Math.abs(frame.rotation.z - kin.crank / 2 - (side === 'L' ? -1 : 1) * 32.5 * radians) < 1e-8)
    }
    for (const [gear, [primary, counter]] of gearPairs.entries()) {
      const angle = part(`gear${gear}_outputShaft`).frame.rotation.z - kin.gears[gear].phase
      assert.ok(Math.abs(angle * counter + part(`gear${gear}_inputShaft`).frame.rotation.z * primary) < 1e-8)
    }
    for (const corner of corners) {
      assert.equal(part(`caliper_${corner}`).frame.rotation.x, 0)
      assert.equal(part(`tire_${corner}`).frame.rotation.x, kin.wheelStates[corner].roll)
    }
  }
})

test('suspension spring compresses on jounce; other wheel families remain static in roll', () => {
  model.update(solveKinematics({ bump: -28 }))
  const freeLength = part('coil_FL').frame.scale.x
  model.update(solveKinematics({ bump: 28 }))
  assert.ok(freeLength > part('coil_FL').frame.scale.x)
  model.update(initial)
  const rest = part('caliper_FL').frame.matrixWorld.clone()
  model.update(solveKinematics({ crank: 41 }))
  assert.deepEqual(part('caliper_FL').frame.matrixWorld.elements, rest.elements)
})

test('mechanical controlled negatives detect ten independent faults', () => {
  const injections = [
    ['slider-law', value => { value.cylinders[1].wrist = rodLength + crankRadius * Math.cos(value.cylinders[1].angle) }],
    ['crank-pin', value => { value.cylinders[1].pinX += 9 }],
    ['wrist-closure', value => { value.cylinders[1].beta += .1 }],
    ['cam-ratio', value => { value.cams[1] = value.crank }],
    ['gear-ratio', value => { value.gears[4].output *= -1 }],
    ['tie-length', value => { value.wheelStates.FR.tie[0] += 4 }],
    ['upper-arm', value => { value.suspension.upper[0] -= 23 }],
    ['pushrod', value => { value.suspension.rocker[0] += 4 }],
    ['illegal-swing', () => { part('crank').frame.rotation.x = .28 }],
    ['fixed-caliper', () => { part('caliper_FL').frame.rotation.x = .1 }],
    ['caliper-mesh', () => { part('caliper_FL').frame.children[0].rotateX(.23) }],
    ['translated-pin', () => { part('lowerPin1_FL').frame.position.z = 2 }],
    ['finite-matrix', () => { part('crank').frame.matrixWorld.elements[7] = NaN }]
  ]
  for (const [code, mutate] of injections) {
    const kin = solveKinematics({ crank: 1.27, steer: .6, bump: 7 })
    model.update(kin); mutate(kin)
    assert.ok(diagnose(kin, model.parts).errors.includes(code), code)
    part('lowerPin1_FL').frame.position.setScalar(0)
    const mesh = part('caliper_FL').frame.children[0]
    mesh.quaternion.fromArray(mesh.userData.restQuaternion)
    part('crank').frame.rotation.x = 0
  }
})

test('reversible disassembly DAG, metadata and upstream removal freezes downstream world matrices', () => {
  model.update(initial)
  assert.ok(model.summary().partNumbers >= 350 && model.parts.length >= 900)
  assert.equal(model.summary().subassemblies.length, 11)
  const visited = new Set(), pending = new Set()
  function visit(id) {
    if (visited.has(id)) return
    assert.ok(!pending.has(id), `DAG cycle: ${id}`)
    pending.add(id)
    assert.ok(part(id), id)
    for (const blocker of part(id).blockedBy) visit(blocker)
    visited.add(id); pending.delete(id)
  }
  for (const item of model.getBOM()) {
    assert.ok(item.nameEn && item.nameZh && item.massG > 0 && item.dimensionsMm.every(value => value > 0))
    assert.ok(item.explodeVector.every(Number.isFinite) && item.localExplodeDistMm > 0)
    assert.ok(systems.some(entry => entry.id === item.subassemblyId))
    visit(item.id)
  }
  const matrices = model.parts.map(item => item.frame.matrixWorld.clone())
  assert.equal(model.detach('cover_L'), false)
  for (const id of visited) assert.ok(model.detach(id), id)
  assert.equal(model.removed.size, model.parts.length)
  for (const id of model.history.toReversed()) assert.ok(model.attach(id))
  assert.equal(model.removed.size, 0)
  model.update(initial)
  model.parts.forEach((item, index) => assert.ok(item.frame.matrixWorld.equals(matrices[index])))
  assert.ok(model.detach('clutch'))
  const frozen = part('tire_RL').frame.matrixWorld.clone()
  const broken = model.update(solveKinematics({ crank: 2 }))
  assert.ok(broken.some(row => row.source === 'clutch' && row.downstream === 'tire_RL'))
  assert.ok(part('tire_RL').frame.matrixWorld.equals(frozen))
  assert.equal(part('crank').frame.rotation.z, 2)
  model.attach('clutch'); model.update(solveKinematics({ crank: 2 }))
  assert.ok(!part('tire_RL').frame.matrixWorld.equals(frozen))
})

test('Metric UV0: all nonzero area physical triangles covered', () => {
  const report = auditSceneMetricUV0(model.root)
  assert.ok(report.triangleCount > 100000)
  assert.ok(report.ok, JSON.stringify(report.badSamples))
})

test('phase 2 inventory and independent take-out of all eleven assemblies', () => {
  const minimum = { powertrain_v12: 238, transaxle_drivetrain: 102, front_suspension: 75, rear_suspension: 67,
    wheels_brakes: 104, cooling_thermal: 62, fuel_system: 31, hydraulics_electronics: 52, monocoque_chassis: 68,
    cockpit_interior: 65, aero_bodywork: 80 }
  for (const [standalone, count] of Object.entries(minimum)) {
    model.update(initial, { standalone, explode: 1 })
    const visible = model.parts.filter(item => item.object.visible)
    assert.ok(visible.length >= count, standalone)
    assert.ok(visible.every(item => item.subassemblyId === standalone))
    assert.ok(visible.some(item => item.object.position.length() > 20))
  }
  model.update(initial)
})

test('steering controls stay registered to the wheel; door trim follows each dihedral axis', () => {
  for (const steer of [-1, -.66, 0, .27, 1]) {
    const kin = solveKinematics({ steer, door: (1 + steer) / 2, rpm: 4900 + 4100 * steer })
    model.update(kin)
    assert.equal(part('steeringWheel').frame.rotation.z, -kin.steeringAngle)
    for (const id of ['manettino', 'traction', 'diffDial', 'quickRelease', 'shiftBar']) {
      assert.ok(part(id).frame.matrixWorld.equals(part('steeringWheel').frame.matrixWorld))
    }
    for (const side of [-1, 1]) for (const id of ['doorCard', 'doorPull', 'doorRail', 'doorLatch', 'doorPawl']) {
      assert.ok(part(`${id}${side}`).frame.matrixWorld.equals(part(`door${side}`).frame.matrixWorld))
    }
  }
  model.update(initial, { stripped: true })
  assert.ok(!part('door1').object.visible && !part('doorPull1').object.visible)
  for (const id of ['rollHoop', 'floor', 'radiator', 'fuelCell', 'absPump', 'crank', 'clutch', 'seat1']) assert.ok(part(id).object.visible, id)
  model.update(initial)
})

test('DOHC lift follows both banks through 720 degrees; accessory belt pitch speeds agree', () => {
  const rest = new Map(), maxima = new Map()
  for (let step = 0; step <= 180; step++) {
    const kin = solveKinematics({ crank: step * 4 * radians })
    model.update(kin)
    for (const [index, cylinder] of kin.cylinders.entries()) for (const kind of ['intake', 'exhaust']) {
      const suffix = `${index}_${kind}_${cylinder.side === 1 ? 'L' : 'R'}`
      const valve = part(`valve${suffix}`), spring = part(`spring${suffix}`)
      const lift = cylinder[kind], axis = new Vector3(...bankVector(cylinder.side, 0, 1))
      const zero = valve.frame.position.clone().addScaledVector(axis, lift)
      if (!step) rest.set(suffix, zero)
      assert.ok(rest.get(suffix).distanceTo(zero) < 1e-7, suffix)
      assert.ok(Math.abs(24 * (1 - spring.frame.scale.y) - lift) < 1e-7)
      maxima.set(suffix, Math.max(maxima.get(suffix) ?? 0, lift))
    }
    for (const [id, , , , , radius] of auxiliaries) assert.ok(Math.abs(part(id).frame.rotation.z * radius - kin.crank * 34) < 1e-7, id)
  }
  assert.equal(maxima.size, 24)
  for (const [key, maximum] of maxima) assert.ok(maximum > (key.includes('intake') ? 9.98 : 8.98), key)
  model.update(initial)
  const rotor = part('alternator').frame.matrixWorld.clone()
  assert.ok(model.detach('accessoryBelt'))
  model.update(solveKinematics({ crank: 1.7 }))
  assert.ok(part('alternator').frame.matrixWorld.equals(rotor))
  assert.equal(part('balancer').frame.rotation.z, 1.7)
  assert.ok(model.attach('accessoryBelt'))
  model.update(initial)
})

test('new service groups obey removal dependencies and reverse assembly order', () => {
  for (const [id, dependency] of [['absPump', 'absLine0'], ['fuelCell', 'pumpStud0_1'], ['radiator', 'shroud']]) {
    assert.equal(model.detach(id), false)
    assert.ok(model.detach(id, part(id).subassemblyId, true))
    assert.ok(model.removed.has(dependency))
    assert.equal(model.attach(dependency), false)
    while (model.history.length) assert.ok(model.attach())
  }
})

test('stateless film clock: random access, returning to frame zero', () => {
  const pose = render(.754)
  render(.33); render(.99)
  assert.deepEqual(render(.754), pose)
  assert.deepEqual(render(0), render(1))
})
