import assert from 'node:assert/strict'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { session } from './browser.mjs'
import { compose } from './compose.mjs'

const directory = resolve('captures/phase1')
await mkdir(directory, { recursive: true })
const shots = [
  { name: 'p1_01_rolling_chassis_hero', azimuth: 58, elevation: 36, chassis: true },
  { name: 'p1_02_v12_standalone_exploded', system: 'powertrain_v12', azimuth: 56, elevation: 19, explode: 1 },
  { name: 'p1_03_v12_macro_valvetrain_accessories', system: 'powertrain_v12', azimuth: 52, elevation: 1, center: [0, 458, -760], span: 740 },
  { name: 'p1_04_dct_standalone_exploded', system: 'transaxle_drivetrain', azimuth: 53, elevation: 26, explode: 1 },
  { name: 'p1_05_front_suspension_standalone_exploded', system: 'front_suspension', azimuth: 48, elevation: 27, explode: 1 },
  { name: 'p1_06_wheel_brake_macro_exploded', system: 'wheels_brakes', corner: 'FL', azimuth: -148, elevation: 21, explode: 1 },
  { name: 'p1_07_cooling_fuel_hydraulics_exploded', systems: ['cooling_thermal', 'fuel_system', 'hydraulics_electronics'], azimuth: 132, elevation: 43, explode: .81 },
  { name: 'p1_08_full_car_exploded_100', azimuth: 58, elevation: 22, explode: 1 }
]


const { page, browser, gpu, errors, external, call } = await session(1280, 720)
try {
  assert.match(gpu, /RTX 4080 SUPER/i)
  assert.doesNotMatch(gpu, /swiftshader|llvmpipe|software/i)
  const summary = await call('getBOMSummary')
  assert.ok(summary.total >= 720 && summary.partNumbers >= 240)
  assert.equal(summary.subassemblies.length, 11)
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await page.locator('#systems .system img').evaluateAll(images => images.filter(image => image.naturalWidth > 0).length), 11)
  for (const system of summary.subassemblies) {
    assert.ok(await call('setStandaloneExplode', system.id, 1))
    const count = await page.evaluate(() => window.__CAD_APP__.model.parts.filter(item => item.object.visible).length)
    assert.equal(count, system.count)
  }
  const frames = []
  await call('reset')
  await call('setLabView', true, true)
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  for (const shot of shots) {
    await call('reset')
    const stats = await page.evaluate(compose, shot)
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    const visible = await page.evaluate(() => window.__CAD_APP__.model.parts.filter(item => item.object.visible).length)
    assert.equal(visible, stats.visible, `Unexpected redraw before ${shot.name}`)
    const file = resolve(directory, `${shot.name}.png`)
    await page.screenshot({ path: file, animations: 'disabled' })
    const image = sharp(file), meta = await image.metadata()
    assert.deepEqual([meta.width, meta.height], [1280, 720])
    assert.ok((await image.stats()).channels[0].stdev > 8)
    assert.ok(stats.visible > 0 && stats.triangles > 10000)
    frames.push({ ...shot, ...stats })
    console.log(shot.name, stats.visible)
  }
  assert.equal(frames.at(-1).visible, summary.total)
  assert.deepEqual(errors, []); assert.deepEqual(external, [])
  const report = { gpu, summary, offlineBytes: (await stat('dist/index.html')).size, frames, errors, external }
  await writeFile(resolve(directory, 'verification.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(gpu)
} finally {
  await browser.close()
}
