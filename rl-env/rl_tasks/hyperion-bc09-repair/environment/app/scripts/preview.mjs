import { chromium } from 'playwright'
import { backendArgs } from '../templates/browser.mjs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const browser = await chromium.launch({ channel: 'chromium', args: backendArgs('vulkan').args, headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('console', entry => console.log(entry.type(), entry.text().slice(0, 550)))
  page.on('pageerror', error => console.error(error))
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await page.waitForFunction(() => window.__CAD_APP__?.ready, null, { timeout: 18000 })
  console.log(await page.evaluate(() => {
    const { renderer, studio } = window.__CAD_APP__
    const context = renderer.getContext()
    return [renderer.info.render, studio.view, context.getParameter(context.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)]
  }))
  const capture = name => page.screenshot({ path: `.runtime/${name}.png` })
  await capture('desktop')
  for (const name of process.argv.slice(2)) {
    if (name === 'mobile') await page.setViewportSize({ width: 390, height: 844 })
    else if (name === 'small') await page.setViewportSize({ width: 1280, height: 720 })
    else if (name === 'clean') await page.evaluate(() => window.__CAD_APP__.setLabView(true, true))
    else if (name === 'fleet') await page.evaluate(() => window.__CAD_APP__.setFleetMode('fleet'))
    else if (name === 'plume') await page.evaluate(() => window.__CAD_APP__.setPlume(true))
    else if (name === 'ghost') await page.evaluate(() => window.__CAD_APP__.setArmorOpacity(.24))
    else if (name === 'reset') await page.evaluate(() => window.__CAD_APP__.reset())
    else if (name === 'formation') await page.evaluate(() => window.__CAD_APP__.setStandaloneExplode('escort_fleet', 0))
    else if (['zebra', 'clay', 'matcap', 'pbr_clean'].includes(name)) await page.evaluate(style => window.__CAD_APP__.setRenderStyle(style), name)
    else if (name === 'explode') await page.evaluate(() => window.__CAD_APP__.setExplode(1))
    else if (name.startsWith('cam:')) await page.evaluate(values => {
      const [azimuth, elevation, fov] = values.split(':').slice(1).map(Number)
      const { studio, camera } = window.__CAD_APP__
      Object.assign(studio.view, { azimuth, elevation })
      camera.fov = fov
      studio.fit(); studio.draw()
    }, name)
    else await page.evaluate(preset => window.__CAD_APP__.setCameraPreset(preset), name)
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    await capture(name)
  }
} finally { await browser.close() }
