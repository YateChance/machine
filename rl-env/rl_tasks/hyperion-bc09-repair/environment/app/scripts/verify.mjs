import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { session } from '../templates/browser.mjs'
import { planShots, foregroundCoverage } from '../templates/verify-gpu.mjs'
import { composePanels } from '../templates/compose.mjs'
import { loadProfile } from '../templates/audit-adapter.mjs'
import { sourceHash } from './source-hash.mjs'
import { film } from './film.mjs'

assert.equal(process.env.CAD_GPU_LOCKED, '1')
const output = 'captures/final', width = 1920, height = 1080
const path = name => `${output}/${name}`
const readJson = async name => JSON.parse(await readFile(path(name), 'utf8'))
const hash = buffer => createHash('sha256').update(buffer).digest('hex')
const source = await readFile('dist/index.html')
const sha256 = hash(source), offlineBytes = source.byteLength
const build = await readJson('build.json'), mechanical = await readJson('mechanical-verification.json')
assert.equal(build.sha256, sha256)
assert.equal(build.offlineBytes, offlineBytes)
assert.equal(build.modelSourceHash, await sourceHash(), 'Rebuild after changing model source')
assert.equal(build.modelSourceHash, mechanical.modelSourceHash, 'Run npm test on this model before verifying')
assert.ok(offlineBytes < 10000000 && build.coverage.ok)
for (const key of ['overlaps', 'floating', 'explodeHits', 'exemptPairs']) assert.equal(mechanical[key], 0)
const profile = loadProfile('spacecraft-starship')
const hero = { azimuth: -46, elevation: 23, fov: 31 }
const captures = [
  ['hero', hero],
  ['fleet', { azimuth: -42, elevation: 22, fov: 29, fleet: true }],
  ['rear_thrusters', { azimuth: 56, elevation: 19, fov: 28, plume: true }],
  ['macro_turret', { azimuth: -47, elevation: 18, fov: 38, center: [-41, 9.7, 0], span: 13.78 }],
  ['macro_trench', { azimuth: -21, elevation: 1, fov: 36, center: [-48.4, .36, 11.49], span: 11.3 }],
  ['macro_thrusters', { azimuth: 61, elevation: 18, fov: 39, center: [85.3, 1.1, 22.23], span: 16.03 }],
  ['detail_turret', { azimuth: -4, elevation: 8, fov: 63, center: [-36.254, 9.5, 6.09], distanceMm: 300 }],
  ['detail_trench', { azimuth: -6, elevation: 10, fov: 62, center: [-50.715, 1.283, 12.04], distanceMm: 300 }],
  ['detail_thrusters', { azimuth: 67, elevation: 4, fov: 67, center: [89.909, 5.93, 20.25], distanceMm: 300 }],
  ['reactor', { azimuth: -16, elevation: 36, fov: 29, center: [35.5, 9.44, 0], span: 21.7 }],
  ['exploded', { azimuth: -31, elevation: 23, fov: 24, explode: 1 }],
  ['cutaway_armor_off', { ...hero, opacity: 0 }],
  ['armor_translucent', { ...hero, opacity: .22 }],
  ['vanguard', { azimuth: -41, elevation: 24, fov: 29, fleet: true, center: [-17, 17, -64], span: 46 }],
  ['dart', { azimuth: -36, elevation: 33, fov: 29, fleet: true, center: [-24, -9, 60], span: 15.9 }],
  ['orbit', { turntable8: true, elevation: 16, fov: 22 }]
]
const shots = planShots({ profile, shots: captures, stillsOnly: true })
for (const renderStyle of ['zebra', 'matcap']) shots.push([`hero_${renderStyle}`, { ...hero, renderStyle, unitToMm: 1000 }])
await mkdir(output, { recursive: true })
const benchmark = { width: 1600, height: 900, mode: 'fleet', style: 'pbr_clean', frames: 60 }
const { page, browser, backend, call, errors, gpu, external } = await session(benchmark.width, benchmark.height, { backend: 'vulkan' })
const pageErrors = [], consoleErrors = [], views = []
page.on('console', event => { if (event.type() === 'error') consoleErrors.push(event.text()) })
page.on('pageerror', event => pageErrors.push(event.message))
const stable = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
const capture = async file => {
  await stable()
  await page.screenshot({ path: path(file), animations: 'disabled' })
}
async function sheet(names, file, columns = 3) {
  const items = [], across = Math.floor(width / columns), vertical = Math.floor(height / Math.ceil(names.length / columns))
  for (const [index, name] of names.entries()) {
    const input = await sharp(path(`${name}.png`)).resize(across - 4, vertical - 4, { fit: 'contain', background: '#080d14' }).png().toBuffer()
    items.push({ input, left: index % columns * across + 2, top: Math.floor(index / columns) * vertical + 2 })
  }
  await sharp({ create: { width, height, channels: 3, background: '#243140' } }).composite(items).png().toFile(path(file))
}
try {
  assert.match(gpu, /NVIDIA GeForce RTX 4080 SUPER/i)
  assert.doesNotMatch(gpu, /swiftshader|llvmpipe|software|lavapipe/i)
  await capture('workbench.png')
  assert.equal((await call('getState')).fleetMode, 'flagship_only')
  const countVisible = () => page.evaluate(() => window.__CAD_APP__.model.parts.filter(item => item.object.visible).length)
  assert.equal(await countVisible(), mechanical.modes.flagship_only.parts)
  await page.locator('#fleet').click()
  assert.equal(await countVisible(), mechanical.parts)
  await capture('workbench_fleet.png')
  const stats = await page.evaluate(async () => {
    const app = window.__CAD_APP__, { model, renderer, studio } = app
    const materials = new Set(), ids = new Set(), registered = new Set()
    let meshes = 0, physicalTriangles = 0
    for (const part of model.parts) {
      if (!part.object.visible || ids.has(part.instanceId)) throw Error(`Invalid part ${part.instanceId}`)
      ids.add(part.instanceId)
      part.object.traverse(mesh => {
        if (!mesh.isMesh) return
        if (registered.has(mesh)) throw Error('Duplicate physical mesh')
        registered.add(mesh)
        const material = mesh.material
        if (material.map && material.roughnessMap && material.metalnessMap && material.normalMap && material.bumpMap && material.aoMap) materials.add(material.map.uuid)
        physicalTriangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3 * (mesh.isInstancedMesh ? mesh.count : 1)
        meshes++
      })
    }
    const diagnostics = app.runDiagnostics()
    if (!diagnostics.ok) throw Error('Diagnostics failed')
    if (new Set([...document.images].map(image => image.src)).size !== 5) throw Error('Duplicate thumbnails')
    for (let index = 0; index < 8; index++) { await new Promise(done => requestAnimationFrame(done)); studio.draw() }
    const start = performance.now(), origin = studio.view.azimuth
    let drawCalls = 0, triangles = 0
    for (let index = 0; index < 60; index++) {
      await new Promise(done => requestAnimationFrame(done))
      studio.view.azimuth = origin + index * .12
      studio.draw(index === 0)
      triangles = Math.max(triangles, renderer.info.render.triangles)
      drawCalls = Math.max(drawCalls, renderer.info.render.calls)
    }
    studio.view.azimuth = origin
    return { meshes, physicalTriangles, triangles, drawCalls, renderFps: 60000 / (performance.now() - start),
      pbrFamilies: materials.size, maxFlatPanelDistortionDeg: diagnostics.maxFlatPanelDistortionDeg, partCount: ids.size }
  })
  assert.equal(stats.partCount, mechanical.parts)
  assert.equal(stats.physicalTriangles, mechanical.triangles)
  assert.equal(stats.maxFlatPanelDistortionDeg, mechanical.maxFlatPanelDistortionDeg)
  console.log('Measured:', gpu, stats)
  assert.ok(stats.maxFlatPanelDistortionDeg < 1 && stats.drawCalls > 0 && stats.drawCalls <= 1400 && stats.triangles >= stats.physicalTriangles)
  assert.ok(stats.pbrFamilies >= 5 && stats.renderFps >= 30)
  await page.locator('#fleet').click()
  for (const opacity of [.25, 0, 1]) {
    await page.locator('#armor').click()
    assert.equal((await call('getState')).armorOpacity, opacity)
  }
  await page.locator('#plume').click()
  assert.ok((await call('getState')).plume)
  await page.locator('#plume').click()
  await page.locator('#orbit').click()
  await stable()
  assert.ok((await call('getState')).orbiting)
  await page.locator('#orbit').click()
  await call('reset')
  await page.locator('#tree').click()
  for (const [index, system] of (await call('getBOMSummary')).entries()) {
    await page.locator('.system-row button:first-child').nth(index).click()
    const visible = await page.evaluate(() => window.__CAD_APP__.model.parts.filter(item => item.object.visible).map(item => item.subassemblyId))
    assert.equal(visible.length, system.count)
    assert.ok(visible.every(id => id === system.id))
  }
  await page.locator('#reveal').click()
  await page.locator('#section').click()
  await capture('section.png')
  await page.locator('#section').click()
  await page.locator('#closeTree').click()
  for (const style of ['zebra', 'matcap', 'clay', 'pbr_clean']) {
    await page.locator(`[data-style="${style}"]`).click()
    assert.equal((await call('getState')).style, style)
  }
  await page.locator('#theme').click()
  assert.equal((await call('getState')).theme, 'light_study')
  await capture('light_study.png')
  await page.locator('#theme').click()
  await page.locator('#more').click()
  await page.locator('#turretPitch').press('End')
  assert.equal((await call('getState')).kin.turretPitch, 55)
  await page.locator('#hangarDoor').press('Home')
  assert.equal((await call('getState')).kin.doorTravel, 0)
  await page.locator('#more').click()
  await page.locator('#explode').press('End')
  assert.equal((await call('getState')).explode, 1)
  assert.equal(await call('setKinematics', { recoil: 1 }), false)
  await page.locator('#reset').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await capture('mobile.png')
  await page.setViewportSize({ width, height })
  await call('setLabView', true, true)
  for (const [label, shot] of shots) {
    await call('reset')
    if (shot.fleet) assert.ok(await call('setFleetMode', 'fleet'))
    if (shot.opacity !== undefined) assert.ok(await call('setArmorOpacity', shot.opacity))
    if (shot.plume) assert.ok(await call('setPlume', true))
    assert.ok(await call('setRenderStyle', shot.renderStyle))
    const name = label.replace(/-pbr_clean$/, '_pbr').replace(/-clay$/, '_clay')
    const measurements = []
    await page.evaluate(fov => {
      const { camera } = window.__CAD_APP__
      camera.fov = fov
      camera.updateProjectionMatrix()
    }, shot.fov)
    const image = await composePanels(page, shot, width, height, measurements)
    const file = `${name}.png`
    const dimensions = await sharp(image).removeAlpha().png().toFile(path(file))
    assert.deepEqual([dimensions.width, dimensions.height, dimensions.channels], [width, height, 3])
    const metrics = await sharp(image).stats()
    assert.ok(metrics.channels.some(channel => channel.stdev > 8), `Empty frame ${label}`)
    const view = await page.evaluate(() => {
      const { camera, studio, model } = window.__CAD_APP__
      return { position: camera.position.toArray(), target: studio.view.target.toArray(), fov: camera.fov,
        visible: model.parts.filter(part => part.object.visible).length }
    })
    if (shot.renderStyle === 'clay') assert.deepEqual(view, views.at(-1).view)
    if (name.startsWith('hero_') && views.length) assert.deepEqual(view, views[0].view)
    if (shot.fleet) assert.equal(view.visible, mechanical.parts)
    assert.equal(view.fov, shot.fov)
    const coverage = await foregroundCoverage(image, profile.visualPolicy.foregroundMaskMode)
    const equivalent = name.startsWith('macro_') ? { distanceMm: 300, scaleDenominator: shot.span / (.6 * Math.tan(shot.fov * Math.PI / 360)) } : undefined
    views.push({ file, renderStyle: shot.renderStyle, view, measurements, equivalent, coverage, sha256: hash(await readFile(path(file))) })
    if (shot.renderStyle === 'clay') console.log(`Captured ${name.replace('_clay', '')} × 2`)
  }
  await sheet(['hero_pbr', 'fleet_pbr', 'rear_thrusters_pbr', 'hero_clay', 'fleet_clay', 'exploded_pbr',
    'macro_turret_pbr', 'macro_trench_pbr', 'macro_thrusters_pbr'], 'contact-sheet.png')
  for (const style of ['clay', 'pbr']) {
    const files = views.filter(item => item.file.startsWith('orbit-') && item.file.endsWith(`_${style}.png`))
    assert.equal(files.length, 8)
    await sheet(files.map(item => item.file.slice(0, -4)), `turntable_${style}_sheet.png`, 4)
  }
  const gif = await film(page, call, path, mechanical.animation)
  gif.sha256 = hash(await readFile(path(gif.file)))
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  assert.deepEqual(consoleErrors, [])
  assert.deepEqual(pageErrors, [])
  assert.equal(hash(await readFile('dist/index.html')), sha256)
  const report = { id: 'HYPERION-BC09', phase: 2, profile: profile.id, traits: profile.defaultTraits, hardware: true, gpu, backend, offlineBytes, sha256, modelSourceHash: build.modelSourceHash,
    ...stats, drawCallWarning: stats.drawCalls > profile.visualPolicy.drawCallWarn, consoleErrors: consoleErrors.length, pageErrors: pageErrors.length,
    externalRequests: external.length, width, height, benchmark, images: views.length, views, fps: stats.renderFps, frames: gif.frames, fpsGif: gif.fps,
    gif, sourcePixelFormat: gif.sourcePixelFormat, firstLastRgbEqual: gif.firstLastRgbEqual, decodedFirstLastRgbEqual: gif.decodedFirstLastRgbEqual,
    fontMissingGlyphs: build.coverage.missingChars.length, pbrRebuildDeterministic: build.pbrRebuildDeterministic, modes: mechanical.modes,
    sheet: 'contact-sheet.png', orbitSheets: ['turntable_pbr_sheet.png', 'turntable_clay_sheet.png'], workbench: 'workbench.png', mechanical: 'mechanical-verification.json',
    overlaps: mechanical.overlaps, exemptPairs: mechanical.exemptPairs, floating: mechanical.floating, explodeHits: mechanical.explodeHits }
  await writeFile(path('verification.tmp'), JSON.stringify(report, null, 2) + '\n')
  await rename(path('verification.tmp'), path('verification.json'))
  console.log('PASS:', offlineBytes, sha256, report.images, 'images', gif)
} finally { await browser.close() }
