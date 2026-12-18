import { session } from '../templates/browser.mjs'
import { compose } from '../templates/compose.mjs'

const [width,height]=process.argv.slice(2,4).map(Number)
const {page,browser,errors,external,gpu,call}=await session(width||1500,height||900)
try {
  console.log(gpu,await page.evaluate(()=>{
    const {model,renderer}=window.__CAD_APP__
    return {parts:model.parts.length,...renderer.info.render}
  }))
  const save=async name=>{
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    await page.screenshot({path:`.runtime/${name}.png`,animations:'disabled'})
  }
  await save('preview')
  if (process.argv.includes('--kit')) {
    await call('setLabView',true,true);await call('setShowcaseMode','kit',0);await save('kit')
    await call('setShowcaseMode','studio',0);await save('hero')
    await call('setBodyworkOpacity',0);await save('stripped');await call('reset')
    const stats=await page.evaluate(async()=>{
      const app=window.__CAD_APP__,times=[]
      app.setMode('motion')
      for(let index=0;index<50;index++) {
        const stamp=await new Promise(done=>requestAnimationFrame(done))
        app.seek(index/50);app.studio.render();times.push(stamp)
      }
      return {fps:40000/(times[49]-times[9]),calls:app.renderer.info.render.calls}
    })
    console.log(stats);await call('reset')
  }
  if (process.argv.includes('--ui')) {
    await page.locator('#catalogToggle').click();await save('catalog')
    await page.locator('#catalog [data-do=catalog]').click()
    for (const mode of ['explode','motion','assembly']) {
      await page.locator(`[data-mode=${mode}]`).click();await save(mode)
    }
    await page.locator('[data-do=theme]').click();await save('light')
    await page.locator('[data-do=theme]').click()
    await page.setViewportSize({width:390,height:844});await save('mobile')
    await page.setViewportSize({width:width||1500,height:height||900})
  }
  await call('setLabView',true,true)
  if(process.argv.includes('--mounts')) {
    for(const [index,shot] of [
      {center:[765,333,1774],distanceMm:198,azimuth:110,elevation:13,fov:90,excludeSubassemblies:['wheel_hubs_base','wheels_finish'],excludeInstances:['FL-axle']},
      {center:[790,337,1725],distanceMm:198,azimuth:124,elevation:25,fov:93,excludeSubassemblies:['wheel_hubs_base','wheels_finish'],excludeInstances:['FL-axle']},
      {center:[0,523,289],distanceMm:297,azimuth:174,elevation:43,fov:98},
      {center:[0,565,279],distanceMm:289,azimuth:159,elevation:56,fov:99},
      {center:[0,641,221],distanceMm:290,azimuth:154,elevation:61,fov:102},
      {center:[0,649,252],distanceMm:285,azimuth:191,elevation:56,fov:99}
    ].entries()) {
      await call('setCamera',{fov:shot.fov})
      await page.evaluate(compose,{unitToMm:1,ground:true,...shot});await save(`mount-${index}`)
    }
  }
  if (process.argv.includes('--cuts')) {
    for (const section of ['x','y','z']) {
      await call('setSection',section,section==='y'?360:0);await save(`cap-${section}`)
    }
    for (const style of ['zebra','matcap']) {await call('setRenderStyle',style);await save(`cap-${style}`)}
    await call('reset');await call('setQuad',true);await save('quad');await call('reset')
  }
  if (process.argv.includes('--all')) {
    for (const preset of ['side','power','suspension','cockpit','top']) {await call('setCameraPreset',preset);await save(preset)}
    await call('setRenderStyle','clay')
    await page.evaluate(compose,{azimuth:51,elevation:20,ground:true});await save('clay')
    await call('setRenderStyle','pbr_clean')
    await page.evaluate(compose,{azimuth:38,elevation:30,explode:1,ground:true});await save('exploded')
    await call('setCamera',{fov:55})
    for (const [name,center,distanceMm,azimuth,elevation] of [['macro',[263,524,1800],248,42,27],['stud',[267,473,2047],202,36,30],['disc',[755,353,1800],425,73,13]]) {
      await page.evaluate(compose,{center,distanceMm,unitToMm:1,azimuth,elevation,ground:true,excludeSubassemblies:name==='disc'?['wheel_hubs_base']:[]})
      await save(name)
    }
  }
  console.log({errors,external})
} finally {await browser.close()}
