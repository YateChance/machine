import test from 'node:test'
import assert from 'node:assert/strict'
import { createModel, systems } from '../src/model.js'
import { solveKinematics } from '../src/kin.js'
import { render } from '../src/film.js'
import { auditSpatial, validateCoaxialPairs, worldParts, inspectPair, trackWithdrawal } from '../src/spatial-audit.js'

const model = createModel(), nominal = solveKinematics()
const assembled = auditSpatial(model.parts)
const stages = [.1, .2, .35, .5, .65, .8, .9, 1]
const standaloneStages = [.1, .15, .2, .35, .5, .55, .65, .75, .8, .9, 1]

test('zero assembled overlap: all world-space meshes, including inserted parts', () => {
  assert.equal(assembled.totalPairs, model.parts.length * (model.parts.length - 1) / 2)
  assert.deepEqual(assembled.overlapPairs, [])
  assert.ok(model.coaxialInsertPairs.length > 100)
  assert.deepEqual(validateCoaxialPairs(model), [])
})

test('zero floating parts: one component rooted in all four tires', () => {
  assert.deepEqual(assembled.roots.sort(), ['tire_FL', 'tire_FR', 'tire_RL', 'tire_RR'])
  assert.deepEqual(assembled.disconnectedParts, [])
  for (const item of model.parts) {
    assert.ok(assembled.minNeighborDistMm[item.id] <= 1.5, item.id)
    const support = assembled.supports[item.id]
    assert.ok(support.supportGapMm <= 1.5, item.id)
    if (!assembled.roots.includes(item.id)) assert.ok(model.registry.has(support.parentInstanceId))
  }
  assert.ok(assembled.contacts.length >= model.parts.length - 1)
})

test('service interfaces: two fuel circuits, twin fan spiders and all six ABS outlets meet their intended sockets', () => {
  const gaps = new Map(assembled.contacts.map(([first, second, gap]) => [[first, second].sort().join('/'), gap]))
  const connected = (...route) => {
    for (let index = 1; index < route.length; index++) {
      const pair = [route[index - 1], route[index]].sort().join('/')
      assert.ok(gaps.get(pair) <= 1.5, `Unseated interface: ${pair}`)
    }
  }
  for (const side of [-1, 1]) {
    for (const channel of [-1, 1]) connected(`fuelPump${side}`, `fuelUnion${channel}_${side}`, `fuelLine${channel}_${side}`, `fuelRail_${side > 0 ? 'L' : 'R'}`)
    connected('radiator', 'shroud', `fanFrame${side}`, `fanHub${side}`)
    for (let blade = 0; blade < 7; blade++) connected(`fanHub${side}`, `fanBlade${side}_${blade}`)
    connected(`absPort${side < 0 ? 2 : 3}`, `absLine${side < 0 ? 2 : 3}`, `masterCylinder${side}`)
  }
  for (const [corner, outlet] of Object.entries({ FL: 4, FR: 1, RL: 5, RR: 0 })) {
    connected(`absPort${outlet}`, `absLine${outlet}`, `brakeFlex_${corner}`, `brakeLine_${corner}`, `banjo_${corner}`, `caliper_${corner}`)
    for (const end of [-1, 1]) connected(`caliper_${corner}`, `padPin${end}_${corner}`)
  }
  connected('differential', 'finalDriveRing')
  connected('mainHarness', 'loomSocket-1', 'rearHarness')
})

test('brake feeds stay seated at the chassis and caliper through full lock and heave', () => {
  for (const steer of [-1, -.5, 0, .5, 1]) for (const bump of [-28, 0, 28]) {
    model.update(solveKinematics({ steer, bump }))
    for (const [corner, outlet] of Object.entries({ FL: 4, FR: 1, RL: 5, RR: 0 })) {
      const branch = [`brakeFlex_${corner}`, `brakeLine_${corner}`, `absLine${outlet}`]
      const [flexible, ...ports] = worldParts(branch.map(id => model.registry.get(id)))
      for (const port of ports) {
        const { overlap, distance } = inspectPair(flexible, port, 1.5)
        assert.ok(!overlap && distance <= 1.5, `${corner}/${port.id}: ${steer}, ${bump}, ${distance} mm`)
      }
    }
  }
  model.update(nominal)
})

test('front brake couplings clear both unions at the start of wheel withdrawal', () => {
  const branches = [['FL', 4], ['FR', 1]].map(([corner, outlet]) =>
    [`brakeFlex_${corner}`, `brakeLine_${corner}`, `absLine${outlet}`].map(id => model.registry.get(id)))
  for (const steer of [-1, 0, 1]) for (const bump of [-28, 0, 28]) {
    const kin = solveKinematics({ steer, bump })
    for (let frame = 258; frame <= 360; frame++) {
      model.update(kin, { explode: frame / 1000 })
      for (const branch of branches) {
        const [flexible, ...ports] = worldParts(branch)
        for (const port of ports) assert.ok(!inspectPair(flexible, port, 0).overlap, `${port.id}: ${steer}, ${bump}, ${frame}/1000`)
      }
    }
  }
  model.update(nominal)
})

test('journal exits: no off-axis motion before insertion depth; BOM vectors match final transforms', () => {
  for (const standalone of [null, ...systems.map(system => system.id)]) {
    const progress = new Map()
    for (let step = 0; step <= 200; step++) {
      model.update(nominal, { standalone, explode: step / 200 })
      assert.deepEqual(trackWithdrawal(model, progress, standalone), [])
    }
    for (const [mate, distance] of progress) assert.ok(distance >= mate.insertionDepth, `${mate.host}/${mate.pin}`)
    for (const item of model.parts) if (item.object.visible) {
      assert.deepEqual(item.object.position.toArray(), standalone ? item.localExplodeVector : item.explodeVector)
    }
  }
  model.update(nominal)
  model.registry.get('pin0').object.position.x += 1
  assert.ok(trackWithdrawal(model, new Map()).some(message => message.includes('pin0')))
  model.update(nominal)
})

function sweep(standalone, times) {
  const parts = model.parts.filter(item => !standalone || item.subassemblyId === standalone)
  for (const explode of times) {
    model.update(nominal, { explode, standalone })
    const audit = auditSpatial(parts, { assembled: false, final: explode === 1 })
    assert.deepEqual(audit.overlapPairs, [], `${standalone ?? 'ALL'} ${explode}: ${JSON.stringify(audit.overlapPairs)}`)
    if (explode === 1) {
      assert.deepEqual(audit.gapViolations, [])
      assert.ok(audit.minGapMm >= 3)
    }
  }
}

test('zero explode-sweep collisions: five-stage vehicle', () => sweep(null, stages))
for (const system of systems) test(`zero explode-sweep collisions: ${system.id}`, () => sweep(system.id, standaloneStages))

test('spatial audit fault injection: 8 mm suspension, 5 mm intrusion, reversed trajectory and eccentric bore', () => {
  model.update(nominal)
  const bolt = model.registry.get('floorBolt1_332'), floor = model.registry.get('floor')
  const switchPart = model.registry.get('switch2'), consolePart = model.registry.get('console')
  switchPart.object.position.y += 8
  const lifted = auditSpatial(model.parts)
  assert.ok(lifted.minNeighborDistMm[switchPart.id] > 1.5)
  assert.deepEqual(lifted.disconnectedParts, [switchPart.id])
  model.update(nominal)
  switchPart.object.position.y -= 5
  const collision = auditSpatial([consolePart, switchPart], { assembled: false })
  assert.deepEqual(collision.overlapPairs, [['console', 'switch2']])
  const originalPath = switchPart.path
  switchPart.path = amount => [0, -Math.min(9, originalPath(amount, null)[1]), 0]
  model.update(nominal, { standalone: 'cockpit_interior', explode: .5 })
  const moved = worldParts([switchPart, consolePart])
  assert.equal(inspectPair(...moved).overlap, true)
  switchPart.path = originalPath
  model.update(nominal)
  bolt.object.position.x += 5
  assert.ok(validateCoaxialPairs(model).some(error => error.includes(bolt.id)))
  assert.ok(inspectPair(...worldParts([floor, bolt])).overlap)
  model.update(nominal)
})

test('full lock + heave, split CV joints, static calipers and open doors', () => {
  for (const [steer, bump, crank, door] of [[1, 28, 1.8, 1], [-1, -28, 2.4, .5], [-1, 28, 3.9, .1], [1, -28, 4.8, .8]]) {
    model.update(solveKinematics({ steer, bump, crank, door, wing: door }))
    assert.deepEqual(auditSpatial(model.parts, { assembled: false }).overlapPairs, [])
  }
})

test('dihedral door trailing seam and windscreen clear the initial hinge sweep', () => {
  const parts = model.parts.filter(item => /^(door|rearFender|frontFender|windscreen|quarter|mirror|hinge|ram|strut|roof)/.test(item.id))
  for (let step = 0; step <= 40; step++) {
    model.update(solveKinematics({ door: step / 400 }))
    assert.deepEqual(auditSpatial(parts, { assembled: false }).overlapPairs, [])
  }
})

test('full dihedral travel clears the safety cell, door cards, rib frames, pawls and gas stays', () => {
  const moving = model.parts.filter(item => /^(door|ram|strut|mirror)/.test(item.id))
  const stationary = model.parts.filter(item => !moving.includes(item) && [5, 6, 7, 8, 9, 10].includes(item.system))
  model.update(nominal)
  const obstacles = worldParts(stationary)
  for (let step = 0; step <= 100; step++) {
    model.update(solveKinematics({ door: step / 100 }))
    const movingSolids = worldParts(moving)
    for (const [index, solid] of movingSolids.entries()) {
      for (const other of [...obstacles, ...movingSolids.slice(index + 1)]) {
        if (!solid.box.intersectsBox(other.box)) continue
        assert.ok(!inspectPair(solid, other, 0).overlap, `${solid.id}/${other.id} at ${step}%`)
      }
    }
  }
  model.update(nominal)
})

test('steered spindles withdraw along knuckle axes at full lock and heave', () => {
  const parts = model.parts.filter(item => item.corner?.startsWith('F') && (item.system === 4 || item.id.startsWith('upright')))
  for (const steer of [1, -1]) for (const bump of [28, -28]) {
    const kin = solveKinematics({ steer, bump }), progress = new Map()
    for (let step = 20; step <= 48; step++) {
      model.update(kin, { explode: step / 100 })
      assert.deepEqual(trackWithdrawal(model, progress, 'wheels_brakes'), [])
      assert.deepEqual(auditSpatial(parts, { assembled: false }).overlapPairs, [])
    }
  }
})

test('running V12: timing wheels clear moving connecting rods during extraction and return', () => {
  const parts = model.parts.filter(item => /^(camDrive|rod|pin|piston|cap)/.test(item.id))
  for (let frame = 0; frame < 120; frame++) {
    const shot = render(frame / 119)
    if (!shot.standalone || shot.explode < .6) continue
    model.update(solveKinematics(shot.input), shot)
    assert.deepEqual(auditSpatial(parts, { assembled: false }).overlapPairs, [])
  }
})
