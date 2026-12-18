import { createModel, systems } from '../src/model.js'
import { auditSpatial, trackWithdrawal } from '../templates/spatial-audit.mjs'
import { writeFileSync } from 'node:fs'
const model = createModel(), scope = process.argv[2] || 'all'
const standalone = scope === 'all' ? null : systems[+scope]?.id || scope
const selected = model.parts.filter(part => !standalone || part.subassemblyId === standalone)
if (!selected.length) throw Error('Unknown system')
const hits = new Map(), progress = new Map(), deviations = [], samples = +process.argv[3] || 100
const start = performance.now(), checks = []
for (let index = 0; index <= samples; index++) {
  const explode = index / samples
  model.pose({ standalone, explode })
  const result = auditSpatial(selected, { profile: 'appliance-thermal', assembled: false, final: index === samples, terminalGapMm: 3 })
  const withdrawal = trackWithdrawal(model, progress, standalone)
  checks.push([explode, result.candidates, result.overlapPairs.length, result.gapViolations.length])
  for (const pair of result.overlapPairs) {
    const name = pair.join('/')
    if (!hits.has(name)) hits.set(name, [index, index])
    hits.get(name)[1] = index
  }
  for (const message of withdrawal) deviations.push([index, message])
  if (index === samples) {
    for (const [mate, distance] of progress) if (distance < mate.insertionDepth) deviations.push([index, mate.pin, distance])
    const report = { scope: standalone || 'ALL', count: selected.length, samples: samples + 1, totalPairs: result.totalPairs, triangles: result.triangles,
      ms: Math.round(performance.now() - start), peakRss: process.resourceUsage().maxRSS * 1024,
      hits: Object.fromEntries(hits), gaps: result.gapViolations, minGapMm: result.minGapMm, gapSearchCapped: result.gapSearchCapped, deviations, checks }
    if (process.argv[4]) writeFileSync(`${process.argv[4]}/${scope}.json`, JSON.stringify(report))
    console.log(scope, 'samples', samples + 1, 'ms', report.ms, 'hits', hits.size, 'gaps', report.gaps.length, 'min', result.minGapMm, 'withdraw', JSON.stringify(deviations.slice(0, 4)))
    for (const [key, range] of hits) console.log(range.join('-'), key)
    for (const [first, second, gap] of report.gaps) if (!hits.has(first + '/' + second)) console.log('gap', gap.toFixed(2), first + '/' + second)
  }
}
