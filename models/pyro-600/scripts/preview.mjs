import {session} from '../templates/browser.mjs'
import {mkdirSync} from 'node:fs'
const {page,browser,call,errors,external,gpu}=await session()
try {
  mkdirSync('captures/preview',{recursive:true})
  const shot=async name=>page.screenshot({path:`captures/preview/${name}.png`,animations:'disabled'})
  console.log(gpu,await call('runDiagnostics'))
  await shot('lab')
  await call('setLabView',true,true);await shot('hero')
  await call('setLabView',false);await shot('cad')
  await call('setMode','quad');await shot('quad')
  await call('reset');await page.setViewportSize({width:1520,height:940});await call('reset');await shot('large')
  await page.setViewportSize({width:390,height:844});await call('reset');await shot('mobile')
  console.log(errors,external)
} finally {await browser.close()}
