import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

export function backendArgs(backend = 'auto') {
  if (backend === 'auto') backend = process.platform === 'darwin' ? 'metal' : 'vulkan'
  if (!['vulkan', 'metal', 'swiftshader'].includes(backend)) throw Error(`Unknown backend: ${backend}`)
  const args = ['--use-gl=angle', `--use-angle=${backend}`, '--disable-dev-shm-usage', '--disable-background-networking']
  if (backend === 'swiftshader') args.push('--enable-unsafe-swiftshader')
  else args.push('--ignore-gpu-blocklist', '--disable-software-rasterizer')
  if (backend === 'vulkan') args.push('--enable-features=Vulkan', '--disable-gpu-compositing')
  return { backend, args }
}

export async function session(width = 1280, height = 720, { backend = 'auto', entry = 'dist/index.html' } = {}) {
  const config = backendArgs(backend)
  const env = { ...process.env }
  if (config.backend === 'swiftshader') {
    delete env.VK_DRIVER_FILES
    delete env.VK_ICD_FILENAMES
  }
  const browser = await chromium.launch({ channel: 'chromium', headless: true, args: config.args, env })
  try {
    const page = await browser.newPage({ viewport: { width, height }, locale: 'zh-CN', deviceScaleFactor: 1, serviceWorkers: 'block' })
    const errors = [], external = [], url = pathToFileURL(resolve(entry)).href
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
    page.on('request', request => {
      if (request.url() !== url && !/^(data|blob):/.test(request.url())) external.push(request.url())
    })
    await page.route(/^https?:/, route => route.abort())
    await page.goto(url, { waitUntil: 'load' })
    await page.waitForFunction(() => window.__CAD_APP__?.ready, null, { timeout: 45000 })
    await page.evaluate(() => document.fonts.ready)
    const gpu = await page.evaluate(() => {
      const renderer = window.__CAD_APP__.renderer
      const context = renderer.getContext?.() ?? renderer.domElement.getContext('webgl2')
      const debug = context?.getExtension('WEBGL_debug_renderer_info')
      if (!debug) throw Error('Need a verifiable WebGL2 backend; use the WebGL2 fallback for capture')
      return context.getParameter(debug.UNMASKED_RENDERER_WEBGL)
    })
    assert.match(gpu, new RegExp(config.backend, 'i'))
    if (config.backend !== 'swiftshader') assert.doesNotMatch(gpu, /swiftshader|llvmpipe|software rasterizer|softpipe|lavapipe/i)
    const call = (name, ...args) => page.evaluate(([method, params]) => window.__CAD_APP__[method](...params), [name, args])
    return { page, browser, errors, external, gpu, call, backend: config.backend }
  } catch (error) { await browser.close(); throw error }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { parseArgs } = await import('node:util')
  const { values } = parseArgs({ options: { backend: { type: 'string' }, entry: { type: 'string' } } })
  const opened = await session(1280, 720, values)
  try {
    assert.deepEqual(opened.errors, [])
    assert.deepEqual(opened.external, [])
    console.log(opened.gpu)
  } finally { await opened.browser.close() }
}
