import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { verifyGifLoop } from '../templates/check-fonts-and-gif.mjs'

export async function film(page, call, path, animation) {
  const width = 960, height = 540, frames = 120, fps = 20
  const directory = await mkdtemp('.runtime/frames-')
  const hashes = new Set(), layers = []
  let opening, closing
  try {
    await call('reset')
    await call('setLabView', true, true)
    await call('setRenderStyle', 'pbr_clean')
    await page.setViewportSize({ width, height })
    for (let index = 0; index < frames; index++) {
      const pose = await page.evaluate(progress => {
        const app = window.__CAD_APP__
        app.seek(progress)
        const { input, explode } = app.getState()
        const { azimuth, elevation } = app.studio.view
        return { azimuth, elevation, explode, input }
      }, index / (frames - 1))
      const expected = animation[index]
      for (const [values, reference] of [[pose, expected], [pose.input, expected.input]]) {
        assert.deepEqual(Object.keys(values).sort(), Object.keys(reference).sort())
        for (const [key, value] of Object.entries(reference)) {
          if (typeof value === 'number') assert.ok(Math.abs(values[key] - value) < 1e-12, `Frame ${index} differs in ${key}`)
        }
      }
      const image = await page.screenshot({ animations: 'disabled' })
      const raw = await sharp(image).removeAlpha().toColourspace('srgb').raw().toBuffer()
      assert.equal(raw.length, width * height * 3)
      if (index === 0) opening = raw
      if (index === frames - 1) closing = raw
      hashes.add(createHash('sha256').update(raw).digest('hex'))
      await writeFile(`${directory}/${String(index).padStart(3, '0')}.rgb`, raw)
      if (index % 4 === 0) {
        const input = await sharp(image).resize(320, 180).png().toBuffer()
        layers.push({ input, left: 322 * (index / 4 % 5), top: 182 * Math.floor(index / 20) })
      }
      if ((index + 1) % 30 === 0) console.log('Turntable:', index + 1, '/', frames)
    }
    assert.ok(opening.equals(closing), 'Source RGB seam differs')
    assert.equal(hashes.size, frames - 1)
    await sharp({ create: { width: 1608, height: 1090, channels: 3, background: '#28313d' } }).composite(layers).png().toFile(path('transitions-200ms.png'))
    const gifPath = path('demo.gif')
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2', '-video_size', `${width}x${height}`, '-pixel_format', 'rgb24',
      '-vcodec', 'rawvideo', '-framerate', String(fps), '-i', `${directory}/%03d.rgb`, '-filter_complex',
      '[0:v]split[left][right];[left]palettegen=stats_mode=full:reserve_transparent=0[palette];[right][palette]paletteuse=dither=bayer:bayer_scale=5',
      '-frames:v', String(frames), '-loop', '0', gifPath])
    const bytes = (await stat(gifPath)).size
    assert.ok(bytes <= 18000000, `Oversize GIF: ${bytes}`)
    return { file: 'demo.gif', bytes, uniqueSourceFrames: hashes.size, sourcePixelFormat: 'rgb24', firstLastRgbEqual: opening.equals(closing),
      ...await verifyGifLoop({ gifPath, width, height, expectedFrames: frames, expectedFps: fps }) }
  } finally { await rm(directory, { force: true, recursive: true }) }
}
