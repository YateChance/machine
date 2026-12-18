/** Self-contained CPU baker. The distributed source needs only Node >=24. */
import { createHash } from 'node:crypto'
import { crc32, deflateSync } from 'node:zlib'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { normals, occlusion, type Context, type Surface, type Generate } from './kit.ts'

export const digest=(b:string|Uint8Array)=>createHash('sha256').update(b).digest('hex')
export const json=(p:string,o:unknown)=>writeFileSync(p,JSON.stringify(o,null,2)+'\n')
export const load=(p:string)=>JSON.parse(readFileSync(p,'utf8'))
export const srgb=(t:number)=>t<=.0031308?12.92*t:1.055*t**(1/2.4)-.055

function chunk(tag:string,payload:Buffer) {
  const out=Buffer.alloc(12+payload.length)
  out.writeUInt32BE(payload.length)
  out.write(tag,4,'ascii')
  payload.copy(out,8)
  out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4)
  return out
}
/** Filter Sub, fixed rows, big-endian 16-bit samples. No gAMA on data maps. */
export function png(w:number,h:number,values:Uint8Array|Uint16Array,rgb=false,color=false) {
  const depth=values.BYTES_PER_ELEMENT
  const nc=rgb?3:1,bpp=depth*nc,stride=w*bpp
  if(values.length!==w*h*nc)throw Error('invalid PNG size')
  const ihdr=Buffer.alloc(13)
  ihdr.writeUInt32BE(w);ihdr.writeUInt32BE(h,4);ihdr[8]=depth*8;ihdr[9]=rgb?2:0
  const buf=Buffer.allocUnsafe(h*(stride+1))
  for(let y=0,p=0,i=0;y<h;y++){
    buf[p++]=1
    for(let j=0;j<w*nc;j++,i++){
      const left=j<nc?0:values[i-nc]
      if(depth===2)buf[p++]=(values[i]>>>8)-(left>>>8)
      buf[p++]=values[i]-left
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',ihdr),
    ...(color?[chunk('sRGB',Buffer.of(0))]:[]),chunk('IDAT',deflateSync(buf,{level:5})),chunk('IEND',Buffer.alloc(0))])
}
function bounds(name:string,field:Float32Array,length:number,min=0,max=1) {
  if(!(field instanceof Float32Array)||field.length!==length)throw Error(name+': wrong type or length')
  let lo=Infinity,hi=-Infinity
  for(let i=0;i<length;i++){
    const v=field[i]
    if(!Number.isFinite(v)||v<min||v>max)throw Error(name+'['+i+'] out of bounds: '+v)
    if(v<lo)lo=v
    if(v>hi)hi=v
  }
  return {lo,hi}
}
export function validate(c:Context){
  if(![c.width,c.height].every(n=>Number.isInteger(n)&&n>=4&&n<=4096)
    ||c.sizeM?.length!==2||!c.sizeM.every(n=>Number.isFinite(n)&&n>0)
    ||!Number.isSafeInteger(c.seed)||!c.params||Array.isArray(c.params)||typeof c.params!=='object'
    ||!Object.values(c.params).every(Number.isFinite)) throw Error('Expected 4–4096 px, positive sizeM, integer seed, numeric params')
}
export function emit(dir:string,ctx:Context,s:Surface,debug:boolean) {
  validate(ctx)
  const {width:w,height:h}=ctx,n=w*h
  bounds('baseColorLinear',s.baseColorLinear,n*3)
  bounds('roughness',s.roughness,n);bounds('metallic',s.metallic,n)
  const {lo,hi}=bounds('heightM',s.heightM,n,-Infinity,Infinity)
  if(s.detailNormalTS)bounds('detailNormalTS',s.detailNormalTS,n*3,-1,1)
  const normal=normals(s.heightM,ctx,s.detailNormalTS)
  const ao=s.ao??occlusion(s.heightM,ctx)
  bounds('ao',ao,n)
  const toByte=(x:number)=>Math.round(x*255)
  const rgb=Uint8Array.from(s.baseColorLinear,x=>toByte(srgb(x)))
  const orm=new Uint8Array(n*3)
  const files:Record<string,string>={}
  function save(file:string,bytes:Buffer) {
    writeFileSync(join(dir,file),bytes)
    files[file]=digest(bytes)
  }
  for(const sub of ['master','game','review/fields'])mkdirSync(join(dir,sub),{recursive:true})
  for(const [name,data] of [['basecolor',rgb],['normal',Uint8Array.from(normal,x=>toByte(.5*x+.5))]] as const){
    const image=png(w,h,data,true,name==='basecolor')
    for(const folder of ['game','master'])save(folder+'/'+name+'.png',image)
  }
  const u16=Uint16Array.from(s.heightM,v=>Math.round((v-lo)/(hi-lo||1)*65535))
  save('master/height.png',png(w,h,u16))
  for(const [index,[key,plane]] of ([['ao',ao],['roughness',s.roughness],['metallic',s.metallic]] as const).entries()){
    const data=Uint8Array.from(plane,toByte)
    for(let i=0;i<n;i++)orm[3*i+index]=data[i]
    save('master/'+key+'.png',png(w,h,data))
  }
  save('game/orm.png',png(w,h,orm,true))
  if(debug)for(const [key,plane] of Object.entries(s.debug??{})){
    if(!/^[a-zA-Z][\w-]*$/.test(key))throw Error('Bad debug name: '+key)
    bounds(key,plane,n)
    save('review/fields/'+key+'.png',png(w,h,Uint8Array.from(plane,toByte)))
  }
  return {files,heightEncoding:{offsetM:lo,spanM:hi-lo,depth:16},
    normal:s.detailNormalTS?'height+detail':'height',ao:s.ao?'supplied':'horizon, 8 directions, 0.035 m'}
}
export type Job = Context & {debug:boolean,buildId:string,sourceHashes:Record<string,string>}
export type SamplingRecord={patch:number;overlap:number;seed:number;patches:number;hashes:Record<string,string>}
export async function run(source:string,dest:string) {
  const job=load(join(source,'job.json')) as Job
  const {width,height,sizeM,params,seed}=job
  const ctx={width,height,sizeM,params,seed}
  validate(ctx)
  const t=performance.now()
  const brief=load(join(source,'brief.json'))
  const input=brief.input as 'text'|'guided'|'sampled'
  let sampling:SamplingRecord|undefined,accessed=false
  const material=structuredClone(ctx)
  if(input==='sampled'){
    for(const file of ['sample.json','sample.rgb','sampling.ts','quilt.ts']){
      const path=join(source,file)
      if(!existsSync(path))throw Error('Missing sampled dependency: '+file)
      if(digest(readFileSync(path))!==job.sourceHashes[file])throw Error('Changed sampled dependency: '+file)
    }
    const engine=await import(pathToFileURL(join(source,'sampling.ts')).href)
    const sample=engine.readSample(source,brief.reference.sha256)
    const {patch,overlap,seed:sampleSeed}=sample.spec.options
    const hashes:Record<string,string>={}
    mkdirSync(join(dest,'review/sample'),{recursive:true})
    const proof:Record<string,Buffer>=engine.evidence(sample,png)
    for(const [name,content] of Object.entries(proof)){
      const file='review/sample/'+name
      writeFileSync(join(dest,file),content)
      hashes[file]=digest(content)
    }
    sampling={patch,overlap,seed:sampleSeed,patches:sample.patches.length,hashes}
    Object.defineProperty(material,'sample',{enumerable:true,get(){accessed=true;return sample}})
  }
  const generate:Generate=(await import(pathToFileURL(join(source,'generate.ts')).href)).default
  const s=await generate(material)
  if(sampling&&!accessed)throw Error('Sampled input unused. Use sampleDetail(ctx), sampleColor(ctx) or sampleMask(ctx, mask), or choose guided mode.')
  const seconds=(performance.now()-t)/1000
  const maps=emit(dest,ctx,s,job.debug)
  const manifest={schema:1,...job,...maps,generatedSeconds:+seconds.toFixed(3),node:process.version,
    input,sampling,coordinates:'pixel centres; row 0 at top, v=1; tangent +Y; tile both axes',
    channels:{basecolor:'RGB8 sRGB',normal:'RGB8 data',height:'gray16 unsigned normalized',
      roughness:'gray8 perceptual',metallic:'gray8',ao:'gray8 1=open',orm:'RGB8 AO / roughness / metallic'}}
  json(join(dest,'manifest.json'),manifest)
  return manifest
}
export type Manifest=Awaited<ReturnType<typeof run>>

// Inside a source snapshot: node bake.ts ../new-output
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const dest=resolve(process.argv[2]??'rebuilt')
  if(existsSync(dest)) throw Error('Choose a new output directory')
  await run(import.meta.dirname,dest)
  console.log('Rebuilt',dest)
}
