// Sample two independent fields of overlapping locks. A dyed roving can span
// several cut tufts, so changing the print never changes the mechanical pile.
import { clamp, smooth, stream, wrap, type Context } from './kit.ts'

export function lockField(ctx:Context,nap:number,scaleMm:number,dye=false) {
  const cells=(metres:number)=>Math.max(3,Math.min(384,Math.round(1000*metres/scaleMm)))
  const cols=cells(ctx.sizeM[0]),rows=cells(ctx.sizeM[1])
  const share=clamp(ctx.params.warmShare??.4)
  const next=stream(ctx.seed,dye?'wool dye':'pile crown')
  const locks=Array.from({length:cols*rows},()=>{
    const a=nap+(next()-.5)*(dye?1.9:1.4)
    // Always draw the same number of samples, including for undyed locks.
    const rank=next(),value=next()
    return {
      x:.09+.82*next(),y:.09+.82*next(),cos:Math.cos(a),sin:Math.sin(a),
      along:1/(.60+.38*next()),across:1/((dye?.39:.23)+.26*next()),
      gain:dye?(rank<share?.78+.22*value:0):.55+.45*value
    }
  })
  // The longest semiaxis is below one cell. The surrounding 3 x 3 cells
  // therefore include all candidates even at the edges of a repeated tile.
  return (u:number,v:number)=>{
    const x=(u-Math.floor(u))*cols,y=(v-Math.floor(v))*rows
    const col=Math.floor(x),row=Math.floor(y)
    let peak=0
    for(let j=row-1;j<=row+1;j++){
      const base=wrap(j,rows)*cols
      for(let i=col-1;i<=col+1;i++){
        const lock=locks[base+wrap(i,cols)]
        if(lock.gain<=peak)continue
        const dx=x-i-lock.x,dy=y-j-lock.y
        const s=(dx*lock.cos+dy*lock.sin)*lock.along
        const t=(dy*lock.cos-dx*lock.sin)*lock.across
        const r=s*s+t*t
        if(r<1)peak=Math.max(peak,lock.gain*(1-smooth(.05,1,r)))
      }
    }
    return peak
  }
}
