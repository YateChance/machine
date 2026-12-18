import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {resolve} from 'node:path'
import sharp from 'sharp'
import {buildModel} from '../src/model.js'

const shipped={ceramic:'ceramic_arctic_white',titanium:'gunmetal_brushed_titanium',teal:'emerald_teal_anodized',bronze:'phosphor_bronze_gold',carbon:'carbon_speedcube_core',rubber:'charcoal_viton_tactile'}
const limits={ceramic:[.24,.42,.04,.12],titanium:[.28,.44,.86,.96],teal:[.22,.38,.78,.92],bronze:[.18,.34,.90,.98],carbon:[.34,.52,.02,.08],rubber:[.68,.86,0,.06]}
const json=file=>JSON.parse(readFileSync(file,'utf8'))
const html=readFileSync('dist/index.html','utf8')
const assets=JSON.parse(html.match(/window\.__ASSETS__=(.*?)<\/script>/s)[1])
const localNode=resolve('.runtime/toolchain/node_modules/node-linux-x64/bin/node')
const runtime=existsSync(localNode)?localNode:process.execPath
mkdirSync('.runtime/tmp',{recursive:true})
for(const [key,id] of Object.entries(shipped))test(`${id}: fit, six lossless channels, offline rebuild`,async()=>{
  const directory=resolve('pbr/shipped',id),qa=json(directory+'/qa.json'),manifest=json(directory+'/manifest.json')
  assert.equal(qa.technical,'pass');assert.deepEqual(qa.issues,[])
  assert.equal(json(directory+'/review/rebuild.json').pass,true)
  assert.equal(qa.buildId,manifest.buildId)
  const [low,high,minimum,maximum]=limits[key]
  assert.ok(manifest.params.gloss>=low&&manifest.params.gloss<=high)
  assert.ok(manifest.params.metal>=minimum&&manifest.params.metal<=maximum)
  const work=mkdtempSync(resolve('.runtime/tmp','rebuild-'))
  try{
    execFileSync(runtime,[directory+'/source/bake.ts',work+'/output'],{cwd:directory,stdio:'pipe'})
    for(const channel of ['ao','basecolor','metallic','roughness','normal','height']){
      const file=`/master/${channel}.png`,master=readFileSync(directory+file)
      assert.ok(readFileSync(work+'/output'+file).equals(master),channel+' rebuild differs')
      assert.ok(Buffer.from(assets[key][channel],'base64').equals(master),channel+' embedded data differs')
      const info=await sharp(master).metadata()
      assert.equal(info.width,512);assert.equal(info.height,512)
      if(channel==='height')assert.equal(info.depth,'ushort')
    }
  }finally{rmSync(work,{recursive:true,force:true})}
})
test('Single-file export has no linked runtime and stays under 10 MB',()=>{
  assert.ok(Buffer.byteLength(html)<10_000_000)
  assert.doesNotMatch(html,/<(?:script|link|img)\s+[^>]*(?:src|href)=["']https?:/i)
})
test('Every physical triangle has finite, non-degenerate metric UV0',()=>{
  const model=buildModel(),geometries=new Set(model.meshes.map(solid=>solid.geometry))
  for(const geometry of geometries){
    const {uv,position}=geometry.attributes
    assert.equal(uv.count,position.count);assert.equal(uv.itemSize,2)
    for(let index=0;index<uv.count;index+=3){
      const area=(uv.getX(index+1)-uv.getX(index))*(uv.getY(index+2)-uv.getY(index))-(uv.getX(index+2)-uv.getX(index))*(uv.getY(index+1)-uv.getY(index))
      assert.ok(Number.isFinite(area)&&Math.abs(area)>1e-13,'degenerate texture projection')
    }
  }
})
