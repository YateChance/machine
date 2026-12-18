import {session} from './browser.mjs'
import './build.mjs'

const {page,call,browser,gpu}=await session(1440,810)
console.log(gpu)
try {
  for(const name of process.argv.slice(2)) {
    await call('seek',name==='inspect'?.6:.26)
    await call('setCameraPreset',name)
    await page.screenshot({path:'.runtime/'+name+'.png'})
  }
} finally {await browser.close()}
