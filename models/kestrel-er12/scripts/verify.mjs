import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises'
import sharp from 'sharp'
import { session } from '../templates/browser.mjs'
import { composePanels } from '../templates/compose.mjs'
import { hash, sourceHash } from './gates.mjs'
import { film } from './film.mjs'
import { systems } from '../src/assembly.js'

const dir='captures/final'
const json=async name=>JSON.parse(await readFile(name,'utf8'))
const html=await readFile('dist/index.html')
const manifest=await json('dist/manifest.json'), audit=await json(`${dir}/spatial.json`)
const sha256=hash(html), offlineBytes=html.length
assert.ok(offlineBytes<10_000_000 && offlineBytes===manifest.offlineBytes)
assert.equal(sha256,manifest.sha256)
assert.equal(await sourceHash(),manifest.sourceHash,'Rebuild after source edits')
assert.equal(audit.sourceHash,manifest.sourceHash,'Rerun npm test after changing geometry or audit code')
assert.ok(audit.ok && audit.maxFlatPanelDistortionDeg<1 && audit.sweeps.length===systems.length+1)
assert.equal(audit.movie.reduce((count,item)=>count+item.samples,0),120)
const pbr=await json('pbr/manifest.json')
assert.equal(hash(await readFile('pbr/manifest.json')),manifest.pbrHash)
assert.equal(hash(await readFile('pbr/generate.ts')),pbr.generatorHash)
assert.ok(pbr.pbrRebuildDeterministic)
for(const family of pbr.families) {
  for(const [file,digest] of Object.entries(family.files)) {
    if(file.startsWith('master/')) assert.equal(hash(await readFile(`pbr/${family.id}/${file}`)),digest)
  }
  for(const map of Object.values(family.maps)) assert.equal(hash(await readFile(map.path)),map.sha256)
}
assert.ok(manifest.coverage.ok)
assert.ok(audit.manifoldChecks.every(check=>check.openEdges===0 && check.signedVolume>0 && !check.hasNaN))
await mkdir(`${dir}/turntable`,{recursive:true})
const {browser,page,call,gpu,errors,external,backend}=await session(2048,1152)
const pageErrors=[]
page.on('pageerror',error=>pageErrors.push(error.message))
const screenshots={}, cameraMeasurements={}, turntable=[], interactions=[]
const hardware=backend==='vulkan' && /nvidia|intel|amd/i.test(gpu) && !/software|swiftshader|llvmpipe|lavapipe/i.test(gpu)
const hardwareRequired=()=>assert.ok(hardware,`Hardware verification failed: ${gpu}`)
const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
const execute=async (method,...params)=>assert.equal(await call(method,...params),true,`${method} rejected ${JSON.stringify(params)}`)
async function shot(name) {
  await settle()
  const path=`${dir}/${name}.png`, frame=await page.screenshot({path,animations:'disabled'})
  const {channels}=await sharp(frame).resize(240).png().toBuffer().then(image=>sharp(image).stats())
  assert.ok(channels[0].stdev>7,`Blank frame: ${name}`)
  screenshots[name]=path
  return frame
}
async function sheet(names,destination,width,columns) {
  const gutter=6,height=Math.round(width*9/16),layers=[]
  for(const [index,name] of names.entries()) layers.push({input:await sharp(name).resize(width,height).png().toBuffer(),
    left:gutter+(index%columns)*(width+gutter),top:gutter+Math.floor(index/columns)*(height+gutter)})
  await sharp({create:{width:columns*(width+gutter)+gutter,height:Math.ceil(names.length/columns)*(height+gutter)+gutter,channels:3,background:'#121315'}}).composite(layers).png().toFile(destination)
}
try {
  hardwareRequired()
  await execute('setLabView',true,true)
  await execute('seek',.8)
  const snapshot=()=>page.evaluate(()=>{
    const {model,camera}=window.__CAD_APP__
    return [camera.matrixWorld.toArray(),...model.parts.map(part=>part.mesh.matrixWorld.toArray())]
  })
  const endPose=await snapshot()
  await execute('seek',.1);await execute('seek',.8)
  assert.deepEqual(await snapshot(),endPose)
  await execute('reset')
  const info=await page.evaluate(()=>{
    const api=window.__CAD_DEBUG__
    const metrics=api.runDiagnostics(), ids=api.getBOM().map(record=>record.instanceId)
    let meshes=0,triangles=0
    api.model.root.traverse(child=>{
      if(child.isMesh){meshes++;triangles+=(child.geometry.index?.count??child.geometry.attributes.position.count)/3}
    })
    return {metrics,meshes,triangles,distinct:new Set(ids).size,methods:['setRenderStyle','setTheme','setKinematics','setCamera','setCameraPreset','setExplode'].every(name=>typeof api[name]==='function')}
  })
  assert.ok(info.methods && info.metrics.ok && info.metrics.drawCalls>0 && info.metrics.drawCalls<=1200)
  assert.ok(info.distinct>=380 && info.distinct<=520)
  assert.equal(info.metrics.sourceHash,audit.sourceHash)
  assert.equal(info.distinct,audit.partCount)
  assert.equal(info.triangles,audit.triangles)
  assert.equal(info.meshes,audit.partCount)
  const shotPlan=[['hero','hero'],['macro_10cm_scope_rail','scope_rail'],['macro_10cm_lens','lens'],
    ['macro_10cm_grip','grip'],['macro_10cm_stock','stock'],['macro_10cm_coils','coils'],['macro_10cm_picatinny','picatinny'],
    ['macro_10cm_muzzle_bipod','muzzle'],['macro_10cm_receiver','receiver'],['macro_10cm_bipod','bipod'],['exploded','exploded']]
  for(const [base,preset] of shotPlan) {
    await execute('setCameraPreset',preset)
    let pose,first
    for(const style of ['pbr_clean','clay']) {
      await execute('setRenderStyle',style)
      const name=base+'_'+(style==='clay'?'clay':'pbr')
      const result=await page.evaluate(()=>{
        const {camera,model,studio}=window.__CAD_APP__
        return {distanceMm:camera.position.distanceTo(studio.view.target),target:studio.view.target.toArray(),position:camera.position.toArray(),
          fov:camera.fov,near:camera.near,far:camera.far,matrices:model.parts.map(part=>[part.object.visible,...part.mesh.matrixWorld.elements])}
      })
      if(pose) assert.deepEqual(result,pose,`Changed model or camera: ${base}`)
      pose=result
      assert.ok(result.matrices.every(([visible])=>visible))
      if(base.startsWith('macro')) assert.ok(result.distanceMm>=99.9999 && result.distanceMm<=130.0001 && result.near<100 && result.far>130)
      const {matrices,...view}=result
      cameraMeasurements[name]=view
      const buffer=await shot(name)
      if(first) assert.notEqual(hash(buffer),first)
      first=hash(buffer)
    }
  }
  await execute('reset')
  await execute('setRenderStyle','pbr_clean')
  assert.equal((await call('getState')).input.scopeCapsOpen,105)
  const max={boltCycle:55,triggerPull:1,magDrop:90,bipodDeploy:90,cheekRiser:18,scopeCapsOpen:0,zoomRing:95}
  await execute('setKinematics',max)
  const observed=await page.evaluate(()=>{
    const {model}=window.__CAD_DEBUG__
    const part=id=>model.registry.get(id).object
    return [part('carriage').position.x,part('battery-cap').position.y,part('foot-1').rotation.z,part('trigger').rotation.z,
      part('cheek-rest').position.y,Math.abs(part('ocular-cap').rotation.z),part('zoom-ring').rotation.x]
  })
  assert.deepEqual(observed,[-55,25,-Math.PI/2,-Math.PI/12,18,0,95*Math.PI/180])
  await shot('actuators_pbr')
  assert.equal(await call('setKinematics',{magDrop:91}),false)
  assert.equal(await call('setKinematics',{scopeCapsOpen:116}),false)
  assert.equal(await call('setKinematics',{cheekRiser:-1}),false)
  await execute('reset'); await execute('setCameraPreset','reverse'); await shot('reverse_pbr')
  await execute('setTheme','light_study'); await shot('reverse_light')
  await execute('setTheme','dark_lab'); await execute('reset')
  for(const style of ['matcap','zebra']) {await execute('setRenderStyle',style);await shot(`hero_${style}`)}
  await execute('setRenderStyle','pbr_clean')
  await page.setViewportSize({width:1280,height:720})
  await settle()
  for(let azimuth=0;azimuth<360;azimuth+=45) {
    for(const style of ['pbr_clean','clay']) {
      await execute('setRenderStyle',style)
      const frame=await composePanels(page,{azimuth,elevation:14,ground:true,unitToMm:1},1280,720)
      const path=`${dir}/turntable/${String(azimuth).padStart(3,'0')}_${style}.png`
      await writeFile(path,frame);turntable.push(path)
    }
  }
  await execute('setRenderStyle','pbr_clean');await execute('reset');await execute('setLabView',true,false)
  const click=selector=>page.locator(selector).click({timeout:5000})
  await click('[data-tool="layers"]')
  for(const system of await call('getBOMSummary')) {
    await click(`[data-value="${system.id}"]`)
    const selection=await page.evaluate(()=>window.__CAD_APP__.model.parts.filter(part=>part.object.visible).map(part=>part.subassemblyId))
    assert.equal(selection.length,system.count);assert.ok(selection.every(id=>id===system.id))
    await execute('setStandaloneExplode',system.id,1)
    await execute('setStandaloneExplode',system.id,0)
    interactions.push({system:system.id,visible:selection.length})
  }
  await click('[data-tool="home"]');await click('[data-tool="motion"]')
  for(const [name,limit] of [['bipodDeploy',90],['scopeCapsOpen',115],['cheekRiser',18],['zoomRing',95]]) {
    await page.locator(`[data-bind="${name}"]`).focus();await page.keyboard.press('End')
    assert.equal((await call('getState')).input[name],limit)
  }
  await click('[data-tool="home"]');await click('[data-tool="explode"]')
  await page.locator('[data-bind="explode"]').focus();await page.keyboard.press('End')
  assert.equal((await call('getState')).explode,1)
  await click('[data-tool="home"]');await click('[data-tool="camera"]');await click('[data-value="coils"]')
  assert.ok(Math.abs((await call('getState')).distanceMm-100)<.0001)
  await click('[data-tool="home"]');await click('[data-tool="materials"]');await click('[data-value="clay"]')
  assert.equal((await call('getState')).style,'clay')
  await click('[data-value="pbr_clean"]');await click('[data-tool="close"]')
  const performanceSample=await page.evaluate(async()=>{
    const api=window.__CAD_APP__, frames=36
    const start=performance.now()
    for(let index=0;index<frames;index++) {
      await new Promise(done=>requestAnimationFrame(done))
      api.studio.view.azimuth+=.3; api.studio.draw()
    }
    api.renderer.getContext().finish()
    const seconds=(performance.now()-start)/1000
    return {frames,seconds,fps:frames/seconds,width:innerWidth,height:innerHeight}
  })
  const sheets={}
  for(const [index,style] of ['pbr','clay'].entries()) {
    const macros=['scope_rail','lens','coils','receiver','muzzle_bipod','bipod','stock','grip']
    const macroPath=`${dir}/macro_sheet_${style}.png`,tablePath=`${dir}/turntable_${style}_sheet.png`
    await sheet(macros.map(name=>screenshots[`macro_10cm_${name}_${style}`]),macroPath,960,2)
    await sheet(turntable.filter((name,entry)=>entry%2===index),tablePath,800,2)
    sheets[style]={macro:macroPath,turntable:tablePath}
  }
  console.log('Captured paired views, rendering RGB loop',gpu,info.metrics.drawCalls)
  const movie=await film(page,dir)
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[])
  const report={hardware,gpu,backend,offlineBytes,sha256,sourceHash:audit.sourceHash,profile:audit.profile,
    drawCalls:info.metrics.drawCalls,triangles:info.metrics.triangles,modelTriangles:info.triangles,meshes:info.meshes,
    partCount:info.distinct,maxFlatPanelDistortionDeg:audit.maxFlatPanelDistortionDeg,renderFps:performanceSample.fps,
    performanceSample,manifoldChecks:audit.manifoldChecks.length,spatial:`${dir}/spatial.json`,overlaps:audit.overlaps,
    floating:audit.floating,explodeHits:audit.explodeHits,exemptPairs:audit.exemptPairs,motionHits:audit.motionHits,
    terminalGapViolations:audit.gapViolations,withdrawalErrors:audit.withdrawalErrors,filmHits:audit.filmHits,
    consoleErrors:errors,pageErrors,externalRequests:external.length,requestedUrls:external,...movie,
    fontMissingGlyphs:manifest.coverage.missingCodePoints.length,fontGlyphs:manifest.coverage.requiredCount,
    pbrRebuildDeterministic:pbr.pbrRebuildDeterministic,pbrHash:manifest.pbrHash,pbrFamilies:pbr.families.map(item=>item.id),
    offlineComposition:manifest.bytes,traits:(await json('profiles/phase2.json')).traits,
    shots:screenshots,turntable,cameraMeasurements,interactions,sheets,repeatableSeek:true}
  assert.equal(hash(await readFile('dist/index.html')),sha256)
  const file=`${dir}/verification.json`
  await writeFile(`${file}.tmp`,JSON.stringify(report,null,2));await rename(`${file}.tmp`,file)
  console.log({hardware,gpu,offlineBytes,sha256,drawCalls:report.drawCalls,triangles:report.triangles,partCount:report.partCount,
    renderFps:report.renderFps,shots:Object.keys(screenshots).length,turntable:turntable.length,errors,external,...movie})
} finally {await browser.close()}
