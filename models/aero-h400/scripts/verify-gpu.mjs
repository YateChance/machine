import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { session } from '../templates/browser.mjs'
import { compose } from '../templates/compose.mjs'
import { verifyGpu } from '../templates/verify-gpu.mjs'
import { resolvedProfile, systems } from '../src/model.js'

const read=name=>JSON.parse(readFileSync(`dist/${name}.json`,'utf8'))
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const html=readFileSync('dist/index.html'),sha256=digest(html),audit=read('spatial-audit'),build=read('build'),bom=read('bom')
const [rotor,controls,gearbox,engine,tail,,,skin,cabin]=systems.map(system=>system.id)
const hardware=/NVIDIA GeForce RTX 4080 SUPER/i
assert.equal(sha256,build.sha256)
assert.equal(sha256,audit.sha256,'Run npm test on this exact build')
assert.ok(build.fontReport.ok&&audit.uv.ok&&audit.parts>=560&&audit.parts===bom.length)
assert.equal(Object.keys(read('pbr-verification')).length,36)
assert.deepEqual([audit.overlaps,audit.floating,audit.exemptPairs,audit.coaxialErrors.length],[0,0,0,0])
assert.deepEqual(audit.sweeps.map(sweep=>sweep.scope),['ALL',...systems.map(system=>system.id)])
assert.ok(audit.sweeps.every(sweep=>sweep.steps>=100&&!sweep.hits&&sweep.minTerminalGapMm>=4))
assert.ok(audit.poses.some(({input})=>input.leftDoor===.1))
assert.ok(audit.film.length===120&&audit.film.every(frame=>frame.overlaps===0))
assert.ok(audit.poses.some(({input})=>['leftDoor','rightDoor','slidingDoor','collective','cyclicPitch','cyclicRoll','pedal'].every(key=>input[key]===1)))
const ids=(system,filter=()=>true)=>bom.filter(part=>part.subassemblyId===system&&filter(part)).map(part=>part.id)
const hero={azimuth:53,elevation:18,ground:true,input:{rotorAngle:.24}}

async function inspectWorkbench() {
  const {page,browser,gpu,call,errors,external}=await session(1280,720,{backend:'vulkan'})
  try {
    assert.match(gpu,hardware)
    const info=await page.evaluate(async()=>{
      const app=window.__CAD_APP__,meshes=new Set(),maps=new Set(),glazing=[]
      for (const part of app.model.parts) for (const mesh of part.frame.children) {
        meshes.add(mesh.uuid)
        const material=mesh.material
        if (material.name==='glazing') glazing.push([part.id,material.isMeshPhysicalMaterial,material.transmission,material.ior])
        for (const key of ['map','normalMap','metalnessMap','roughnessMap','bumpMap','aoMap']) {
          if (material[key]?.name.includes(':')) maps.add(material[key].uuid)
        }
      }
      const cards=[]
      for (const card of document.querySelectorAll('#catalog [data-system]')) {
        const image=card.querySelector('img'),canvas=document.createElement('canvas')
        await image.decode()
        canvas.width=image.naturalWidth;canvas.height=image.naturalHeight
        const context=canvas.getContext('2d')
        context.drawImage(image,0,0)
        const pixels=context.getImageData(0,0,canvas.width,canvas.height).data
        cards.push({id:card.dataset.system,name:image.alt,pixels:pixels.filter((value,index)=>index%4===3&&value>32).length})
      }
      return {meshes:meshes.size,channels:maps.size,glazing,cards}
    })
    assert.equal(info.meshes,audit.meshes)
    assert.equal(info.channels,36)
    assert.ok(info.glazing.length>=10&&info.glazing.every(([,physical,transmission,ior])=>physical&&transmission>0&&ior>1))
    assert.deepEqual(info.cards.map(card=>card.name),systems.map(system=>system.name))
    for (const card of info.cards) {
      assert.ok(card.pixels>200,card.id)
      await page.locator(`#catalog [data-system="${card.id}"]`).click()
      const visible=await page.evaluate(()=>window.__CAD_APP__.model.parts.filter(part=>part.object.visible).map(part=>part.id))
      assert.deepEqual(visible,ids(card.id))
      assert.equal((await call('setStandaloneExplode',card.id,1)).factor,1)
    }
    await call('reset')
    for (const key of ['leftDoor','rightDoor','slidingDoor']) assert.equal(await call('setActuatorValue',key,1),1)
    await call('setExplode',.1)
    assert.equal((await call('getState')).input.leftDoor,0)
    assert.equal(await call('setActuatorValue','leftDoor',.5),false)
    await call('setExplode',0)
    assert.equal((await call('getState')).input.leftDoor,1)
    await call('reset')
    assert.equal(await call('disassemblePart','engine-cowl-left'),false)
    assert.equal(await call('disassemblePart','tail-shaft-2'),true)
    const broken=await call('getState')
    await call('setActuatorValue','rotorAngle',4.6)
    assert.match(broken.brokenChains[0],/Anti-Torque Loss/)
    assert.equal((await call('getState')).kin.tailAngle,broken.kin.tailAngle)
    await call('reassemblePart','tail-shaft-2')
    await call('disassembleAll')
    assert.equal((await call('getState')).removed.length,bom.length)
    await call('reassembleAll')
    assert.equal((await call('getState')).removed.length,0)
    await page.keyboard.press('c')
    assert.equal((await call('getState')).lab,false)
    await call('setMode','quad')
    assert.deepEqual(await page.evaluate(()=>window.__CAD_APP__.studio.panes.map(pane=>pane.camera.type)),['PerspectiveCamera',...Array(3).fill('OrthographicCamera')])
    await call('setMode','perspective')
    await call('setSection',{enabled:true,axis:'X',offset_mm:0,excludeFasteners:true})
    assert.deepEqual(await page.evaluate(()=>['mgb-crown','engine-case-1-1','engine-stud-1-1-0','n1-impeller','planet-0'].map(id=>!!window.__CAD_APP__.model.registry.get(id).frame.children[0].material.clippingPlanes)),[true,true,false,false,false])
    await call('reset');await call('setLabView',true,false)
    assert.equal(await call('setTheme','light_study'),'light_study')
    await page.setViewportSize({width:390,height:844})
    await page.locator(`#catalog [data-system="${cabin}"]`).click()
    assert.equal((await call('getState')).standalone,cabin)
    await page.setViewportSize({width:1280,height:720})
    await call('reset');await call('setLabView',true,true)
    const repeat=await page.evaluate(()=>{
      const app=window.__CAD_APP__,matrix=()=>app.model.parts.flatMap(part=>part.frame.matrixWorld.toArray())
      app.seek(.8)
      const first=matrix(),image=app.renderer.domElement.toDataURL()
      app.seek(.1)
      const moving=image!==app.renderer.domElement.toDataURL()
      app.seek(.8)
      return {moving,pixels:image===app.renderer.domElement.toDataURL(),matrices:matrix().every((value,index)=>value===first[index])}
    })
    assert.ok(repeat.moving&&repeat.pixels&&repeat.matrices)
    const filmBounds=await page.evaluate(()=>{
      const app=window.__CAD_APP__,viewProjection=app.camera.matrixWorld.clone(),transform=viewProjection.clone()
      let maxHorizontal=0,maxVertical=0
      for (let index=0;index<120;index++) {
        app.seek(index/119)
        viewProjection.multiplyMatrices(app.camera.projectionMatrix,app.camera.matrixWorldInverse)
        for (const part of app.model.parts) for (const mesh of part.frame.children) {
          const positions=mesh.geometry.attributes.position.array,projection=transform.multiplyMatrices(viewProjection,mesh.matrixWorld).elements
          for (let vertex=0;vertex<positions.length;vertex+=3) {
            const across=positions[vertex],height=positions[vertex+1],depth=positions[vertex+2]
            const component=row=>projection[row]*across+projection[row+4]*height+projection[row+8]*depth+projection[row+12]
            const scale=component(3)
            if (scale<=0) throw Error(`Behind camera at frame ${index}: ${part.id}`)
            maxHorizontal=Math.max(maxHorizontal,Math.abs(component(0)/scale))
            maxVertical=Math.max(maxVertical,Math.abs(component(1)/scale))
          }
        }
      }
      return {maxHorizontal,maxVertical,frames:120}
    })
    assert.ok(Math.max(filmBounds.maxHorizontal,filmBounds.maxVertical)<.985,JSON.stringify(filmBounds))
    await call('reset')
    const frame=await page.evaluate(compose,hero)
    assert.equal(frame.visible,bom.length)
    await call('setStripShell',true)
    const stripped=await page.evaluate(()=>window.__CAD_APP__.model.parts.filter(part=>!part.object.visible).map(part=>part.id))
    assert.deepEqual(stripped,ids(skin,part=>part.removableCover))
    assert.ok(stripped.length>20)
    assert.deepEqual(errors,[]);assert.deepEqual(external,[])
    return {...info,frame,repeat,stripped,filmBounds}
  } finally {await browser.close()}
}

const inspection=await inspectWorkbench()
const ring=ids(gearbox,part=>/^(ring-gear|sun-gear|planet-\d|planet-journal)/.test(part.id))
const tailEnd=ids(tail,part=>/^tail-(gear|pinion|wheel|spindle|slider|hub|link|blade|grip|tip)/.test(part.id))
const rotorControls=ids(controls,part=>part.zone!=='cockpit')
const cockpit=ids(cabin,part=>!/^(passenger-|pilot-|door-)/.test(part.id))
const shots=[
  ['01-hero',hero],
  ['02-strip-shell',{commands:[['setStripShell',true],['preview',{azimuth:hero.azimuth,elevation:hero.elevation,target:inspection.frame.center,height:inspection.frame.height,zoom:1},hero.input]]}],
  ['03-open-doors',{azimuth:67,elevation:12,center:[80,1220,1180],span:3320,ground:true,input:{leftDoor:1,rightDoor:1,slidingDoor:1,collective:1,cyclicPitch:1,cyclicRoll:1,pedal:1}}],
  ['04-flight-deck',{system:cabin,panels:[
    {rect:[0,0,654,720],azimuth:28,elevation:18,instances:ids(cabin,part=>/^(pilot-|passenger-)/.test(part.id))},
    {rect:[656,0,624,425],azimuth:163,elevation:12,instances:cockpit,center:[0,1180,2220],span:1065},
    {rect:[656,427,624,293],azimuth:139,elevation:-51,instances:ids(cabin,part=>/^(overhead|circuit)/.test(part.id))}]}],
  ...[35,65,100].map((amount,index)=>[`0${index+5}-explode-${amount}`,{azimuth:50,elevation:25,explode:amount/100}]),
  ['08-rotor-head',{panels:[
    {rect:[0,0,1280,268],system:rotor,explode:1,azimuth:40,elevation:11},
    {rect:[0,270,1280,450],systems:[rotor,controls,gearbox],azimuth:37,elevation:14,center:[0,2780,0],span:956,input:{cyclicPitch:.42,cyclicRoll:-.81,rotorAngle:.24}}]}],
  ['09-swashplate',{system:controls,explode:1,panels:[
    {rect:[0,0,500,720],azimuth:55,elevation:18},
    {rect:[502,0,778,720],azimuth:27,elevation:25,instances:rotorControls,center:[0,2670,0],span:1590}]}],
  ['10-main-gearbox',{system:gearbox,explode:1,panels:[
    {rect:[0,0,686,720],azimuth:61,elevation:20},
    {rect:[688,0,592,393],azimuth:35,elevation:65,instances:ring,explode:0},
    {rect:[688,395,592,325],azimuth:122,elevation:26,instances:['bevel-wheel','bevel-pinion','freewheel-core','freewheel-sprags','freewheel-bell','sun-spindle','mgb-layshaft'],explode:0}]}],
  ['11-turboshaft',{system:engine,explode:1,azimuth:53,elevation:20}],
  ['12-tail-drive',{system:tail,explode:1,panels:[
    {rect:[0,0,1280,312],azimuth:71,elevation:20},
    {rect:[0,314,660,406],azimuth:48,elevation:17,instances:tailEnd},
    {rect:[662,314,618,406],azimuth:43,elevation:24,explode:0,center:[137,1790,-7050],span:385,excludeInstances:['tail-gear-hood']}]}],
  ['13-cabin-systems',{explode:1,panels:[
    {rect:[0,0,1280,357],system:skin,azimuth:78,elevation:23},
    {rect:[0,359,1280,361],system:cabin,azimuth:28,elevation:24}]}],
  ['14-cad-workbench',{commands:[['setLabView',false,false],['selectPart','pilot-door-left']]}],
  ['15-power-section',{commands:[['setSection',{enabled:true,axis:'X',offset_mm:0,excludeFasteners:true}],['preview',{systems:[gearbox,engine],target:[0,1900,-976],height:1670,azimuth:74,elevation:18,zoom:1}]]}],
  ['16-quad',{commands:[['setLabView',false,false],['setMode','quad']]}]
]

const scratch=mkdtempSync('.runtime/final-'),destination='captures/final'
try {
  const report=await verifyGpu({backend:'vulkan',profile:resolvedProfile,output:scratch,shots})
  assert.match(report.gpu,hardware)
  assert.ok(report.hardware&&report.sha256===sha256&&report.parts===audit.parts&&report.groups.length===9)
  assert.equal(report.offlineBytes,html.length)
  assert.equal(report.frames,120);assert.equal(report.fps,20)
  assert.ok(report.firstLastRgbEqual&&report.decodedFirstLastRgbEqual&&report.sourcePixelFormat==='rgb24')
  const hashes={}
  for (const name of [...shots.map(([name])=>name+'.png'),'contact-sheet.png','beats.png','transitions-200ms.png','demo.gif']) {
    const bytes=readFileSync(`${scratch}/${name}`)
    hashes[name]=digest(bytes)
    if (/^\d/.test(name)) {
      const {width,height,channels}=await sharp(bytes).metadata()
      assert.deepEqual([width,height,channels],[1280,720,3])
    }
  }
  const {profile,traits,partNumbers,physicalTriangles,uv,overlaps,floating,exemptPairs,coaxialErrors,coaxialPairs,minTerminalGapMm,sweeps}=audit
  const verification={phase:2,...report,...inspection,profile,traits,partNumbers,physicalTriangles,uv,overlaps,floating,exemptPairs,coaxialErrors,coaxialPairs,minTerminalGapMm,sweeps,
    coupledPoses:audit.poses.length,filmPoses:audit.film.length,mechanics:read('mechanics'),fonts:build.fontReport,rebuiltChannels:Object.keys(read('pbr-verification')).length,shots:Object.fromEntries(shots),hashes}
  assert.equal(digest(readFileSync('dist/index.html')),sha256)
  writeFileSync(`${scratch}/verification.json`,JSON.stringify(verification,null,2)+'\n')
  mkdirSync(destination,{recursive:true})
  for (const file of [...Object.keys(hashes),'verification.json']) renameSync(`${scratch}/${file}`,`${destination}/${file}`)
  console.log({gpu:report.gpu,parts:report.parts,drawCalls:report.drawCalls,triangles:report.triangles,meshes:inspection.meshes,renderFps:report.renderFps,images:report.images,frames:report.frames,sha256,offlineBytes:html.length})
} finally {rmSync(scratch,{recursive:true,force:true})}
