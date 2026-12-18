import { session } from '../templates/browser.mjs'
import { mkdirSync } from 'node:fs'
const target = 'captures/preview'
mkdirSync(target, { recursive: true })
const { page, browser, errors, external, call, gpu } = await session(+process.argv[2] || 1280, +process.argv[3] || 720)
try {
  console.log(gpu, await call('runDiagnostics'))
  const shot = async name => {
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    await page.screenshot({ path: `${target}/${name}.png` })
  }
  await shot('ui'); await call('setLabView', true, true); await shot('hero')
  await call('preview', { azimuth: -31, elevation: 12, height: 2170 }, { leftDoor: .1, rightDoor: .61 }); await shot('hero-b')
  await call('preview', { azimuth: -21, elevation: 14, height: 2090 }, { leftDoor: .96, rightDoor: .68 }); await shot('hero-c')
  await call('setStandaloneExplode', 'compressor_bay', 0)
  await call('preview', { azimuth: 168, elevation: 13, target: [0, 175, -188], height: 520 }); await shot('plant')
  await page.evaluate(() => { const app = window.__CAD_APP__; for(const key of ['comp.cap','comp.bezel']) app.model.registry.get(key).object.visible = false; app.studio.draw() }); await shot('cut')
  await call('setStandaloneExplode', 'compressor_bay', 1); await shot('exploded')
  await call('reset'); await call('setLabView', false); await shot('cad'); await call('setMode','quad'); await shot('quad')
  console.log(errors, external)
} finally { await browser.close() }
