import {clamp,noise as lattice,smooth,stream,wrap,type Context,type Surface} from './kit.ts'
import {capillaryWeathering,applyCapillary} from './craft.ts'
import {simplex as gradient} from './signals.ts'
import {extent,expandSampler} from './period.ts'
import {detailWeight,compensateRoughness} from './scales.ts'

// Open, tapered joints with angular branches. Keep the unwrapped path until
// rasterization so a branch leaving the tile continues on the opposite edge.
function joints(ctx:Context) {
  const {width:w,height:h,sizeM:[sx,sy]}=ctx
  const joint=new Float32Array(w*h),rng=stream(ctx.seed,'sandstone/joints')
  const dx=sx/w,dy=sy/h,pixel=Math.max(dx,dy)
  function path(x:number,y:number,len:number,heading:number,width:number,fork:boolean) {
    const steps=Math.ceil(len/.042)
    let angle=heading
    for(let k=0;k<steps;k++){
      const t=(k+.5)/steps
      angle=.54*angle+.46*heading+(rng()-.5)*.86
      const shift=rng()<.17?(rng()<.5?1:-1)*1.04:0
      const a=len/steps*Math.sin(angle+shift),b=len/steps*Math.cos(angle+shift)
      const r=width*(.53+.77*rng())*(.23+.77*Math.sin(t*Math.PI))
      if(fork&&k>0&&rng()<.16)path(x,y,.085+rng()*.22,heading+(rng()<.5?-1:1)*1.1,width*.42,false)
      const span=r*3.1+pixel
      for(let j=Math.floor((y+Math.min(0,b)-span)/dy);j<=(y+Math.max(0,b)+span)/dy;j++){
        const py=(j+.5)*dy-y
        for(let i=Math.floor((x+Math.min(0,a)-span)/dx);i<=(x+Math.max(0,a)+span)/dx;i++){
          const px=(i+.5)*dx-x,s=clamp((px*a+py*b)/(a*a+b*b))
          const d=Math.hypot(px-a*s,py-b*s)
          const cut=.64*(1-smooth(0,r+.48*pixel,d))+.36*(1-smooth(0,span,d))
          const index=wrap(j,h)*w+wrap(i,w)
          joint[index]=Math.max(joint[index],cut*Math.min(1,1.9*r/pixel))
        }
      }
      x+=a;y+=b
    }
  }
  const {area,unitM}=extent(ctx)
  for(let n=0;n<11*area;n++){
    const long=n%11<4
    path(sx*rng(),sy*rng(),unitM[1]*(long ? .31+.27*rng() : .09+.14*rng()),
      (rng()-.5)*.99,long ? .0048+.0024*rng() : .003,long)
  }
  return joint
}

/** An outcrop cut across its bedding. Independent fields describe deposited
 * material, cracks, cement and excavated volume. Height in metres, RGB linear. */
export default function sandstone(ctx:Context):Surface {
  const {width:w,height:h,sizeM:[sx,sy],seed:s,params}=ctx
  const n=w*h,plane=()=>new Float32Array(n)
  const heightM=plane(),roughness=plane(),metallic=plane(),baseColorLinear=new Float32Array(3*n)
  const paths=joints(ctx),joint=plane(),bedding=plane(),hardness=plane(),mineral=plane(),susceptibility=plane(),loss=plane()
  const erosion=clamp(params.erosion??.66),banding=clamp(params.banding??0)
  const {p,unitM}=extent(ctx),noise=expandSampler(p,lattice),simplex=expandSampler(p,gradient)
  const filtering=clamp(params.filterDetail??0)
  const weight=1-filtering*(1-detailWeight(ctx,unitM[0]/913))
  const gritWeight=1-filtering*(1-detailWeight(ctx,unitM[0]/438))
  const footprint=Math.max(sx/w,sy/h)
  const fine=1-smooth(.00085,.0038,footprint),small=1-smooth(.003,.009,footprint)
  // Differing durations of deposition and cement contents. Sample the same
  // circular profile at each x. A narrow transition keeps ledge lips finite.
  const rng=stream(s,'sandstone/deposition')
  const beds=Array.from({length:16*p},(_,i)=>({
    thickness:.16+rng()**2*2,cement:i%2 ? .04+.37*rng() : .51+.47*rng(),oxide:rng(),split:rng()
  }))
  const total=beds.reduce((t,b)=>t+b.thickness,0)
  let top=0
  const layers=beds.map(b=>{
    top+=b.thickness/total
    return {...b,bottom:top,span:b.thickness/total}
  })
  const phase=rng()
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const u=(x+.5)/w,v=(y+.5)/h
    // Eddies and local scours change dip and thickness. Higher frequencies
    // affect the exposed edge more than the original deposition coordinate.
    const rawGrain=noise(u,v,913,913,s+4)-.5,rawGrit=simplex(u,v,438,438,s+5)-.5
    const grain=weight*rawGrain,grit=gritWeight*rawGrit
    const fleck=simplex(u,v,185,185,s+6)-.5
    const chip=simplex(u,v,71,71,s+7)-.5
    const scour=simplex(u,v,19,28,s+8)-.5
    const pebble=.43*chip+.46*fleck+.41*small*grit+.36*fine*grain
    const deposited=.43*chip+.46*fleck+.41*small*rawGrit+.36*fine*rawGrain
    const fold=(.073*(noise(u,v,3,2,s+12)-.5)+.019*(simplex(u,v,5,4,s+13)-.5))/p
    const base=v+phase+fold
    const edge=p===1?base+.009*scour+.0052*chip+.0019*fleck+.00025*deposited:
      base+(.009*scour+.0052*chip+.0019*fleck+.00025*deposited)/p
    const z=edge-Math.floor(edge)
    let k=0
    while(k<layers.length-1&&z>=layers[k].bottom)k++
    const bed=layers[k],toBottom=bed.bottom-z,toTop=bed.span-toBottom
    const near=layers[wrap(k+(toTop<toBottom?-1:1),layers.length)]
    const dist=Math.min(toTop,toBottom)
    const width=Math.min(.44*bed.span,.44*near.span,.008/p+.45*footprint/sy)
    const f=.5+.5*smooth(0,width,dist)
    const cement=bed.cement*f+near.cement*(1-f)
    const oxide=bed.oxide*f+near.oxide*(1-f)
    const splitting=bed.split*f+near.split*(1-f)
    // Cross-laminae terminate in each other. Equal-width ribbons are a
    // deliberate failure mode for inspecting an over-regular construction.
    const bars=.5+.5*Math.sin(2*Math.PI*(v*9*p+phase))
    const cross=base+.04/p*(noise(u,v,4,5,s+22)-.5)+.002/p*chip+.00054/p*fleck+.008/p*scour
    const lamina=noise(u,cross,5,148,s+32)-.5
    const streak=noise(u,edge,11,53,s+33)-.5
    const sand=small*(noise(u,cross,13,318,s+49)-.5)*smooth(.26,.68,.43+streak+.26*scour)
    const bedFace=bedding[i]=cement*(1-banding)+bars*banding
    const notch=(1-smooth(0,width*.68,dist))*(.17+.83*splitting)*(1-banding)
    const hue=simplex(u,v,4,5,s+24)-.5
    const crust=simplex(u,v,10,14,s+26)-.5
    // Chip the path on a finer scale than its vertices. Always read the
    // original raster so warp order cannot create directional smearing.
    const px=x+(.0042*scour+.0031*chip+.0019*fleck)/sx*w
    const py=y+(.0022*crust+.0035*chip-.0017*fleck)/sy*h
    const xx=Math.floor(px),yy=Math.floor(py),tx=px-xx,ty=py-yy
    const a=wrap(xx,w),b=wrap(xx+1,w),c=wrap(yy,h)*w,d=wrap(yy+1,h)*w
    joint[i]=(paths[c+a]*(1-tx)+paths[c+b]*tx)*(1-ty)+(paths[d+a]*(1-tx)+paths[d+b]*tx)*ty
    const wound=joint[i]*clamp(.78+.53*chip+.61*fleck+.21*rawGrit)
    const plates=simplex(u,v,8,8,s+27)-.5
    const facet=Math.abs(plates+.34*scour+.16*chip+.05*fleck)
    const matrix=hardness[i]=clamp(bedFace+.19*streak+.059*lamina+.23*hue+.22*crust)
    // Small pits coalesce into undercut, weak horizons. The fissure geometry
    // is independent of erosion. Only the erodible bank recedes on edits.
    const cavity=smooth(.12,.36,.52*crust+.48*scour+.22*chip+.12*fleck-.13*matrix)
    const pore=smooth(.17,.36,.45*chip+.61*pebble+.36*grit*small)
    const stain=smooth(.04,.42,.71*hue+.38*scour+.49*(oxide-.5)+.26*pebble)
    const cluster=smooth(.07,.38,.57*scour+.37*chip+.68*fleck+.24*crust)
    // Preserve deposited mineral identities and erosion eligibility. Reduce only their visible fine contrast.
    const depositedQuartz=mineral[i]=cluster*smooth(-.06,.23,.38*fleck+.77*rawGrit*small+rawGrain*fine)
    const quartz=cluster*smooth(-.06,.23,.38*fleck+.77*grit*small+grain*fine)
    const weak=1-smooth(.09,.57,matrix+.035*chip+.036*fleck+.011*depositedQuartz)
    const exposed=clamp(.43+.54*facet+.82*scour+.34*chip+.55*cavity+.36*wound+.47*notch)
    const susceptible=susceptibility[i]=weak*exposed
    const lost=loss[i]=erosion*susceptible
    // Cut across resistant beds and hollow softer ones. General relief and
    // colour use different transfer functions. Never paint directional shadows.
    const stone=.012*matrix+.014*hue+.008*crust-.011*facet+.005*scour
    const cuts=.0047*notch+.0071*wound+.0027*cavity+.00042*pore
    heightM[i]=stone-cuts-.014*lost+.001*lamina+.0014*streak+.00044*sand+
      .0018*chip+.00069*fleck+.00042*small*grit+.00028*fine*grain+.00016*quartz
    const rust=clamp(.13+.47*oxide+.46*stain-.15*matrix+.14*hue)
    const chalk=clamp(.13+.36*matrix+.16*streak+.23*crust+.41*quartz)
    const tone=clamp(.74+.21*hue+.14*crust+.21*streak+.29*lamina+.31*sand+.36*pebble+
      .31*grain*fine-.28*pore-.13*cavity-.15*notch-.33*wound-.10*lost)
    baseColorLinear[i*3]=tone*(.52+.34*chalk-.12*rust)
    baseColorLinear[i*3+1]=tone*(.32+.40*chalk-.204*rust)
    baseColorLinear[i*3+2]=tone*(.177+.37*chalk-.128*rust)
    roughness[i]=clamp(.82-.14*matrix+.096*lost+.092*wound+.085*pore+
      .15*pebble+.09*crust-.115*quartz)
    if(filtering)roughness[i]=compensateRoughness(roughness[i],.055,weight)
  }
  // Preserve sub-grey-step nonzero support when the diagnostic PNG is 8-bit.
  const editZone=susceptibility.map(x=>x>0?1:0)
  const dry={baseColorLinear,heightM,roughness,metallic,debug:{bedding,hardness,joint,mineral,susceptibility,editZone,loss}}
  // Optional seepage: water enters along existing fractures and softer beds.
  // It cannot reopen a joint or change layer identities. The sandstone keeps
  // its own flow coordinates, height profile and contact boundaries.
  const seepage=params.seepage??0
  if(seepage===0)return dry
  const source=new Float32Array(n),porosity=new Float32Array(n)
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const u=(x+.5)/w,v=(y+.5)/h
    const supply=smooth(.22,.72,noise(u,v,5,4,s+710))
    source[i]=supply*clamp(1.3*joint[i]+.44*susceptibility[i])
    porosity[i]=clamp(.78-.6*hardness[i]+.22*joint[i])
  }
  const damp=capillaryWeathering(ctx,heightM,{source,porosity,amount:seepage,travelM:.076,crustM:.00012})
  const aged=applyCapillary(ctx,dry,damp)
  return {...aged,debug:{...aged.debug,source,porosity}}
}
