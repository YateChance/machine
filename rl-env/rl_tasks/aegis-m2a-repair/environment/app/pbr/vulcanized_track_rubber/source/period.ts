import {stream,wrap,type Context} from './kit.ts'

/** Expand the periodic domain, never the size of each grain. The author
 * chooses which quantities scale per axis, per area, or in physical metres. */
export function extent(ctx:Context){
 const p=ctx.params.span??1
 if(!Number.isInteger(p)||p<1||p>8)throw Error('span must be an integer from 1 to 8')
 const [sx,sy]=ctx.sizeM
 return {p,area:p*p,unitM:[sx/p,sy/p] as [number,number],texelM:[sx/ctx.width,sy/ctx.height] as [number,number]}
}
export function expandSampler<A extends number[]>(p:number,fn:(u:number,v:number,nx:number,ny:number,...args:A)=>number){
 if(!Number.isSafeInteger(p)||p<1)throw Error('Expected positive integral span')
 // Keep UV in the whole expanded domain. Multiplying UV would copy old cells.
 return (u:number,v:number,nx:number,ny:number,...args:A)=>fn(u,v,nx*p,ny*p,...args)
}

/** Non-uniform row segments with an exact closing interval on the torus.
 * The same stable id must drive colour, height, surface response and debug fields. */
export function cyclicCuts(count:number,seed:number,key:string,phase=0,jitter=.35){
 if(!Number.isSafeInteger(count)||count<1||count>8192||!Number.isFinite(phase)||!Number.isFinite(jitter)||jitter<0||jitter>=1)
  throw Error('Invalid cyclicCuts parameters')
 const random=stream(seed,key)
 const edges=Float64Array.from({length:count+1},(_,i)=>!i||i===count?i:i+jitter*(random()-.5))
 const spans=Array.from({length:count},(_,i)=>(edges[i+1]-edges[i])/count)
 function at(u:number){
  const t=wrap(u-phase,1)*count
  let id=Math.min(count-1,Math.floor(t))
  if(t<edges[id])id--
  else if(id<count-1&&t>=edges[id+1])id++
  return {id,local:(t-edges[id])/(edges[id+1]-edges[id]),span:spans[id]}
 }
 return {spans,at}
}
