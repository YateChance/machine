import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

export async function session() {
  const browser = await chromium.launch({ channel: 'chromium', headless: true, args: [
    '--no-sandbox', '--use-gl=angle', '--use-angle=vulkan', '--disable-gpu-compositing',
    '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--disable-background-networking', '--disable-software-rasterizer'
  ] })
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: 'zh-CN' })
  const errors = [], requests = []
  page.on('pageerror', error => { errors.push(error.stack); console.error(error) })
  page.on('console', log => {
    if (log.type() === 'error') { errors.push(log.text()); console.error(log.text()) }
    if (log.type() === 'warning') console.warn(log.text().slice(0, 200))
  })
  const url = pathToFileURL(resolve('dist/index.html')).href
  page.on('request', request => { if (request.url() !== url && !request.url().startsWith('data:')) requests.push(request.url()) })
  try {
    await page.goto(url)
    await page.waitForFunction(() => !!window.__CAD_APP__, undefined, { timeout: 18000 })
    const gpu = await page.evaluate(async () => {
      await document.fonts.ready
      const gl = document.querySelector('#cad-canvas').getContext('webgl2')
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    })
    assert.match(gpu, /NVIDIA.*Vulkan/i)
    assert.doesNotMatch(gpu, /swiftshader|llvmpipe|software/i)
    const call = (method, ...args) => page.evaluate(([method, args]) => window.__CAD_APP__[method](...args), [method, args])
    return { browser, page, errors, requests, gpu, call }
  } catch (error) {
    await browser.close()
    throw error
  }
}
