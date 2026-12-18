import { openAudit, parseArgs } from './audit-adapter.mjs'
import { auditSpatial, inspectPair, worldParts } from './spatial-audit.mjs'

const args = parseArgs(), [scope = 'all', ...times] = args.positional
const { parts, options, pose } = await openAudit(args, scope)
const filter = new RegExp(process.env.FILTER || '.')
const selected = parts.filter(part => filter.test(part.instanceId ?? part.id))
if (!selected.length) throw Error('FILTER matched no parts')
for (const time of times.length ? times.map(Number) : [0]) {
  pose(time)
  const start = performance.now()
  const result = auditSpatial(selected, { ...options, assembled: !time, final: time === 1 })
  const details = []
  if (process.env.DETAIL) {
    const solids = new Map(worldParts(parts, options).map(solid => [solid.id, solid]))
    for (const pair of process.env.DETAIL.split(',')) {
      const [first, second] = pair.split('/').map(id => solids.get(id))
      if (!first || !second) throw Error(`Unknown DETAIL pair: ${pair}`)
      const detail = { pair, distanceMm: Infinity, overlaps: [] }
      for (const [row, left] of first.meshes.entries()) for (const [col, right] of second.meshes.entries()) {
        const { overlap, distance } = inspectPair({ meshes: [left] }, { meshes: [right] }, detail.distanceMm)
        if (overlap) detail.overlaps.push([row, col])
        if (distance < detail.distanceMm) Object.assign(detail, { distanceMm: distance, closest: [row, col] })
      }
      details.push(detail)
    }
  }
  const { overlapPairs, gapViolations, roots, islands, candidates, minGapMm, gapSearchCapped } = result
  console.log(JSON.stringify({ scope, time, parts: selected.length, ms: Math.round(performance.now() - start), candidates,
    overlapPairs, gapViolations, roots, islands, minGapMm, gapSearchCapped, details }))
}
