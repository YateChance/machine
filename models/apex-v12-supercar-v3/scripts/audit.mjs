import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { createModel, systems } from '../src/model.js'
import { solveKinematics } from '../src/kin.js'
import { auditSpatial, validateCoaxialPairs, trackWithdrawal } from '../src/spatial-audit.js'
import { auditSceneMetricUV0 } from '../skills/mechanical-assembly-cad/templates/check-metric-uv.mjs'

const model = createModel(), nominal = solveKinematics()
const report = { summary: model.summary(), uv: auditSceneMetricUV0(model.root), samples: [],
  insetMm: .35, contactToleranceMm: 1.5, terminalGapMm: 3, exemptPairs: 0 }
const assembled = auditSpatial(model.parts)
assert.deepEqual(assembled.overlapPairs, [])
assert.deepEqual(assembled.disconnectedParts, [])
assert.deepEqual(validateCoaxialPairs(model), [])
report.assembled = { pairs: assembled.totalPairs, contacts: assembled.contacts.length, roots: assembled.roots,
  maxNearestContactMm: Math.max(...Object.values(assembled.minNeighborDistMm)), overlaps: assembled.overlapPairs,
  floating: assembled.disconnectedParts, coaxialPairs: model.coaxialInsertPairs.length }
console.log(report.assembled)
report.supports = assembled.supports
for (const standalone of [null, ...systems.map(system => system.id)]) {
  const progress = new Map()
  const parts = model.parts.filter(item => !standalone || item.subassemblyId === standalone)
  const scope = { id: standalone || 'ALL', parts: parts.length, hits: [], samples: 0, pairs: 0 }
  for (let step = 1; step <= 100; step++) {
    const explode = step / 100
    model.update(nominal, { standalone, explode })
    assert.deepEqual(trackWithdrawal(model, progress, standalone), [])
    const audit = auditSpatial(parts, { assembled: false, final: step === 100 })
    scope.samples++
    scope.pairs += audit.totalPairs
    for (const pair of audit.overlapPairs) scope.hits.push({ explode, pair })
    if (step === 100) {
      assert.ok(Number.isFinite(audit.minGapMm))
      scope.minTerminalGapMm = audit.minGapMm
      assert.deepEqual(audit.gapViolations, [])
    }
  }
  for (const [mate, distance] of progress) assert.ok(distance >= mate.insertionDepth, `${mate.host}/${mate.pin}`)
  scope.withdrawnPairs = progress.size
  console.log(scope)
  assert.deepEqual(scope.hits, [])
  report.samples.push(scope)
}
await mkdir('captures', { recursive: true })
await writeFile('captures/spatial-audit.json', JSON.stringify(report, null, 2) + '\n')
