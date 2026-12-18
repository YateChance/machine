import { session } from './browser.mjs'
import { mkdir, mkdtemp, writeFile, rm, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { timeline } from '../src/film.js'
import { compose } from './compose.mjs'

const output = resolve('captures/final')
await mkdir(output, { recursive: true })
await mkdir('.runtime', { recursive: true })
const scratch = await mkdtemp(resolve('.runtime/reel-'))
const shots = [
  ['01_lab_clean_supercar_hero', { azimuth: 52, elevation: 17 }],
  ['02_rolling_chassis_stripped', { chassis: true, azimuth: 58, elevation: 36 }],
  ['03_doors_open_cockpit_and_v12_macro', { doors: true, panels: [
    { rect: [0, 0, 794, 720], azimuth: 114, elevation: 36, center: [0, 870, -215], span: 2520 },
    { rect: [798, 0, 482, 358], system: 'cockpit_interior', azimuth: 161, elevation: 19, center: [363, 633, 511], span: 407 },
    { rect: [798, 362, 482, 358], system: 'cockpit_interior', azimuth: 32, elevation: 25, center: [354, 501, -168], span: 687 }
  ] }],
  ['04_full_car_exploded_35', { explode: .35, azimuth: 57, elevation: 19 }],
  ['05_full_car_exploded_65', { explode: .65, azimuth: 118, elevation: 18 }],
  ['06_full_car_exploded_100', { explode: 1, azimuth: 58, elevation: 22 }],
  ['07_standalone_v12_engine_exploded', { system: 'powertrain_v12', explode: 1, azimuth: 56, elevation: 19 }],
  ['08_standalone_v12_macro_accessories', { system: 'powertrain_v12', azimuth: 52, elevation: 1, center: [0, 458, -760], span: 740 }],
  ['09_standalone_dct_exploded', { system: 'transaxle_drivetrain', explode: 1, azimuth: 53, elevation: 26 }],
  ['10_standalone_front_suspension_exploded', { system: 'front_suspension', explode: 1, azimuth: 48, elevation: 27 }],
  ['11_standalone_wheel_brake_macro_exploded', { system: 'wheels_brakes', corner: 'FL', explode: 1, azimuth: -148, elevation: 21 }],
  ['12_standalone_cooling_fuel_hydraulics_exploded', { panels: [
    { rect: [0, 0, 638, 720], system: 'cooling_thermal', explode: 1, azimuth: 147, elevation: 30, center: [0, 397, 1610], span: 1135 },
    { rect: [642, 0, 638, 358], system: 'fuel_system', explode: 1, azimuth: 28, elevation: 26 },
    { rect: [642, 362, 638, 358], system: 'hydraulics_electronics', explode: 1, azimuth: 35, elevation: 26, center: [0, 453, 1147], span: 790 }
  ] }],
  ['13_standalone_bodywork_cockpit_exploded', { panels: [
    { rect: [0, 0, 720, 720], system: 'aero_bodywork', explode: 1, azimuth: 30, elevation: -36 },
    { rect: [724, 0, 556, 720], system: 'cockpit_interior', explode: 1, azimuth: 58, elevation: 40 }
  ] }],
  ['14_cad_workbench_11_subassemblies', { commands: [['setLabView', false], ['setRenderStyle', 'pbr_edges']] }],
  ['15_section_cut_fasteners_intact', { commands: [['setStandaloneExplode', 'powertrain_v12'], ['setSection', { enabled: true, axis: 'X', offset_mm: 96, excludeFasteners: true }], ['preview', { azimuth: 66, elevation: 19 }]] }],
  ['16_quad_orthographic_views', { commands: [['setLabView', true], ['setMode', 'quad']] }]
]
async function sheet(items, name, columns, thumbWidth) {
  const pad = 8, thumbHeight = Math.round(thumbWidth * 9 / 16), height = (thumbHeight + 33) * Math.ceil(items.length / columns) + pad
  const overlays = []
  for (const [index, [source, label]] of items.entries()) {
    const left = index % columns * (thumbWidth + pad) + pad, top = Math.floor(index / columns) * (thumbHeight + 33) + pad
    overlays.push({ input: await sharp(source).resize(thumbWidth, thumbHeight).png().toBuffer(), left, top })
    const svg = `<svg width="${thumbWidth}" height="24"><text x="3" y="16" fill="#d6dce2" font-size="11" font-family="DejaVu Sans">${label}</text></svg>`
    overlays.push({ input: Buffer.from(svg), left, top: top + thumbHeight })
  }
  await sharp({ create: { width: (thumbWidth + pad) * columns + pad, height, channels: 3, background: '#101215' } }).composite(overlays).png().toFile(join(output, name))
}

async function frame(page, file) {
  const pixels = await page.screenshot({ type: 'png', animations: 'disabled' })
  const info = await sharp(pixels).removeAlpha().toColourspace('srgb').png({ compressionLevel: 2, palette: false }).toFile(file)
  assert.deepEqual([info.channels, info.width, info.height], [3, page.viewportSize().width, page.viewportSize().height])
}

const { page, browser, call, gpu, errors, external } = await session(1280, 720)
try {
  assert.match(gpu, /RTX 4080 SUPER/i)
  console.log(gpu)
  const diagnostics = await call('runDiagnostics')
  assert.equal(diagnostics.ok, true)
  const stats = await page.evaluate(() => {
    const { model, scene, renderer } = window.__CAD_APP__
    const objects = []
    scene.traverseVisible(item => { if (item.isMesh && item.userData.instanceId) objects.push(item.userData.instanceId) })
    return { parts: new Set(objects).size, meshes: objects.length, triangles: renderer.info.render.triangles, drawCalls: renderer.info.render.calls, visible: model.root.visible }
  })
  assert.equal(stats.parts, diagnostics.total)
  assert.ok(stats.triangles > 100000 && stats.drawCalls > 300 && stats.visible)
  const summary = await call('getBOMSummary')
  assert.ok(summary.total >= 900 && summary.partNumbers >= 350)
  assert.equal(summary.subassemblies.length, 11)
  const audit = JSON.parse(await readFile('captures/spatial-audit.json', 'utf8'))
  assert.deepEqual(audit.summary, summary)
  assert.equal(audit.exemptPairs, 0)
  assert.deepEqual(audit.assembled.overlaps, [])
  assert.deepEqual(audit.assembled.floating, [])
  assert.ok(audit.uv.ok)
  assert.deepEqual(audit.samples.map(sample => sample.id), ['ALL', ...summary.subassemblies.map(system => system.id)])
  for (const sample of audit.samples) assert.ok(sample.samples === 100 && !sample.hits.length && sample.minTerminalGapMm >= 3)
  await writeFile(join(output, 'spatial-audit.json'), JSON.stringify(audit, null, 2) + '\n')
  await page.evaluate(() => document.fonts.ready)
  const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  const checkCards = async container => {
    const cards = page.locator(`${container} .system-slot`)
    assert.equal(await cards.count(), 11)
    assert.ok(await cards.evaluateAll(items => items.every(item => {
      const image = item.querySelector('img'), bounds = item.getBoundingClientRect()
      return image.naturalWidth > 0 && item.querySelector('.extract') && bounds.width && bounds.bottom <= innerHeight && bounds.right <= innerWidth
    })))
  }
  await checkCards('#systems')
  for (const system of summary.subassemblies) {
    await page.locator(`#systems [data-action="extract:${system.id}"]`).click()
    const state = await call('getState')
    assert.equal(state.standalone, system.id); assert.equal(state.explode, 1)
    assert.equal(await page.evaluate(() => window.__CAD_APP__.model.parts.filter(item => item.object.visible).length), system.count)
  }
  await page.mouse.move(1, 1)
  const contacts = []
  for (const [name, shot] of shots) {
    await call('setLabView', true, true); await call('reset')
    const file = join(output, `${name}.png`)
    if (shot.commands) {
      for (const [method, ...args] of shot.commands) await call(method, ...args)
      await settle()
      if (name.startsWith('14')) await checkCards('#properties')
      if (name.startsWith('16')) await checkCards('#systems')
      await frame(page, file)
    } else {
      const panels = []
      for (const panel of shot.panels || [shot]) {
        const [left, top, width, height] = panel.rect || [0, 0, 1280, 720]
        await page.setViewportSize({ width, height }); await settle()
        if (shot.doors) { await call('setMotionPreset', 'doors'); await call('setActuatorValue', 'rpm', .94) }
        const measured = await page.evaluate(compose, panel)
        assert.ok(measured.triangles > 10000 && measured.visible > 0)
        if (panel.chassis) assert.ok((await call('getState')).stripped)
        await settle()
        assert.equal(await page.evaluate(() => window.__CAD_APP__.model.parts.filter(item => item.object.visible).length), measured.visible)
        const input = await page.screenshot({ type: 'png', animations: 'disabled' })
        panels.push({ input, left, top })
      }
      await sharp({ create: { width: 1280, height: 720, channels: 3, background: '#0e1115' } }).composite(panels).removeAlpha().png().toFile(file)
      if (shot.panels) { await page.setViewportSize({ width: 1280, height: 720 }); await settle() }
    }
    const meta = await sharp(file).metadata()
    assert.deepEqual([meta.width, meta.height], [1280, 720])
    assert.ok((await sharp(file).stats()).channels[0].stdev > 8)
    contacts.push([file, name.replaceAll('_', ' ')])
    console.log(name)
  }
  await sheet(contacts, 'contact-sheet.png', 4, 420)
  await call('reset'); await call('setLabView', true, true)
  await page.setViewportSize({ width: 1024, height: 576 })
  await page.evaluate(() => new Promise(resolveFrame => requestAnimationFrame(() => requestAnimationFrame(resolveFrame))))
  const frames = []
  for (let index = 0; index < 120; index++) {
    const name = join(scratch, `${String(index).padStart(3, '0')}.png`)
    await call('seek', index / 119)
    await frame(page, name)
    frames.push([name, `t = ${(index / 20).toFixed(2)} s`])
    if (index % 30 === 29) console.log('Frames', index + 1, '/ 120')
  }
  const pixels = index => sharp(frames[index][0]).raw().toBuffer()
  const [first, last] = await Promise.all([pixels(0), pixels(119)])
  assert.ok(first.equals(last), 'Loop seam: different first/last RGB pixels')
  await sheet(frames.filter((_, index) => index % 4 === 0), 'transitions-200ms.png', 5, 310)
  await sheet(timeline.beats.map(beat => frames[Math.min(119, Math.round((beat + .3) * 20))]), 'beats.png', 3, 420)
  const gif = join(output, 'apex_v12_v3_demo.gif')
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', '20', '-i', join(scratch, '%03d.png'),
    '-filter_complex', '[0:v]format=rgb24,split[left][right];[left]palettegen=stats_mode=full[palette];[right][palette]paletteuse=dither=bayer:bayer_scale=4',
    '-frames:v', '120', '-loop', '0', gif])
  const metadata = await sharp(gif, { animated: true }).metadata()
  assert.deepEqual([metadata.width, metadata.pageHeight, metadata.pages, metadata.loop], [1024, 576, 120, 0])
  assert.ok(metadata.delay.every(delay => delay === 50))
  const decoded = index => sharp(gif, { page: index }).removeAlpha().toColourspace('srgb').raw().toBuffer()
  const [opening, closing] = await Promise.all([decoded(0), decoded(119)])
  assert.equal(opening.length, 1024 * 576 * 3)
  assert.ok(opening.equals(closing), 'Decoded GIF loop seam differs')
  assert.deepEqual(errors, []); assert.deepEqual(external, [])
  const report = { gpu, stats, summary, offlineBytes: (await readFile('dist/index.html')).length, frames: metadata.pages,
    fps: 20, sourcePixelFormat: 'rgb24', firstLastRgbEqual: first.equals(last), decodedFirstLastRgbEqual: opening.equals(closing),
    images: contacts.length, errors, external }
  await writeFile(join(output, 'verification.json'), JSON.stringify(report, null, 2) + '\n')
  console.log({ ...report, summary: summary.total })
  await rm(scratch, { recursive: true, force: true })
} finally { await browser.close() }
