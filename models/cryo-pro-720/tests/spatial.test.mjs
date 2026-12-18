import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { systems } from '../src/model.js'
import { loadProfile } from '../templates/audit-adapter.mjs'

const directory = 'captures/audit'
mkdirSync(directory, { recursive: true })
const run = promisify(execFile)
const profile = loadProfile('appliance-thermal')
profile.spatialAudit.terminalGapMm = 3
profile.visualPolicy.defaultTheme = 'dark_lab'
profile.visualPolicy.foregroundMaskMode = 'id_mask_or_none'
profile.defaultTraits.push('gear-train', 'support-stability')
writeFileSync(`${directory}/profile.json`, JSON.stringify(profile, null, 2))
test('both endpoints and 100-step sweeps per scope: no omitted pair, penetration, short withdrawal or gap violation', async () => {
  const cases = ['all', ...systems.map(system => system.index)]
  const reports = await Promise.all(cases.map(async scope => {
    const result = await run(process.execPath, ['scripts/sweep.mjs', String(scope), String(profile.spatialAudit.sweepStepsDev), directory])
    const report = JSON.parse(readFileSync(`${directory}/${scope}.json`))
    console.log(result.stdout.trim())
    assert.equal(report.samples, 101); assert.equal(report.totalPairs, report.count * (report.count - 1) / 2)
    assert.deepEqual(report.deviations, []); assert.deepEqual(report.hits, {}); assert.deepEqual(report.gaps, [])
    assert.ok(report.minGapMm >= 3 && !report.gapSearchCapped)
    return report
  }))
  assert.equal(reports[0].count, reports.slice(1).reduce((sum, report) => sum + report.count, 0))
  const sha256 = createHash('sha256').update(readFileSync('dist/index.html')).digest('hex')
  writeFileSync(`${directory}/sweep-summary.json`, JSON.stringify({ sha256, minTerminalGapMm: Math.min(...reports.map(row => row.minGapMm)), scopes: reports.map(({ checks, ...summary }) => summary) }, null, 2))
})
test('coupled travel, single doors, initial latch samples and every film frame', async () => {
  await run(process.execPath, ['scripts/motion.mjs', `${directory}/operation.json`])
  const report = JSON.parse(readFileSync(`${directory}/operation.json`))
  assert.ok(report.count >= 445); assert.deepEqual(report.hits, {}); assert.deepEqual(report.islands, [])
})
