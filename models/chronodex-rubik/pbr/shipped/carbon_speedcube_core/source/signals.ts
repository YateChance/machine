/** Periodic scalar samples use image coordinates (u right, v down), not shader UVs. */
import { clamp, smooth, stream, wrap, type Context } from './kit.ts'

const tau = 2 * Math.PI
const gx = Float64Array.from({length:32},(_,i)=>Math.cos(i*tau/32))
const gy = Float64Array.from({length:32},(_,i)=>Math.sin(i*tau/32))
function dot(ix:number,iy:number,seed:number,dx:number,dy:number) {
  let h = Math.imul(ix,0x6c8e9cf5) ^ Math.imul(iy,0xb5297a4d) ^ Math.imul(seed,0x9e3779b9)
  h = Math.imul(h ^ h>>>16,0x7feb352d)
  h = Math.imul(h ^ h>>>15,0x846ca68b)
  const k = (h ^ h>>>16) & 31
  return gx[k]*dx + gy[k]*dy
}
function check(u:number,v:number,nx:number,ny:number,seed:number) {
  if (!Number.isFinite(u)||!Number.isFinite(v)||!Number.isSafeInteger(seed)||
      !Number.isInteger(nx)||!Number.isInteger(ny)||nx<1||ny<1||nx>0x3fffffff||ny>0x3fffffff)
    throw RangeError('Use finite u,v, integer lattice frequencies >=1 and an integer seed')
}
const fade = (t:number)=>t*t*t*(10+t*(6*t-15))

/** Gradient Perlin with quintic interpolation. Repeat periods are exactly one tile. */
export function perlin(u:number,v:number,nx:number,ny:number,seed:number) {
  check(u,v,nx,ny,seed)
  // A negative sub-ulp input can round 1-|u| up to 1.
  const x=((u-Math.floor(u))*nx)%nx,y=((v-Math.floor(v))*ny)%ny
  const i=Math.floor(x),j=Math.floor(y),x1=(i+1)%nx,y1=(j+1)%ny
  const s=x-i,t=y-j,a=fade(s),b=fade(t)
  const top=(1-a)*dot(i,j,seed,s,t)+a*dot(x1,j,seed,s-1,t)
  const low=(1-a)*dot(i,y1,seed,s,t-1)+a*dot(x1,y1,seed,s-1,t-1)
  return clamp(.5+.7*((1-b)*top+b*low))
}

// Triangular simplex lattice basis (1,0), (1/2,sqrt(3)/2). The opposite edge
// of a triangle is sqrt(3)/2 away from the vertex. The gradient kernel and its
// derivatives must die there before the set of three contributing corners changes.
const triH=Math.sqrt(.75)
function corner(i:number,j:number,x:number,y:number,nx:number,rows:number,seed:number) {
  const t=1-(x*x+y*y)/.75
  if(t<=0)return 0
  const ix=wrap(i+Math.floor(j/2),nx)
  return t*t*t*t*dot(ix,wrap(j,rows),seed,x,y)
}
/** 2D simplex. The vertical period is rounded to the nearest even row count. */
export function simplex(u:number,v:number,nx:number,ny:number,seed:number) {
  check(u,v,nx,ny,seed)
  const rows=2*Math.max(1,Math.round(ny/(2*triH)))
  const b=(v-Math.floor(v))*rows,a=(u-Math.floor(u))*nx-.5*b
  const i=Math.floor(a),j=Math.floor(b),f=a-i,g=b-j
  const x=f+.5*g,y=g*triH
  const z=corner(i+1,j,x-1,y,nx,rows,seed)+corner(i,j+1,x-.5,y-triH,nx,rows,seed)
    +(f+g<1 ? corner(i,j,x,y,nx,rows,seed) : corner(i+1,j+1,x-1.5,y-triH,nx,rows,seed))
  return clamp(.5+2.25*z)
}

/** Ridged multifractal. Octaves follow the coarser ridge mask. */
export function ridged(u:number,v:number,nx:number,ny:number,seed:number,octaves=4,gain=.5) {
  if(!Number.isInteger(octaves)||octaves<1||octaves>24||!(gain>=0&&gain<=1))
    throw RangeError('Use 1–24 octaves and gain in [0,1]')
  let acc=0,total=0,amp=1,gate=1
  for(let i=0;i<octaves;i++,nx*=2,ny*=2,amp*=gain){
    const signal=1-Math.abs(2*simplex(u,v,nx,ny,seed+i*10247)-1)
    const ridge=signal*signal*gate
    acc+=ridge*amp
    total+=amp
    gate=Math.min(1,ridge*2)
  }
  return clamp(acc/total)
}

/** Return unwrapped coordinates, so a tile shift remains a tile shift. */
export function domainWarp(u:number,v:number,nx:number,ny:number,seed:number,amount=.05):[number,number] {
  if(!Number.isFinite(amount))throw RangeError('Invalid warp amount')
  return [u+(2*simplex(u,v,nx,ny,seed)-1)*amount,v+(2*simplex(u,v,nx,ny,seed^0x1b873593)-1)*amount]
}
/** angle is in radians from image +x, measured in normalized tile space. */
export function directionalWarp(u:number,v:number,nx:number,ny:number,seed:number,amount=.05,angle=0):[number,number] {
  if(!Number.isFinite(amount)||!Number.isFinite(angle))throw RangeError('Invalid warp amount or angle')
  const d=(2*simplex(u,v,nx,ny,seed)-1)*amount
  return [u+Math.cos(angle)*d,v+Math.sin(angle)*d]
}

type Direction = {
  seed?:number
  angle?:number                   // tangent in radians, +x towards image +y
  spread?:number                  // randomized angle, ± radians
  offsetM?:[number,number]        // translation of the marks in metres
}
export type GrainOptions=Direction & {lengthM?:number; widthM?:number}
export type GaborOptions=Direction & {wavelengthM?:number; radiusM?:number
  /** Override the nominal tangent at each impulse, in radians in the image plane. */
  angleAt?:(u:number,v:number)=>number
}
export type MarkOptions=GrainOptions & {density?:number; bendM?:number}

function settings(c:Context,options:Direction,tag:string,defaultSpread:number){
  const {width:w,height:h,sizeM:[sx,sy]}=c
  const {angle=0,seed=c.seed,spread=defaultSpread,offsetM:[ox,oy]=[0,0]}=options
  if(![w,h].every(v=>Number.isSafeInteger(v)&&v>0&&v<=4096)||
     ![sx,sy].every(v=>Number.isFinite(v)&&v>0)||!Number.isSafeInteger(seed)||
     ![angle,spread,ox,oy].every(Number.isFinite)||spread<0)
    throw RangeError('Invalid grid, seed, angle, angular spread or offset')
  return {w,h,sx,sy,px:sx/w,py:sy/h,angle,spread,ox:wrap(ox,sx),oy:wrap(oy,sy),
    next:stream(seed,tag),a:new Float32Array(w*h)}
}
type Grid=ReturnType<typeof settings>

// Rasterize a rotated ellipse by exact scanline bounds. Walk only its support,
// wrapping destination indices, never clipping a kernel at the edge of a tile.
// Work is O(number of affected samples) even for long diagonal strokes.
function stamp(g:Grid,cx:number,cy:number,ux:number,uy:number,ra:number,rb:number,
               write:(idx:number,t:number,n:number)=>void){
  const {w,h,px,py}=g
  const ry2=(ra*uy)**2+(rb*ux)**2,ry=Math.sqrt(ry2)
  const tilt=(ra*ra-rb*rb)*ux*uy/ry2
  const bottom=Math.floor((cy+ry)/py-.5)
  for(let j=Math.ceil((cy-ry)/py-.5);j<=bottom;j++){
    const dy=(j+.5)*py-cy,centre=cx+tilt*dy
    const dxMax=(ra*rb/ry)*Math.sqrt(Math.max(0,1-dy*dy/ry2))
    const left=Math.ceil((centre-dxMax)/px-.5),right=Math.floor((centre+dxMax)/px-.5)
    const row=wrap(j,h)*w
    let x=wrap(left,w)
    for(let i=left;i<=right;i++){
      const dx=(i+.5)*px-cx
      write(row+x,dx*ux+dy*uy,dy*ux-dx*uy)
      if(++x===w)x=0
    }
  }
}
function budget(g:Grid,a:number,b:number,count:number){
  if(!(a>0&&b>0&&Number.isFinite(a+b)&&count>=0&&count<=2e6)||
     Math.max(a,b)>8*Math.min(g.sx,g.sy)||
     count*(a/g.sx)*(b/g.sy)>128)
    throw RangeError('Invalid support or excessive mark count. Check metre units and density.')
}

// Periodic sparse convolution. Both the carrier and the elliptical envelope
// live in each impulse's local frame; arbitrary angles are intrinsically tileable.
function convolution(g:Grid,a:number,b:number,wave:number,angleAt?:GaborOptions['angleAt']){
  const n=Math.ceil(7*g.sx*g.sy/(Math.PI*a*b))
  budget(g,a,b,n)
  const {next:s,sx,sy,ox,oy,px,py}=g
  const out=g.a
  for(let k=0;k<n;k++){
    const cx=s()*sx+ox,cy=s()*sy+oy
    const tangent=angleAt?angleAt(wrap(cx,sx)/sx,wrap(cy,sy)/sy):g.angle
    if(!Number.isFinite(tangent))throw RangeError('Invalid impulse tangent')
    const angle=tangent+(s()*2-1)*g.spread
    const x=Math.cos(angle),y=Math.sin(angle)
    const phase=tau*s(),signed=wave?1:2*s()-1
    const pitch=Math.hypot(px*y,py*x)
    const filter=wave?smooth(2,3.5,wave/pitch):smooth(.4,1.6,b/pitch)
    if(!filter)continue
    stamp(g,cx,cy,x,y,a,b,(index,t,d)=>{
      const r2=(t/a)**2+(d/b)**2
      if(r2>=1)return
      const envelope=wave ? Math.exp(-3*r2)*smooth(0,.35,1-r2) : (1-r2)**3
      out[index]+=signed*filter*envelope*(wave?Math.cos(tau*d/wave+phase):1)
    })
  }
  for(let i=0;i<out.length;i++)out[i]=.5+.5*out[i]/Math.sqrt(1.85+out[i]*out[i])
  return out
}
/** lengthM, widthM are the longitudinal and transverse kernel radii. */
export function anisotropic(ctx:Context,o:GrainOptions={}){
  return convolution(settings(ctx,o,'anisotropic',.035),o.lengthM??.06,o.widthM??.004,0)
}
/** Gaussian-windowed carrier perpendicular to the specified stripe tangent. */
export function gabor(ctx:Context,o:GaborOptions={}){
  const radius=o.radiusM??.04,wave=o.wavelengthM??.01
  if(!Number.isFinite(wave)||wave<=0)throw RangeError('Positive wavelengthM required')
  return convolution(settings(ctx,o,'gabor',.12),radius,radius,wave,o.angleAt)
}

function marks(ctx:Context,o:MarkOptions,fiber:boolean){
  const g=settings(ctx,o,fiber?'fibers':'scratches',fiber ? .13 : .42)
  const {lengthM:l=fiber ? .06 : .12,widthM:w=fiber ? .001 : .0015,
    density=fiber ? 800 : 15,bendM=fiber ? l*.04 : 0}=o
  const {next:s,sx,sy,px,py,ox,oy}=g
  if(!Number.isFinite(density)||density<0||!Number.isFinite(bendM)||bendM<0)
    throw RangeError('Invalid density or bendM')
  const n=Math.round(density*sx*sy)
  budget(g,l,w,n)
  budget(g,l,2*w+2*bendM,n)
  for(let k=0;k<n;k++){
    const cx=ox+s()*sx,cy=oy+s()*sy,angle=g.angle+(2*s()-1)*g.spread
    const x=Math.cos(angle),y=Math.sin(angle)
    const halfLength=l*(.22+.28*s()),halfWidth=w*(.31+.19*s()),curve=bendM*(2*s()-1)
    const pitch=Math.hypot(px*y,py*x)
    const filtered=Math.hypot(halfWidth,.66*pitch)
    const strength=(.48+.52*s())*halfWidth/filtered
    // sqrt(2) bounds a rectangle in the ellipse; include transverse bending.
    stamp(g,cx,cy,x,y,Math.SQRT2*halfLength,Math.SQRT2*(filtered+Math.abs(curve)),(index,t,d)=>{
      const q=t/halfLength
      if(Math.abs(q)>=1)return
      const edge=1-q*q
      const lateral=Math.abs(d-curve*edge)
      if(lateral>=filtered)return
      const profile=1-smooth(0,filtered,lateral)
      const mask=strength*profile*(fiber?edge:smooth(0,.38,edge))
      g.a[index]=Math.max(g.a[index],mask)
    })
  }
  return g.a
}
/** Coverage masks. lengthM/widthM are full nominal extents; density is count per m². */
export function fibers(ctx:Context,o:MarkOptions={}){return marks(ctx,o,true)}
export function scratches(ctx:Context,o:MarkOptions={}){return marks(ctx,o,false)}
