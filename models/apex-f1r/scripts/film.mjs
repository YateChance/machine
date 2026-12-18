import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync,statSync,writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { verifyGifLoop } from '../templates/check-fonts-and-gif.mjs'
import { session } from '../templates/browser.mjs'
import { pathToFileURL } from 'node:url'

export async function recordLoop(page,directory) {
  const width=1024,height=576,frames=120,rate=20
  const folder='.runtime/film',gifPath=`${directory}/demo.gif`
  mkdirSync(folder,{recursive:true})
  await page.setViewportSize({width,height})
  await page.evaluate(async()=>{
    const app=window.__CAD_APP__
    app.reset();app.setLabView(true,true);app.setTheme('dark_lab')
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  })
  const samples=[],contact=[]
  let opening,closing,different=0
  for(let index=0;index<frames;index++) {
    const {png,state}=await page.evaluate(progress=>{
      const app=window.__CAD_APP__
      app.seek(progress)
      const {kit,input}=app.getState()
      return {png:app.renderer.domElement.toDataURL('image/png').split(',')[1],state:{progress,kit,drsOpen:input.drsOpen,steerAngle:input.steerAngle,spin:input.wheelSpin,position:app.camera.position.toArray()}}
    },index/(frames-1))
    const frame=Buffer.from(png,'base64')
    const rgb=await sharp(frame).removeAlpha().toColourspace('srgb').raw().toBuffer()
    assert.equal(rgb.length,width*height*3)
    if(!index) opening=rgb
    else if(!rgb.equals(opening)) different++
    if(index===frames-1) closing=rgb
    writeFileSync(`${folder}/frame-${String(index).padStart(3,'0')}.rgb`,rgb)
    if(index%5===0) contact.push({input:await sharp(frame).resize(384,216).png().toBuffer(),left:index/5%4*384,top:Math.floor(index/20)*216})
    samples.push(state)
  }
  await sharp({create:{width:1536,height:1296,channels:3,background:'#111214'}}).composite(contact).png().toFile(`${directory}/motion-sheet.png`)
  const firstLastRgbEqual=opening.equals(closing)
  assert.ok(firstLastRgbEqual&&different>102)
  assert.ok(samples.some(item=>item.kit===1)&&samples.some(item=>item.drsOpen===38))
  const input=['-hide_banner','-loglevel','error','-y','-framerate',String(rate),'-f','image2','-pixel_format','rgb24','-video_size',`${width}x${height}`,'-vcodec','rawvideo','-i',`${folder}/frame-%03d.rgb`]
  let gifBytes,colors
  for(colors of [144,96,72,56,40]) {
    const palette=`${folder}/palette.png`
    execFileSync('ffmpeg',[...input,'-vf',`gblur=sigma=0.6,palettegen=max_colors=${colors}:reserve_transparent=1:stats_mode=full`,'-frames:v','1','-threads','1',palette])
    execFileSync('ffmpeg',[...input,'-i',palette,'-filter_complex','[0:v]gblur=sigma=0.6[soft];[soft][1:v]paletteuse=dither=none:diff_mode=rectangle','-loop','0',gifPath])
    gifBytes=statSync(gifPath).size
    if(gifBytes<=18e6) break
  }
  assert.ok(gifBytes<=18e6)
  const decoded=await verifyGifLoop({gifPath,expectedFrames:frames,expectedFps:rate,width,height})
  writeFileSync(`${directory}/timeline.json`,JSON.stringify(samples,null,2))
  return {...decoded,colors,firstLastRgbEqual,sourcePixelFormat:'rgb24',gifBytes,gifPath,different}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href) {
  assert.equal(process.env.CAD_GPU_LOCKED,'1')
  const {page,browser}=await session(1024,576)
  try {console.log(await recordLoop(page,'.runtime'))} finally {await browser.close()}
}
