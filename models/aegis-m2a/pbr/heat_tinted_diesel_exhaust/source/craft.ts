/** Periodic mineral surfaces. Image x right, y down. Heights and lengths in metres.
 * The masks are scalar coverages in [0,1]. No source images or renderer required. */
import {clamp,noise,smooth,stream,wrap,type Context,type Surface} from './kit.ts'

const unit=(x:number)=>Number.isFinite(x)&&x>=0&&x<=1

function grid(ctx:Context,seed:number){
  const {width:w,height:h,sizeM:[sx,sy]}=ctx
  if(![w,h].every(n=>Number.isInteger(n)&&n>=2&&n<=4096)||!Number.isSafeInteger(seed)||
      ctx.sizeM.length!==2||![sx,sy].every(n=>Number.isFinite(n)&&Math.fround(n/4096)>0&&Number.isFinite(Math.fround(n*4))))
    throw RangeError('Use 2..4096 pixels per axis, positive finite sizeM and an integer seed')
  return {w,h,sx,sy,n:w*h,dx:sx/w,dy:sy/h}
}

// Quantize cell counts, never the sample positions. Fade undersampled bands
// around their mean instead of moving features to a different frequency.
function band(g:ReturnType<typeof grid>,seed:number,pitchM:number,pitchYM=pitchM){
  const nx=Math.max(1,Math.round(g.sx/pitchM)),ny=Math.max(1,Math.round(g.sy/pitchYM))
  const gain=smooth(.7,2.1,Math.min(g.w/nx,g.h/ny))
  return (u:number,v:number)=>gain?(noise(u,v,nx,ny,seed)-.5)*gain:0
}

export type CourseOptions={
  cols:number;rows:number
  /** Nominal full joint width and trough depth below the mean face. */
  jointM?:number;depthM?:number
  /** Fraction of the pitch per course, rounded to the nearest multiple of 1/rows. */
  stagger?:number
  irregularity?:number;wear?:number;seed?:number
  /** Translation in repeats, applied to every field including grain. */
  phase?:readonly [number,number]
}

/** Unequal beds and shared head joints. The tooling varies along a joint.
 * Spalls expose a sloping core on the face without moving the original IDs.
 * Multiply firing by face when shading. Shoulder and spall are premultiplied. */
export function masonryCourses(ctx:Context,options:CourseOptions){
  const {cols,rows,stagger=.5,irregularity=.45,wear=.55,seed=ctx.seed,phase=[0,0]}=options
  const g=grid(ctx,seed),{w,h,n,sx,sy,dx,dy}=g
  const bx=sx/cols,by=sy/rows,pitch=Math.min(bx,by)
  const {jointM=.13*pitch,depthM=.068*pitch}=options
  if(![rows,cols].every(v=>Number.isInteger(v)&&v>=1&&v<=65536)||rows*cols>500000||
     ![stagger,irregularity,wear].every(unit)||!(jointM>0&&jointM<=.3*pitch&&depthM>=0&&depthM<=pitch)||
     phase.length!==2||!phase.every(Number.isFinite))
    throw RangeError('Check course counts, phase, 0..1 controls, jointM in (0,.3 pitch] and depthM in [0,pitch]')

  // Each cut moves less than half a pitch. A point can change owner by at
  // most one slot. The two neighbours read the same displaced cut at a wrap.
  const cuts=stream(seed,'courses/cuts'),kiln=stream(seed,'courses/kiln')
  const step=Math.round(rows*stagger)/rows
  const bed=Float64Array.from({length:rows},()=>.21*irregularity*(cuts()-.5))
  const offset=Float64Array.from(bed,(_,j)=>j*step+.18*irregularity*(cuts()-.5))
  const head=Float64Array.from({length:rows*cols},()=>.52*irregularity*(cuts()-.5))
  const pieces=Array.from(head,()=>({
    firing:kiln(),lift:kiln()-.5,roll:kiln()-.5,lean:kiln()-.5,weakness:kiln(),drag:kiln()
  }))
  function locate(x:number,start:number,count:number,cuts:Float64Array){
    let j=Math.floor(x)
    if(x<j+cuts[start+wrap(j,count)])j--
    else if(x>=j+1+cuts[start+wrap(j+1,count)])j++
    const index=start+wrap(j,count),left=j+cuts[index],right=j+1+cuts[start+wrap(j+1,count)]
    return {index,edge:Math.min(x-left,right-x),position:(2*x-left-right)/(right-left)}
  }

  const bowX=band(g,seed^121,pitch*.85),bowY=band(g,seed^223,pitch*1.42,pitch*.82)
  const paste=band(g,seed^317,pitch*.46),rubble=band(g,seed^431,pitch*.18)
  const fracture=band(g,seed^559,pitch*.36,pitch*.26),clay=band(g,seed^631,pitch*.24)
  const drag=band(g,seed^769,pitch*.21,pitch*.058),grit=band(g,seed^853,pitch*.064)
  const sand=band(g,seed^949,pitch*.029),fines=band(g,seed^1021,pitch*.014)
  const plane=()=>new Float32Array(n),id=new Uint32Array(n)
  const face=plane(),shoulder=plane(),spall=plane(),firing=plane(),grain=plane(),pore=plane(),heightM=plane()
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
    const u=(x+.5)/w+phase[0]%1,v=(y+.5)/h+phase[1]%1
    const bxWarp=bowX(u,v),byWarp=bowY(u,v)
    const U=u+irregularity*pitch/sx*(.107*bxWarp+.041*paste(u,v))
    const V=v+irregularity*pitch/sy*(.097*byWarp+.038*rubble(u,v))
    const row=locate(V*rows+.37,0,rows,bed)
    const col=locate(U*cols+.31+offset[row.index],row.index*cols,cols,head)
    const piece=pieces[col.index]
    id[k]=col.index
    firing[k]=piece.firing

    const powder=sand(U,V)+.68*fines(U,V),gravel=grit(U,V),lumps=rubble(U,V)
    const tool=paste(U,V)+.47*lumps+.23*gravel+.12*powder
    const fill=smooth(.06,.47,tool)
    const half=jointM*(.5+irregularity*(.46*tool+.18*fill))
    const ex=col.edge*bx,ey=row.edge*by
    const corner=pitch*(.031+.073*irregularity*(.75+piece.weakness))
    const overlap=Math.max(0,corner-Math.abs(ex-ey))
    const d=Math.min(ex,ey)-.25*overlap*overlap/corner-half
    const aa=.68*(ex<ey?dx:dy)
    // Account for the opposite lip when the joint is narrower than a pixel.
    const f=clamp(smooth(-aa,aa,d)+smooth(-aa,aa,-Math.min(ex,ey)-half))
    const bevel=pitch*(.042+.042*piece.weakness+.025*tool)
    const rim=1-smooth(-aa,bevel+aa,d)
    const crack=fracture(U,V)+.48*lumps+.34*gravel+.17*powder
    const weak=smooth(.16,.52,crack+.23*piece.weakness+.27*overlap/corner)
    const reach=pitch*(.038+.14*weak)
    const loss=wear*weak*(1-smooth(.21*reach-aa,reach+aa,d))
    face[k]=f
    shoulder[k]=f*rim
    spall[k]=f*loss

    // Drag marks stop at the piece boundary. Mortar has its own granular
    // mix and a variable, concave cross-section. Both share the smallest grit.
    const streak=drag(U+piece.drag,V+piece.drag+.031*pitch/sy*(lumps+gravel))
    const body=clay(U,V)+.73*streak
    const bodyGrain=.4*body+.44*gravel+.46*powder
    const bedGrain=.35*lumps+.56*gravel+.58*powder
    const pores=smooth(.23,.53,.8*gravel+.57*powder+.44*lumps-.22*body)
    const voids=smooth(.29,.58,-.86*gravel-.38*lumps+.58*powder)
    grain[k]=clamp(.5+f*bodyGrain+(1-f)*bedGrain)
    pore[k]=f*pores+(1-f)*voids
    const planeTilt=.51*piece.lift+.25*piece.roll*col.position+.23*piece.lean*row.position
    const top=planeTilt+.24*body+.21*bodyGrain-.23*pores-.38*rim-loss*(.68-.23*rim)
    const edge=smooth(0,.78*jointM,Math.min(ex,ey))
    const mortar=-1+.39*edge+irregularity*(.41*fill+.39*tool)+.36*bedGrain-.19*voids
    heightM[k]=depthM*(f*top+(1-f)*mortar)
  }
  return {id,face,shoulder,spall,firing,grain,pore,heightM}
}

function plane(a:Float32Array,n:number,name:string,lo=0,hi=1){
  if(!(a instanceof Float32Array)||a.length!==n)throw RangeError('Invalid size or type for '+name)
  for(let i=0;i<n;i++)if(!Number.isFinite(a[i])||a[i]<lo||a[i]>hi)
    throw RangeError('Invalid '+name+' at pixel '+i)
}

export type CapillaryOptions={
  /** Local supply and permeability. An exact zero in porosity blocks transport. */
  source?:Float32Array;porosity?:Float32Array
  /** Reach of a unit source on a flat, fully porous surface. */
  travelM?:number
  /** Maximum deposit thickness. Set to zero for a colour-only crust. */
  crustM?:number
  /** Scales the final effect while preserving front positions. */
  amount?:number;seed?:number
}

// Max-first propagation on the torus. One entry per pixel, even if many wet
// paths converge there. A pixel cannot improve after leaving the heap since
// moving to any neighbour costs a nonnegative length.
function spread(g:ReturnType<typeof grid>,height:Float32Array,wet:Float32Array,resistance:Float32Array,travelM:number){
  const {w,h,n,dx,dy}=g,diagonal=Math.hypot(dx,dy)
  const heap=new Uint32Array(n),index=new Int32Array(n).fill(-1)
  let count=0
  function raise(i:number){
    let j=index[i]
    if(j<0)j=count++
    while(j){
      const parent=(j-1)>>1,p=heap[parent]
      if(wet[p]>=wet[i])break
      heap[j]=p;index[p]=j;j=parent
    }
    heap[j]=i;index[i]=j
  }
  function pop(){
    const i=heap[0],last=heap[--count]
    let j=0
    while(2*j+1<count){
      let child=2*j+1
      if(child+1<count&&wet[heap[child+1]]>wet[heap[child]])child++
      const p=heap[child]
      if(wet[last]>=wet[p])break
      heap[j]=p;index[p]=j;j=child
    }
    heap[j]=last;index[last]=j
    return i
  }
  function visit(i:number,j:number,span:number){
    if(wet[i]<=wet[j]||!resistance[j])return
    const dz=height[i]-height[j]
    const cost=.5*(resistance[i]+resistance[j])*Math.sqrt(span*span+dz*dz)/travelM
    const next=Math.fround(wet[i]-cost)
    if(next>wet[j]){wet[j]=next;raise(j)}
  }
  for(let i=0;i<n;i++)if(wet[i]>0)raise(i)
  while(count){
    const i=pop(),x=i%w
    const l=x?i-1:i+w-1,r=x===w-1?i-w+1:i+1,t=i<w?i+n-w:i-w,b=i>=n-w?i+w-n:i+w
    visit(i,l,dx);visit(i,r,dx);visit(i,t,dy);visit(i,b,dy)
    // A diagonal may not slip through two corners of a sealed surface.
    if(resistance[l]&&resistance[t])visit(i,l+t-i,diagonal)
    if(resistance[l]&&resistance[b])visit(i,l+b-i,diagonal)
    if(resistance[r]&&resistance[t])visit(i,r+t-i,diagonal)
    if(resistance[r]&&resistance[b])visit(i,r+b-i,diagonal)
  }
}

/** Static wicking approximation. Follow the cheapest 8-neighbour path along
 * the relief from any source. Crystals occur on drying fronts, not throughout
 * a uniformly damp area. Inputs are untouched. Add depositM to dry height once. */
export function capillaryWeathering(ctx:Context,heightM:Float32Array,options:CapillaryOptions={}){
  const {source,porosity,travelM=.028,crustM=.00018,amount=1,seed=ctx.seed}=options
  const g=grid(ctx,seed),{w,h,n,dx,dy}=g
  if(!unit(amount)||!(travelM>0&&Number.isFinite(travelM))||!(crustM>=0&&Number.isFinite(Math.fround(crustM))))
    throw RangeError('Use amount in 0..1, positive travelM and nonnegative crustM')
  plane(heightM,n,'heightM',-Infinity,Infinity)
  if(source!==undefined)plane(source,n,'source')
  if(porosity!==undefined)plane(porosity,n,'porosity')
  const wet=new Float32Array(n),bloom=new Float32Array(n),depositM=new Float32Array(n)
  if(!amount)return {wet,bloom,depositM}
  const patch=band(g,seed^491,5.6*travelM,8.3*travelM),wick=band(g,seed^611,1.3*travelM)
  const deposits=band(g,seed^713,.68*travelM),crystals=band(g,seed^811,.12*travelM)
  // Reuse the two as-yet empty output planes for resistance and potential.
  const resistance=depositM,potential=bloom
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const u=(x+.5)/w,v=(y+.5)/h
    const p=porosity?porosity[i]:clamp(.61+.64*wick(u,v))
    if(p>0){
      resistance[i]=1/Math.sqrt(p)
      potential[i]=source?source[i]:smooth(.03,.36,patch(u,v)+.28*wick(u,v))
    }
  }
  spread(g,heightM,potential,resistance,travelM)
  const rx=Math.min(w>>1,Math.max(1,Math.round(.15*travelM/dx)))
  const ry=Math.min(h>>1,Math.max(1,Math.round(.15*travelM/dy)))
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const p=potential[i]
    wet[i]=amount*smooth(.08,.92,p)
    const nearby=Math.max(potential[i-x+wrap(x-rx,w)],potential[i-x+wrap(x+rx,w)],
      potential[x+w*wrap(y-ry,h)],potential[x+w*wrap(y+ry,h)])
    const front=smooth(.025,.17,p)*(1-smooth(.26,.53,p))*smooth(.015,.14,nearby-p)
    const u=(x+.5)/w,v=(y+.5)/h
    const salt=front?clamp(.46+1.08*deposits(u,v)+.7*crystals(u,v)):0
    depositM[i]=amount*front*salt
  }
  for(let i=0;i<n;i++){
    bloom[i]=depositM[i]
    depositM[i]*=crustM
  }
  return {wet,bloom,depositM}
}

/** Optional mineral response. Leave bare metal alone. Derive normals from the
 * resulting height at bake time, and invalidate supplied AO only on relief edits. */
export function applyCapillary(ctx:Context,s:Surface,fields:ReturnType<typeof capillaryWeathering>):Surface{
  const {n}=grid(ctx,ctx.seed),{wet,bloom,depositM}=fields
  plane(wet,n,'wet');plane(bloom,n,'bloom');plane(depositM,n,'depositM',0,Infinity)
  plane(s.baseColorLinear,3*n,'baseColorLinear');plane(s.roughness,n,'roughness');plane(s.metallic,n,'metallic')
  plane(s.heightM,n,'heightM',-Infinity,Infinity)
  const heightM=s.heightM.slice(),baseColorLinear=s.baseColorLinear.slice(),roughness=s.roughness.slice()
  let changed=false
  for(let i=0;i<n;i++){
    const dielectric=1-s.metallic[i],water=dielectric*wet[i],salt=dielectric*bloom[i]
    for(let j=3*i;j<3*i+3;j++){
      const damp=baseColorLinear[j]*(1-.41*water)
      baseColorLinear[j]=damp+(.73-damp)*.48*salt
    }
    const r=roughness[i]*(1-.31*water)
    roughness[i]=r+(.96-r)*.72*salt
    if(dielectric*depositM[i]){
      heightM[i]+=dielectric*depositM[i]
      if(!Number.isFinite(heightM[i]))throw RangeError('Deposit exceeds height range')
      if(heightM[i]!==s.heightM[i])changed=true
    }
  }
  const result={...s,heightM,baseColorLinear,roughness,metallic:s.metallic.slice(),debug:{...s.debug,wet,bloom}}
  if(changed)delete result.ao
  return result
}
