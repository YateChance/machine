import type {Context, Surface} from './kit.ts'
import {clamp,smooth} from './kit.ts'
import {sampleDetail,sampleMask,sampleOf} from './sampling.ts'
import paintBoards from './boards.ts'

// Geometry and coating layout are independent of the photo. Sample only the
// colour variation of intact and weathered paint, not highlights or occlusion.
export default function generate(ctx:Context):Surface{
  const s=paintBoards(ctx), coat=s.debug!.coat
  const q=sampleOf(ctx), detail=sampleDetail(ctx,11)
  // Low-blue flecks are a colour selector, not proof of moss or bare wood.
  // Derive this mask in SOURCE space before applying the exact RGB mapping.
  const flecks=sampleMask(ctx,Float32Array.from({length:q.sourceWidth*q.sourceHeight},(_,i)=>{
    const green=q.source[3*i+1],blue=q.source[3*i+2]
    return smooth(2,18,green-blue)
  }))
  const amount=clamp(ctx.params.sampleGain??.72)
  const coverage=new Float32Array(detail.length)
  for(let i=0;i<detail.length;i++){
    const a=amount*coat[i]
    const contrast=detail[i]*a
    coverage[i]=coat[i]*flecks[i]
    const tint=flecks[i]*a
    const j=i*3
    s.baseColorLinear[j]=clamp(s.baseColorLinear[j]*(1+contrast-.11*tint))
    s.baseColorLinear[j+1]=clamp(s.baseColorLinear[j+1]*(1+contrast-.06*tint))
    s.baseColorLinear[j+2]=clamp(s.baseColorLinear[j+2]*(1+contrast-.24*tint))
    // A weathering hypothesis, independently editable. Never use raw luma as height.
    s.roughness[i]=clamp(s.roughness[i]+.045*tint)
  }
  s.debug!.flecks=coverage
  s.debug!.sampleDetail=detail.map(d=>.5+.5*d)
  return s
}
