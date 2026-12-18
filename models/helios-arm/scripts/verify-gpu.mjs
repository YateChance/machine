import assert from 'node:assert/strict'
import {mkdir,writeFile,stat,readFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {session} from './browser.mjs'

const {page,call,browser,gpu,errors,external}=await session()
const directory='captures',frames=directory+'/frames'
await mkdir(frames,{recursive:true})
const stats=await stat('dist/index.html')
assert.ok(stats.size<10_000_000)
const report={gpu,bytes:stats.size,sha256:createHash('sha256').update(await readFile('dist/index.html')).digest('hex'),bom:await call('getBOMSummary'),stills:[],errors,external}
const check=async()=>{
  const result=await call('runDiagnostics')
  assert.equal(result.hasNaNMatrix,false)
  assert.ok(result.dagIsAcyclic&&result.maxOffAxisJointAngle_rad<1e-6&&result.maxPinAxisMisalignment_rad<1e-6&&result.maxLinkagePinError_mm<.01)
  assert.equal(result.jointLimitViolations,0)
  assert.equal(result.uv.degenerate,0)
  return result
}
async function shot(name) {
  const diagnostics=await check()
  const path=`${directory}/${name}.png`
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(image=>image.decode()))})
  const buffer=await page.screenshot({path})
  assert.equal(buffer.readUInt32BE(16),1920);assert.equal(buffer.readUInt32BE(20),1080)
  const state=await call('getState')
  report.stills.push({name,diagnostics,pose:state.pose,mode:state.mode,layout:state.layout,camera:state.camera,hash:createHash('sha256').update(buffer).digest('hex')})
  console.log(name,buffer.length)
}
try {
  console.log(gpu)
  assert.ok(report.bom.totalInstances>=290&&report.bom.uniquePartNumbers>=34)
  assert.ok((await call('getState')).playing)
  await call('seek',.26)
  await call('setLabView',true,true)
  await shot('01_lab_clean_helios_hero')
  await call('seek',.406)
  await call('setCameraPreset','unlock')
  assert.equal((await call('getState')).pose.twist,60)
  await shot('02_bayonet_ring_twist_unlock')
  await call('seek',.6)
  await call('setCameraPreset','inspect')
  assert.equal((await check()).stroke_mm,42)
  await shot('03_gyro_core_extracted_inspect')
  await call('seek',.26)
  await page.keyboard.press('c')
  assert.equal((await call('getState')).lab,false)
  await shot('04_cad_workbench_assembled')
  await call('setExplode',.55)
  await shot('05_exploded_stage3_half')
  await call('setExplode',1)
  await shot('06_exploded_full_100')
  await call('setExplode',1,'SUB:gyro_core')
  await call('selectPart','gimbal_outer')
  await shot('07_subassembly_local_explode')
  await call('setFlatLayCatalog',true)
  assert.ok((await call('getState')).flat)
  await call('setMode','disassemble')
  await call('disassemblePart','sapphire',{instant:true,autoPrerequisites:true})
  assert.equal((await call('getBOMSummary')).removedCount,6)
  await call('selectPart','sapphire')
  await shot('08_disassembly_tray_and_ghost')
  await call('assembleAll',{instant:true})
  await call('selectPart','bevel_2')
  await call('setSection',{axis:'z',offset_mm:1,excludeFasteners:true})
  assert.ok((await check()).section.capTriangles>100)
  await shot('09_section_cut_fasteners_intact')
  await call('setViewportLayout','quad')
  assert.equal(await page.locator('.dimension').count(),3)
  await shot('10_quad_orthographic_views')
  await call('setLabView',true,true)
  await call('setCameraPreset','knuckle_macro')
  await shot('11_pbr_macro_grazing_closeup')
  await call('setMode','disassemble')
  await call('disassembleAll',{instant:true})
  assert.equal((await call('getBOMSummary')).installedCount,0)
  await call('assembleAll',{instant:true})
  assert.equal((await call('getBOMSummary')).removedCount,0)
  await call('disassemblePart','pinion_15',{instant:true,autoPrerequisites:true})
  await call('setMode','motion');await call('seek',0)
  assert.deepEqual((await check()).brokenChains,['J1'])
  await call('assembleAll',{instant:true})
  assert.deepEqual((await check()).brokenChains,[])
  await call('setLabView',true,true)
  for(let index=0;index<36;index++) {
    await call('seek',index/36)
    const png=await page.screenshot()
    await sharp(png).resize(960,540).png().toFile(`${frames}/${String(index).padStart(2,'0')}.png`)
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[])
} finally {await browser.close()}
const gif=`${directory}/helios_bayonet_demo.gif`
execFileSync('ffmpeg',['-y','-loglevel','error','-filter_complex_threads','1','-framerate','5','-i',frames+'/%02d.png','-filter_complex','[0:v]split[one][two];[one]palettegen=stats_mode=diff[palette];[two][palette]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle','-loop','0',gif])
report.frames=(await sharp(gif,{animated:true}).metadata()).pages
assert.equal(report.frames,36)
await writeFile(directory+'/gpu.json',JSON.stringify(report,null,2)+'\n')
console.log('Validated',report.stills.length,'stills and',report.frames,'frames')
