import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import sharp from 'sharp'
import { session } from './browser.mjs'
import { composePanels } from './compose.mjs'
import { loadProfile } from './audit-adapter.mjs'
import { verifyGifLoop } from './check-fonts-and-gif.mjs'

export async function foregroundCoverage(image, mode, idMask) {
  const { data, info } = await sharp(image).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  if (mode === 'id_mask_or_none') {
    if (!idMask) return null
    const mask = await sharp(idMask).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
    assert.deepEqual([mask.info.width, mask.info.height], [width, height])
    let count = 0
    for (let pixel = 0; pixel < mask.data.length; pixel += 3) if (mask.data[pixel] || mask.data[pixel + 1] || mask.data[pixel + 2]) count++
    return count / (width * height)
  }
  assert.equal(mode, 'border_median')
  const border = [[], [], []]
  for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
    if (row && col && row !== height - 1 && col !== width - 1) continue
    for (let channel = 0; channel < 3; channel++) border[channel].push(data[(row * width + col) * 3 + channel])
  }
  const background = border.map(values => values.sort((left, right) => left - right)[values.length >> 1])
  if (border.some(values => values[Math.floor(values.length * .9)] - values[Math.floor(values.length * .1)] > 32)) return null
  let count = 0
  for (let pixel = 0; pixel < data.length; pixel += 3) {
    const diff = Math.abs(data[pixel] - background[0]) + Math.abs(data[pixel + 1] - background[1]) + Math.abs(data[pixel + 2] - background[2])
    if (diff > 36) count++
  }
  return count / (width * height)
}

export async function visibilityDiffCoverage(fgImage, bgImage) {
  const fg = await sharp(fgImage).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  const bg = await sharp(bgImage).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  assert.deepEqual([fg.info.width, fg.info.height], [bg.info.width, bg.info.height])
  let count = 0
  for (let pixel = 0; pixel < fg.data.length; pixel += 3) {
    const diff = Math.abs(fg.data[pixel] - bg.data[pixel]) + Math.abs(fg.data[pixel + 1] - bg.data[pixel + 1]) + Math.abs(fg.data[pixel + 2] - bg.data[pixel + 2])
    if (diff > 24) count++
  }
  return count / (fg.info.width * fg.info.height)
}

async function sheet(items, output, columns, width) {
  const height = Math.round(width * 9 / 16), layers = []
  for (const [index, [source, label]] of items.entries()) {
    const left = index % columns * (width + 8) + 4, top = Math.floor(index / columns) * (height + 32) + 4
    layers.push({ input: await sharp(source).resize(width, height).png().toBuffer(), left, top })
    const text = label.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    const svg = `<svg width="${width}" height="24"><text x="4" y="16" fill="#dce1e6" font-size="12">${text}</text></svg>`
    layers.push({ input: Buffer.from(svg), left, top: top + height })
  }
  await sharp({ create: { width: (width + 8) * columns, height: (height + 32) * Math.ceil(items.length / columns), channels: 3, background: '#12151c' } }).composite(layers).png().toFile(output)
}

function defaultShots(groups) {
  const panels = groups.slice(0, 2).map((system, index) => ({ system, rect: [index * 642, 0, 638, 720], azimuth: index ? 125 : 42, elevation: 20 }))
  return [
    ['hero', { azimuth: 50, elevation: 17 }], ['reverse', { azimuth: -130, elevation: 28 }],
    ...[.35, .65, 1].map(explode => [`explode-${explode * 100}`, { explode }]),
    ...groups.map((system, index) => [`standalone-${index + 1}`, { system, explode: 1 }]),
    ...(panels.length === 2 ? [['detail-comparison', { panels }]] : []),
    ['workbench', { commands: [['setLabView', false]] }],
    ['section', { commands: [['setSection', { enabled: true, axis: 'X', offset_mm: 0, excludeFasteners: true }]] }],
    ['quad', { commands: [['setMode', 'quad']] }]
  ]
}

export function planShots({ groups = [], profile = 'generic-fallback', shots, turntable8, dualStateClay, stillsOnly } = {}) {
  const { visualPolicy: policy, unitToMm } = loadProfile(profile)
  const required = policy.requireClayDualState === true
  const dual = required || dualStateClay
  const [min, max] = policy.closeupDistanceMm ?? [100, 300]
  const input = Array.isArray(shots) ? shots : shots?.shots
  const source = [...(input ?? (required || turntable8 || shots?.turntable8 || stillsOnly ? [] : defaultShots(groups)))]
  const turn = shots?.turntable8 ?? turntable8
  if ((required || turn) && !source.some(([, shot]) => shot.turntable8)) {
    source.push(['turntable', { turntable8: true, ...(typeof turn === 'object' ? turn : {}) }])
  }
  if ((required || turn) && !source.some(([, shot]) => shot.distanceMm != null && !shot.commands && !shot.panels)) {
    source.push(['closeup', { azimuth: 45, elevation: 15, distanceMm: min, ...shots?.closeup }])
  }
  if (!source.length) source.push(['hero', { azimuth: 50, elevation: 17 }])
  const result = [], names = new Set()
  for (const [name, shot] of source) {
    if (shot.renderStyle != null) assert.ok(['clay', 'zebra', 'matcap', 'pbr_clean'].includes(shot.renderStyle), 'Unknown renderStyle')
    if (shot.turntable8) assert.ok(!shot.commands && !shot.panels && shot.distanceMm == null, 'Expected a full turntable view')
    for (const panel of shot.panels ?? [shot]) {
      const distance = panel.distanceMm ?? shot.distanceMm
      if (distance != null) assert.ok(!shot.commands && Number.isFinite(distance) && distance >= min && distance <= max, 'Invalid closeup distanceMm')
    }
    const styles = dual ? [...new Set(['pbr_clean', 'clay', shot.renderStyle].filter(Boolean))] : [shot.renderStyle]
    for (let index = 0; index < (shot.turntable8 ? 8 : 1); index++) {
      const view = shot.turntable8 ? { ...shot, azimuth: (shot.azimuth ?? 0) + index * 45 } : shot
      for (const renderStyle of styles) {
        const label = `${name}${shot.turntable8 ? `-${index * 45}` : ''}${dual ? `-${renderStyle}` : ''}`
        assert.ok(!names.has(label), `Duplicate shot: ${label}`)
        names.add(label)
        result.push([label, { ...view, renderStyle, unitToMm }])
      }
    }
  }
  return result
}

async function film(page, call, scratch, output, beats) {
  await call('reset')
  await call('setLabView', true, true)
  const width = 1024, height = 576, frames = []
  await page.setViewportSize({ width, height })
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
  for (let index = 0; index < 120; index++) {
    await call('seek', index / 119)
    const path = join(scratch, `${String(index).padStart(3, '0')}.png`)
    const image = await page.screenshot({ animations: 'disabled' })
    const info = await sharp(image).removeAlpha().toColourspace('srgb').png({ palette: false, compressionLevel: 2 }).toFile(path)
    assert.deepEqual([info.channels, info.width, info.height], [3, width, height])
    frames.push([path, `t = ${(index / 20).toFixed(2)} s`])
  }
  const pixels = index => sharp(frames[index][0]).raw().toBuffer()
  const first = await pixels(0)
  assert.ok(first.equals(await pixels(119)), 'Source RGB loop seam differs')
  assert.ok(!(await Promise.all([20, 50, 80, 100].map(pixels))).every(sample => first.equals(sample)), 'Static film')
  await sheet(frames.filter((_, index) => index % 4 === 0), join(output, 'transitions-200ms.png'), 5, 310)
  await sheet(beats.map(beat => frames[Math.min(119, Math.round((beat + .3) * 20))]), join(output, 'beats.png'), 3, 420)
  const gifPath = join(output, 'demo.gif')
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '20', '-i', join(scratch, '%03d.png'), '-filter_complex',
    '[0:v]format=rgb24,split[left][right];[left]palettegen=stats_mode=full[palette];[right][palette]paletteuse=dither=bayer:bayer_scale=4',
    '-frames:v', '120', '-loop', '0', gifPath])
  return { sourcePixelFormat: 'rgb24', firstLastRgbEqual: true, ...await verifyGifLoop({ gifPath, width, height }) }
}

export async function verifyGpu({ entry = 'dist/index.html', backend = 'auto', profile = process.env.CAD_PROFILE ?? 'generic-fallback', output = 'captures/final', shots, turntable8, dualStateClay, stillsOnly = false, beats = [0, 1, 2, 3, 4, 5] } = {}) {
  const policy = loadProfile(profile).visualPolicy, width = 1280, height = 720
  const bundle = await readFile(entry), sha256 = createHash('sha256').update(bundle).digest('hex')
  assert.ok(bundle.length > 0 && bundle.length < Number(process.env.CAD_MAX_BYTES ?? 10000000), 'Offline byte budget')
  await mkdir(output, { recursive: true })
  const { page, browser, gpu, call, errors, external, backend: actual } = await session(width, height, { backend, entry })
  let scratch
  try {
    scratch = await mkdtemp(join(resolve(output), '.frames-'))
    const stats = await page.evaluate(async stillsOnly => {
      const app = window.__CAD_APP__, groups = [...new Set(app.model.parts.map(part => part.subassemblyId))]
      const families = new Set(), families6ch = new Set()
      let clearcoatMax = 0
      for (const part of app.model.parts) part.object.traverse(mesh => {
        if (!mesh.isMesh || mesh.userData.isHelper || mesh.userData.isGhost) return
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          clearcoatMax = Math.max(clearcoatMax, material.clearcoat ?? 0)
          if (material.map && material.normalMap && material.roughnessMap && material.metalnessMap && material.aoMap) {
            families.add(material.map.source.uuid)
            if (material.bumpMap || material.displacementMap) families6ch.add(material.map.source.uuid)
          }
        }
      })
      const diagnostics = await app.runDiagnostics?.()
      if (diagnostics?.ok === false) throw Error('Application diagnostics failed')
      const start = performance.now()
      let drawCalls = 0, triangles = 0
      for (let index = 0; index < 24; index++) {
        await new Promise(done => requestAnimationFrame(done))
        if (stillsOnly) app.studio.draw()
        else app.seek(index / 119)
        const render = app.renderer.info.render
        drawCalls = Math.max(drawCalls, render.calls)
        triangles = Math.max(triangles, render.triangles)
      }
      return { groups, drawCalls, triangles, parts: app.model.parts.length, pbrFamilies: families.size, pbr6ChFamilies: families6ch.size, clearcoatMax, renderFps: 24000 / (performance.now() - start) }
    }, stillsOnly)
    assert.ok(stats.drawCalls > 0 && stats.triangles > 0 && stats.parts > 0)
    assert.ok(stats.pbrFamilies >= policy.pbrFamiliesMin, `Incomplete PBR bindings: ${stats.pbrFamilies}/${policy.pbrFamiliesMin}`)
    if (policy.requireClearcoat) assert.ok(stats.clearcoatMax >= policy.clearcoatMin, 'Missing clearcoat')
    const contacts = [], coverage = {}, views = []
    const matrix = planShots({ groups: stats.groups, profile, shots, turntable8, dualStateClay, stillsOnly })
    for (const [name, shot] of matrix) {
      assert.match(name, /^[\p{L}\p{N}_.-]+$/u)
      await call('reset')
      await call('setLabView', true, true)
      if (shot.activePropId != null) assert.notEqual(await call('setActiveProp', shot.activePropId), false, 'Unknown prop')
      const measurements = []
      if (shot.commands) for (const [method, ...args] of shot.commands) assert.notEqual(await call(method, ...args), false, method)
      if (shot.renderStyle) assert.notEqual(await call('setRenderStyle', shot.renderStyle), false, `Unsupported style: ${shot.renderStyle}`)
      let image
      if (shot.commands) {
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
        image = await page.screenshot({ animations: 'disabled' })
      } else image = await composePanels(page, shot, width, height, measurements)
      views.push({ name, renderStyle: shot.renderStyle, azimuth: shot.azimuth, activePropId: shot.activePropId, measurements })
      const file = join(output, `${name}.png`)
      const info = await sharp(image).removeAlpha().toColourspace('srgb').png().toFile(file)
      assert.deepEqual([info.width, info.height, info.channels], [width, height, 3])
      assert.ok((await sharp(file).stats()).channels.some(channel => channel.stdev > 5), `Blank shot: ${name}`)
      coverage[name] = await foregroundCoverage(file, policy.foregroundMaskMode, shot.idMask)
      if (coverage[name] === null && !shot.commands && !shot.panels) {
        const bgImage = await page.evaluate(() => {
          const app = window.__CAD_APP__, root = app?.model?.root ?? app?.model?.scene
          if (!root) return false
          root.visible = false
          if (app.studio?.draw) app.studio.draw()
          else app.renderer?.render?.(app.scene, app.camera)
          return true
        })
        if (bgImage) {
          const bgBuf = await page.screenshot({ animations: 'disabled' })
          await page.evaluate(() => {
            const app = window.__CAD_APP__, root = app?.model?.root ?? app?.model?.scene
            if (root) { root.visible = true; app.studio?.draw?.() }
          })
          coverage[name] = await visibilityDiffCoverage(file, bgBuf)
        }
      }
      contacts.push([file, name])
    }
    await sheet(contacts, join(output, 'contact-sheet.png'), 4, 420)
    if (matrix.some(([, shot]) => shot.renderStyle)) await call('setRenderStyle', 'pbr_clean')
    const loop = stillsOnly ? { stillsOnly: true } : await film(page, call, scratch, output, beats)
    assert.deepEqual(errors, []); assert.deepEqual(external, [])
    assert.ok(bundle.equals(await readFile(entry)), 'Artifact changed during verification')
    const report = { gpu, backend: actual, hardware: actual !== 'swiftshader', ...stats, drawCallWarning: stats.drawCalls > policy.drawCallWarn,
      offlineBytes: bundle.length, sha256, images: contacts.length, views, coverage, ...loop, errors, external }
    await writeFile(join(output, 'verification.json'), JSON.stringify(report, null, 2) + '\n')
    return report
  } finally {
    await browser.close()
    if (scratch) await rm(scratch, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const options = Object.fromEntries(['backend', 'entry', 'output', 'profile', 'shots', 'timeline'].map(name => [name, { type: 'string' }]))
  for (const flag of ['turntable8', 'dual-state-clay', 'stills-only']) options[flag] = { type: 'boolean' }
  const { values } = parseArgs({ options })
  values.dualStateClay = values['dual-state-clay']
  values.stillsOnly = values['stills-only']
  if (values.shots) values.shots = JSON.parse(await readFile(values.shots, 'utf8'))
  if (values.timeline) values.beats = JSON.parse(await readFile(values.timeline, 'utf8')).beats
  console.log(JSON.stringify(await verifyGpu(values)))
}
