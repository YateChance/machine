import {noise,fbm,stream,clamp,smooth,type Surface,type Context} from './kit.ts'
import {masonryCourses,capillaryWeathering} from './craft.ts'

const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const linear=(v:number)=>{
  const x=clamp(v/255)
  return x<=.04045?x/12.92:((x+.055)/1.055)**2.4
}
const delta=(v:number)=>v-Math.round(v)

/** Weathered fired clay. The water supply, propagation and visible response
 * are separate so the author can replace one without changing the layout. */
export default function generate(ctx:Context):Surface{
  const {width:w,height:h,params:p,seed}=ctx
  const n=w*h,field=()=>new Float32Array(n)
  const {cols=6,rows=14,jointM=.011,depthM=.0048,wear=.64,moisture=.82,efflorescence=.56}=p
  const masonry=masonryCourses(ctx,{cols,rows,jointM,depthM,stagger:.5,irregularity:.54,wear})
  const {heightM,face,shoulder,spall,grain,pore,firing}=masonry
  const source=field(),porosity=field(),speck=field(),mottle=field(),slip=field()
  const glazeSeed=stream(seed,'kiln-flash')
  const flecks=Array.from({length:cols*rows},()=>({phase:glazeSeed(),lime:glazeSeed(),soot:glazeSeed()}))
  const r=stream(seed,'water-supply')
  const sites=Array.from({length:5},(_,i)=>({
    x:(i+.15+.7*r())/5, y:.82+.14*r(), rx:.045+.112*r(), rise:.07+.21*r(), strength:.65+.35*r()
  }))
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const u=(x+.5)/w,v=(y+.5)/h
    const wave=fbm(u,v,9,8,seed+81,4)-.5
    const warp=fbm(u,v,17,12,seed+82,4)-.5
    let supply=0
    for(const s of sites){
      const a=delta(u+.102*wave-s.x)/s.rx,b=delta(v+.105*warp-s.y)
      const d=a*a+(b/(b<0?s.rise:.072))**2
      supply=Math.max(supply,s.strength*(1-smooth(.02,1.4,d)))
    }
    // Lime joints wick faster than the fired face. Pits and exposed chips
    // influence permeability but do not decide where the water comes from.
    porosity[i]=clamp(.86-.52*face[i]+.21*pore[i]+.22*spall[i]+.25*warp)
    source[i]=clamp(supply*(.62+.44*porosity[i]+.28*wave))
    speck[i]=noise(u,v,143,112,seed+19)
    mottle[i]=fbm(u,v,24,35,seed+24,4,.58)
    // A friable lime veil collects unevenly. Inclusions stop at the
    // brick boundary. Exposed cores lost most of this coating.
    const piece=flecks[masonry.id[i]]
    const cloud=fbm(u+piece.phase,v+piece.phase*.5,8,13,seed+35,4,.65)
    slip[i]=face[i]*(1-spall[i])*smooth(.63,.91,
      .59*cloud+.25*speck[i]+.16*mottle[i]+.28*piece.lime+.16*(grain[i]-.5))
  }
  const {wet,bloom,depositM}=capillaryWeathering(ctx,heightM,{source,porosity,travelM:.035,amount:moisture})
  const baseColorLinear=new Float32Array(n*3),roughness=field(),metallic=field(),salt=field()
  for(let i=0;i<n;i++){
    const f=face[i],heat=firing[i]-.5,g=grain[i]-.5,m=mottle[i]-.5,s=speck[i]-.5
    const oxide=flecks[masonry.id[i]].soot-.5
    const burnt=smooth(.14,.55,heat+.28*m+.32*oxide)
    const dust=slip[i]*.076
    const flake=spall[i]*.78+shoulder[i]*.18
    const fine=32*g+16*s+32*m-24*pore[i]+12*flake
    const ash=105+46*g+42*s+18*m
    const glaze=burnt*(1-spall[i])
    const drySalt=clamp(bloom[i]*efflorescence*(.76+1.6*m+.52*s))
    salt[i]=drySalt
    heightM[i]+=depositM[i]*efflorescence
    const damp=Math.sqrt(wet[i])*mix(.66,.54,f)
    // Mix the two dielectric identities in linear light. No AO in albedo.
    const tone=(mortar:number,clay:number)=>{
      const dry=mix(mix(linear(mortar),linear(clay+fine),f),.45,dust)
      return mix(dry*(1-damp),.55,drySalt*.34)
    }
    baseColorLinear[3*i]=tone(ash+5,153-50*heat-18*glaze-11*oxide)
    baseColorLinear[3*i+1]=tone(ash,83-37*heat-13*glaze+11*oxide)
    baseColorLinear[3*i+2]=tone(ash-7,57-21*heat-6*glaze+9*oxide)
    roughness[i]=clamp(.88-.108*f+.06*g-.045*glaze+.078*pore[i]+.068*flake+.024*s-.18*wet[i]+.09*drySalt+.067*dust)
  }
  return {heightM,roughness,baseColorLinear,metallic,debug:{face,shoulder,spall,firing,grain,pore,slip,source,porosity,wet,salt}}
}
