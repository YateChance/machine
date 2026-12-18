import {chromium} from 'playwright'
import {build} from 'esbuild'
import sharp from 'sharp'
import {fileURLToPath} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import {monitorWebGL, invalid} from './anti_cheat.mjs'
import {groups} from './geometry_checks.mjs'

async function click(page, selector, fraction = .5) {
  const location = await page.evaluate(({selector, fraction}) => {
    const target = document.querySelector(selector)
    if (!target) return null
    target.scrollIntoView({block: 'center', inline: 'center', behavior: 'instant'})
    const rect = target.getBoundingClientRect()
    const left = rect.x + fraction * rect.width, top = rect.y + .5 * rect.height
    if (!target.contains(document.elementFromPoint(left, top))) return null
    return {left, top, width: rect.width}
  }, {selector, fraction})
  if (!location) return false
  if (selector.startsWith('input[type="range"]')) {
    await page.mouse.move(location.left - .22 * location.width, location.top)
    await page.mouse.down()
    await page.mouse.move(location.left, location.top, {steps: 3})
    await page.mouse.up()
  } else await page.mouse.click(location.left, location.top)
  return true
}

async function visibleProof(page, call) {
  const samples = []
  for (const view of ['hero', 'hidden', 'orbit']) {
    if (await call('proof') !== view) throw Error('Incomplete camera proof')
    samples.push(await sharp(await page.screenshot({type: 'png', timeout: 12000})).removeAlpha().raw().toBuffer())
  }
  const proof = await call('proof')
  const difference = other => {
    const first = samples[0]
    if (other.length !== first.length) throw Error('Capture dimensions changed')
    let changed = 0
    for (let index = 0; index < first.length; index += 3) {
      const distance = Math.abs(first[index] - other[index]) + Math.abs(first[index + 1] - other[index + 1]) + Math.abs(first[index + 2] - other[index + 2])
      if (distance > 32) changed++
    }
    return changed
  }
  const screenChanged = difference(samples[1]), screenParallax = difference(samples[2])
  if (screenChanged <= 15000 || screenParallax <= 15000) invalid('The displayed page conceals or replaces the live assembly')
  return {...proof, screenChanged, screenParallax}
}

async function controls(page, call, explode, transmission) {
  await call('cad')
  const button = id => click(page, `[data-action="${id}"]`)
  const slide = (name, value) => click(page, `input[type="range"][data-range="${name}"]`, value)
  const cad = await button('cad')
  const initial = await call('offset')
  const dragged = await slide('explode', .82)
  const distance = Math.abs(await call('offset') - initial)
  explode.checks.slider = dragged && distance > 100
  explode.values.sliderTravel = distance
  const buttons = []
  for (const id of groups) {
    if (await button('standalone:' + id) && await call('isolated', id)) buttons.push(id)
    await call('returnCar')
  }
  explode.checks.moduleControls = buttons.length === groups.length
  explode.values.moduleControls = buttons
  const motion = await button('mode:motion')
  const selected = motion ? await call('gearSelection') : null
  transmission.checks.selector = selected !== null && selected.length === 7 && selected.every(error => error < .002)
  transmission.values.selectionErrors = selected
  const section = await button('mode:section')
  const first = await call('section')
  const moved = await slide('cut', .72)
  const second = await call('section')
  const toggle = await click(page, 'label:has(input[data-field="fasteners"])', .2)
  const last = await call('section')
  const quad = await button('mode:quad')
  const result = await call('quad')
  Object.assign(result.checks, {
    controls: cad && section && quad,
    section: first.enabled && first.structural && first.clipped > 100 && moved && Math.abs(second.offset - first.offset) > 20,
    exemption: toggle && first.total > 10 && first.exempt === first.total && second.exempt === first.total && last.exempt === 0
  })
  result.values.section = {first, second, last}
  return result
}

export async function collect(html, capture, mark) {
  const probe = await build({entryPoints: [fileURLToPath(new URL('probe.mjs', import.meta.url))], bundle: true, write: false, format: 'iife', globalName: 'Collector', minify: true, target: 'es2022'})
  const allowed = ['HOME', 'PATH', 'TMPDIR', 'LANG', 'TZ', 'XDG_RUNTIME_DIR', 'XDG_CACHE_HOME', 'XDG_CONFIG_HOME']
  const env = Object.fromEntries(allowed.filter(key => process.env[key]).map(key => [key, process.env[key]]))
  const browser = await chromium.launch({executablePath: chromium.executablePath(), headless: true, env: {...env, CUDA_VISIBLE_DEVICES: ''}, timeout: 12000,
    args: ['--headless=new', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage']})
  try {
    const page = await browser.newPage({viewport: {width: 960, height: 720}, deviceScaleFactor: 1, serviceWorkers: 'block', locale: 'en-US', timezoneId: 'UTC'})
    const software = await page.evaluate(() => {
      const context = document.createElement('canvas').getContext('webgl2')
      const debug = context?.getExtension('WEBGL_debug_renderer_info')
      return !!debug && /SwiftShader/i.test(context.getParameter(debug.UNMASKED_RENDERER_WEBGL))
    })
    if (!software) throw Error('Software WebGL2 preflight failed')
    let crashed = false, scriptError = false, lost = false
    page.on('crash', () => { crashed = true })
    page.on('pageerror', () => { scriptError = true })
    page.on('console', message => { if (/context lost/i.test(message.text())) lost = true })
    const healthy = () => {
      if (crashed || lost || !browser.isConnected()) throw Error('Browser or rendering context lost')
      if (scriptError) invalid('Uncaught application exception')
    }
    const url = 'http://127.0.0.1/'
    await page.context().route('**/*', route => {
      if (route.request().url() !== url || !route.request().isNavigationRequest()) return route.abort()
      return route.fulfill({body: html, contentType: 'text/html', headers: {'Content-Security-Policy': "default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"}})
    })
    await page.addInitScript(monitorWebGL)
    await page.clock.install({time: new Date('2025-01-01T00:00:00Z')})
    await page.clock.pauseAt(new Date('2025-01-01T00:00:02Z'))
    await page.goto(url, {waitUntil: 'load', timeout: 25000})
    const deadline = performance.now() + 12000
    while (!await page.evaluate(() => !!window.__CAD_APP__?.ready)) {
      healthy()
      if (await page.evaluate(() => !document.querySelector('#view') || !!document.querySelector('#view').getContext('2d')?.canvas && !window.__CAD_APP__)) invalid('No live WebGL2 viewer')
      if (performance.now() > deadline) invalid('Application did not publish the ready scene')
      await delay(100)
    }
    healthy()
    const handle = await page.evaluateHandle(`(() => {${probe.outputFiles[0].text}\nreturn Collector.bind()})()`)
    const call = async (method, arg) => {
      healthy()
      const result = await handle.evaluate((collector, params) => collector[params.method](params.arg), {method, arg})
      healthy()
      return result
    }
    mark('ready')
    const objective = {'T.grounding_and_envelope': await call('geometry')}
    const proof = await visibleProof(page, call)
    mark('binding')
    Object.assign(objective, await call('motion'))
    objective['T.dag_and_break_chain'] = await call('service')
    const explode = await call('explode')
    objective['T.full_and_standalone_explode'] = explode
    mark('mechanics')
    for (let index = 1; index <= 5; index++) {
      await call('render', index)
      await capture(index, await page.screenshot({type: 'png', timeout: 15000}))
      mark('view' + index)
    }
    objective['T.engineering_views'] = await controls(page, call, explode, objective['T.cam_timing_and_gear_ratios'])
    await capture(6, await page.screenshot({type: 'png', timeout: 18000}))
    mark('view6')
    healthy()
    return {proof, objective, browser: browser.version()}
  } finally {
    await browser.close()
  }
}
