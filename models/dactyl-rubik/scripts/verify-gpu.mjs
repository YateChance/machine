import assert from 'node:assert/strict'
import { mkdir,writeFile,stat } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
import { session } from './browser.mjs'
import { initialPattern } from '../src/kinematics/cube.js'

const {page,browser,call,gpu,errors,externalRequests}=await session()
const report={gpu,errors,externalRequests,bytes:(await stat('dist/index.html')).size,captures:[]}
const folder='captures/.frames'
await mkdir(folder,{recursive:true})
function verifyMechanics(result) {
  assert.equal(result.revoluteCount,67)
  assert.ok(result.maxOffAxisJointAngle_rad<1e-6)
  assert.ok(result.maxPinAxisMisalignment_rad<1e-6)
  assert.equal(result.jointLimitViolations,0)
  assert.ok(result.maxLinkagePinError_mm<.01)
  assert.ok(!result.hasNaNMatrix && !result.contextLost && result.dagIsAcyclic && result.drawCalls>0)
}
async function snap(name) {
  const result=await call('runDiagnostics')
  const {cube,...diagnostics}=result
  verifyMechanics(result)
  const png=await page.screenshot({path:`captures/${name}.png`})
  const image=sharp(png), info=await image.metadata()
  assert.equal(info.width,1920);assert.equal(info.height,1080)
  const stats=await image.stats()
  assert.ok(stats.channels[0].stdev>20)
  report.captures.push({name,width:info.width,height:info.height,...diagnostics,move:cube.move,angle:cube.angle_deg,sliceCount:cube.sliceCount})
  console.log(name,result.drawCalls,cube.angle_deg)
  return result
}
try {
  assert.ok(report.bytes<=10_000_000)
  report.playback=await page.evaluate(async()=>{
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    for(let index=0;index<6;index++) await frame()
    const start=await frame()
    const frames=30
    let end=start
    for(let index=0;index<frames;index++) end=await frame()
    return {frames,elapsed_ms:+(end-start).toFixed(2),meanRafFps:+(1000*frames/(end-start)).toFixed(2)}
  })
  await call('setManualClock',true)
  await call('resetCube',initialPattern)
  report.bom=await call('getBOMSummary')
  assert.equal(report.bom.totalInstances,411)
  assert.equal(report.bom.uniquePartNumbers,85)
  await call('setCleanLabView',true)
  assert.equal((await snap('01_lab_clean_rubik_hero')).triangleCount,1260976)
  await call('triggerCubeMove','U')
  await call('stepSimulation',.9)
  const twist=await snap('02_rubik_twist_mid_turn')
  assert.equal(twist.cube.sliceCount,9)
  assert.ok(Math.abs(twist.cube.angle_deg)===45 && Math.abs(twist.tipClearances_mm[1])<.1)
  await call('stepSimulation',.9)
  await call('triggerCubeMove','X')
  await call('stepSimulation',1.06)
  const flip=await snap('03_rubik_inhand_tumble')
  assert.equal(flip.cube.sliceCount,27)
  await call('stepSimulation',1.06)
  await call('setCleanLabView',false)
  await call('setMode','assembly')
  await call('selectPart','wrist_bearing_0')
  await snap('04_cad_workbench_assembled')
  report.styles={}
  for(const style of ['xray','clay','pbr_clean','pbr_edges']) {
    await call('setRenderStyle',style)
    const {contextLost,drawCalls}=await call('runDiagnostics')
    assert.ok(!contextLost && drawCalls>0)
    assert.equal(await page.locator('#style').inputValue(),style)
    report.styles[style]=drawCalls
  }
  await call('setExplode',.55)
  await snap('05_exploded_forearm_and_hand_55')
  await call('setExplode',1)
  await snap('06_exploded_full_100')
  await call('setExplode',.96,'SUB:finger_index')
  await snap('07_subassembly_drum_or_finger_explode')
  await call('setFlatLayCatalog',true)
  verifyMechanics(await call('runDiagnostics'))
  await call('setMode','disassemble')
  await call('disassemblePart','drum_bumper',{autoPrerequisites:true,instant:true})
  const tray=await snap('08_disassembly_tray_and_ghost')
  assert.equal(tray.ghost,'drum_bumper')
  await call('assembleAll',{instant:true})
  await call('selectPart','')
  await call('setSection',{enabled:true,axis:'z',offset_mm:2,excludeFasteners:true})
  const cut=await snap('09_section_cut_drum_and_hand')
  assert.ok(cut.sectionTriangles>100)
  await call('setViewportLayout','quad')
  assert.equal((await snap('10_quad_orthographic_views')).viewports,4)
  report.dimensions=await page.locator('#annotations text').allTextContents()
  assert.deepEqual(report.dimensions,['71 mm','34 mm','154 mm'])
  await call('disassemblePart','index_pip_pin',{autoPrerequisites:true,instant:true})
  report.pinGhost=(await call('runDiagnostics')).ghost
  assert.equal(report.pinGhost,'index_pip_pin')
  await call('setMode','motion')
  assert.equal(await call('triggerCubeMove','U'),false)
  report.blocked=(await call('runDiagnostics')).blocked
  assert.ok(report.blocked.includes('index'))
  await call('disassembleAll',{instant:true})
  report.fullyRemoved=(await call('getBOMSummary')).removedCount
  assert.equal(report.fullyRemoved,report.bom.totalInstances)
  await call('assembleAll',{instant:true})
  report.reassembled=(await call('getBOMSummary')).installedCount
  assert.equal(report.reassembled,report.bom.totalInstances)
  await call('setMode','motion')
  for (const preset of ['finger_wave','precision_pinch','open_rest']) {
    await call('setMotionPreset',preset)
    await call('stepSimulation',.4)
    verifyMechanics(await call('runDiagnostics'))
  }
  for (const value of [0,1]) {
    for (const digit of ['thumb','index','middle','ring','pinky']) await call('setActuatorValue',digit,value)
    verifyMechanics(await call('runDiagnostics'))
  }
  await call('selectPart','')
  await call('resetCube',initialPattern)
  await call('triggerCubeMove','solve')
  assert.ok((await call('stepSimulation',20)).solved)
  await call('resetCube',initialPattern)
  await call('setCleanLabView',true)
  await call('setCameraPreset','pbr_macro')
  await snap('11_pbr_macro_grazing_closeup')
  assert.equal(report.captures.length,11)
  await call('setCameraPreset','lab')
  await call('triggerCubeMove','U');await call('triggerCubeMove','X')
  await page.setViewportSize({width:960,height:540})
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  for(let frame=0;frame<36;frame++) {
    await call('stepSimulation',frame===0?0:3.92/35)
    const result=await call('runDiagnostics')
    verifyMechanics(result)
    assert.ok(result.tipClearances_mm.every(gap=>gap>=0))
    await page.screenshot({path:`${folder}/${String(frame).padStart(2,'0')}.png`})
  }
  execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','10','-i',folder+'/%02d.png','-filter_complex','[0:v]split[left][right];[left]palettegen[pal];[right][pal]paletteuse=dither=bayer:bayer_scale=4','-frames:v','36','-loop','0','captures/dactyl_rubik_demo.gif'])
  report.gifFrames=(await sharp('captures/dactyl_rubik_demo.gif',{animated:true}).metadata()).pages
  assert.equal(report.gifFrames,36)
  assert.deepEqual(errors,[]);assert.deepEqual(externalRequests,[])
  report.passed=true
} catch(error) {report.failure=error.stack;throw error}
finally {
  await writeFile('captures/verification-report.json',JSON.stringify(report,null,2)+'\n')
  await browser.close()
}
