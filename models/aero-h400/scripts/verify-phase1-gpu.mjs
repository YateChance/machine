import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { session } from '../templates/browser.mjs'
import { composePanels } from '../templates/compose.mjs'
import { systems } from '../src/model.js'

const read = name=>JSON.parse(readFileSync(`dist/${name}.json`,'utf8'))
const digest = bytes=>createHash('sha256').update(bytes).digest('hex')
const html=readFileSync('dist/index.html'),sha256=digest(html),build=read('build'),audit=read('spatial-audit')
assert.equal(sha256,build.sha256)
assert.equal(sha256,audit.sha256,'Run npm test for the current build first')
assert.ok(html.length<10_000_000 && build.fontReport.ok)
assert.ok(audit.uv.ok && audit.overlaps===0 && audit.floating===0 && audit.exemptPairs===0 && audit.minTerminalGapMm>=4)
assert.ok(audit.sweeps.length===systems.length+1 && audit.sweeps.every(sweep=>!sweep.hits && sweep.steps>=100))
const directory='captures/phase1',more='captures/workbench'
for (const path of [directory,more]) mkdirSync(path,{recursive:true})
const [rotor,controls,gearbox,engine,tail,skids,frame]=systems.map(system=>system.id)
const bom=read('bom'), bySystem=id=>bom.filter(part=>part.subassemblyId===id)
const rotaryHead=bySystem(controls).filter(part=>part.zone!=='cockpit').map(part=>part.id)
const ring=['sun-gear','ring-gear',...bySystem(gearbox).map(part=>part.id).filter(id=>id.startsWith('planet-')&&id!=='planet-carrier')]
const tailEnd=bySystem(tail).map(part=>part.id).filter(id=>/^tail-(gear|pinion|wheel|spindle|slider|hub|link|blade|grip|tip)/.test(id))
const shots=[
  ['01-airframe','MECHANICAL ASSEMBLY',{azimuth:54,elevation:19,ground:true,systems:[rotor,controls,gearbox,engine,tail,skids,frame]}],
  ['02-rotor-head','ROTOR HEAD & SWASHPLATE',{azimuth:33,elevation:14,center:[0,2694,0],span:1180,systems:[rotor,controls,gearbox,engine],input:{cyclicPitch:.28,cyclicRoll:-.65,rotorAngle:.22}}],
  ['03-swashplate','FLIGHT CONTROLS',{system:controls,explode:1,panels:[
    {rect:[0,0,566,720],azimuth:54,elevation:12},
    {rect:[568,0,712,720],azimuth:27,elevation:24,instances:rotaryHead,span:1575,center:[0,2700,0]}]}],
  ['04-gearbox','MAIN REDUCTION GEAR',{system:gearbox,panels:[
    {rect:[0,0,687,720],azimuth:61,elevation:20,explode:1},
    {rect:[689,0,591,393],azimuth:35,elevation:65,instances:ring,explode:0},
    {rect:[689,395,591,325],azimuth:122,elevation:26,instances:['bevel-wheel','bevel-pinion','freewheel-core','freewheel-sprags','freewheel-bell','sun-spindle','mgb-layshaft'],explode:0}]}],
  ['05-turboshaft','FREE TURBINE  /  N1 + N2',{system:engine,explode:1,azimuth:53,elevation:20}],
  ['06-tail-drive','TAIL DRIVE & ANTI-TORQUE',{system:tail,explode:1,panels:[
    {rect:[0,0,1280,312],azimuth:71,elevation:20},
    {rect:[0,314,660,406],azimuth:48,elevation:17,instances:tailEnd},
    {rect:[662,314,618,406],azimuth:43,elevation:24,explode:0,center:[137,1790,-7050],span:385,excludeInstances:['tail-gear-hood']}]}],
  ['07-skids','LANDING SKIDS & ENERGY SYSTEMS',{system:skids,azimuth:53,elevation:30,ground:true}],
  ['08-exploded','ALL SYSTEMS  /  100%',{explode:1,azimuth:53,elevation:23,systems:[rotor,controls,gearbox,engine,tail,skids,frame]}]
]

const {page,browser,errors,external,backend,gpu,call}=await session(1280,720,{backend:'vulkan'})
const wait = ()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
async function capture(name) {
  await wait()
  await page.screenshot({path:`${more}/${name}.png`,animations:'disabled'})
}
try {
  const stats=await page.evaluate(async ()=>{
    const app=window.__CAD_APP__, surfaces=new Set(),textures=new Set(),meshes=new Set()
    let clearcoatMax=0
    for (const part of app.model.parts) part.object.traverse(mesh=>{
      if (!mesh.isMesh) return
      meshes.add(mesh.uuid)
      const material=mesh.material
      clearcoatMax=Math.max(clearcoatMax,material.clearcoat??0)
      const maps=[material.map,material.normalMap,material.roughnessMap,material.metalnessMap,material.aoMap,material.bumpMap]
      if (maps.every(Boolean)) {
        surfaces.add(material.map.source.uuid)
        for (const texture of maps) textures.add(texture.uuid)
      }
    })
    const start=performance.now()
    for (let index=0;index<18;index++) {
      await new Promise(resolve=>requestAnimationFrame(resolve))
      app.seek(index/18)
    }
    const renderFps=18000/(performance.now()-start)
    app.reset()
    const {calls,triangles}=app.renderer.info.render
    const matrix=()=>app.model.parts.flatMap(part=>part.frame.matrixWorld.toArray())
    app.seek(.8)
    const result=matrix(), pixels=app.renderer.domElement.toDataURL()
    app.seek(.1)
    const moving=pixels!==app.renderer.domElement.toDataURL()
    app.seek(.8)
    const matrixCache=matrix(),repeat=result.every((value,index)=>value===matrixCache[index])
    function getImage(){return app.renderer.domElement.toDataURL()}
    const sameImage=pixels===getImage()
    return {meshes:meshes.size,drawCalls:calls,triangles,renderFps,pbrFamilies:surfaces.size,channels:textures.size,clearcoatMax,repeat,sameImage,moving}
  })
  assert.ok(stats.drawCalls>0&&stats.triangles>0&&stats.meshes===audit.meshes)
  assert.ok(stats.pbrFamilies>=6&&stats.channels===36&&stats.clearcoatMax>=.35)
  assert.ok(stats.repeat&&stats.sameImage&&stats.moving)
  await call('reset')
  await capture('lab')
  for (const system of systems) {
    const selector=`#catalog [data-system="${system.id}"]`
    assert.ok(await page.locator(`${selector} img`).evaluate(image=>image.complete&&image.naturalWidth>0))
    await page.locator(selector).click()
    const visible=await page.evaluate(()=>window.__CAD_APP__.model.parts.filter(part=>part.object.visible).map(part=>part.id))
    assert.deepEqual(visible,bySystem(system.id).map(part=>part.id))
  }
  await call('setStandaloneExplode',null,0)
  await page.keyboard.press('c')
  assert.equal((await call('getState')).lab,false)
  await call('selectPart','swash-upper')
  await capture('cad')
  await call('setMode','quad')
  assert.deepEqual(await page.evaluate(()=>window.__CAD_APP__.studio.panes.map(pane=>pane.camera.type)),['PerspectiveCamera','OrthographicCamera','OrthographicCamera','OrthographicCamera'])
  await capture('quad')
  await call('setMode','perspective')
  await call('setStandaloneExplode',engine,0)
  await call('setSection',{enabled:true,axis:'X',offset_mm:0})
  await capture('section')
  await call('setSection',false)
  await call('setRenderStyle','glass')
  await capture('glass')
  await call('reset')
  assert.equal(await call('disassemblePart','blade-root-0'),false)
  assert.equal(await call('disassemblePart','tail-shaft-2'),true)
  await page.waitForFunction(()=>!window.__CAD_APP__.model.registry.get('tail-shaft-2').object.visible)
  const broken=await call('getState')
  assert.match(broken.brokenChains[0],/Anti-Torque Loss/)
  await call('setActuatorValue','rotorAngle',4.5)
  assert.equal((await call('getState')).kin.tailAngle,broken.kin.tailAngle)
  await capture('interlock')
  await call('reassemblePart','tail-shaft-2')
  assert.equal((await call('getState')).brokenChains.length,0)
  await call('disassembleAll')
  assert.equal((await call('getState')).removed.length,audit.parts)
  await call('reassembleAll')
  assert.equal((await call('getState')).removed.length,0)
  await call('setLabView',true,false)
  await call('setTheme','light_study')
  await capture('light')
  await page.setViewportSize({width:390,height:844})
  await page.locator(`#catalog [data-system="${frame}"]`).click()
  assert.equal((await call('getState')).standalone,frame)
  await capture('mobile')
  await page.setViewportSize({width:1280,height:720})
  const layers=[], captures=[]
  await call('setLabView',true,true)
  for (const [index,[name,title,config]] of shots.entries()) {
    await call('reset')
    const bytes=await composePanels(page,config,1280,720)
    const {width,height}=await sharp(bytes).metadata()
    assert.deepEqual([width,height],[1280,720])
    const info=await sharp(bytes).stats()
    assert.ok(info.channels[0].stdev>5,`Empty image: ${name}`)
    writeFileSync(`${directory}/${name}.png`,bytes)
    captures.push({name,width,height,sha256:digest(bytes),config})
    const left=12+(index%2)*652,top=12+Math.floor(index/2)*409
    layers.push({input:await sharp(bytes).resize(640,360).png().toBuffer(),left,top})
    const svg=`<svg width="640" height="34" xmlns="http://www.w3.org/2000/svg"><text x="3" y="22" fill="#ff8447" style="font:600 13px sans-serif">0${index+1}</text><text x="36" y="22" fill="#d7dce1" style="font:13px sans-serif;letter-spacing:1.6px">${title.replaceAll('&','&amp;')}</text></svg>`
    layers.push({input:Buffer.from(svg),left,top:top+360})
    console.log(name,captures.at(-1).sha256.slice(0,12))
  }
  await sharp({create:{width:1316,height:1636,channels:3,background:'#101216'}}).composite(layers).png().toFile(`${directory}/contact-sheet.png`)
  assert.deepEqual(errors,[])
  assert.deepEqual(external,[])
  assert.equal(digest(readFileSync('dist/index.html')),sha256)
  const report={phase:1,backend,gpu,hardware:backend==='vulkan'&&/NVIDIA|AMD|Intel/i.test(gpu),offlineBytes:html.length,sha256,...stats,parts:audit.parts,partNumbers:audit.partNumbers,physicalTriangles:audit.physicalTriangles,
    profile:audit.profile,traits:audit.traits,overlaps:audit.overlaps,floating:audit.floating,exemptPairs:audit.exemptPairs,coaxialErrors:audit.coaxialErrors,coaxialPairs:audit.coaxialPairs,
    minTerminalGapMm:audit.minTerminalGapMm,sweeps:audit.sweeps,mechanics:read('mechanics'),uv:audit.uv,fonts:build.fontReport,rebuiltChannels:Object.keys(read('pbr-verification')).length,
    errors,external,captures,contactSheetSha256:digest(readFileSync(`${directory}/contact-sheet.png`))}
  assert.ok(report.hardware)
  const path=`${directory}/phase1-verification.json`
  writeFileSync(`${path}.tmp`,JSON.stringify(report,null,2)+'\n')
  renameSync(`${path}.tmp`,path)
  console.log({gpu,sha256,...stats})
} finally {await browser.close()}
