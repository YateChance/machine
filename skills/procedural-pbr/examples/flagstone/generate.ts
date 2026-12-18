import { tintPigment, clamp, smooth, type Context, type Surface } from './kit.ts'
import { lattice } from './lattice.ts'
import { createStrata } from './strata.ts'
import { createGround } from './ground.ts'
import { weatheredMargin } from './weathering.ts'
import { createLayout } from './layout.ts'
import { wornPaving } from './worn-paving.ts'

export default function generate(ctx:Context):Surface {
  if(ctx.params.recipe===1)return wornPaving(ctx)
  const {width:w,height:h,params} = ctx, n=w*h
  const layout=createLayout(ctx), rock=createStrata(ctx), ground=createGround(ctx)
  const margin=weatheredMargin(ctx)
  const shore=lattice(ctx,29,25,143), spalls=lattice(ctx,87,83,114)
  const heightM=new Float32Array(n), roughness=new Float32Array(n)
  const baseColorLinear=new Float32Array(n*3), metallic=new Float32Array(n)
  const paving=new Float32Array(n), moss=new Float32Array(n), fracture=new Float32Array(n)
  const nearPixel=.65*Math.max(1/w,1/h)
  const marginWidth=Math.max(.03,nearPixel,.002+.017*(params.deposition??1))
  const sediment=new Float32Array(n),flakes=new Float32Array(n)
  for(let j=0,i=0;j<h;j++)for(let k=0;k<w;k++,i++){
    const u=(k+.5)/w,v=(j+.5)/h
    const tile=layout(u,v), d=tile.distance, y=i*3
    const body=smooth(-nearPixel,nearPixel,d)
    paving[i]=body
    let soilHeight=0,rr=0,rg=0,rb=0,soilRough=0,leaves=0
    if(d<marginWidth){
      const fill=ground(u,v,d)
      soilHeight=fill.heightM; soilRough=fill.rough
      rr=fill.r;rg=fill.g;rb=fill.b;leaves=fill.moss
    }
    if(d<=-nearPixel){
      heightM[i]=soilHeight;roughness[i]=soilRough
      baseColorLinear[y]=rr;baseColorLinear[y+1]=rg;baseColorLinear[y+2]=rb
      moss[i]=leaves
      continue
    }
    const face=rock(tile.id,tile.cx,tile.cy,d)
    if(d>=marginWidth){
      heightM[i]=face.heightM;roughness[i]=face.rough
      baseColorLinear[y]=face.r;baseColorLinear[y+1]=face.g;baseColorLinear[y+2]=face.b
      fracture[i]=face.fault; flakes[i]=face.spall
      continue
    }
    // The lower break rises sharply. Its rounded, chipped shoulder then
    // approaches the same split surface as the centre of the flag.
    const deposit=margin(u,v,d)
    const wear=.5+shore(u,v)
    const loss=.5+spalls(u,v)
    const shoulder=.0030+.013*wear*wear+.0040*loss*loss+.0054*deposit.bank
    const taper=clamp((d+.0008)/(shoulder+.0008))
    const rise=1-(1-taper)**2
    const packed=(1-smooth(-.0005,.004+wear*.002,d))
    const stoneMix=clamp(body*(1-packed*(.16+.48*leaves))*(1-.90*deposit.silt))
    sediment[i]=body*deposit.silt
    flakes[i]=body*face.spall
    const sideGrain=1-.09*(1-rise)
    baseColorLinear[y]=rr+(face.r*sideGrain-rr)*stoneMix
    baseColorLinear[y+1]=rg+(face.g*sideGrain-rg)*stoneMix
    baseColorLinear[y+2]=rb+(face.b*sideGrain-rb)*stoneMix
    const stoneTop=face.heightM
    const fillDepth=Math.max(0,stoneTop-soilHeight)
    const rubbleRamp=fillDepth*deposit.bank*.51*(1-smooth(-.004,.015,d))
    heightM[i]=soilHeight+(stoneTop-soilHeight)*rise*body+rubbleRamp*body*(1-rise)
    roughness[i]=soilRough+(clamp(face.rough+.065*(1-rise))-soilRough)*stoneMix
    moss[i]=leaves*(1-stoneMix)
    fracture[i]=body*face.fault
  }
  tintPigment(baseColorLinear,params)
  return {heightM,roughness,metallic,baseColorLinear,debug:{paving,sediment,moss,fracture,flakes}}
}
