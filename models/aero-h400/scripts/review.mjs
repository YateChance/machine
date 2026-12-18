import { session } from '../templates/browser.mjs'
import { composePanels } from '../templates/compose.mjs'
import { writeFileSync } from 'node:fs'
const {page,browser,errors,gpu,call}=await session(1440,900)
try {
  const shot=async name=>{
    await page.waitForTimeout(190)
    await page.screenshot({path:`.runtime/${name}.png`})
  }
  console.log(gpu,await call('runDiagnostics'))
  await shot('desk')
  await page.setViewportSize({width:1280,height:720})
  await shot('small')
  await call('setLabView',false)
  await call('selectPart','swash-upper')
  await shot('bench')
  await call('reset')
  await call('setLabView',true,true)
  for (const [name,config] of [['photo',{azimuth:55,elevation:16,ground:true}],['body',{azimuth:51,elevation:12,center:[0,1290,926],span:2860}],['headon',{azimuth:-19,elevation:7,center:[0,1150,1870],span:2450}],['emp',{azimuth:111,elevation:13,center:[0,1650,-5400],span:3440}],['cabin',{system:'cockpit_interior',azimuth:132,elevation:24}],['open',{azimuth:72,elevation:12,center:[130,1200,1050],span:2700,input:{leftDoor:1,rightDoor:1,slidingDoor:1}}],['bare',{azimuth:52,elevation:16,ground:true}]]) {
    await call('reset')
    if (name==='bare') await call('setStripShell',true)
    writeFileSync(`.runtime/${name}.png`,await composePanels(page,config,1280,720))
  }
  console.log(errors)
} finally {await browser.close()}
