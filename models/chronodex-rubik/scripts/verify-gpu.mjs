import {session} from './browser.mjs'
import fs from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const {page,browser,gpu,errors,external,call}=await session()
const shots=[]
const shot=async name=>{
  const filename=`captures/${name}.png`
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await page.evaluate(()=>{const canvas=document.querySelector('#view'),box=canvas.getBoundingClientRect();return box.width>600&&box.height>550&&box.bottom<=innerHeight+1&&document.elementsFromPoint(innerWidth/2,innerHeight/2).includes(canvas)}),true)
  await page.screenshot({path:filename})
  const {width,height}=await sharp(filename).metadata()
  assert.deepEqual([width,height],[1920,1080])
  shots.push(filename);console.log(name)
}
try{
  console.log(gpu)
  await call('play',false)
  await call('setLabView',true,true)
  await call('seek',2/18)
  const mechanics=await call('runDiagnostics')
  assert.ok(mechanics.ok,JSON.stringify(mechanics))
  await shot('01_lab_clean_rubik_hero')
  await call('setCameraPreset','hand')
  const turning=await call('seek',.5/18)
  assert.equal(turning.activeCount,9);assert.ok(Math.abs(Math.abs(turning.angleDeg)-45)<.001)
  await shot('02_rubik_twist_mid_turn')
  const tumble=await call('seek',3.5/18)
  assert.equal(tumble.activeCount,27)
  await shot('03_rubik_inhand_tumble')
  await call('seek',3/18);await call('setMode','inspect')
  await shot('04_cad_workbench_assembled')
  await call('setExplode',.55)
  await shot('05_exploded_stage3_half')
  await call('setExplode',1)
  await shot('06_exploded_full_100')
  await call('setExplode',.78,'octa_forearm_bay')
  await shot('07_subassembly_local_explode')
  await call('setFlatLayCatalog',true);assert.ok((await call('getState')).flat)
  await call('setMode','disassembly')
  const locked=await call('disassemblePart','window0')
  assert.equal(locked.ok,false);assert.equal(locked.blockedBy.length,4)
  assert.equal((await call('disassemblePart','window0',true)).changed.length,5)
  await shot('08_disassembly_tray_and_ghost')
  await call('assembleAll')
  await call('disassemblePart','index_pip_pin',true);await call('setMode','motion')
  const fault=await call('triggerCubeMove','U')
  assert.equal(fault.ok,false);assert.ok(fault.brokenChains.some(chain=>chain.key==='index'))
  await call('assembleAll');await call('setMode','motion')
  assert.ok((await call('triggerCubeMove','U',{instant:true})).ok)
  await call('seek',3/18);await call('selectPart','front_frame');await call('setSection','z',0,true)
  await shot('09_section_cut_fasteners_intact')
  await call('setMode','quad');assert.equal((await call('getState')).viewportCount,4)
  await shot('10_quad_orthographic_views')
  await call('setLabView',true,true);await call('seek',.5/18);await call('setCameraPreset','macro')
  await shot('11_pbr_macro_grazing_closeup')
  const solved=await call('seek',1);assert.ok(solved.solved)
  await call('setCameraPreset','hero')
  const timings=await page.evaluate(async()=>{
    const start=performance.now()
    for(let index=0;index<24;index++){
      window.__CAD_APP__.seek(index/24)
      await new Promise(resolve=>requestAnimationFrame(resolve))
    }
    return {frames:24,wall_ms:performance.now()-start}
  })
  if(!process.argv.includes('--still')){
    await fs.mkdir('captures/frames',{recursive:true})
    await page.setViewportSize({width:1024,height:576})
    await call('setCameraPreset','hero')
    for(let index=0;index<120;index++){
      await call('seek',index/120)
      await page.screenshot({path:`captures/frames/${String(index).padStart(3,'0')}.png`})
      if(index%30===0)console.log('GIF',index)
    }
    execFileSync('ffmpeg',['-v','error','-y','-framerate','20','-i','captures/frames/%03d.png','-filter_complex','[0:v]split[original][swatch];[swatch]palettegen=stats_mode=diff:max_colors=256[palette];[original][palette]paletteuse=dither=sierra2_4a:diff_mode=rectangle','-loop','0','captures/chronodex_rubik_demo.gif'])
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[])
  await fs.writeFile('docs/gpu.json',JSON.stringify({gpu,errors,external,shots,mechanics,timings,summary:await call('getBOMSummary')},null,2))
  console.log(timings)
}finally{await browser.close()}
