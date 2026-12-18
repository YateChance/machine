/** Periodic finite paths in image coordinates (right and down).
 * x,y,length,width are metres. angle,phase and output tangents are radians.
 * Profiles are scalar cross-sections, independent of the spatial warp. */
import {stream,smooth,wrap,type Context} from './kit.ts'

function grid(ctx:Context) {
  const {width:w,height:h,sizeM:[sx,sy]}=ctx
  if(![w,h].every(n=>Number.isSafeInteger(n)&&n>=2&&n<=4096)||
    ![sx,sy].every(s=>Number.isFinite(s)&&s>0&&s**4>0&&Number.isFinite((8*s)**4))||!Number.isSafeInteger(ctx.seed))
    throw RangeError('Invalid path grid, sizeM or seed')
  return Math.min(sx,sy)
}

export type Trace={x:number;y:number;length:number;angle:number;width:number;gain:number;turn:number;
  wave:number;phase:number;side:number;branch:boolean}
const pi=Math.PI
function curve(p:Trace,t:number){
  // Distance from a chord in the local normal direction and its derivative.
  const a=t*2*pi+p.phase,b=t*5*pi+p.phase*1.7,c=t*11*pi+p.phase*.8
  const d=p.turn*t*(1-t)+p.wave*(Math.sin(a)+.20*Math.sin(b)+.041*Math.sin(c))
  const slope=p.turn*(1-2*t)+p.wave*pi*(2*Math.cos(a)+Math.cos(b)+.451*Math.cos(c))
  return {d:d*p.length,slope}
}
export type PathOptions={widthM:number;angleRad:number;seed?:number;count?:number;forks?:boolean;companions?:boolean}
export function periodicPaths(ctx:Context,p:PathOptions){
  const unit=grid(ctx),[sx,sy]=ctx.sizeM
  const {widthM,angleRad,seed=ctx.seed,count=Math.min(36,Math.round(5*sx*sy/(unit*unit)))}=p
  if(!(widthM>0&&widthM<=unit*.16&&Number.isFinite(angleRad)&&Number.isSafeInteger(seed)&&
    Number.isInteger(count)&&count>=0&&count<=36))throw RangeError('Check path width, angle, seed and count')
  const r=stream(seed,'crease/paths')
  const list:Trace[]=[]
  for(let i=0;i<count;i++){
    const angle=angleRad+(r()-.5)*1.16
    const len=unit*(.29+.47*r()),width=widthM*(.67+r()*.52)
    const x=sx*r()-Math.cos(angle)*len*.5,y=sy*r()-Math.sin(angle)*len*.5
    const main:Trace={x,y,length:len,angle,width,gain:.61+.37*r(),turn:(r()-.5)*1.06,
      wave:.009+.013*r(),phase:r()*2*pi,side:r()>.5?1:-1,branch:false}
    list.push(main)
    // A fork starts on the curved parent, not on its straight chord.
    const t=.29+r()*.41,{d,slope}=curve(main,t)
    const startX=x+t*len*Math.cos(angle)-d*Math.sin(angle)
    const startY=y+t*len*Math.sin(angle)+d*Math.cos(angle)
    const fork={...main,x:startX,y:startY,angle:angle+Math.atan(slope)+main.side*(.24+.36*r()),
      length:len*(.24+.24*r()),width:width*(.42+.23*r()),phase:0,turn:-main.side*(.08+.14*r()),
      gain:main.gain*.45,branch:true}
    if(p.forks!==false)list.push(fork)
    if(p.companions!==false&&i%2===0)list.push({...main,x:x+Math.cos(angle)*len*.08-Math.sin(angle)*width*1.8,
      y:y+Math.sin(angle)*len*.08+Math.cos(angle)*width*1.8,
      length:len*.68,width:width*.72,gain:main.gain*.44,angle:angle+.12,phase:main.phase+.21})
  }
  return list
}

// Bound the infinity norm of the displacement Jacobian on bilinear cells.
// Both outgoing and incoming slopes at each corner matter when folds overlap.
function limit(ctx:Context,x:Float32Array,y:Float32Array,amount:number){
  const {width:w,height:h,sizeM:[sx,sy]}=ctx
  let peak=0
  for(const f of [x,y])for(let j=0,i=0;j<h;j++)for(let k=0;k<w;k++,i++){
    const a=f[i],l=f[k?i-1:i+w-1],r=f[k+1<w?i+1:i-w+1]
    const up=f[j?i-w:i+w*(h-1)],down=f[j+1<h?i+w:k]
    peak=Math.max(peak,Math.max(Math.abs(l-a),Math.abs(r-a))*w/sx+
      Math.max(Math.abs(up-a),Math.abs(down-a))*h/sy)
  }
  const factor=amount*Math.min(1,.88/Math.max(peak,1e-12))
  for(let i=0;i<x.length;i++){x[i]*=factor;y[i]*=factor}
  return {factor,bound:factor*peak}
}

/** z is transverse distance in local widths, side is ±1, aa is the projected
 * pixel radius in widths. Core and shoulder must both be in 0..1. */
export type Section=(z:number,side:number,aa:number)=>{core:number;ridge:number}
const neutral:Section=(z,_side,aa)=>({core:(1-smooth(0,1,Math.abs(z)))/Math.max(1,aa),ridge:0})
export function pathFields(ctx:Context,tracks:readonly Trace[],squeeze=1,profile:Section=neutral){
  const unit=grid(ctx),{width:w,height:h,sizeM:[sx,sy]}=ctx
  if(!Array.isArray(tracks)||tracks.length>90||!(squeeze>=0&&squeeze<=1&&Number.isFinite(squeeze)))
    throw RangeError('Use at most 90 paths and squeeze 0..1')
  const field=()=>new Float32Array(w*h),dxM=field(),dyM=field(),support=field()
  const tangent=field(),coreMask=field(),branch=field(),shoulder=field()
  const px=sx/w,py=sy/h
  for(const s of tracks){
    if(![s.x,s.y,s.length,s.angle,s.width,s.gain,s.turn,s.wave,s.phase,s.side].every(Number.isFinite)||
      Math.abs(s.x)>4*sx||Math.abs(s.y)>4*sy||!(s.length>0&&s.length<=unit&&s.width>0&&s.width<=unit*.20)||
      !(s.gain>=0&&s.gain<=1&&Math.abs(s.turn)<=.6&&Math.abs(s.wave)<=.03&&Math.abs(s.side)===1))
      throw RangeError('Invalid metric path or profile envelope')
    const a=Math.cos(s.angle),b=Math.sin(s.angle),len=s.length
    // Work over an unwrapped patch. Stamp at periodic indices, including corners.
    const halo=.19*len+2.1*s.width
    const x0=Math.floor((s.x+Math.min(0,len*a)-halo)/px),x1=Math.ceil((s.x+Math.max(0,len*a)+halo)/px)
    const y0=Math.floor((s.y+Math.min(0,len*b)-halo)/py),y1=Math.ceil((s.y+Math.max(0,len*b)+halo)/py)
    for(let j=y0;j<y1;j++){
      const y=(j+.5)*py-s.y,row=wrap(j,h)*w
      for(let k=x0;k<x1;k++){
        const x=(k+.5)*px-s.x,t=(x*a+y*b)/len
        if(t<=0||t>=1)continue
        const {d,slope}=curve(s,t),distance=y*a-x*b-d
        const taper=smooth(0,s.branch ? .14 : .26,t)*smooth(0,.29,1-t)
        const wave=.5+.5*Math.sin(3*pi*t+s.phase+.67*Math.sin(7*pi*t))
        const width=s.width*(.46+.52*wave)*(.65+.35*taper)
        const ripple=.026*Math.sin(19*pi*t+s.phase)+.013*Math.sin(43*pi*t+2*s.phase)
        const z=distance/width+ripple
        if(Math.abs(z)>=2)continue
        const i=row+wrap(k,w),edge=1-smooth(1.04,2,Math.abs(z))
        const gain=taper*(.4+.6*wave)*s.gain*edge*(.935+.065*Math.sin(13*pi*t+s.phase))
        if(!gain)continue
        const {core,ridge}=profile(z,s.side,Math.hypot(px*b,py*a)/width*.42)
        if(!(Number.isFinite(core)&&Number.isFinite(ridge)&&core>=0&&core<=1&&ridge>=0&&ridge<=1))
          throw RangeError('Cross section must return normalized core and ridge')
        const tilt=Math.atan(slope)+s.angle
        if(gain>support[i])tangent[i]=tilt
        support[i]=Math.max(support[i],gain)
        if(s.branch)branch[i]=Math.max(branch[i],gain*core)
        coreMask[i]=Math.max(coreMask[i],gain*core)
        shoulder[i]=Math.max(shoulder[i],gain*ridge)
        // Positive backward-map derivative compresses the pattern in output space.
        const shift=gain*width*z*Math.exp(-1.14*z*z)
        dxM[i]-=Math.sin(tilt)*shift
        dyM[i]+=Math.cos(tilt)*shift
      }
    }
  }
  const guard=limit(ctx,dxM,dyM,squeeze)
  return {dxM,dyM,support,tangent,core:coreMask,shoulder,branch,guard}
}
