import { session } from '../templates/browser.mjs'
import { mkdir } from 'node:fs/promises'

const dir='.runtime/preview'
await mkdir(dir,{recursive:true})
const {page,browser,errors,external,gpu,call}=await session(1440,810)
try {
  console.log(gpu,errors,external)
  await page.screenshot({path:`${dir}/default.png`})
  await page.click('[data-tool="motion"]')
  await page.screenshot({path:`${dir}/motion.png`})
  await call('setLabView',true,true)
  for(const preset of ['hero','scope_rail','lens','grip','stock','coils','picatinny','muzzle','receiver','bipod','exploded','reverse']) {
    await call('setCameraPreset',preset)
    await page.screenshot({path:`${dir}/${preset}.png`})
  }
  await call('setCameraPreset','hero')
  await call('setRenderStyle','clay')
  await page.screenshot({path:`${dir}/clay.png`})
  console.log(await call('runDiagnostics'),errors,external)
} finally {await browser.close()}
