/** Periodic signals on an axis-aligned tile. All physical lengths are metres.
 * No file IO or rendering dependencies. Use signed channels for tangent normals. */
import {smooth} from './kit.ts'

type Pair=readonly [number,number]
type Grid={width:number;height:number;sizeM:Pair}
type ScaleOptions={fineM?:number;coarseM?:number;minSd?:number}
type WeightOptions={screenPx?:number|Pair;transition?:Pair;angleRad?:number}

function pair(v:number|Pair,label:string):Pair{
  if(typeof v==='number')v=[v,v]
  if(!Array.isArray(v)||v.length!==2||![v[0],v[1]].every(n=>Number.isFinite(n)&&n>0))
    throw Error('Expected positive '+label+' or [x,y]')
  return v
}
function texels(c:Grid):[number,number]{
  if(![c.width,c.height].every(n=>Number.isSafeInteger(n)&&n>=4)||!Array.isArray(c.sizeM))
    throw Error('Expected width and height >=4 and sizeM in metres')
  const [sx,sy]=pair(c.sizeM,'tile dimensions')
  const x=sx/c.width,y=sy/c.height
  if(!(x>0&&y>0))throw Error('Invalid texel spacing')
  return [x,y]
}

/** Amplitude gain for one octave. Give its shortest period on each principal
 * axis. An optional projected size is the extent of ONE tile, in screen pixels.
 * angleRad is measured clockwise from the positive image x axis. */
export function detailWeight(c:Grid,periodM:number|Pair,opts:WeightOptions={}):number{
  const [a,b]=pair(periodM,'periodM')
  const [start,full]=pair(opts.transition??[2,4],'transition')
  const angle=opts.angleRad??0
  if(!Number.isFinite(angle)||start<2||full<=start)throw Error('Use a finite angle and 2 <= start < full')
  let [dx,dy]=texels(c)
  if(opts.screenPx!==undefined){
    const [px,py]=pair(opts.screenPx,'screenPx')
    dx=Math.max(dx,c.sizeM[0]/px)
    dy=Math.max(dy,c.sizeM[1]/py)
  }
  // Projection of a rotated elliptical bandwidth onto the two sampling axes.
  const co=Math.cos(angle),si=Math.sin(angle)
  const fx=Math.hypot(co/a,si/b),fy=Math.hypot(si/a,co/b)
  return smooth(start,full,1/Math.max(dx*fx,dy*fy))
}

/** Measure *only* a resolved, isolated detail height (metres) at its source
 * resolution. Centred differences match kit.normals. A mask includes each
 * stencil only to the extent that every contributing texel is inside. */
export function detailSlopeRms(c:Grid,detailHeightM:Float32Array,mask?:Float32Array):number{
  const [dx,dy]=texels(c),{width:w,height:h}=c
  const a=detailHeightM
  if(!(a instanceof Float32Array)||a.length!==w*h||
     mask!==undefined&&(!(mask instanceof Float32Array)||mask.length!==a.length))
    throw Error('Expected one height plane and a matching optional mask')
  let total=0,mx=0,my=0,variance=0
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    if(!Number.isFinite(a[i])||mask&&!(mask[i]>=0&&mask[i]<=1))
      throw Error('Invalid detail height or coverage at '+i)
    const l=i+(x===0?w-1:-1),r=i+(x===w-1?1-w:1)
    const u=i+(y===0?h-1:-1)*w,d=i+(y===h-1?1-h:1)*w
    const weight=mask?Math.min(mask[i],mask[l],mask[r],mask[u],mask[d]):1
    if(!weight)continue
    const sx=(a[l]-a[r])/(2*dx),sy=(a[d]-a[u])/(2*dy)
    const ex=sx-mx,ey=sy-my
    total+=weight
    mx+=ex*weight/total
    my+=ey*weight/total
    variance+=weight*(ex*(sx-mx)+ey*(sy-my))
  }
  if(!total||!Number.isFinite(variance))throw Error('No usable finite slope samples')
  return Math.sqrt(Math.max(0,variance/total))
}

/** Optional approximate lobe broadening. slopeRms is the RMS length of the
 * FULL, zero-mean detail slope, not the base relief. The gain applies to slope
 * amplitude so the unresolved share of its variance is (1 - gain²). */
export function compensateRoughness(roughness:number,slopeRms:number,weight:number,strength=1):number{
  if(![roughness,weight,strength].every(x=>Number.isFinite(x)&&x>=0&&x<=1)||
     !(Number.isFinite(slopeRms)&&slopeRms>=0))throw Error('Expected values in [0,1] and nonnegative slope RMS')
  if(!strength||weight===1||!slopeRms)return roughness
  const lost=slopeRms*Math.sqrt(.5*strength*(1-weight*weight))
  return Math.max(roughness,Math.min(1,Math.sqrt(Math.sqrt(roughness**4+lost*lost))))
}

// The box and its transpose form a zero-phase triangular kernel. Fractional
// final taps avoid jumps in smoothing as the physical or raster scale changes.
function box(src:Float32Array,dst:Float32Array,w:number,h:number,vertical:boolean,length:number,reverse:boolean){
  const n=vertical?h:w,lines=vertical?w:h
  const samples=Math.min(n,Math.max(1,length))
  if(samples===1){dst.set(src);return}
  const whole=Math.floor(samples),fraction=samples-whole
  const stride=(vertical?w:1)*(reverse?-1:1)
  const step=vertical?1:w
  for(let line=0;line<lines;line++){
    const first=line*step+(reverse?(vertical?w:1)*(n-1):0)
    let sum=0
    for(let j=0;j<whole;j++)sum+=src[first+j*stride]
    let tail=whole===n?0:whole
    for(let j=0,i=first;j<n;j++,i+=stride){
      const next=src[first+tail*stride]
      dst[i]=(sum+fraction*next)/samples
      sum+=next-src[i]
      if(++tail===n)tail=0
    }
  }
}
function lowpass(src:Float32Array,out:Float32Array,tmp:Float32Array,c:Grid,px:Pair,period:number){
  const {width:w,height:h}=c
  box(src,tmp,w,h,false,.5*period/px[0],false)
  box(tmp,out,w,h,false,.5*period/px[0],true)
  box(out,tmp,w,h,true,.5*period/px[1],false)
  box(tmp,out,w,h,true,.5*period/px[1],true)
}

function split(c:Grid,src:Float32Array,opts:ScaleOptions){
  const texelM=texels(c),pitch=Math.max(...texelM)
  const {fineM=4*pitch,coarseM=16*pitch,minSd=1e-7}=opts
  if(![fineM,coarseM,minSd].every(Number.isFinite)||fineM<2*pitch||coarseM<=fineM||minSd<0)
    throw Error('Expected 2 texels <= fineM < coarseM and minSd >= 0')
  if(!(src instanceof Float32Array)||src.length!==c.width*c.height)throw Error('Expected a single scalar plane')
  let sum=0
  for(let i=0;i<src.length;i++){
    if(!Number.isFinite(src[i]))throw Error('Non-finite input at '+i)
    sum+=src[i]
  }
  const tmp=new Float32Array(src.length),low=new Float32Array(src.length),coarse=new Float32Array(src.length)
  lowpass(src,low,tmp,c,texelM,fineM)
  lowpass(low,coarse,tmp,c,texelM,coarseM)
  return {tmp,low,coarse,mean:sum/src.length,texelM,fineM,coarseM,minSd}
}

/** Add the three fields to reconstruct the input. fine and mid are signed.
 * Only coarse contains the DC component. Fields have the original dimensions. */
export function decompose(c:Grid,src:Float32Array,opts:ScaleOptions={}){
  const {tmp:fine,low:mid,coarse}=split(c,src,opts)
  for(let i=0;i<src.length;i++){
    fine[i]=src[i]-mid[i]
    mid[i]-=coarse[i]
  }
  return {fine,mid,coarse}
}

// Along one axis the following filter passes 1 - sin(pi*f)^4 of the
// amplitude at f cycles per sample. A two-axis residual isolates the most
// fragile detail without a hard FFT boundary or a preferred sampling phase.
function nearEnergy(c:Grid,src:Float32Array,tmp:Float32Array){
  const {width:w,height:h}=c
  let energy=0
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const l=i+(x===0?w-1:-1),r=i+(x===w-1?1-w:1)
    const ll=i+(x<2?w-2:-2),rr=i+(x>=w-2?2-w:2)
    tmp[i]=(10*src[i]+4*(src[l]+src[r])-src[ll]-src[rr])/16
  }
  for(let y=0,i=0;y<h;y++){
    const lo=(y===0?h-1:-1)*w,hi=(y===h-1?1-h:1)*w
    const ll=(y<2?h-2:-2)*w,hh=(y>=h-2?2-h:2)*w
    for(let x=0;x<w;x++,i++){
      const filtered=(10*tmp[i]+4*(tmp[i+lo]+tmp[i+hi])-tmp[i+ll]-tmp[i+hh])/16
      energy+=(src[i]-filtered)**2
    }
  }
  return energy/src.length
}

/** Variance shares use incremental low-pass variance loss, not the squared
 * amplitude of overlapping bands. nearNyquist is a separate risk indicator,
 * not a claim that aliasing or temporal shimmer has actually occurred. */
export function scaleStats(c:Grid,src:Float32Array,opts:ScaleOptions={}){
  const {tmp,low,coarse,mean,texelM,fineM,coarseM,minSd}=split(c,src,opts)
  let raw=0,lowPower=0,coarsePower=0,finePower=0,midPower=0
  for(let i=0;i<src.length;i++){
    raw+=(src[i]-mean)**2
    lowPower+=(low[i]-mean)**2
    coarsePower+=(coarse[i]-mean)**2
    finePower+=(src[i]-low[i])**2
    midPower+=(low[i]-coarse[i])**2
  }
  const n=src.length,sd=Math.sqrt(raw/n),measurable=sd>minSd
  const near=nearEnergy(c,src,tmp)
  // Round-off between nearly identical fields may produce a tiny variance gain.
  lowPower=Math.min(raw,lowPower)
  coarsePower=Math.min(lowPower,coarsePower)
  const shares=measurable?{fine:(raw-lowPower)/raw,mid:(lowPower-coarsePower)/raw,coarse:coarsePower/raw}:null
  const rms={fine:Math.sqrt(finePower/n),mid:Math.sqrt(midPower/n),coarse:Math.sqrt(coarsePower/n)}
  return {mean,sd,measurable,shares,rms,nearNyquist:measurable?Math.min(1,near*n/raw):null,
    nearRms:Math.sqrt(near),texelM,fineM,coarseM}
}
