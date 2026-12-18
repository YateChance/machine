/** Experimental periodic surface exposure. Image x right, y down.
 * Heights, probe radii and coating depths are in metres. Masks are in [0,1]. */
import {type Context,noise,smooth,stream} from './kit.ts'
import {simplex} from './signals.ts'
import {edgeWear,heightBlend,relief} from './surface.ts'

/** @internal Shared bounds for the field generators and legacy material adapter. */
export function exposureGrid(ctx:Context){
  const {width:w,height:h,sizeM:[sx,sy]}=ctx
  if(![w,h].every(v=>Number.isInteger(v)&&v>=2&&v<=4096)||
     ![sx,sy].every(v=>Number.isFinite(v)&&v>0)||!Number.isSafeInteger(ctx.seed))
    throw RangeError('Expected 2..4096 pixels per axis, positive finite sizeM and an integer seed')
  return {w,h,sx,sy,n:w*h}
}

/** Periodic distribution of use on the finished tile, independent of geometry. */
export function pressureField(ctx:Context,seed=ctx.seed){
  const {w,h,sx,sy,n}=exposureGrid(ctx)
  if(!Number.isSafeInteger(seed))throw RangeError('Expected integer pressure seed')
  const random=stream(seed,'contact/pressure')
  const du=random(),dv=random()
  const cells=(size:number,pitch:number)=>Math.max(1,Math.round(size/pitch))
  const ax=cells(sx,.15),ay=cells(sy,.15),bx=cells(sx,.054),by=cells(sy,.054)
  const cx=cells(sx,.014),cy=cells(sy,.014)
  const fine=.12*smooth(1.5,3,Math.min(w/cx,h/cy))
  const pressure=new Float32Array(n)
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
    const u=(x+.5)/w+du,v=(y+.5)/h+dv
    const use=.6*simplex(u,v,ax,ay,seed)+.28*simplex(u,v,bx,by,seed^0x3761)
      +.06+fine*(noise(u,v,cx,cy,seed^0x952b)-.5)
    pressure[k]=smooth(.43,.72,use)
  }
  return pressure
}

/** Probe the target's pre-wear geometry. Supply pressureField(ctx) or a custom
 * pressure mask registered to the same tile. Zero pressure always stays zero.
 * Broad recesses are sheltered while their fine protrusions can still touch. */
export function contactFromPressure(ctx:Context,heightM:Float32Array,pressure:Float32Array,
  {strength=1,tipRadiusM=.001875}:{strength?:number;tipRadiusM?:number}={}){
  const {n}=exposureGrid(ctx)
  if(!Number.isFinite(strength)||strength<0||strength>1||!Number.isFinite(tipRadiusM)||tipRadiusM<=0)
    throw RangeError('Use strength in 0..1 and a positive finite tipRadiusM')
  const {convexity,cavity}=relief(ctx,heightM,3*tipRadiusM)
  const contact=heightBlend(ctx,cavity,convexity,pressure,.00032)
  const tips=edgeWear(ctx,heightM,{radiusM:tipRadiusM,depthM:.000095})
  for(let k=0;k<n;k++)
    contact[k]*=(.84+.16*tips[k])*(1-.76*smooth(.00005,.00024,cavity[k]))*strength
  return contact
}

type Ramp=readonly [number,number] | false
export type CoatingOptions={wear?:Ramp;penetration?:Ramp;coverage?:boolean}
const defaultWear=[0,1] as const,defaultPenetration=[1,1.05] as const

function response(ramp:Ramp,ratio:number){
  if(ramp===false)return 0
  if(!Array.isArray(ramp)||ramp.length!==2||!Number.isFinite(ramp[0])||!Number.isFinite(ramp[1])||
     ramp[0]<0||ramp[1]<=ramp[0])
    throw RangeError('Expected false or an increasing nonnegative pair of depth/thickness ratios')
  return smooth(ramp[0],ramp[1],ratio)
}

/** One sample, with local film thickness and abrasion depth at full contact.
 * Supply scalars or sample either input from your own field. depthM includes
 * overrun beyond the film. Each ramp uses depthM / thicknessM independently.
 * Set wear or penetration to false for zero response, or coverage to false
 * to keep full coverage while inspecting penetration. Channel mixing is local
 * to the material. Preserve double precision until its final output writes. */
export function coatingResponse(contact:number,thicknessM:number,abrasionM:number,
  {wear=defaultWear,penetration=defaultPenetration,coverage=true}:CoatingOptions={}){
  if(!Number.isFinite(contact)||contact<0||contact>1||!Number.isFinite(thicknessM)||thicknessM<=0||
     !Number.isFinite(abrasionM)||abrasionM<0||typeof coverage!=='boolean')
    throw RangeError('Use contact in 0..1, positive thicknessM, nonnegative abrasionM and boolean coverage')
  const depthM=contact*abrasionM,ratio=depthM/thicknessM
  const exposed=response(penetration,ratio)
  return {depthM,wear:response(wear,ratio),penetration:exposed,coverage:coverage?1-exposed:1}
}
