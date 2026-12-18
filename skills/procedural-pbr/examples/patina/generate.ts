import {clamp,smooth,roundedBox,fbm,noise,type Context,type Surface} from './kit.ts'
import {spectral} from './fields.ts'
import {perlin,anisotropic,scratches} from './signals.ts'
import {tileSampler} from './patterns.ts'
import {edgeWear} from './surface.ts'

/** Service panels in marine air. Geometry, exposure and paint finish can be edited separately.
 * Pixel row grows downwards. Distances are metres, RGB is linear, masks are fractional coverage. */
export default function generate(ctx:Context):Surface {
  const {width:w,height:h,seed:s,params}=ctx
  const n=w*h,plane=()=>new Float32Array(n)
  const baseColorLinear=new Float32Array(n*3),roughness=plane(),metallic=plane(),heightM=plane()
  const paint=plane(),rust=plane(),joint=plane(),panel=plane(),drip=plane()
  const tile=tileSampler(ctx,{cols:2,rows:3,gapM:.004,radiusM:.006,phase:[.076,.08]})
  const footprint=Math.max(ctx.sizeM[0]/w,ctx.sizeM[1]/h)
  const aging=clamp(params.aging??.58),polish=clamp(params.polish??.1)
  // First build the formed plate. Keep paint damage out of the curvature estimate.
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const u=(x+.5)/w,v=(y+.5)/h,p=tile(u,v),dx=p.dxM,dy=p.dyM
    const inset=roundedBox(dx,dy,p.hxM-.075,p.hyM-.063,.039)
    const folded=1-smooth(-.009,.009,inset)
    const bead=1-smooth(.002,.009,Math.abs(inset-.012))
    // Three fasteners per vertical flange, with pressed washers and domed heads.
    const a=Math.abs(dx)-p.hxM+.032,b=Math.abs(dy)
    const offset=p.hyM-.032
    const r=Math.hypot(a,Math.min(b,Math.abs(b-offset)))
    const washer=smooth(.008,.011,r)*(1-smooth(.014,.016,r))
    const head=Math.sqrt(clamp(1-(r/.010)**2))
    const seat=1-smooth(.0007,.0026,Math.abs(r-.016))
    const rim=1-smooth(-.003,.001,p.distanceM)
    heightM[i]=rim*(.008-.0047*folded+.0012*bead+.0013*washer+.005*head-.0007*seat)
    joint[i]=1-rim
    panel[i]=p.variation
    // Rust runoff starts just below each washer and tapers under gravity.
    const t=dy>offset?dy-offset:dy>0?dy:dy+offset
    const spread=.026-.019*clamp(t/.15)
    const wind=(perlin(u,v,19,15,s+70)-.5)*.009
    drip[i]=smooth(.008,.02,t)*(1-smooth(.025,.168,t))*(1-smooth(.001,spread,Math.abs(a+wind)))
  }
  const lip=edgeWear(ctx,heightM,{radiusM:.008,depthM:.00068})
  // Broad damp areas, runoff streaks and directional contact have separate seeds.
  const cloud=spectral(ctx,{minM:.011,maxM:.55,beta:2.4,seed:s+17})
  const streak=anisotropic(ctx,{angle:Math.PI/2,lengthM:.085,widthM:.003,spread:.018,seed:s+7})
  const scuff=scratches(ctx,{angle:-.32,spread:.85,lengthM:.125,widthM:.0016,density:95,seed:s+32})
  const fine=Math.min(1,.0011/footprint)
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const u=(x+.5)/w,v=(y+.5)/h
    const grit=(noise(u,v,1024,1024,s+30)-.5)*fine
    const spots=fbm(u,v,43,43,s+3,5,.64)
    const pitting=fbm(u,v,192,192,s+14,3,.6)
    const flow=drip[i]*(.28+1.04*streak[i])
    const contact=smooth(.33,.76,.6*spots+.4*perlin(u,v,12,12,s+90))
    const stress=cloud[i]*.48+spots*.69+pitting*.32+.08*grit+(.09+.34*contact)*lip[i]+.24*flow+
      .09*(panel[i]-.5)+scuff[i]*.42+(aging-.58)*.55
    // Disjoint coverage: enamel -> ochre primer -> oxide or exposed steel. Gaskets are dielectric.
    const sheet=1-joint[i]
    const lost=smooth(.922,.983,stress)
    const through=smooth(.965,1.018,stress)
    const bare=smooth(.37,.53,.81*lip[i]+scuff[i]*.9+.6*(pitting-.5)-1.1*(cloud[i]-.5)-.19-.4*flow)
    const top=paint[i]=sheet*(1-lost)
    const primer=sheet*(lost-through)
    const oxide=rust[i]=sheet*through*(1-bare)
    const steel=metallic[i]=sheet*through*bare
    const mark=clamp(.96*flow+.22*(streak[i]-.5)+.28*smooth(.8,.96,stress))
    const tone=(.82+.35*panel[i]+.42*(cloud[i]-.5)+.17*(spots-.5)+.17*(streak[i]-.5)+.09*grit)
    const orange=smooth(.32,.7,.76*pitting+.24*spots+.18*grit)
    const spec=.48+.12*pitting
    const cream=.82+.27*spots
    // Local polish affects the intact enamel only. No AO or directional light in the albedo.
    baseColorLinear[i*3]=top*(.032*tone+.11*mark)+primer*.30*cream+oxide*(.057+.22*orange)+steel*spec+.016*joint[i]
    baseColorLinear[i*3+1]=top*(.182*tone*(1-.55*mark))+primer*.156*cream+oxide*(.016+.054*orange)+steel*spec*.96+.018*joint[i]
    baseColorLinear[i*3+2]=top*(.225*tone*(1-.72*mark))+primer*.059*cream+oxide*(.007+.014*orange)+steel*spec*.91+.02*joint[i]
    roughness[i]=clamp(top*(.5+.25*(cloud[i]-.5)+.12*(streak[i]-.5)+.08*grit+.1*mark-.22*polish)
      +primer*.69+oxide*(.79+.17*(pitting-.5))+steel*(.26+.17*pitting)+joint[i]*.85+.095*scuff[i])
    heightM[i]+=top*(.00039+.00015*grit+.00011*(pitting-.5))+.00016*primer
      +oxide*(.00015+.001*(pitting-.5)+.0007*grit)+.00009*grit*steel-.00021*scuff[i]*sheet
  }
  return {baseColorLinear,heightM,roughness,metallic,debug:{paint,rust,lip,scuff,drip,joint,panel}}
}
