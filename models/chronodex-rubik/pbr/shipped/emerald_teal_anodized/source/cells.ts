/** Periodic elliptical cells in metres. Image coordinates: +u right, +v down. */
import {stream,wrap,type Context} from './kit.ts'

export type CellOptions={cols:number;rows:number;maxAspect?:number;seed?:number}

/** Build once, then supply a tangent (radians clockwise from +x) and aspect
 * at each query. A varying metric must itself repeat for seamless output.
 * IDs index the unpadded grid in row-major order. F1/F2 count repeated sites,
 * so two copies may have the same ID. gapM is F2-F1, not an exact edge SDF.
 * The metric has eigenvalues 1/aspect and aspect, preserving area. */
export function ellipticalCells(ctx:Context,{cols,rows,maxAspect=3,seed=ctx.seed}:CellOptions){
  const [sx,sy]=ctx.sizeM
  if(![ctx.width,ctx.height].every(n=>Number.isInteger(n)&&n>=1&&n<=4096)||
     ![cols,rows].every(n=>Number.isInteger(n)&&n>=1&&n<=65536)||cols*rows>500000||
     !Number.isSafeInteger(seed)||!Number.isFinite(maxAspect)||maxAspect<1||maxAspect>3)
    throw RangeError('Use 1..4096 pixels per axis, up to 500000 sites (1..65536 per axis), an integer seed and aspect 1..3.')
  const dx=sx/cols,dy=sy/rows
  if(ctx.sizeM.length!==2||![sx,sy].every(n=>Number.isFinite(n)&&n>0)||
     Math.min(dx,dy)**4===0||!Number.isFinite((8*Math.max(sx,sy))**4))
    throw RangeError('Invalid physical cell size')

  // The current cell and the nearer horizontal neighbour guarantee two sites
  // within B in Euclidean distance. No site beyond maxAspect*B can win.
  const B=Math.hypot(1.425*dx,.925*dy)
  const mx=Math.ceil(maxAspect*B/dx),my=Math.ceil(maxAspect*B/dy),stride=cols+2*mx
  const n=stride*(rows+2*my)
  if(Math.max(mx,my)>128||n>4_000_000)
    throw RangeError('Excessive cell search area. Reduce grid size or physical elongation.')
  const rng=stream(seed,'cells/sites'),labels=stream(seed,'cells/values')
  const xs=new Float64Array(n),ys=new Float64Array(n),ids=new Uint32Array(n)
  const values=new Float32Array(cols*rows)
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const k=(j+my)*stride+i+mx
    xs[k]=(i+.075+.85*rng())*dx
    ys[k]=(j+.075+.85*rng())*dy
    ids[k]=j*cols+i
    values[ids[k]]=labels()
  }
  const offsets:{index:number,lower:number}[]=[]
  for(let j=-my;j<=my;j++)for(let i=-mx;i<=mx;i++){
    const lower=(Math.max(0,Math.abs(i)-1)*dx)**2+(Math.max(0,Math.abs(j)-1)*dy)**2
    if(lower<=(maxAspect*B)**2)offsets.push({index:j*stride+i,lower})
  }
  offsets.sort((a,b)=>a.lower-b.lower)
  for(let j=-my;j<rows+my;j++)for(let i=-mx;i<cols+mx;i++){
    if(j>=0&&j<rows&&i>=0&&i<cols)continue
    const x=wrap(i,cols),y=wrap(j,rows),k=(j+my)*stride+i+mx,m=(y+my)*stride+x+mx
    xs[k]=xs[m]+(i-x)*dx
    ys[k]=ys[m]+(j-y)*dy
    ids[k]=ids[m]
  }
  return (u:number,v:number,angleRad=0,aspect=1)=>{
    if(!Number.isFinite(u)||!Number.isFinite(v)||!Number.isFinite(angleRad)||
       !Number.isFinite(aspect)||aspect<1||aspect>maxAspect)
      throw RangeError('Use finite coordinates and angleRad, and aspect within 1..maxAspect.')
    const x=(u-Math.floor(u))*cols,y=(v-Math.floor(v))*rows
    const index=(Math.min(rows-1,Math.floor(y))+my)*stride+Math.min(cols-1,Math.floor(x))+mx
    const a=Math.cos(angleRad),b=Math.sin(angleRad),px=x*dx,py=y*dy
    let first=Infinity,second=Infinity,id=0,secondId=0
    for(const off of offsets){
      if(off.lower>second*aspect)break
      const k=index+off.index,X=px-xs[k],Y=py-ys[k]
      const d=(X*a+Y*b)**2/aspect+(Y*a-X*b)**2*aspect
      if(d<first||(d===first&&ids[k]<id)){
        second=first;secondId=id;first=d;id=ids[k]
      }else if(d<second||(d===second&&ids[k]<secondId)){
        second=d;secondId=ids[k]
      }
    }
    const f1M=Math.sqrt(first),f2M=Math.sqrt(second)
    return {id,secondId,variation:values[id],f1M,f2M,gapM:f2M-f1M,angleRad}
  }
}
