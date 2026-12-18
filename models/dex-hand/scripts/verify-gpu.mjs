import assert from 'node:assert/strict'
import { mkdir, writeFile, stat } from 'node:fs/promises'
import { session } from './browser.mjs'

await mkdir('captures', { recursive: true })
const { browser, page, errors, requests, gpu, call } = await session()
const captures = []
const checks = {}
const diagnostics = async () => {
  const report = await call('runDiagnostics')
  assert.equal(report.hasNaNMatrix, false)
  assert.equal(report.clamped, false)
  assert.equal(report.dagIsAcyclic, true)
  assert.ok(report.maxLinkagePinError_mm < 0.05)
  assert.ok(report.triangleCount > 10000 && report.drawCalls > 0)
  assert.equal(await page.locator('canvas').evaluate(canvas => canvas.getContext('webgl2').isContextLost()), false)
  return report
}
const click = action => page.locator(`[data-act="${action}"]`).first().click({ timeout: 5000 })
const idle = () => page.waitForFunction(() => !window.__CAD_APP__.getState().busy, undefined, { timeout: 20000 })
const instant = { instant: true }
const auto = { instant: true, autoPrerequisites: true }
async function capture(name) {
  await page.mouse.move(184, 17)
  const report = await diagnostics()
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await page.screenshot({ path: `captures/${name}.png` })
  captures.push({ name, ...report })
  console.log(name, report.triangleCount, 'triangles')
  return report
}

try {
  console.log(gpu)
  const bom = await call('getBOMSummary')
  assert.ok(bom.totalInstances >= 155 && bom.uniquePartNumbers >= 28)
  await capture('01_assembled_iso_edges')
  await click('mode:exploded')
  await call('setExplode', 0.55)
  await capture('02_exploded_stage3_half')
  await click('phase:4')
  assert.equal((await call('getState')).explode, 1)
  await capture('03_exploded_full_100')
  await page.locator('[data-field="scope"]').selectOption('SUB:finger_index')
  assert.equal((await call('getState')).scope, 'SUB:finger_index')
  await capture('04_subassembly_index_explode')
  await click('flat')
  assert.equal((await call('getState')).flat, true)
  await capture('09_flat_lay_catalog')
  await click('mode:disassemble')
  await click('select:palm_dorsal_cover')
  assert.equal(await page.locator('.leaf.blocked').count() + await page.locator('#properties .warning').count() >= 1, true)
  assert.equal((await call('getBOMSummary')).removedCount, 0)
  await click('unlock')
  await idle()
  checks.coverRemoval = (await call('getBOMSummary')).removedCount
  assert.equal(checks.coverRemoval, 5)
  assert.deepEqual((await call('disassemblePart', 'idx_pip_pin', instant)).blockedBy, ['idx_pip_eclip'])
  await call('disassemblePart', 'idx_pip_pin', auto)
  await call('disassemblePart', 'idx_sensor', auto)
  await call('disassemblePart', 'idx_pip_bearing_L', auto)
  await click('guide')
  await click('deselect')
  const guide = await capture('05_disassembly_tray_and_ghost')
  assert.ok(guide.ghostSockets > 0)
  await click('step-install')
  await idle()
  assert.equal((await call('getBOMSummary')).removedCount, 9)
  await call('assembleAll', instant)
  await call('disassemblePart', 'idx_push_rod', auto)
  await call('setMotionPreset', 'open_rest')
  const rest = await call('getState')
  await call('setMotionPreset', 'power_grasp')
  const moved = await call('getState')
  assert.deepEqual(rest.angles.idx, moved.angles.idx)
  assert.ok(moved.spin.idx > rest.spin.idx)
  for (const key of ['th', 'mid', 'rng', 'pky']) assert.notDeepEqual(rest.angles[key], moved.angles[key])
  checks.broken = (await diagnostics()).brokenChains
  assert.deepEqual(checks.broken, ['index'])
  await call('assembleAll', instant)
  await call('setMotionPreset', 'power_grasp')
  await page.locator('[data-field=target]').selectOption('cylinder')
  const grasp = await capture('06_motion_power_grasp')
  assert.ok(grasp.pressure_N.every(value => value > 0))
  await call('setGraspTarget', 'sphere')
  await call('setMotionPreset', 'precision_pinch')
  checks.pinch = (await diagnostics()).pressure_N
  assert.ok(checks.pinch[0] > 0 && checks.pinch[1] > 0)
  await call('setGraspTarget', 'none')
  await call('setMotionPreset', 'open_rest')
  await call('setSection', { enabled: true, axis: 'z', offset_mm: -0.6, excludeFasteners: true })
  await capture('07_section_cut_fasteners_intact')
  await call('setSection', { enabled: false })
  await click('quad')
  assert.equal((await capture('08_quad_orthographic_views')).viewportCount, 4)
  await click('quad')
  for (const style of ['clay', 'pbr_clean', 'xray', 'pbr_edges']) {
    await call('setRenderStyle', style)
    await diagnostics()
  }
  await call('disassembleAll', instant)
  assert.equal((await call('getBOMSummary')).installedCount, 0)
  await call('assembleAll', instant)
  assert.equal((await call('getBOMSummary')).installedCount, bom.totalInstances)
  checks.fullCycle = true
  await call('setMode', 'assembly')
  const final = await diagnostics()
  assert.deepEqual(final.brokenChains, [])
  assert.deepEqual(errors, [])
  assert.deepEqual(requests, [])
  const report = { gpu, resolution: page.viewportSize(), url: page.url(), htmlBytes: (await stat('dist/index.html')).size,
    bom, checks, ...final, captures, errors, externalRequests: requests }
  await writeFile('captures/verification-report.json', JSON.stringify(report, null, 2) + '\n')
  console.log('PASS', bom.totalInstances, 'parts,', captures.length, 'captures, max error', final.maxLinkagePinError_mm)
} finally {
  await browser.close()
}
