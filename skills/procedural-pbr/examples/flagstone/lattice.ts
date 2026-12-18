// A periodic value lattice with replicated end knots. The same seed gives
// identical knot values at all output sizes. Fade unresolved bands to their mean.
import { smooth, stream, type Context } from './kit.ts'

export function lattice(ctx:Context, cols:number, rows:number, salt:number) {
  const pitch=Math.min(ctx.width/cols,ctx.height/rows)
  const gain=smooth(.42,1.95,pitch)
  if(!gain)return (_u:number,_v:number)=>0
  const stride=cols+1, values=new Float32Array(stride*(rows+1))
  const next=stream(ctx.seed,'lattice/'+salt)
  for(let j=0;j<rows;j++){
    const k=j*stride
    for(let i=0;i<cols;i++)values[k+i]=(next()-.5)*gain
    values[k+cols]=values[k]
  }
  values.set(values.subarray(0,stride),rows*stride)
  return (u:number,v:number)=>{
    const x=(u-Math.floor(u))*cols, y=(v-Math.floor(v))*rows
    const i=Math.floor(x), j=Math.floor(y), k=j*stride+i
    const dx=x-i, dy=y-j, a=dx*dx*(3-2*dx), b=dy*dy*(3-2*dy)
    const top=values[k]+a*(values[k+1]-values[k])
    const bottom=values[k+stride]+a*(values[k+stride+1]-values[k+stride])
    return top+b*(bottom-top)
  }
}

export function linear(rgb:readonly number[]) {
  return rgb.map(value=>{
    const s=value/255
    return s<=.04045?s/12.92:((s+.055)/1.055)**2.4
  })
}
