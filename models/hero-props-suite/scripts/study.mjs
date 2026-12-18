import { session } from '../templates/browser.mjs'
import { mkdirSync } from 'node:fs'
import sharp from 'sharp'
import {sampleFrames} from './performance.mjs'

const target = '.runtime/studies'
mkdirSync(target, {recursive:true})
const {page, browser, errors, external, gpu, call} = await session(1480,900)
try {
  console.log(gpu, await call('runDiagnostics'), errors, external)
  const save = async id => {
    const file = `${target}/${id}.png`
    await page.screenshot({path:file})
    await sharp(file).resize(900).png().toFile(`${target}/${id}-small.png`)
  }
  await save('workbench')
  await call('setLabView',true,true)
  for (const id of process.argv.slice(2)) {
    if (id === 'fps') {
      for (const width of [1920,1440,1280]) {
        await page.setViewportSize({width,height:width*9/16})
        console.log(await page.evaluate(sampleFrames,48))
      }
      continue
    }
    const [name,mode] = id.split(':')
    await call('setActiveProp',name)
    if (mode === 'macro') await call('closeup',225)
    if (mode === 'open') await call('setKinematics',{chestLidAngle:85})
    if (mode === 'clay') await call('setRenderStyle','clay')
    await save(id)
    if (mode === 'clay') await call('setRenderStyle','pbr_clean')
  }
  console.log(errors,external)
} finally { await browser.close() }
