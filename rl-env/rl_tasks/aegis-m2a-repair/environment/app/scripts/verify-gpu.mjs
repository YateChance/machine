import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { loadProfile } from '../templates/audit-adapter.mjs'
import { session } from '../templates/browser.mjs'
import { verifyGpu } from '../templates/verify-gpu.mjs'
import { checkFontCoverage, verifyGifLoop } from '../templates/check-fonts-and-gif.mjs'
import { bundleSignature, geometrySignature } from './fingerprint.mjs'

const directory='captures/final',entry='dist/index.html',profile=loadProfile('ground-vehicle')
const read=path=>JSON.parse(readFileSync(path)),digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const spatialPath=join(directory,'spatial.json')
const run=path=>execFileSync(process.execPath,[path],{stdio:'inherit'})
mkdirSync(directory,{recursive:true})
if(!existsSync(entry)||!existsSync('dist/build.json')||read('dist/build.json').sourceSha256!==bundleSignature())run('scripts/build.mjs')
const build=read('dist/build.json'),prior=existsSync(spatialPath)&&read(spatialPath)
if(!prior?.passed||prior.modelSha256!==geometrySignature())run('scripts/audit.mjs')
const spatial=read(spatialPath),spatialDigest=digest(spatialPath)
assert.equal(spatial.modelSha256,geometrySignature())
assert.ok(spatial.passed&&spatial.parts>=620&&spatial.steps===100&&spatial.meshes.ok)
assert.deepEqual([spatial.overlaps,spatial.exemptPairs,spatial.floating,spatial.hits],[0,0,0,0])
assert.equal(Object.keys(spatial.scope).length,10)
for(const scope of Object.values(spatial.scope)) {
  assert.ok(scope.samples>=101&&scope.minTerminalGapMm>=3&&!scope.gapSearchCapped)
  assert.deepEqual([scope.hits,scope.withdrawal,scope.gaps],[{},[],[]])
}
assert.ok(spatial.poses.length>=88&&spatial.poses.every(pose=>!pose.overlaps.length))
assert.equal(build.sha256,digest(entry))
assert.equal(build.offlineBytes,readFileSync(entry).length)
const fonts=checkFontCoverage({woff2Files:build.fonts.map(name=>`refs/${name}.woff2`),texts:build.texts})
assert.ok(fonts.ok)

async function exerciseWorkbench() {
  const {page,browser,call,gpu,errors,external}=await session(1280,720,{entry})
  try {
    assert.match(gpu,/RTX 4080 SUPER/i)
    const systems=await call('getBOMSummary'),diagnostics=await call('runDiagnostics')
    assert.ok(diagnostics.ok&&diagnostics.parts===spatial.parts)
    assert.equal(systems.length,9)
    const inventory=await page.evaluate(()=>{
      const app=window.__CAD_APP__,meshes=new Set(),ids=new Set(),counts={}
      for(const part of app.model.parts){
        if(ids.has(part.instanceId)||!part.object.visible)throw Error(part.instanceId)
        ids.add(part.instanceId)
        part.object.traverse(mesh=>{
          if(!mesh.isMesh||mesh.userData.isGhost||mesh.userData.isHelper)return
          if(meshes.has(mesh)||mesh.userData.instanceId!==part.instanceId)throw Error('Invalid mesh binding')
          meshes.add(mesh)
        })
      }
      for(const image of document.querySelectorAll('#cards img')) {
        const mirror=document.querySelector(`.cad-cards img[data-index="${image.dataset.index}"]`)
        if(!image.complete||!image.naturalWidth||image.src!==mirror.src)throw Error('Missing card')
        const canvas=document.createElement('canvas')
        canvas.width=image.naturalWidth;canvas.height=image.naturalHeight
        const context=canvas.getContext('2d');context.drawImage(image,0,0)
        const pixels=context.getImageData(0,0,canvas.width,canvas.height).data
        let visible=0
        for(let pixel=3;pixel<pixels.length;pixel+=4)if(pixels[pixel]>40)visible++
        counts[image.closest('button').dataset.system]=visible
      }
      return {meshes:meshes.size,thumbnailPixels:counts}
    })
    assert.equal(inventory.meshes,spatial.meshes.meshCount)
    for(const system of systems) {
      assert.ok(inventory.thumbnailPixels[system.id]>80)
      assert.equal(system.count,spatial.scope[system.id].parts)
      const card=page.locator(`#cards [data-system="${system.id}"]`)
      assert.equal(await card.locator('.card-caption').innerText(),system.name)
      await card.click()
      assert.equal((await call('getState')).standalone,system.id)
      assert.equal(await call('setStandaloneExplode',system.id,1),true)
      const owners=await page.evaluate(()=>window.__CAD_APP__.model.parts.filter(item=>item.object.visible).map(item=>item.subassemblyId))
      assert.ok(owners.length===system.count&&owners.every(owner=>owner===system.id))
    }
    await page.locator('#return').click()
    await call('reset')
    const image=page.locator('#cards [data-system="optics_crew_hatches"] img')
    const initial=await image.getAttribute('src')
    for(const [key,value] of Object.entries({hatchOpen:.12,skirtOpen:1,citvYaw:1.4,citvPitch:.32,grilleOpen:1,sightDoor:.9}))
      assert.equal(await call('setActuatorValue',key,value),value)
    await page.waitForFunction(source=>document.querySelector('#cards [data-system="optics_crew_hatches"] img').src!==source,initial,{timeout:12000})
    await page.locator('#strip').click()
    assert.ok((await call('getState')).stripShell)
    const stripped=await page.evaluate(()=>window.__CAD_APP__.model.parts.filter(item=>!item.object.visible).map(item=>item.id))
    assert.ok(stripped.includes('skirt-armor-L1')&&stripped.includes('mantlet-L')&&!stripped.includes('gun-cylinder-L'))
    await page.keyboard.press('s')
    assert.equal((await call('getState')).stripShell,false)
    await call('reset')
    await page.keyboard.press('c')
    assert.equal((await call('getState')).mode,'cad')
    await page.locator('#search').fill('方向机小齿轮')
    await page.locator('.tree-row.child button').first().click()
    assert.equal((await call('getState')).selected,'ring-pinion')
    await page.locator('#remove').click()
    assert.equal(await call('setActuatorValue','turretYaw',1),false)
    await page.locator('#undo').click()
    assert.equal(await call('setActuatorValue','turretYaw',1),1)
    assert.equal(await call('disassemblePart','wedge-back-L01'),false)
    for(const key of ['wedge-face-L01','wedge-nera-L01','wedge-back-L01'])assert.equal(await call('disassemblePart',key),true)
    assert.equal(await call('reassemblePart','wedge-face-L01'),false)
    for(const key of ['wedge-back-L01','wedge-nera-L01','wedge-face-L01'])assert.equal(await call('reassemblePart',key),true)
    await call('setTheme','light_study')
    await call('setRenderStyle','glass')
    await call('setSection',true,'x',.1)
    await call('setFourView',true)
    const panes=await page.evaluate(()=>window.__CAD_APP__.studio.state.views.map(view=>view.camera.type))
    assert.deepEqual(panes,['OrthographicCamera','OrthographicCamera','OrthographicCamera','PerspectiveCamera'])
    await call('reset')
    await page.setViewportSize({width:390,height:844})
    await page.locator('#cards .module-card').last().click()
    assert.equal((await call('getState')).standalone,systems.at(-1).id)
    assert.deepEqual(errors,[]);assert.deepEqual(external,[])
    return {...inventory,systems,diagnostics,panes,strippedParts:stripped.length,stripped,dirtyRedraw:true}
  } finally {await browser.close()}
}

const {stripped,...workbench}=await exerciseWorkbench()
const shots=[
  ['01-hero',{azimuth:55,elevation:19,ground:true}],
  ['02-service',{azimuth:55,elevation:20,ground:true,excludeInstances:stripped,input:{hatchOpen:.87,grilleOpen:1,sightDoor:1,citvYaw:.51}}],
  ['03-slewing-recoil',{azimuth:111,elevation:32,center:[125,1594,292],span:2430,systems:['main_gun_recoil','turret_ring','hull_tub'],
    excludeInstances:['gun-rail-L','gun-support-L','gun-trunnion-L','ring-upper','gun-cheek-L','hull-deck','hull-wall-L','ring-motor']}],
  ...[35,65,100].map((amount,index)=>[`0${index+4}-explode-${amount}`,{explode:amount/100,azimuth:43,elevation:21}]),
  ['07-recoil',{system:'main_gun_recoil',explode:1,azimuth:53,elevation:23}],
  ['08-slewing-ring',{system:'turret_ring',explode:1,azimuth:36,elevation:22}],
  ['09-powerpack',{system:'powerpack_v12',explode:1,azimuth:42,elevation:26}],
  ['10-undercarriage',{panels:[{rect:[0,0,638,720],system:'tracks_drives',explode:1,azimuth:33,elevation:42},
    {rect:[642,0,638,720],system:'torsion_suspension',explode:1,azimuth:43,elevation:39}]}],
  ['11-wedge-armor',{system:'armor_turret_shell',explode:1,panels:[
    {rect:[0,0,846,720],azimuth:40,elevation:32},
    {rect:[850,0,430,720],azimuth:96,elevation:12,instances:['wedge-back-L11','wedge-nera-L11','wedge-face-L11','wedge-back-L10','wedge-nera-L10','wedge-face-L10']}
  ]}],
  ['12-crew-and-bustle',{panels:[{rect:[0,0,638,720],system:'optics_crew_hatches',explode:1,azimuth:42,elevation:25},
    {rect:[642,0,638,720],system:'turret_bustle_ammo',explode:1,azimuth:132,elevation:26}]}],
  ['13-workbench',{commands:[['setLabView',false],['selectPart','wedge-face-L01']]}],
  ['14-turret-section',{commands:[['setSection',true,'x',.04],['preview',{azimuth:73,elevation:22,target:[0,2020,180],height:3210},{hatchOpen:.22}]]}],
  ['15-powerpack-section',{commands:[['setStandaloneExplode','powerpack_v12',0],['setSection',true,'x',.04],['preview',{azimuth:64,elevation:27,target:[0,982,-2290],height:2130}]]}],
  ['16-orthographic',{commands:[['setMode','quad']]}]
]

console.log('Workbench',workbench.diagnostics.parts,'parts,',workbench.meshes,'physical meshes,',workbench.systems.length,'cards')
profile.visualPolicy.foregroundMaskMode='id_mask_or_none'
const staging=mkdtempSync(join(directory,'.capture-'))
try {
  const report=await verifyGpu({entry,backend:'vulkan',profile,output:staging,shots})
  assert.ok(report.hardware&&report.pbrFamilies>=6&&report.parts===spatial.parts)
  assert.match(report.gpu,/RTX 4080 SUPER/i)
  assert.equal(report.images,shots.length)
  const loop=await verifyGifLoop({gifPath:join(staging,'demo.gif')})
  assert.ok(loop.decodedFirstLastRgbEqual&&report.firstLastRgbEqual&&report.sourcePixelFormat==='rgb24')
  const images=[]
  for(const [name,shot] of shots) {
    const path=join(staging,name+'.png'),meta=await sharp(path).metadata()
    assert.deepEqual([meta.width,meta.height,meta.channels],[1280,720,3])
    images.push({name,shot,sha256:digest(path)})
  }
  assert.equal(build.sourceSha256,bundleSignature());assert.equal(spatial.modelSha256,geometrySignature())
  assert.equal(spatialDigest,digest(spatialPath));assert.equal(report.sha256,digest(entry))
  assert.equal(report.offlineBytes,build.offlineBytes);assert.equal(report.sha256,build.sha256)
  const evidence={...report,...workbench,profile:profile.id,profileVersion:profile.version,fonts,shots:images,
    gifSha256:digest(join(staging,'demo.gif')),foregroundMaskMode:profile.visualPolicy.foregroundMaskMode,
    spatial:{report:'spatial.json',sha256:spatialDigest,passed:spatial.passed,overlaps:spatial.overlaps,floating:spatial.floating,
      exemptPairs:spatial.exemptPairs,hits:spatial.hits,minTerminalGapMm:spatial.minTerminalGapMm,steps:spatial.steps,poses:spatial.poses.length}}
  for(const file of readdirSync(staging))if(file!=='verification.json')renameSync(join(staging,file),join(directory,file))
  const destination=join(directory,'verification.json')
  writeFileSync(destination+'.tmp',JSON.stringify(evidence,null,2)+'\n')
  renameSync(destination+'.tmp',destination)
  console.log(report.gpu,report.drawCalls,'calls,',report.triangles,'triangles,',report.renderFps.toFixed(2),'fps')
  console.log(report.images,'shots,',report.frames,'frames,',report.offlineBytes,'bytes,',report.sha256)
} finally {rmSync(staging,{recursive:true,force:true})}
