import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, mkdirSync, writeFileSync, renameSync, copyFileSync } from 'node:fs'
import { session } from '../templates/browser.mjs'
import { composePanels } from '../templates/compose.mjs'
import { loadProfile } from '../templates/audit-adapter.mjs'
import sharp from 'sharp'
import { bundleSignature, geometrySignature } from './fingerprint.mjs'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const directory='captures/phase1-recheck', profile=loadProfile('ground-vehicle'), entry='dist/index.html'
mkdirSync(directory,{recursive:true})
const current=path=>existsSync(path)?JSON.parse(readFileSync(path)):null
if(current('dist/build.json')?.sourceSha256!==bundleSignature()||!existsSync(entry))execFileSync(process.execPath,['scripts/build.mjs'],{stdio:'inherit'})
const existing=current('captures/final/spatial.json')
if(!existing?.passed||existing.modelSha256!==geometrySignature())execFileSync(process.execPath,['scripts/audit.mjs'],{stdio:'inherit'})
copyFileSync('captures/final/spatial.json',`${directory}/spatial.json`)
const digest=buffer=>createHash('sha256').update(buffer).digest('hex')
const html=readFileSync(entry), build=JSON.parse(readFileSync('dist/build.json'))
assert.equal(html.length,build.offlineBytes)
assert.equal(build.sha256,digest(html))
assert.ok(html.length<10000000&&build.coverage.ok)
const shots=[
  ['01-core',{azimuth:54,elevation:23,ground:true}],
  ['02-slewing-detail',{azimuth:111,elevation:32,center:[125,1594,292],span:2430,systems:['main_gun_recoil','turret_ring','hull_tub'],excludeInstances:['gun-rail-L','gun-support-L','gun-trunnion-L','ring-upper','gun-cheek-L','hull-deck','hull-wall-L','ring-motor']}],
  ['03-final-drive',{azimuth:109,elevation:13,center:[1450,570,-2695],span:1490,excludeInstances:['road-outer-L7','road-cap-L7','road-inner-L7']}],
  ['04-recoil',{system:'main_gun_recoil',explode:1,azimuth:54,elevation:24}],
  ['05-slewing',{system:'turret_ring',explode:1,azimuth:36,elevation:21}],
  ['06-powerpack',{system:'powerpack_v12',explode:1,azimuth:42,elevation:26}],
  ['07-suspension',{system:'torsion_suspension',explode:1,azimuth:48,elevation:26}],
  ['08-overhaul',{explode:1,azimuth:42,elevation:21}]
]
const {page,browser,call,errors,external,gpu,backend}=await session(1280,720,{backend:'auto',entry})
try {
  const stats=await page.evaluate(async()=>{
    const app=window.__CAD_APP__, {model,renderer}=app, families=new Set(), seen=new Set()
    let meshes=0,clearcoatMax=0
    for(const part of model.parts)part.object.traverse(mesh=>{
      if(!mesh.isMesh||mesh.userData.isHelper||mesh.userData.isGhost)return
      if(seen.has(mesh))throw Error('Repeated entity')
      seen.add(mesh);meshes++
      const material=mesh.material
      if(material.map&&material.normalMap&&material.roughnessMap&&material.metalnessMap&&material.aoMap&&material.bumpMap)families.add(material.map.source.uuid)
      clearcoatMax=Math.max(clearcoatMax,material.clearcoat||0)
    })
    const start=performance.now()
    let drawCalls=0,triangles=0
    for(let index=0;index<24;index++) {
      await new Promise(done=>requestAnimationFrame(done))
      app.seek(index/119)
      drawCalls=Math.max(drawCalls,renderer.info.render.calls)
      triangles=Math.max(triangles,renderer.info.render.triangles)
    }
    const renderFps=24000/(performance.now()-start)
    app.reset()
    return {meshes,drawCalls,triangles,renderFps,pbrFamilies:families.size,clearcoatMax,diagnostics:app.runDiagnostics(),systems:app.getBOMSummary()}
  })
  assert.ok(stats.diagnostics.ok&&stats.pbrFamilies>=profile.visualPolicy.pbrFamiliesMin&&stats.clearcoatMax>=profile.visualPolicy.clearcoatMin)
  assert.ok(stats.meshes&&stats.drawCalls&&stats.triangles&&stats.renderFps>0)
  const images=[],layers=[]
  for (const [name,shot] of shots) {
    await call('reset')
    await call('setLabView',true,true)
    const image=await composePanels(page,{excludeSubassemblies:['armor_turret_shell','optics_crew_hatches'],...shot},1280,720), path=`${directory}/${name}.png`
    const meta=await sharp(image).removeAlpha().png().toFile(path)
    assert.deepEqual([meta.width,meta.height,meta.channels],[1280,720,3])
    const count=await page.evaluate(()=>window.__CAD_APP__.model.parts.filter(part=>part.object.visible).length)
    const summary=await sharp(image).stats()
    assert.ok(summary.channels[0].stdev>12&&count>0,`Empty ${name}`)
    const index=images.length
    images.push({name,path,visible:count,sha256:digest(readFileSync(path)),shot})
    const left=8+index%2*648,top=8+Math.floor(index/2)*396
    layers.push({input:await sharp(path).resize(640,360).toBuffer(),left,top})
    const text=name.replaceAll('-','   /   ').toUpperCase()
    layers.push({input:Buffer.from(`<svg width="640" height="28"><text x="5" y="19" font-family="sans-serif" font-weight="bold" font-size="12" letter-spacing="1.7" fill="#e2b17f">${text}</text></svg>`),left,top:top+360})
    console.log(name,count)
  }
  await sharp({create:{width:1304,height:1592,channels:3,background:'#111417'}}).composite(layers).png().toFile(`${directory}/contact-sheet.png`)
  await call('reset')
  const cardCounts=[]
  for(const system of stats.systems) {
    const card=page.locator(`#cards [data-system="${system.id}"]`)
    await card.click()
    const visible=await page.evaluate(()=>window.__CAD_APP__.model.parts.filter(item=>item.object.visible).map(item=>item.subassemblyId))
    assert.equal(visible.length,system.count)
    assert.ok(visible.every(id=>id===system.id))
    cardCounts.push(visible.length)
  }
  await page.locator('#return').click()
  await page.keyboard.press('c')
  assert.equal((await call('getState')).mode,'cad')
  await page.locator('#search').fill('方向机小齿轮')
  await page.locator('.tree-row.child button').first().click()
  assert.equal((await call('getState')).selected,'ring-pinion')
  await page.locator('#remove').click()
  assert.equal(await call('setActuatorValue','turretYaw',1.2),false)
  await page.locator('#undo').click()
  assert.equal(await call('setActuatorValue','turretYaw',1.2),1.2)
  await page.keyboard.press('4')
  assert.equal(await page.evaluate(()=>window.__CAD_APP__.studio.state.views.length),4)
  await call('setSection',true,'x',.1)
  await call('setRenderStyle','glass')
  await call('setTheme','light_study')
  await call('reset')
  await page.setViewportSize({width:390,height:844})
  await page.locator('#cards .module-card').last().click()
  assert.equal((await call('getState')).standalone,stats.systems.at(-1).id)
  await page.setViewportSize({width:1280,height:720})
  await call('reset')
  assert.deepEqual(errors,[])
  assert.deepEqual(external,[])
  assert.doesNotMatch(gpu,/swiftshader|llvmpipe|lavapipe|software/i)
  const spatial=JSON.parse(readFileSync(`${directory}/spatial.json`))
  assert.ok(spatial.passed&&spatial.parts===stats.diagnostics.parts&&spatial.steps===100&&spatial.modelSha256===geometrySignature())
  assert.equal(build.sourceSha256,bundleSignature())
  const evidence={hardware:true,gpu,backend,profile:profile.id,offlineBytes:html.length,sha256:digest(html),...stats,images,
    cardCounts,fonts:build.coverage,external,errors,spatial:{passed:spatial.passed,report:'spatial.json',sha256:digest(readFileSync(`${directory}/spatial.json`))}}
  assert.equal(evidence.sha256,digest(readFileSync(entry)))
  const path=`${directory}/phase1-verification.json`
  writeFileSync(path+'.tmp',JSON.stringify(evidence,null,2))
  renameSync(path+'.tmp',path)
  console.log(gpu,stats.drawCalls,stats.triangles,stats.renderFps.toFixed(2),'fps',evidence.sha256)
} finally { await browser.close() }
