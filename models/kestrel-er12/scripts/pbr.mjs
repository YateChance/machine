import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile, writeFile, mkdtemp, mkdir, rm, cp } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import generate from '../pbr/generate.ts'
import { hash } from './gates.mjs'

assert.equal(process.env.CAD_GPU_LOCKED,'1')
assert.equal(process.versions.node.split('.')[0],'24')
const root=process.env.PBR_ROOT
const {version}=JSON.parse(await readFile(join(root,'package.json')))
assert.equal(version,'2.1.0')
execFileSync(process.execPath,[join(root,'selfcheck.mjs')],{stdio:'inherit'})
const {emit}=await import(join(root,'src/bake.ts'))
const materials=JSON.parse(await readFile('pbr/families.json'))
const reference='refs/kestrel_er12_hero_ref.jpg'
const check=process.argv.includes('--rebuild-check')
const report={version,node:process.versions.node,reference,referenceHash:hash(await readFile(reference)),
  generatorHash:hash(await readFile('pbr/generate.ts')),families:[],pbrRebuildDeterministic:false}
const temp=await mkdtemp('.runtime/pbr-')
const linear=value=>((parseInt(value,16)/255+.055)/1.055)**2.4
try {
  for(const [family,recipe] of materials.entries()) {
    const {id,crop,seed,color,rough,metal,reliefUm}=recipe
    const [left,top,width,height]=crop
    const pixels=await sharp(reference).extract({left,top,width,height}).greyscale().raw().toBuffer()
    const mean=pixels.reduce((total,level)=>total+level,0)/pixels.length
    const deviation=Math.sqrt(pixels.reduce((total,level)=>total+(level-mean)**2,0)/pixels.length)
    const grain=Math.min(.27,Math.max(.058,deviation/Math.max(mean,1)*1.12))*(id==='copper'?.42:1)
    const [red,green,blue]=color.match(/../g).map(linear)
    const params={family,red,green,blue,rough,metal,grain,reliefUm}
    const context={width:512,height:512,seed,sizeM:[.032,.032],params}
    const first=join(temp,id),second=join(temp,`${id}-rebuild`)
    const result=emit(first,context,generate(context),false)
    if(check) {
      const repeat=emit(second,context,generate(context),false)
      assert.deepEqual(repeat,result)
      for(const file of Object.keys(result.files)) {
        assert.ok((await readFile(join(first,file))).equals(await readFile(join(second,file))),`${id}: ${file}`)
      }
    }
    const destination=join('pbr',id)
    await mkdir(destination,{recursive:true})
    await cp(join(first,'master'),join(destination,'master'),{recursive:true})
    await writeFile(join(destination,'brief.json'),JSON.stringify(context,null,2))
    const maps={}
    for(const channel of ['basecolor','normal','orm']) {
      const encode=folder=>sharp(join(folder,`game/${channel}.png`)).webp({quality:channel==='normal'?95:87,effort:6,smartSubsample:true}).toBuffer()
      const bytes=await encode(first)
      if(check) assert.ok(bytes.equals(await encode(second)))
      const path=join(destination,`${channel}.webp`)
      await writeFile(path,bytes)
      maps[channel]={path,bytes:bytes.length,sha256:hash(bytes)}
    }
    report.families.push({id,context,crop,luminance:{mean,deviation},...result,maps})
    console.log(id,Object.values(maps).reduce((total,map)=>total+map.bytes,0),'bytes')
  }
  report.pbrRebuildDeterministic=check
  await writeFile('pbr/manifest.json',JSON.stringify(report,null,2))
} finally { await rm(temp,{recursive:true,force:true}) }
