import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { closeSync, mkdirSync, openSync, statSync, writeFileSync, writeSync } from 'node:fs'
import sharp from 'sharp'
import { verifyGifLoop } from '../templates/check-fonts-and-gif.mjs'
import { filmPose, timeline } from '../src/film.js'

const digest = buffer => createHash('sha256').update(buffer).digest('hex')
const raw = { width:1024,height:576,channels:3 }
const workspace = '.runtime/film'

export async function recordFilm(page, call, path, sheet, audited) {
  mkdirSync(workspace,{recursive:true})
  const stream = `${workspace}/demo.rgb`, palette = `${workspace}/palette.png`, gifPath = path('demo.gif')
  const source = openSync(stream,'w'), frames = [], beats = [], transitions = []
  const selected = new Set(timeline.beats.map(beat => Math.round((beat.start + .3) * timeline.fps)))
  const cuts = new Set(timeline.beats.slice(1).flatMap(beat => [-4,0,4].map(offset => Math.round(beat.start * timeline.fps) + offset)))
  async function capture(time) {
    const png = await page.evaluate(value => {
      const app = window.__CAD_APP__
      if (!app.seek(value)) throw Error('Seek failed')
      return app.renderer.domElement.toDataURL('image/png').split(',')[1]
    },time)
    const {data,info} = await sharp(Buffer.from(png,'base64')).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true})
    assert.deepEqual([info.width,info.height,info.channels],[raw.width,raw.height,raw.channels])
    return data
  }
  try {
    const repeat = await capture(.8)
    await capture(.1)
    assert(repeat.equals(await capture(.8)), 'Non-repeatable random seek')
    for (let index = 0; index < timeline.frames; index++) {
      const time = index / (timeline.frames - 1), expected = filmPose(time)
      const data = await capture(time)
      assert.equal(writeSync(source,data),data.length)
      const state = await call('getState')
      assert.equal(state.activePropId,expected.id)
      assert.equal(audited[index].id,expected.id)
      for (const [key,value] of Object.entries(audited[index].input)) assert.equal(state.input[key],value)
      frames.push({index,sha256:digest(data),id:state.activePropId,input:expected.input,camera:state.camera})
      if (selected.has(index)) beats.push(await sharp(data,{raw}).png().toBuffer())
      if (cuts.has(index)) transitions.push(await sharp(data,{raw}).png().toBuffer())
    }
  } finally { closeSync(source) }
  const firstLastRgbEqual = frames[0].sha256 === frames.at(-1).sha256
  assert(firstLastRgbEqual)
  assert(new Set(frames.map(frame => frame.sha256)).size > 110)
  const run = args => execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-threads','4','-filter_threads','2','-filter_complex_threads','2','-f','rawvideo','-pixel_format','rgb24','-video_size','1024x576','-framerate','20','-i',stream,...args])
  let paletteColors
  for (const count of [224,192,160,128,96]) {
    paletteColors = count
    run(['-vf',`palettegen=stats_mode=full:reserve_transparent=1:max_colors=${count}`,'-frames:v','1',palette])
    run(['-i',palette,'-filter_complex','[0:v][1:v]paletteuse=dither=none','-loop','0','-final_delay','5',gifPath])
    if (statSync(gifPath).size <= 18000000) break
  }
  const gifBytes = statSync(gifPath).size
  assert(gifBytes <= 18000000, `GIF: ${gifBytes} bytes`)
  const result = await verifyGifLoop({gifPath})
  await sheet(beats,5,512,288,'beats.png')
  await sheet(transitions,3,512,288,'transitions-200ms.png')
  writeFileSync(path('film.json'),JSON.stringify({timeline,frames},null,2))
  return { ...result, gifPath, gifBytes, paletteColors, sourcePixelFormat:'rgb24',firstLastRgbEqual,randomSeekRgbEqual:true }
}
