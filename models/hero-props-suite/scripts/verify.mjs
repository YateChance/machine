import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync, renameSync, copyFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { session } from '../templates/browser.mjs'
import { compose } from '../templates/compose.mjs'
import { systems, limits } from '../src/kin.js'
import { sampleFrames } from './performance.mjs'
import { recordFilm } from './film.mjs'
import { geometryHash } from './evidence.mjs'

const directory = 'captures/final'
const path = file => `${directory}/${file}`
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const entry = 'dist/index.html', html = readFileSync(entry)
const spatial = JSON.parse(readFileSync(path('spatial.json')))
const build = JSON.parse(readFileSync('dist/build.json'))
const materials = JSON.parse(readFileSync('materials/manifest.json'))
assert.equal(geometryHash(), spatial.geometryHash, 'Geometry changed: run npm test')
assert.equal(build.geometryHash, spatial.geometryHash, 'Geometry changed: run npm run build')
assert.equal(build.sha256,digest(html))
assert.equal(build.offlineBytes,html.byteLength)
assert.equal(build.coverage.missingChars.length,0)
assert.equal(build.materialHash,digest(readFileSync('materials/manifest.json')))
assert(materials.rebuildDeterministic)
for (const [name,record] of Object.entries(materials.records)) {
  for (const [source,hash] of Object.entries(record.files)) assert.equal(digest(readFileSync(`materials/${name}/${source}`)),hash)
}
assert(html.byteLength < 10000000)
mkdirSync(path('inspection'), { recursive: true })
const { page, browser, errors, external, gpu, backend, call } = await session(1440, 900, { entry })
const consoleErrors = [], pageErrors = []
page.on('pageerror', error => pageErrors.push(error.message))
page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()) })
const frame = async () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
async function resize(width, height) {
  await page.setViewportSize({ width, height })
  await frame()
}
const images = [], pairs = {}, styles = ['pbr', 'clay']
async function shot(name) {
  await frame()
  const buffer = await page.screenshot({ path: path(name), animations: 'disabled' })
  const { width, height } = await sharp(buffer).metadata()
  const stats = await sharp(await sharp(buffer).resize(160).png().toBuffer()).stats()
  assert(stats.channels[0].stdev > 5, `Blank image ${name}`)
  images.push({ path: path(name), width, height, sha256: digest(buffer) })
  return buffer
}
async function dual(prefix) {
  const state = await call('getState')
  pairs[prefix] = {}
  for (const style of styles) {
    assert(await call('setRenderStyle', style === 'pbr' ? 'pbr_clean' : style))
    const name = `${prefix}_${style}.png`
    const actual = await call('getState')
    assert.deepEqual(actual.camera, state.camera)
    assert.equal(actual.activePropId, state.activePropId)
    assert.deepEqual(actual.input, state.input)
    await shot(name)
    pairs[prefix][style] = path(name)
  }
  await call('setRenderStyle', 'pbr_clean')
  assert((await call('runDiagnostics')).styleRestored)
}
async function sheet(paths, columns, width, height, file) {
  const layers = []
  for (const [index, file] of paths.entries()) layers.push({ input: await sharp(file).resize(width, height, { fit: 'cover' }).png().toBuffer(), left: index % columns * width, top: Math.floor(index / columns) * height })
  await sharp({ create: { width: width * columns, height: height * Math.ceil(paths.length / columns), channels: 3, background: '#19191b' } }).composite(layers).png().toFile(path(file))
  return path(file)
}
const state = () => call('getState')
const hardware = !/swiftshader|llvmpipe|software rasterizer|softpipe|lavapipe/i.test(gpu)
try {
  assert(hardware)
  console.log(gpu)
  const diagnostics = await call('runDiagnostics')
  assert.equal(spatial.uv.meshCount, diagnostics.instances, 'Run npm test on the current geometry before capture')
  assert(diagnostics.ok && diagnostics.families.length === Object.keys(materials.records).length)
  assert(diagnostics.partCount >= 550 && diagnostics.partCount <= 740)
  assert(diagnostics.drawCalls <= 1500)
  const bom = await call('getBOM')
  assert.equal(new Set(bom.map(item => item.instanceId)).size, diagnostics.partCount)
  writeFileSync(path('bom.json'), JSON.stringify(bom, null, 2))
  const initial = await state()
  assert.equal(initial.activePropId, 'lineup')
  assert.equal(initial.theme, 'dark_lab')
  assert.equal(await call('setActiveProp', 'unknown-prop'), false)
  assert.deepEqual(await state(), initial)
  assert.equal(await call('setKinematics', { doorAngle: 122 }), false)
  assert.equal(await call('setExplode', -1), false)
  await shot('workbench.png')
  const ui = await page.evaluate(() => {
    const app = window.__CAD_DEBUG__, { model } = app
    const matrix = part => part.frame.matrixWorld.elements.slice()
    const rest = model.parts.map(matrix)
    const check = (condition, message) => { if (!condition) throw Error(message) }
    const stable = (part, index) => matrix(part).every((value, dim) => Math.abs(value - rest[index][dim]) < 1e-7)
    const cases = []
    for (const [id,count] of [['industrial',6],['fantasy',4],['lineup',10]]) {
      document.querySelector(`[data-id="${id}"]`).click()
      const visible = [...model.props.values()].filter(prop => prop.root.visible)
      check(visible.length === count && visible.every(prop => id === 'lineup' || prop.group === id),id)
    }
    for (const button of document.querySelectorAll('.card[data-id]')) {
      const id = button.dataset.id
      if (id === 'lineup') continue
      check(button.querySelector('img').naturalWidth > 0, `${id}: no thumbnail`)
      button.click()
      check(button.getAttribute('aria-pressed') === 'true', id)
      check(app.getState().activePropId === id, id)
      const prop = model.props.get(id)
      check(prop.root.position.length() < 1e-7, `${id}: not centered`)
      check(model.parts.filter(part => part.object.visible).every(part => part.propId === id), 'visibility')
      const slider = document.querySelector('#explode')
      slider.value = '69'
      slider.dispatchEvent(new Event('input'))
      check(app.getState().explode === .69, 'explode slider')
      check(model.parts.every((part, index) => part.propId === id || stable(part, index)), 'cross-prop motion')
      check(prop.parts.some(part => part.object.position.length() > 20), 'missing travel')
      if (prop.control) {
        const control = document.querySelector('#actuator')
        control.value = control.max
        control.dispatchEvent(new Event('input'))
        check(!app.getState().explode && app.getState().input[prop.control] === Number(control.max), prop.control)
      }
      cases.push(id)
    }
    document.querySelector('[data-id="lineup"]').click()
    check(cases.length === 10, '10 selectors')
    check(model.parts.every(stable), 'matrix restoration')
    const batchSizes = []
    model.root.traverse(mesh => { if (mesh.isInstancedMesh) batchSizes.push(mesh.count) })
    check(batchSizes.includes(30) && batchSizes.includes(24), 'instancing')
    const body = model.registry.get('oil_drum.rolled-shell').frame.children[0], original = body.material
    let leakDetected
    try {
      body.material = model.palette.glass
      leakDetected = !app.runDiagnostics().ok
    } finally { body.material = original }
    check(leakDetected && app.runDiagnostics().ok, 'style leak')
    return { cards: cases, batchCount: batchSizes.length, styleLeakDetected: leakDetected, matrixRestore: true }
  })
  for (const name of ['clay', 'matcap', 'zebra', 'pbr_clean']) {
    await page.locator(`[data-style="${name}"]`).click()
    assert.equal((await state()).renderStyle, name)
    if (name === 'matcap' || name === 'zebra') await shot(`inspection/${name}.png`)
  }
  await page.locator('#theme').click()
  assert.equal((await state()).theme, 'light_study')
  await shot('inspection/light-study.png')
  await page.locator('#theme').click()
  await resize(390, 844)
  await page.locator('[data-id="tavern_table_set"]').click()
  assert.equal((await state()).activePropId, 'tavern_table_set')
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth && document.querySelector('#tools').getBoundingClientRect().right <= innerWidth))
  await shot('inspection/mobile.png')
  await resize(1920, 1080)
  await call('setLabView', true, true)
  await call('setActiveProp', 'lineup')
  await dual('lineup')
  for (const mode of ['zebra','matcap']) {
    await call('setRenderStyle',mode)
    await shot(`lineup_${mode}.png`)
  }
  await call('setRenderStyle','pbr_clean')
  for (const id of ['industrial','fantasy']) {
    await call('setActiveProp',id)
    await dual(`group_${id}`)
  }
  await call('setActiveProp','lineup')
  await call('setExplode', 1)
  await shot('inspection/lineup-exploded.png')
  await call('setExplode', 0)
  await resize(1280,720)
  const performanceSamples = await page.evaluate(sampleFrames,72)
  const {renderFps} = performanceSamples
  console.log(`Lineup 1280×720 · ${renderFps.toFixed(1)} fps · ${diagnostics.drawCalls} calls`)
  assert(renderFps >= 30)
  await resize(1024,576)
  const film = await recordFilm(page,call,path,sheet,spatial.film)
  console.log(film)
  const macros = {}, rotations = {}, shots = []
  const alias = { pipe_manifold: 'pipe_flange', vending_machine: 'vending_neon', ammo_crate: 'ammo_latch', streetlamp: 'lamp_filament', oil_drum: 'drum_plug', junction_box: 'box_cam', oak_barrel:'barrel_spigot', treasure_chest:'chest_lock', camp_tent:'tent_lantern', tavern_table_set:'tavern_candles' }
  for (const prop of systems) {
    await resize(1600, 1200)
    assert(await call('setActiveProp', prop.id))
    await dual(`prop_${prop.id}`)
    if (prop.control) {
      await call('setKinematics', { [prop.control]: limits[prop.control] })
      if (prop.id === 'treasure_chest') await page.evaluate(() => {
        const {studio} = window.__CAD_APP__
        studio.view.elevation = 39
        studio.fit(studio.active,false)
        studio.draw()
      })
      await shot(`inspection/${prop.id}_open.png`)
    }
    const exploded = await page.evaluate(compose, { system: prop.id, azimuth: prop.view[0], elevation: prop.view[1] + 7, explode: 1, unitToMm: 1, ground: true })
    assert.equal(exploded.visible, diagnostics.perProp[prop.id])
    await shot(`inspection/${prop.id}_exploded.png`)
    if (['pipe_manifold','treasure_chest'].includes(prop.id)) copyFileSync(path(`inspection/${prop.id}_exploded.png`),path(`exploded_${prop.id === 'pipe_manifold' ? 'pipe' : 'chest'}_pbr.png`))
    await resize(1440, 1000)
    assert(await call('closeup', 225))
    const macro = (await state()).camera
    assert(Math.abs(macro.distanceMm - 225) < .001)
    macros[prop.id] = macro
    await dual(`macro_${alias[prop.id]}`)
    const turntable = `inspection/${prop.id}`
    shots.push([`${prop.id}_turntable`, { activePropId: prop.id, turntable8: true }], [`${prop.id}_macro`, { activePropId: prop.id, distanceMm: macro.distanceMm, center: macro.target }])
    await resize(640, 640)
    await call('setActiveProp', prop.id)
    rotations[prop.id] = {}
    for (const style of styles) {
      await call('setRenderStyle', style === 'pbr' ? 'pbr_clean' : style)
      const frames = []
      for (let index = 0; index < 8; index++) {
        await page.evaluate(azimuth => {
          const { studio } = window.__CAD_APP__
          studio.view.azimuth = azimuth
          studio.fit(studio.active, false)
          studio.draw()
        }, index * 45)
        frames.push(await page.screenshot({ animations: 'disabled' }))
      }
      rotations[prop.id][style] = await sheet(frames, 4, 640, 640, `${turntable}_8_${style}.png`)
    }
    await call('setRenderStyle', 'pbr_clean')
    console.log(`${prop.id} · ${diagnostics.perProp[prop.id]} parts · paired hero, macro, turntable + exploded`)
  }
  await resize(920,920)
  for (const [id,name,center,azimuth,elevation,fov] of [
    ['pipe_manifold','gauge',[281,590,31],16,6,44],
    ['pipe_manifold','hose',[163,222,4],-12,12,69],
    ['oak_barrel','lap',[-224,433,265],-56,13,46],
    ['vending_machine','cans',[-175,1384,263],-13,8,48],
    ['camp_tent','lash',[0,1203,718],26,17,54]
  ]) {
    await call('setActiveProp',id)
    await call('setCamera',{center,azimuth,elevation,distanceMm:205,fov})
    macros[name] = (await state()).camera
    await dual(`macro_${name}`)
  }
  await call('setActiveProp', 'lineup')
  const sheets = { chest:path('turntable_chest_sheet.png'), pipe:path('exploded_pipe_pbr.png'), chestExploded:path('exploded_chest_pbr.png') }
  copyFileSync(rotations.treasure_chest.pbr,sheets.chest)
  for (const style of styles) {
    sheets[style] = await sheet(systems.map(prop => pairs[`prop_${prop.id}`][style]),5,800,600,`sheet_all10_${style}.png`)
    const macros = []
    for (const [main,...details] of [['ammo_latch'],['pipe_flange','gauge','hose'],['chest_lock'],['barrel_spigot','lap'],['tent_lantern','lash'],['vending_neon','cans']]) {
      const crop = (name,width,height) => sharp(pairs[`macro_${name}`][style]).resize(width,height,{fit:'cover'}).png().toBuffer()
      const layers = [{input:await crop(main,details.length ? 730 : 1060,704),left:0,top:0}]
      for (const [index,name] of details.entries()) {
        const height = details.length === 2 ? 350 : 704
        layers.push({input:await crop(name,326,height),left:734,top:index * 354})
      }
      macros.push(await sharp({create:{width:1060,height:704,channels:3,background:'#141414'}}).composite(layers).png().toBuffer())
    }
    sheets[`macro_${style}`] = await sheet(macros,3,1060,704,`sheet_macros_${style}.png`)
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  assert.deepEqual(consoleErrors, [])
  assert.deepEqual(pageErrors, [])
  assert.equal(digest(readFileSync(entry)), digest(html))
  assert.equal(spatial.partCount, diagnostics.partCount)
  assert.equal(spatial.uv.meshCount, diagnostics.instances)
  assert.equal(spatial.maxFlatPanelDistortionDeg, diagnostics.maxFlatPanelDistortionDeg)
  for (const [id, summary] of Object.entries(spatial.scope)) {
    assert.equal(summary.count, id === 'lineup' ? diagnostics.partCount : diagnostics.perProp[id])
    for (const key of ['overlaps','exemptPairs','floating','explodeHits']) assert.equal(summary[key], 0)
  }
  const report = { profile: 'hero-prop-kit', version: '4.5', phase: 2, unitToMm: 1, hardware, gpu, backend, offlineBytes: html.byteLength, sha256: digest(html), ...diagnostics, propCounts:diagnostics.perProp, renderFps, performanceSamples, physicalTriangles: spatial.uv.triangleCount, ui, externalRequests: external.length, consoleErrors, pageErrors, images, pairs, sheets, rotations, macros, spatial: path('spatial.json'), adjacentGapMm: spatial.adjacentGapMm, minimumBoxGapMm:spatial.minimumBoxGapMm, coverage: { fullTurns: 10, angles: [0,45,90,135,180,225,270,315], styles }, entry, ...film, fontMissingGlyphs:build.coverage.missingChars.length, pbrRebuildDeterministic:materials.rebuildDeterministic, geometryHash:build.geometryHash, materialHash:build.materialHash }
  report.artifactHashes = Object.fromEntries([path('bom.json'), path('spatial.json'), path('film.json'), film.gifPath, path('beats.png'), path('transitions-200ms.png'), ...Object.values(sheets), ...Object.values(rotations).flatMap(item => Object.values(item))].map(file => [file, digest(readFileSync(file))]))
  writeFileSync(path('shots.json'), JSON.stringify(shots, null, 2))
  writeFileSync(path('verification.tmp'), JSON.stringify(report, null, 2))
  renameSync(path('verification.tmp'), path('verification.json'))
  console.log({ hardware, offlineBytes: report.offlineBytes, sha256: report.sha256, drawCalls: report.drawCalls, triangles: report.triangles, report: path('verification.json') })
} finally { await browser.close() }
