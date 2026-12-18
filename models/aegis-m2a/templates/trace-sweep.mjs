import { openAudit, parseArgs } from './audit-adapter.mjs'
import { auditSpatial, trackWithdrawal } from './spatial-audit.mjs'

const args = parseArgs(), [pattern = '.', scope = 'all', from = '0', to = '100'] = args.positional
const start = Number(from), end = Number(to)
if (!(start >= 0 && start <= end && end <= 100)) throw Error('Expected [start] [end] percentages in [0,100]')
const { scene, parts, standalone, options, pose, profile } = await openAudit(args, scope)
const expression = new RegExp(pattern)
const focus = new Set(parts.map(part => part.instanceId ?? part.id).filter(id => expression.test(id)))
if (!focus.size) throw Error('No focused parts')
const steps = profile.spatialAudit[args.rl ? 'sweepStepsRL' : 'sweepStepsDev']
const times = new Set([start, end]), progress = new Map(), hits = new Map(), withdrawal = [], gaps = []
for (let step = 0; step <= steps; step++) {
  const percent = step * 100 / steps
  if (percent > start && percent < end) times.add(percent)
}
const isolated = new Set(start === 0 ? focus : [])
for (const percent of [...times].sort((left, right) => left - right)) {
  pose(percent / 100)
  const result = auditSpatial(parts, { ...options, focus, assembled: percent === 0, final: percent === 100 })
  for (const pair of result.overlapPairs) {
    const key = pair.join('/')
    if (!hits.has(key)) hits.set(key, [])
    hits.get(key).push(percent)
  }
  for (const [first, second] of result.contacts) { isolated.delete(first); isolated.delete(second) }
  gaps.push(...result.gapViolations)
  for (const error of trackWithdrawal(scene, progress, standalone, options)) withdrawal.push({ percent, error })
}
console.log(JSON.stringify({ scope, focused: focus.size, samples: times.size, hits: Object.fromEntries(hits), gaps, withdrawal, noContacts: [...isolated] }))
