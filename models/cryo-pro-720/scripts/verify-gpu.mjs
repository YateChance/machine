import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { session } from '../templates/browser.mjs'
import { verifyGpu } from '../templates/verify-gpu.mjs'
import { loadProfile } from '../templates/audit-adapter.mjs'
import { shots } from './views.mjs'
import timeline from '../src/timeline.json' with { type: 'json' }
import { systems } from '../src/model.js'

const phase = process.argv.includes('--phase1'), dir = phase ? 'captures/phase1' : 'captures/final'
mkdirSync(dir, { recursive: true })
const profile = loadProfile('appliance-thermal')
profile.visualPolicy.foregroundMaskMode = 'id_mask_or_none'
const digest = file => createHash('sha256').update(file).digest('hex')
const artifact = readFileSync('dist/index.html'), sha256 = digest(artifact)
const { browser, page, call, gpu, errors, external } = await session(1280, 720, { backend: 'vulkan' })
let metrics
try {
  assert.match(gpu, /RTX 4080 SUPER/i)
  const wait = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await wait()
  const snap = async name => {
    await wait(); await page.screenshot({ path: `${dir}/${name}.png`, animations: 'disabled' })
  }
  const diagnostics = await call('runDiagnostics')
  console.log(gpu, diagnostics)
  const cards = await page.evaluate(() => Array.from(document.querySelectorAll('.module'), button => {
    const canvas = button.querySelector('canvas'), pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
    let count = 0
    for (let index = 3; index < pixels.length; index += 4) if (pixels[index] > 24) count++
    return { id: button.dataset.system, label: button.innerText, count }
  }))
  assert.equal(cards.length, 8); assert.ok(cards.every(row => row.count > 90), JSON.stringify(cards))
  if (phase) await snap('lab')
  const matrixHash = () => page.evaluate(() => JSON.stringify(window.__CAD_APP__.model.parts.map(part => part.frame.matrixWorld.toArray())))
  const home = await matrixHash()
  for (const [index, group] of systems.entries()) {
    await page.locator(`[data-system="${group.id}"]`).click()
    assert.equal((await call('getState')).standalone, group.id)
    await call('setStandaloneExplode', group.id, .72)
    const visible = await page.evaluate(() => window.__CAD_APP__.model.parts.filter(part => part.object.visible).map(part => part.instanceId))
    assert.equal(new Set(visible).size, visible.length); assert.equal(visible.length, (await call('getBOMSummary'))[index].count)
  }
  assert.equal(await call('setStandaloneExplode', 'unknown', 0), false)
  await call('reset'); assert.equal(await matrixHash(), home)
  await page.keyboard.press('c'); assert.equal((await call('getState')).lab, false)
  await page.locator('#search').fill('comp.rod'); await page.locator('[data-part="comp.rod"]').first().click()
  assert.equal((await call('getState')).selected, 'comp.rod')
  assert.equal(await call('disassemblePart', 'comp.rod'), false)
  assert.deepEqual((await call('getState')).blocked, ['comp.pin'])
  await call('setLabView', true, true); await call('setActuatorValue', 'crankAngle', 1.27)
  const running = (await call('getState')).kin
  await call('setActuatorValue', 'branch', 'frozen'); await call('setActuatorValue', 'crankAngle', 3.18)
  const switched = (await call('getState')).kin
  assert.equal(switched.fan.fresh, running.fan.fresh); assert.notEqual(switched.fan.frozen, running.fan.frozen)
  await call('setActuatorValue', 'defrost', true)
  const stopped = (await call('getState')).kin
  assert.deepEqual(stopped.fan, switched.fan); assert.equal(stopped.thermal.capacityW, 0)
  await call('setActuatorValue', 'defrost', false)
  assert.deepEqual((await call('getState')).kin.fan, switched.fan)
  assert.equal(await call('disassemblePart', 'comp.pin'), true)
  assert.equal(await call('disassemblePart', 'comp.rod'), true)
  assert.equal(await call('reassemblePart', 'comp.pin'), false)
  assert.equal(await call('reassemblePart', 'comp.rod'), true); assert.equal(await call('reassemblePart', 'comp.pin'), true)
  assert.equal(await call('disassemblePart', 'ecu.cover'), true)
  assert.equal(await call('disassemblePart', 'ecu.inverter'), true)
  const before = await call('getState'); assert.equal(before.kin.rpm, 0)
  assert.equal(await call('seek', .36), false)
  assert.equal(await call('preview', {}, { crankAngle: 7 }), false)
  assert.deepEqual(before.kin.fan, switched.fan)
  assert.equal(await call('setActuatorValue', 'crankAngle', 4.23), false)
  assert.equal((await call('getState')).kin.piston.wrist, before.kin.piston.wrist)
  await call('stepAssembly', -1, true); await call('stepAssembly', 1, true)
  assert.equal((await call('getState')).removed.length, diagnostics.parts)
  await call('stepAssembly', -1, true); assert.equal((await call('getState')).removed.length, 0)
  await call('reset'); await call('setLabView', true, true)
  for (const time of [.8, .1, .8]) {
    await call('seek', time); await wait()
    if (time !== .8) continue
    const frame = digest(await page.screenshot({ animations: 'disabled' }))
    if (metrics) assert.equal(frame, metrics.seekHash)
    else metrics = { seekHash: frame, hardware: true, gpu, sha256, offlineBytes: artifact.length, meshes: diagnostics.meshCount, cards, drawCalls: diagnostics.drawCalls, triangles: await page.evaluate(() => window.__CAD_APP__.renderer.info.render.triangles) }
  }
  await call('reset'); await call('setSection', { enabled: true, axis: 'X', offset_mm: -82, excludeFasteners: true })
  const cuts = await page.evaluate(() => {
    const { scene, model } = window.__CAD_APP__
    return { hatches: scene.getObjectByName('截面填充').children.length, fastenerCuts: model.parts.filter(part => part.fastener).flatMap(part => part.frame.children).filter(mesh => mesh.material.clippingPlanes?.length).length }
  })
  assert.ok(cuts.hatches > 0); assert.equal(cuts.fastenerCuts, 0); metrics.section = cuts
  await call('setMode', 'quad')
  assert.equal(await page.evaluate(() => window.__CAD_APP__.studio.viewports.filter(viewport => viewport.cam.isOrthographicCamera).length), 3)
  await call('reset'); await call('setTheme', 'light_study'); await page.setViewportSize({ width: 390, height: 844 }); await wait()
  await page.locator('.module').last().click(); assert.equal((await call('getState')).standalone, 'electronics_controls')
  if (phase) await snap('mobile-electronics')
  await page.setViewportSize({ width: 1280, height: 720 }); await call('setTheme', 'dark_lab'); await call('reset')
  if (phase) {
    await page.locator('[data-system="compressor_bay"]').click(); await snap('compressor')
    await page.locator('[data-tab="thermal"]').click(); await snap('thermal')
    await page.locator('[data-tab="doors"]').click(); await snap('doors')
    await page.locator('[data-tab="explode"]').click(); await snap('explode')
  }
  assert.deepEqual(errors, []); assert.deepEqual(external, [])
  assert.equal(digest(readFileSync('dist/index.html')), sha256)
  if (phase) writeFileSync(`${dir}/phase1-verification.json`, JSON.stringify({ ...metrics, errors, external }, null, 2))
} finally { await browser.close() }
if (!phase) {
  const report = await verifyGpu({ output: dir, profile, shots, beats: timeline.beats, backend: 'vulkan' })
  assert.equal(report.sha256, sha256); assert.equal(report.offlineBytes, artifact.length)
  assert.equal(report.hardware, true); assert.equal(report.pbrFamilies, 6)
  assert.match(report.gpu, /RTX 4080 SUPER/i)
  const verified = { ...metrics, ...report, viewport: [1280, 720], imageNames: shots.map(([name]) => name), maskMode: profile.visualPolicy.foregroundMaskMode }
  writeFileSync(`${dir}/verification.json`, JSON.stringify(verified, null, 2) + '\n')
  console.log(JSON.stringify(verified, null, 2))
} else console.log(JSON.stringify(metrics, null, 2))
