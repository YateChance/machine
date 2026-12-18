import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Quaternion, Vector3} from 'three'
import {pistonHeight, steeringAngle, twistSwing} from '../lib/mechanics_checks.mjs'
import {radialDistance} from '../lib/geometry_checks.mjs'
import {score, validateRubric} from '../lib/scoring.mjs'
import {judge, parseRatings} from '../lib/visual_judge.mjs'

const rubric = JSON.parse(readFileSync(new URL('../rubric.json', import.meta.url)))
const near = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`)
const ratings = rubric.visual.map(({id}) => ({id, score: 3, reason: 'Visible in the numbered frame.'}))

test('twist is sign invariant; a small orthogonal rotation cannot hide in a large twist', () => {
  const axis = new Vector3(0, 0, 1)
  const rotation = new Quaternion().setFromAxisAngle(axis, 2.8)
  for (const sign of [-1, 1]) {
    const result = twistSwing(new Quaternion(...rotation.toArray().map(value => value * sign)), axis.toArray())
    near(result.swing, 0); near(result.twist, 2.8)
  }
  rotation.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), .009))
  near(twistSwing(rotation, axis.toArray()).swing, .009)
})

test('slider closes at both dead centres and retains the second harmonic', () => {
  near(pistonHeight(0), 191); near(pistonHeight(Math.PI), 107)
  const angles = Array.from({length: 360}, (_, index) => Math.PI * index / 180)
  const component = fn => angles.reduce((sum, angle) => sum + fn(angle) * Math.cos(2 * angle), 0) / 180
  assert.ok(component(angle => pistonHeight(angle)) > 3)
  near(component(angle => 149 + 42 * Math.cos(angle)), 0)
  for (const angle of angles) near(Math.hypot(42 * Math.sin(angle), pistonHeight(angle) - 42 * Math.cos(angle)), 149)
})

test('inner and outer locks exchange sides across zero', () => {
  near(steeringAngle(0, -1), 0)
  for (const sign of [-1, 1]) {
    const input = sign * 24 * Math.PI / 180
    const inner = steeringAngle(input, sign), outer = steeringAngle(input, -sign)
    assert.ok(Math.abs(inner) > Math.abs(input) && Math.abs(input) > Math.abs(outer))
    near(2700 / Math.tan(outer) - 2700 / Math.tan(inner), sign * 1660)
    near(steeringAngle(-input, -sign), -inner)
  }
})

test('wheel-well distance covers triangle interior and edge, not just vertices', () => {
  const polygon = coords => coords.map(([height, depth]) => new Vector3(0, height, depth))
  near(radialDistance(polygon([[-5,-5], [5,-5], [0,5]])), 0)
  near(radialDistance(polygon([[4,-6], [4,6], [7,2]])), 4)
})

test('integer 75/25 contract rejects a shifted allocation and missing measurements', () => {
  validateRubric(rubric)
  const copy = structuredClone(rubric)
  copy.objective[0].weight++
  assert.throws(() => validateRubric(copy))
  assert.throws(() => score(rubric, {}, {status: 'SKIPPED_OFFLINE'}))
})

test('offline normalization, ordinal anchors and a failed gate preserve dense credit', () => {
  const measured = Object.fromEntries(rubric.objective.map(({id}) => [id, {checks: {metricUV: true, swing: true, clearance: true, catalogue: true, mappedFinishes: true}}]))
  const offline = {status: 'SKIPPED_OFFLINE'}
  near(score(rubric, measured, offline).terminal.reward, 1)
  near(score(rubric, measured, {status: 'SCORED', ratings}).terminal.reward, .975)
  measured['T.1dof_pin_purity'].checks.swing = false
  const result = score(rubric, measured, offline)
  near(result.terminal.reward, 70 / 75)
  assert.equal(result.terminal.pass, false)
  assert.equal(result.terminal.training_mask, 1)
})

test('ratings cannot replace a measured id, add weights or omit a reason', () => {
  const parse = rows => parseRatings(JSON.stringify({ratings: rows}), rubric.visual)
  assert.deepEqual(parse(ratings.toReversed()), ratings)
  for (const changes of [{id: ratings[1].id}, {id: rubric.objective[0].id}, {score: 1.2}, {score: 5}, {weight: 99}, {reason: ''}]) {
    assert.throws(() => parse([{...ratings[0], ...changes}, ...ratings.slice(1)]))
  }
})

test('judge skips without configuration and retries malformed packets exactly twice', async context => {
  const calls = context.mock.method(globalThis, 'fetch', async (_url, options) => {
    const body = JSON.parse(options.body)
    assert.equal(body.temperature, 0); assert.equal(body.seed, 42)
    return Response.json({choices: [{message: {content: 'bad packet'}}]})
  })
  const sheet = Buffer.alloc(0)
  assert.equal((await judge(sheet, rubric, 'auto', {})).status, 'SKIPPED_OFFLINE')
  await assert.rejects(judge(sheet, rubric, 'required', {}), /incomplete/)
  const config = {JUDGE_MODEL: 'fixture', JUDGE_API_KEY: 'fixture', JUDGE_BASE_URL: 'http://127.0.0.1'}
  await assert.rejects(judge(sheet, rubric, 'required', config), /three attempts/)
  assert.equal(calls.mock.callCount(), 3)
  calls.mock.mockImplementation(async () => Response.json({choices: [{message: {content: JSON.stringify({ratings})}}]}))
  assert.deepEqual((await judge(sheet, rubric, 'auto', config)).ratings, ratings)
})
