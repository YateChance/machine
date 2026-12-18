import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { session } from '../templates/browser.mjs'
import { compose } from '../templates/compose.mjs'
import { recordLoop } from './film.mjs'
import { audit, check, directory, modelHash, sha256 } from './audit.mjs'

const width=1920,height=1080
const output=name=>`${directory}/${name}`
const readReport=name=>JSON.parse(readFileSync(output(name)))
const entry='dist/index.html'
const fileMetrics=()=>{
  const bytes=readFileSync(entry)
  return {offlineBytes:bytes.length,sha256:sha256(bytes)}
}
const json=(name,document)=>{
  writeFileSync(output(`${name}.tmp`),JSON.stringify(document,null,2)+'\n')
  renameSync(output(`${name}.tmp`),output(name))
}
mkdirSync(directory,{recursive:true})
execFileSync('npm',['run','build'],{stdio:'inherit'})
const artifact=fileMetrics()
const build=JSON.parse(readFileSync('.runtime/build.json'))
assert.ok(build.coverage.ok&&build.sha256===artifact.sha256)
const pbr=JSON.parse(readFileSync('materials/rebuild.json'))
assert.equal(pbr.manifest,sha256(readFileSync('materials/manifest.json')))
assert.equal(pbr.source,sha256(readFileSync('scripts/pbr.mjs')))
const families=JSON.parse(readFileSync('materials/manifest.json'))
for (const material of families) {
  assert.ok(material.rebuildVerified&&material.width>=512&&material.height>=512)
  for(const [file,hash] of Object.entries(material.files)) assert.equal(sha256(readFileSync(`materials/${material.name}/${file}`)),hash)
}
assert.ok(artifact.offlineBytes<10000000)
const cache=existsSync(output('spatial.json'))?readReport('spatial.json'):null
const spatial=cache?.modelHash===modelHash()?cache:await audit()
check(spatial)
assert.deepEqual(readReport('spatial-audit.json'),spatial.baseline)
assert.deepEqual(readReport('trace-sweep.json'),spatial.sweep)
const tests=execFileSync(process.execPath,['--test','scripts/model.test.mjs'],{encoding:'utf8'})
const testsPassed=Number(tests.match(/# pass (\d+)/)?.[1])
assert.ok(testsPassed>0&&tests.includes('# fail 0'))
writeFileSync(output('mechanics.tap'),tests)

function liveSnapshot() {
  const app=window.__CAD_APP__,{model,renderer,camera,studio}=app
  const families=new Set(),ids=[],transforms=[]
  let maximumClearcoat=0,meshes=0,instances=0,triangles=0
  model.root.updateMatrixWorld(true)
  for (const part of model.parts) {
    if (!part.object.visible) continue
    ids.push(part.instanceId)
    part.object.traverseVisible(node=>{
      if (!node.isMesh) return
      meshes++
      const material=node.material,count=node.isInstancedMesh?node.count:1
      instances+=count
      triangles+=count*(node.geometry.index?.count??node.geometry.attributes.position.count)/3
      if (material.map&&material.normalMap&&material.roughnessMap) families.add(material.userData.family)
      maximumClearcoat=Math.max(maximumClearcoat,material.clearcoat??0)
      transforms.push(...node.matrixWorld.elements)
    })
  }
  return {ids,meshes,instances,triangles,transforms,families:[...families],maximumClearcoat,
    camera:{position:camera.position.toArray(),target:studio.view.target.toArray(),fov:camera.fov,projection:camera.projectionMatrix.toArray()},
    drawCalls:renderer.info.render.calls,submittedTriangles:renderer.info.render.triangles,frame:renderer.info.render.frame}
}

async function verifyControls({page,call},bom) {
  const visible=()=>page.evaluate(()=>window.__CAD_APP__.model.parts.filter(part=>part.object.visible).map(part=>part.instanceId))
  const summary=await call('getBOMSummary')
  assert.equal(summary.length,spatial.baseline.subassemblies)
  const matrix=async()=>sha256(JSON.stringify((await page.evaluate(liveSnapshot)).transforms))
  const initial=await matrix()
  const checked=[]
  await page.locator('#catalogToggle').click()
  for (const system of summary) {
    const solo=page.locator(`button[data-solo="${system.id}"]`)
    const expected=bom.filter(item=>item.subassemblyId===system.id).map(item=>item.instanceId)
    assert.equal(await page.locator(`[data-group="${system.id}"] b`).innerText(),system.name)
    assert.equal(expected.length,system.count)
    await solo.click()
    assert.deepEqual(await visible(),expected)
    assert.equal((await call('getState')).standalone,system.id)
    await call('setStandaloneExplode',system.id,1)
    assert.deepEqual(await visible(),expected)
    await call('setExplode',0)
    await solo.click()
    assert.equal((await visible()).length,bom.length)
    assert.equal(await matrix(),initial)
    checked.push(system.id)
  }
  const query=page.getByRole('searchbox')
  await query.fill('FL-rotor')
  await page.locator('[data-id="FL-rotor"]').click()
  assert.equal((await call('getState')).selection,'FL-rotor')
  await page.locator('[data-do=soloPart]').click()
  assert.deepEqual(await visible(),['FL-rotor'])
  await page.locator('#catalog [data-do=restore]').click()
  await query.fill('')
  await page.locator('#catalog [data-do=catalog]').click()
  assert.equal(await call('disassemblePart','FL-rim'),false)
  assert.equal((await call('getState')).selection,'FL-lock')
  for (const id of ['FL-lock','FL-slick','FL-rim']) assert.equal(await call('disassemblePart',id),true)
  assert.equal(await call('reassemblePart','FL-lock'),false)
  assert.equal(await call('setKinematics',{wheelSpin:2}),false)
  for (let index=0;index<3;index++) assert.equal(await call('undo'),true)
  assert.deepEqual((await call('getState')).removed,[])
  assert.equal(await matrix(),initial)
  await page.locator('[data-mode=motion]').click()
  for (const [key,value] of [['steerAngle','17.5'],['rideHeight','-15'],['wheelSpin','450']]) await page.locator(`#${key}`).fill(value)
  const {input}=await call('getState')
  assert.ok(input.steerAngle===17.5&&input.rideHeight===-15&&Math.abs(input.wheelSpin-2.5*Math.PI)<1e-10)
  assert.notEqual(await matrix(),initial)
  await call('seek',.8)
  const sample=await matrix()
  await call('seek',.1);await call('seek',.8)
  assert.equal(await matrix(),sample)
  await page.locator('[data-mode=explode]').click()
  await page.locator('#explodeValue').fill('45')
  assert.equal((await call('getState')).explode,.45)
  await call('reset')
  assert.equal(await matrix(),initial)
  for (const [method,arg] of [['setShowcaseMode','invalid'],['setBodyworkOpacity',2],['setMode','invalid'],['setRenderStyle','invalid'],['setCameraPreset','invalid'],['setTheme','invalid'],['setStandaloneExplode','invalid'],['setExplode',1.2]]) assert.equal(await call(method,arg),false)
  await page.locator('[data-do=body]').click()
  assert.deepEqual(await visible(),bom.filter(part=>part.subassemblyId!=='bodywork_aero').map(part=>part.instanceId))
  await page.locator('[data-do=body]').click()
  await page.locator('[data-showcase=kit]').click()
  await page.waitForFunction(()=>window.__CAD_APP__.getState().kit===1)
  assert.equal((await visible()).length,bom.length)
  assert.notEqual(await matrix(),initial)
  await call('setShowcaseMode','studio',0);assert.equal(await matrix(),initial)
  await page.locator('[data-showcase=drive]').click()
  await page.waitForFunction(()=>window.__CAD_APP__.getState().input.wheelSpin>.1)
  assert.equal((await call('getState')).input.drsOpen,38)
  await call('reset');assert.equal(await matrix(),initial)
  return {checked,deterministicSeek:true,restored:true,sliders:['steerAngle','rideHeight','wheelSpin','explodeValue'],disassembly:'FL-lock / FL-slick / FL-rim'}
}

async function sheet(name,labels,columns=2,cellWidth=800) {
  const cellHeight=Math.round(cellWidth*height/width),caption=40,pad=14
  const layout={width:(pad+cellWidth)*columns+pad,height:(pad+cellHeight+caption)*Math.ceil(labels.length/columns)+pad}
  const layers=[]
  for (const [index,[file,label]] of labels.entries()) {
    const left=pad+index%columns*(cellWidth+pad),top=pad+Math.floor(index/columns)*(cellHeight+caption+pad)
    const input=await sharp(output(`${file}.png`)).resize(cellWidth,cellHeight).png().toBuffer()
    layers.push({left,top,input})
    const heading=`<svg xmlns="http://www.w3.org/2000/svg" width="${cellWidth}" height="${caption}"><rect width="100%" height="100%" fill="#191c20"/><rect x="0" y="0" width="4" height="40" fill="#f13b32"/><text x="18" y="26" fill="#e1e4e8" font-size="16" font-family="sans-serif" letter-spacing="1.3">${label}</text></svg>`
    layers.push({left,top:top+cellHeight,input:Buffer.from(heading)})
  }
  await sharp({create:{...layout,channels:3,background:'#0e1013'}}).composite(layers).png().toFile(output(`${name}.png`))
}

async function verify() {
  const opened=await session(width,height),{browser,page,call,errors,external,gpu,backend}=opened
  const shots={},screenshots={},consoleErrors=[],pageErrors=[]
  page.on('console',message=>{if (message.type()==='error') consoleErrors.push(message.text())})
  page.on('pageerror',error=>pageErrors.push(error.message))
  try {
    const hardware=/vulkan|metal/i.test(gpu)&&!/software|swiftshader|llvmpipe|lavapipe|softpipe/i.test(gpu)
    assert.ok(hardware)
    const ready=await page.evaluate(()=>window.__CAD_APP__===window.__CAD_DEBUG__&&window.__CAD_DEBUG__.ready&&document.fonts.status==='loaded'&&window.__CAD_APP__.renderer.domElement===document.querySelector('canvas'))
    assert.equal(ready,true)
    const bom=await call('getBOM'),diagnostics=await call('runDiagnostics')
    assert.ok(diagnostics.ok)
    assert.equal(new Set(bom.map(item=>item.instanceId)).size,spatial.baseline.parts)
    const home=await page.evaluate(liveSnapshot)
    assert.equal(home.meshes,spatial.meshes);assert.equal(home.triangles,spatial.triangles);assert.equal(home.instances,spatial.instances)
    assert.ok(home.maximumClearcoat>=.5&&home.families.length>=6)
    assert.deepEqual(home.ids,bom.map(item=>item.instanceId))
    json('bom.json',bom)
    const save=async(name,framing=null)=>{
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
      const live=await page.evaluate(liveSnapshot)
      if (framing) {assert.deepEqual(live.ids,framing.ids);assert.equal(live.triangles,framing.triangles)}
      const state=await call('getState')
      assert.ok(live.ids.length&&live.triangles>0&&!state.playing&&live.transforms.every(Number.isFinite))
      const path=output(`${name}.png`)
      const image=await page.screenshot({path,animations:'disabled'})
      const {channels}=await sharp(await sharp(image).resize(160).png().toBuffer()).stats()
      assert.ok(channels.some(channel=>channel.stdev>5),`Blank view: ${name}`)
      const view={camera:live.camera,matrixHash:sha256(JSON.stringify(live.transforms)),visibleHash:sha256(JSON.stringify(live.ids)),visible:live.ids.length,triangles:live.triangles}
      const record={...view,path,sha256:sha256(image),style:state.style,theme:state.theme,section:state.section,explode:state.explode,distanceMm:framing?.distanceMm}
      shots[name]=record;screenshots[name]=path
      return view
    }
    const pair=async(name,config)=>{
      await call('setRenderStyle','pbr_clean')
      let framing=null
      if (typeof config==='string') assert.ok(await call('setCameraPreset',config))
      else {
        await call('setCamera',{fov:config.fov??25})
        framing=await page.evaluate(compose,{unitToMm:1,ground:true,...config})
      }
      const first=await save(`${name}_pbr`,framing)
      await call('setRenderStyle','clay')
      const second=await save(`${name}_clay`,framing)
      assert.deepEqual(second,first)
      assert.notEqual(shots[`${name}_pbr`].sha256,shots[`${name}_clay`].sha256)
      await call('setRenderStyle','pbr_clean')
      console.log(name,first.visible,framing?.distanceMm??'')
    }
    await save('workbench')
    const controls=await verifyControls(opened,bom)
    await call('setMode','motion')
    const performance=await page.evaluate(async()=>{
      const app=window.__CAD_APP__,stamps=[],frames=[]
      for (let index=0;index<=100;index++) {
        const time=await new Promise(done=>requestAnimationFrame(done))
        app.seek(index/100);app.studio.render()
        if(index>=20) {stamps.push(time);frames.push(app.renderer.info.render.frame)}
      }
      return {renderFps:80000/(stamps.at(-1)-stamps[0]),frames:stamps.length,monotone:frames.every((frame,index)=>!index||frame>frames[index-1]),viewport:[innerWidth,innerHeight],drawingBuffer:[app.renderer.domElement.width,app.renderer.domElement.height]}
    })
    console.log('motion performance',performance)
    assert.ok(performance.renderFps>=30&&performance.monotone)
    await call('setKinematics',{steerAngle:20,rideHeight:18,wheelSpin:1.2});await save('steering_limit')
    await call('reset');await call('setLabView',true,true)
    await pair('hero',{azimuth:50,elevation:20,fov:22})
    await page.evaluate(()=>window.__CAD_APP__.studio.render())
    const primary=await page.evaluate(liveSnapshot)
    assert.ok(primary.submittedTriangles>=primary.triangles&&primary.drawCalls>0&&primary.drawCalls<=1500)
    for(const style of ['zebra','matcap']) {
      await call('setRenderStyle',style)
      const state=await save(`hero_${style}`)
      assert.deepEqual(state.camera,shots.hero_pbr.camera)
    }
    await call('setRenderStyle','pbr_clean');await call('setShowcaseMode','kit',0)
    const layout=await save('kit_flatlay_pbr')
    await call('setRenderStyle','clay');assert.deepEqual(await save('kit_flatlay_clay'),layout)
    await call('reset')
    await pair('macro_front_wing',{center:[792,137,2680],distanceMm:242,azimuth:24,elevation:45,fov:69})
    await pair('macro_susp_brake',{center:[765,333,1774],distanceMm:198,azimuth:110,elevation:13,fov:90,excludeSubassemblies:['wheel_hubs_base','wheels_finish'],excludeInstances:['FL-axle']})
    await pair('front_susp_macro',{center:[263,524,1800],distanceMm:225,azimuth:42,elevation:27,fov:63,excludeSubassemblies:['bodywork_aero']})
    await pair('macro_cockpit_halo',{center:[0,641,221],distanceMm:290,azimuth:154,elevation:61,fov:102})
    await pair('macro_rear_drs',{center:[0,929,-2329],distanceMm:282,azimuth:58,elevation:37,fov:80,input:{drsOpen:38}})
    await call('reset')
    await call('setBodyworkOpacity',0)
    await call('setCamera',{azimuth:124,elevation:34,height:3060,target:[0,275,-410],fov:24})
    await save('cutaway_body_off_pbr')
    await pair('rear_powerunit','power')
    await call('reset')
    await pair('exploded',{azimuth:38,elevation:30,explode:1})
    await pair('front_module',{system:'suspension_front',azimuth:26,elevation:32,explode:.67})
    await call('reset')
    const angles=[]
    for (let azimuth=0;azimuth<360;azimuth+=45) {
      const prefix=`orbit_${String(azimuth).padStart(3,'0')}`
      await pair(prefix,{azimuth,elevation:23})
      for (const style of ['pbr','clay']) angles.push([`${prefix}_${style}`,`${azimuth} DEG  /  ${style.toUpperCase()}`])
    }
    await call('reset')
    await call('setRenderStyle','pbr_clean')
    await call('setTheme','light_study');await save('light_study');await call('setTheme','dark_lab')
    for (const section of ['x','y','z','glass']) {
      assert.equal(await call('setSection',section,section==='y'?360:0),section);await save(`section_${section}`)
      const filled=await page.evaluate(()=>{
        const mask=window.__CAD_APP__.scene.getObjectByName('Section stencil')
        return mask.visible&&mask.children.filter(node=>node.visible).length>1
      })
      assert.equal(filled,section!=='glass')
    }
    await call('setSection','off');await call('setQuad',true);await save('quad')
    const projectedBounds=await page.evaluate(()=>{
      const {studio}=window.__CAD_APP__,box=studio.visibleBounds(true)
      return studio.orthos.map(lens=>{
        const points=Array.from({length:8},(_,corner)=>box.min.clone().set(corner&1?box.max.x:box.min.x,corner&2?box.max.y:box.min.y,corner&4?box.max.z:box.min.z).project(lens))
        return Math.max(...points.map(point=>Math.max(Math.abs(point.x),Math.abs(point.y))))
      })
    })
    assert.ok(projectedBounds.length===3&&projectedBounds.every(value=>value>0&&value<1))
    controls.orthoMaxAbsNdc=projectedBounds
    await call('reset');await call('setLabView',true,false)
    const restored=await page.evaluate(liveSnapshot)
    assert.deepEqual(restored.transforms,home.transforms);assert.deepEqual(restored.ids,home.ids)
    assert.deepEqual(errors,[]);assert.deepEqual(external,[])
    assert.deepEqual(consoleErrors,[]);assert.deepEqual(pageErrors,[])
    await sheet('contact-sheet',[
      ['hero_pbr','APEX-F1R   /   ASSEMBLY     +     PBR'],['hero_clay','01   /   ASSEMBLY     +     CLAY'],
      ['front_susp_macro_pbr','02   /   FRONT ROCKER     +     PBR'],['front_susp_macro_clay','03   /   FRONT ROCKER     +     CLAY'],
      ['macro_susp_brake_pbr','04   /   DRILLED ROTOR     +     PBR'],['macro_front_wing_pbr','05   /   FRONT CASCADE     +     PBR'],
      ['macro_cockpit_halo_pbr','06   /   COCKPIT'],['macro_rear_drs_pbr','07   /   DRS OPEN'],
      ['kit_flatlay_pbr','08   /   KIT'],['exploded_pbr','09   /   EXPLODED']])
    for(const style of ['pbr','clay']) await sheet(`turntable_${style}_sheet`,angles.filter(([id])=>id.endsWith(style)),4,760)
    for (const name of ['contact-sheet','turntable_pbr_sheet','turntable_clay_sheet']) screenshots[name]=output(`${name}.png`)
    const film=await recordLoop(page,directory)
    console.log('loop',film)
    assert.deepEqual(errors,[]);assert.deepEqual(external,[])
    const {overlaps,exemptPairs,floating,explodeHits,maxFlatPanelDistortionDeg,terminalGapMm,flatFaces,headerSpreadMm,dimensionsMm}=spatial
    const report={ok:true,phase:2,profile:spatial.profile,unitToMm:1,modelHash:spatial.modelHash,entry,...artifact,hardware,backend,gpu,width,height,
      film,frames:film.frames,fps:film.fps,sourcePixelFormat:film.sourcePixelFormat,firstLastRgbEqual:film.firstLastRgbEqual,decodedFirstLastRgbEqual:film.decodedFirstLastRgbEqual,
      gifBytes:film.gifBytes,gifSha256:sha256(readFileSync(film.gifPath)),fontMissingGlyphs:build.coverage.missingChars.length,pbrRebuildDeterministic:families.every(item=>item.rebuildVerified),
      kit:{minY:spatial.kit.minY,slots:spatial.kit.slots.length,overlaps:spatial.kit.overlaps.length,floating:spatial.kit.floating.length,samples:spatial.kit.samples.length},
      drawCalls:primary.drawCalls,triangles:primary.submittedTriangles,physicalTriangles:primary.triangles,meshes:primary.meshes,instances:primary.instances,partCount:bom.length,
      subassemblies:spatial.domains.length,partNumbers:spatial.baseline.partNumbers,renderFps:performance.renderFps,performance,
      pbrFamilies:home.families,maximumClearcoat:home.maximumClearcoat,dimensionsMm,overlaps,exemptPairs,floating,explodeHits,terminalGapMm,maxFlatPanelDistortionDeg,flatFaces,headerSpreadMm,
      rotor:spatial.rotor,wheelContactMm:spatial.wheelContact,coaxialPairs:spatial.withdrawals,geometryFailures:spatial.faults,uv:spatial.uv,
      spatial:output('spatial.json'),spatialSha256:sha256(readFileSync(output('spatial.json'))),testsPassed,controls,diagnostics,
      coverage:{whole:spatial.sweep.samples,transitions:spatial.extraSamples,standalone:spatial.domains.map(({id,samples})=>({id,samples})),extremes:spatial.tests.length,
        maxClosureMm:Math.max(...spatial.tests.map(test=>test.maxErrorMm)),scope:'Discrete BOM-instance collision and support checks, not continuous collision detection or load certification.'},
      consoleErrors,pageErrors,externalRequests:external.length,screenshots,shots}
    assert.deepEqual(fileMetrics(),artifact);assert.equal(report.modelHash,modelHash())
    json('verification.json',report)
    console.log({gpu,...artifact,hardware,drawCalls:report.drawCalls,triangles:report.triangles,renderFps:report.renderFps,shots:Object.keys(shots).length,testsPassed})
  } finally {await browser.close()}
}
await verify()
