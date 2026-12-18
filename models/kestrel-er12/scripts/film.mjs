import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, open, readFile, rm, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { verifyGifLoop } from '../templates/check-fonts-and-gif.mjs'
import { hash } from './gates.mjs'

function capture(time) {
  const api=window.__CAD_APP__
  if(!api.seek(time)) throw Error('Film seek rejected')
  const {camera,model,renderer}=api
  const projection=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse)
  const matrix=projection.clone()
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity,nearest=Infinity,farthest=-Infinity
  for(const {object,mesh} of model.parts) {
    if(!object.visible || !mesh.visible) throw Error(`Hidden part: ${object.name}`)
    const transform=matrix.multiplyMatrices(projection,mesh.matrixWorld).elements
    const vertices=mesh.geometry.attributes.position.array
    for(let cursor=0;cursor<vertices.length;cursor+=3) {
      const along=vertices[cursor],rise=vertices[cursor+1],across=vertices[cursor+2]
      const inverse=1/(transform[3]*along+transform[7]*rise+transform[11]*across+transform[15])
      const horizontal=(transform[0]*along+transform[4]*rise+transform[8]*across+transform[12])*inverse
      const vertical=(transform[1]*along+transform[5]*rise+transform[9]*across+transform[13])*inverse
      const depth=(transform[2]*along+transform[6]*rise+transform[10]*across+transform[14])*inverse
      left=Math.min(left,horizontal);right=Math.max(right,horizontal)
      top=Math.max(top,vertical);bottom=Math.min(bottom,vertical)
      nearest=Math.min(nearest,depth);farthest=Math.max(farthest,depth)
    }
  }
  const {azimuth,elevation,input,explode}=api.getState()
  return {bounds:[left,right,bottom,top,nearest,farthest],input,explode,azimuth,elevation,
    image:renderer.domElement.toDataURL('image/png').split(',')[1]}
}

export async function film(page,dir) {
  const width=1024,height=576,frames=120,fps=20
  const scratch=await mkdtemp('.runtime/film-')
  const gifPath=`${dir}/demo.gif`,palette=`${scratch}/palette.png`,rgb=`${scratch}/demo.rgb`
  const ffmpeg=(...args)=>execFileSync('ffmpeg',['-y','-loglevel','error','-filter_threads','1','-filter_complex_threads','1',
    '-f','rawvideo','-pixel_format','rgb24','-video_size',`${width}x${height}`,'-framerate',String(fps),'-i',rgb,...args])
  await page.setViewportSize({width,height})
  await page.evaluate(()=>{
    const api=window.__CAD_APP__
    api.play(false);api.reset();api.setLabView(true,true);api.setRenderStyle('pbr_clean');api.setTheme('dark_lab')
  })
  const samples=[],thumbnails=[]
  try {
    const source=await open(rgb,'w')
    try {
      for(let index=0;index<frames;index++) {
        const {image,...state}=await page.evaluate(capture,index/(frames-1))
        const png=Buffer.from(image,'base64')
        const bytes=await sharp(png).removeAlpha().toColourspace('srgb').raw({depth:'uchar'}).toBuffer()
        assert.equal(bytes.length,width*height*3)
        await source.writeFile(bytes)
        samples.push({index,...state,rgbHash:hash(bytes)})
        if(index%5===0) thumbnails.push({input:await sharp(png).resize(320,180).png().toBuffer(),left:index/5%4*320,top:Math.floor(index/20)*180})
      }
    } finally { await source.close() }
    await writeFile(`${dir}/timeline.json`,JSON.stringify(samples,null,2))
    await sharp({create:{width:1280,height:1080,channels:3,background:'#1d1d1e'}}).composite(thumbnails).png().toFile(`${dir}/motion_sheet.png`)
    const firstLastRgbEqual=samples[0].rgbHash===samples.at(-1).rgbHash
    const margin=Math.min(...samples.map(frame=>1-Math.max(...frame.bounds.slice(0,4).map(Math.abs))))
    assert.ok(firstLastRgbEqual && new Set(samples.map(frame=>frame.rgbHash)).size===119,'Invalid loop or frozen source')
    assert.ok(margin>.055 && samples.every(frame=>frame.bounds.every(value=>Math.abs(value)<1)),`Frustum margin ${margin}`)
    ffmpeg('-vf','palettegen=stats_mode=full:max_colors=256:reserve_transparent=0','-frames:v','1','-update','1',palette)
    let gif,dither
    for(dither of ['bayer:bayer_scale=4','bayer:bayer_scale=5','none']) {
      ffmpeg('-i',palette,'-filter_complex',`[0:v][1:v]paletteuse=dither=${dither}`,'-loop','0',gifPath)
      gif=await readFile(gifPath)
      if(gif.length<=18_000_000) break
    }
    assert.ok(gif.length<=18_000_000,`GIF exceeds budget: ${gif.length}`)
    const decoded=await verifyGifLoop({gifPath,expectedFrames:frames,expectedFps:fps,width,height})
    return {...decoded,gif:gifPath,gifBytes:gif.length,gifSha256:hash(gif),sourcePixelFormat:'rgb24',firstLastRgbEqual,
      dither,infiniteLoop:true,projectedMarginNdc:margin,timeline:`${dir}/timeline.json`,motionSheet:`${dir}/motion_sheet.png`}
  } finally { await rm(scratch,{recursive:true,force:true}) }
}
