import test from 'node:test'
import assert from 'node:assert/strict'
import { BOM, BY_ID } from '../src/spec/hand-bom.js'
import { AssemblyEngine, removalOrder } from '../src/assembly/assembly-engine.js'
import { solveHand, solveCircleIntersection2D, PRESETS, TARGETS, padGap, phalanxGap } from '../src/kinematics/hand-solver.js'
import { GEAR, LEAD } from '../src/spec/dimensions.js'

test('unique BOM, valid mates and five axial stages', () => {
  const summary = new AssemblyEngine().summary()
  assert.ok(summary.totalInstances >= 155 && summary.uniquePartNumbers >= 28)
  assert.ok(new Set(BOM.map(part => part.kind)).size >= 28)
  assert.equal(summary.subassemblies.length, 8)
  assert.equal(BOM.length, BY_ID.size)
  for (const part of BOM) {
    assert.ok(part.mass_g > 0 && part.dimensions_mm.every(size => size > 0))
    assert.ok(!part.parentInstanceId || BY_ID.has(part.parentInstanceId))
    assert.equal(Math.hypot(...part.explodeAxisLocal), 1)
    assert.ok(part.stage >= 1 && part.stage <= 5)
  }
})

test('locks, recursive unlock, legal topological teardown and reverse installation', () => {
  const engine = new AssemblyEngine()
  assert.throws(() => removalOrder([{ instanceId: 'cycle', blockedBy: ['cycle'] }]))
  assert.equal(engine.remove('palm_dorsal_cover').blockedBy.length, 4)
  assert.deepEqual(engine.remove('idx_pip_pin').blockedBy, ['idx_pip_eclip'])
  engine.remove('idx_push_rod', { autoPrerequisites: true, instant: true })
  assert.ok(engine.ready('idx_push_rod') && !engine.ready('idx_nut_pin'))
  engine.all(true, { instant: true })
  for (const id of removalOrder()) {
    assert.equal(engine.blockers(id).length, 0)
    assert.equal(engine.remove(id, { instant: true }).ok, true)
  }
  assert.equal(engine.removed.size, BOM.length)
  for (const id of removalOrder().reverse()) {
    assert.ok(engine.ready(id))
    engine.install(id, { instant: true })
  }
  assert.equal(engine.removed.size, 0)
})

test('all fifteen loops over 51 samples, lead and opposite tooth ratio', () => {
  const point = { y: 0, z: 0 }
  const degenerate = solveCircleIntersection2D(point, 3, point, 4)
  assert.ok(degenerate.clamped && Number.isFinite(degenerate.y + degenerate.z))
  for (let sample = 0; sample <= 50; sample++) {
    const hand = solveHand(Array(6).fill(sample / 50))
    assert.ok(Math.abs(hand.pinion * GEAR.pinion + hand.opposition * GEAR.sector) < 1e-10)
    for (const solution of Object.values(hand.fingers)) {
      assert.ok(Math.abs(solution.spin * LEAD / (2 * Math.PI) - solution.travel) < 1e-9)
      assert.ok(solution.angles.every(Number.isFinite))
      for (const link of solution.links) {
        assert.equal(link.clamped, false)
        assert.ok(Math.abs(link.startWorld.distanceTo(link.endWorld) - link.span) < 0.05)
      }
    }
  }
})

test('a missing push rod freezes only index, a missing secondary link only DIP', () => {
  const engine = new AssemblyEngine()
  const previous = solveHand(Array(6).fill(0.23))
  engine.remove('idx_push_rod', { autoPrerequisites: true, instant: true })
  const result = solveHand(PRESETS.power_grasp, { installed: engine.installed, previous })
  assert.deepEqual(result.brokenChains, ['index'])
  for (const [key, solution] of Object.entries(result.fingers)) {
    assert.ok(solution.spin > previous.fingers[key].spin)
    if (key === 'idx') assert.deepEqual(solution.relative, previous.fingers[key].relative)
    else assert.ok(solution.relative.every((angle, index) => angle > previous.fingers[key].relative[index]))
  }
  const partial = solveHand(PRESETS.power_grasp, { installed: id => id !== 'idx_coupler2_rod', previous }).fingers.idx
  assert.ok(partial.relative[1] > previous.fingers.idx.relative[1])
  assert.equal(partial.relative[2], previous.fingers.idx.relative[2])
})

test('arrest at the first contact, with zero normal penetration', () => {
  for (const [preset, target, count] of [[PRESETS.power_grasp, TARGETS.cylinder, 5], [PRESETS.precision_pinch, TARGETS.sphere, 2]]) {
    const solutions = Object.values(solveHand(preset, { target }).fingers)
    assert.equal(solutions.filter(solution => solution.pressure > 0).length, count)
    for (const solution of solutions) {
      assert.ok(padGap(solution, target) >= -0.0001)
      assert.ok(phalanxGap(solution, target) >= -0.0001)
      if (solution.pressure) assert.ok(padGap(solution, target) < 0.001)
    }
  }
})
