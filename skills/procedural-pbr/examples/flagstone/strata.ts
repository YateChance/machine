// Per-piece bedding, mineral composition and relief on a quarried split face.
// Local coordinates belong to the stone, including its copies across the tile.
import { clamp, smooth, stream, type Context } from './kit.ts'
import { lattice, linear } from './lattice.ts'
import { detailWeight } from './scales.ts'

function stoneDefinition(seed:number, id:number, warmMix:number, variation:number) {
  const next = stream(seed, 'rock/mineral-' + id)
  // Continuous mineral mixing keeps nearby pigment settings comparable.
  const base=next(),worn=next()
  const ochre=clamp(warmMix+variation*(base-.5))
  const value=variation*(next()-.5)*34, iron=(next()-.5)*9
  const pigment=linear([121+43*ochre+value+iron,
    123+9*ochre+value*.94,126-30*ochre+value*.83-iron])
  const angle = next()*Math.PI, ca = Math.cos(angle), sa = Math.sin(angle)
  const ox=next(), oy=next()
  const surfaceHeight = .009+.010*next(), slopeX = (next()-.5)*.035, slopeY=(next()-.5)*.035
  const splitIntensity = (.40+1.20*next())*(1-.36*worn)
  const steps = Array.from({length:8}, () => {
    const angle = (next()-.5)*1.6 + (next()<.25 ? 1.65 : 0)
    return {x:(next()-.5)*.25, y:(next()-.5)*.23,
      tx:Math.cos(angle),ty:Math.sin(angle),length:.021+.092*next(),
      width:.008+.038*next(),clip:.75+next()*.45, corner:.62+.36*next(),
      drop:(.00055+.0042*next()**2)*splitIntensity, tilt:(next()-.5)*.6,
      grain:.10+.56*next()}
  })
  const faults=Array.from({length:4},(_,j)=>{
    const angle = (next()-.5)*(j===0?.5:2.8)
    return {x:(next()-.5)*.17,y:(next()-.5)*.19,tx:Math.cos(angle),ty:Math.sin(angle),
      radius:(j===0?.055:.020)+.076*next(),width:.00032+.00115*next(),
      kink:(next()-.5)*.48, bend:(next()-.5)*.47, knee:(next()-.5)*.052,
      offset:(next()-.5)*.045, depth:(.00060+.0029*next()**1.4)*splitIntensity,
      pale:next()<.12}
  })
  return {ochre,worn,pigment,ca,sa,ox,oy,surfaceHeight,slopeX,slopeY,splitIntensity,steps,faults}
}

export function createStrata(ctx: Context) {
  const {seed,params:p} = ctx
  const bedding=p.bedding??1,warm=p.warmMix??.5,variation=p.variation??.8
  const sheets = new Map<number, ReturnType<typeof stoneDefinition>>()
  const F = (x:number,y:number,s:number)=>lattice(ctx,x,y,s)
  const low=F(9,11,301), fleecing=F(23,33,345), meso=F(44,70,317)
  const rift=F(34,52,355), breaks=F(126,153,320)
  const lens=F(31,92,376), sand=F(265,330,363), chips=F(125,156,366)
  const silica=F(398,456,375), silt=F(719,656,379)
  const aa=detailWeight(ctx,.0021)
  const gritBand=aa?F(1163,1087,382):undefined
  const dustColour=linear([132,114,89])
  const quartz=linear([193,173,147]), rust=linear([126,85,55])
  const fissility=F(35,76,424), shelly=F(75,98,428), pitting=F(158,165,435)
  const state={r:0,g:0,b:0,heightM:0,rough:0,fault:0,spall:0}
  return (id:number,cx:number,cy:number,edgeDistance:number) => {
    let stone=sheets.get(id)
    if(!stone){stone=stoneDefinition(seed,id,warm,variation);sheets.set(id,stone)}
    const x=cx*stone.ca+cy*stone.sa, y=cy*stone.ca-cx*stone.sa
    const u=x+stone.ox, v=y+stone.oy
    const coarse=low(u,v), mid=fleecing(u,v), weather=meso(u+.023*coarse,v+.018*mid)
    const reliefNoise=rift(u+.017*mid,v+.011*coarse)
    const broken=breaks(u+.006*mid,v+.003*weather)
    // A softer sediment bed weathers preferentially at thin points in a
    // lifted lamina. The same exposure interrupts older hard fracture lips.
    const fu=u+.035*coarse+.014*mid+.0045*reliefNoise
    const fv=v+.044*coarse+.020*weather+.0048*broken
    const lam=fissility(fu,fv), flint=shelly(fu+.007*lam,fv-.005*weather)
    const pitNoise=pitting(fu+.005*flint,fv+.003*lam)
    const strat=lens(u+.010*mid, v+.028*coarse+.010*reliefNoise+.002*broken)
    const bed=.76*lam+.52*strat+.25*weather+.13*flint
    const torn=smooth(-.06,.059,bed)
    const band=1-smooth(.012,.12,Math.abs(bed+.01))
    const scaly=clamp((1-stone.worn*.67)*(.64+.94*mid+.47*coarse))
    const jointExposure=smooth(-.29,.31,mid+.60*weather+.63*lam+.28*flint)
    const a=x+.014*coarse+.0103*reliefNoise+.0023*broken
    const b=y+.013*mid+.0081*weather+.0020*broken
    const grit=sand(u+.003*mid,v+.0015*weather), granules=chips(u,v)
    const crystal=silica(u+.001*strat,v), fine=silt(u,v)
    // Flat, naturally broken ledges have finite lateral extent. Several
    // nonparallel planes bound each flake. The steps erode into the host face.
    let flakeHeight=0, fresh=0, lip=0
    for(const flake of stone.steps){
      const dx=a-flake.x,dy=b-flake.y
      const s=(dx*flake.tx+dy*flake.ty)/flake.length
      const t=(dy*flake.tx-dx*flake.ty)/flake.width
      if(Math.abs(s)>1.2||Math.abs(t)>1.2)continue
      const extent=Math.max(s,-s*.98,t+s*.17,-t+s*flake.tilt,
        (.69*s+.61*t)/flake.clip,(-.67*s+.55*t)/flake.corner)
      const inside=(1-extent)*flake.width
      const face=smooth(-.0023,.0013,inside)
      flakeHeight+=flake.drop*face*(.70+.22*s+.19*t)
      fresh+=face*flake.grain
      lip=Math.max(lip,1-smooth(.00035,.0026,Math.abs(inside)))
    }
    let joint=0, infill=0, jointDepth=0, ledgeHeight=0
    for(const fracture of stone.faults){
      const dx=x-fracture.x,dy=y-fracture.y
      const t=dx*fracture.tx+dy*fracture.ty
      if(Math.abs(t)>=fracture.radius)continue
      const across=dy*fracture.tx-dx*fracture.ty
      const track=fracture.kink*Math.max(0,t-fracture.knee)+fracture.bend*Math.min(0,t-fracture.offset)
        +.006*reliefNoise+.0024*weather+.00115*broken
      const lateral=across-track, along=smooth(0,.30,1-Math.abs(t)/fracture.radius)
      const g=along*(.78+.22*smooth(-.23,.12,broken))*
        (1-smooth(.00012,fracture.width*1.9+.0004,Math.abs(lateral)))
      if(fracture.pale)infill=Math.max(infill,g)
      else{
        joint=Math.max(joint,g)
        jointDepth+=g*fracture.depth
        ledgeHeight+=along*fracture.depth*.65*smooth(-.0007,.0022,lateral)
          *(1-smooth(.002,.012+fracture.radius*.07,lateral))
      }
    }
    const fleck=aa*smooth(.15,.40,crystal+.34*granules+.27*grit)
    const pore=aa*smooth(.20,.49,-crystal*.8-grit*.55+granules*.42)
    const oxide=smooth(.105,.43,mid*.70+weather*.39+granules*.16)*(.055+.24*stone.ochre)
    const openQuartz=clamp(.05+.29*strat+.22*coarse+.10*granules)*(.25+.36*(1-stone.ochre))
    // Brown iron film in pores is patchy. Pale detrital grains, exposed by
    // flaking, are concentrated on the broken bed and along resistant lenses.
    const grainPatch=smooth(-.13,.27,granules+.5*flint+.26*lam)
    // Loose quartz and grain pull-outs share the same fine-scale positions
    // across channels. Fine pores collect along the more erodible beds.
    const gritSample=gritBand?.(u+.001*grit,v+.0008*crystal)??0
    const glint=aa*smooth(.23,.48,gritSample+.33*fine+.22*crystal)*(.34+.66*grainPatch)
    const cavity=aa*smooth(.21,.49,-gritSample-.38*fine+.25*pitNoise)*(.42+.58*scaly)
    const aggregate=aa*smooth(.11,.49,crystal*.79+grit*.69+.29*pitNoise)*grainPatch
    const matrix=smooth(.06,.45,-pitNoise*.76-grit*.37-flint*.53)*(.42+.58*grainPatch)
    const patina=smooth(-.08,.37,bed+.54*coarse+.32*flint)
    const multiplier=.935+.27*coarse+.265*mid+.22*weather+.18*strat+.14*granules+.14*grit+.075*fine
        +bedding*scaly*(.24*lam+.16*flint+.10*torn-.11*band)-.12*matrix
        +bedding*(.071*Math.min(1,fresh)-.17*joint*(.25+.75*jointExposure))-.065*pore
        +aa*.15*gritSample-.36*cavity
    const mineral=clamp(openQuartz*.90+.11*fleck+.17*aggregate+.085*infill+.27*glint)
    const rimDust=.14*(1-smooth(.001,.018,edgeDistance))*(.65+.58*mid)
    for(let c=0;c<3;c++){
      let value=stone.pigment[c]*multiplier
      value+=(quartz[c]-value)*mineral
      value+=(rust[c]*(.75+.25*weather)-value)*(oxide+.09*patina)
      value+=(dustColour[c]-value)*rimDust
      if(c===0)state.r=clamp(value)
      else if(c===1)state.g=clamp(value)
      else state.b=clamp(value)
    }
    const longitudinal=.0024*coarse+.0025*mid+.00115*weather+.0010*strat
    const minerals=.00041*granules+.00023*grit+.00016*crystal+.000062*fine-.00036*pore
      -.00062*matrix+.00040*aggregate+.00019*glint-.00029*cavity+.00015*aa*gritSample
    const naturalBeds=scaly*(.0026*torn-.00085*band+.0027*lam+.0010*flint)
    const blunting=.22+.67*jointExposure
    state.heightM=stone.surfaceHeight+stone.slopeX*cx+stone.slopeY*cy
      +stone.splitIntensity*longitudinal+minerals+bedding*(naturalBeds+flakeHeight*.55+blunting*(ledgeHeight*.60-jointDepth))
    state.rough=clamp(.815+.067*mid+.050*weather+.037*grit-.044*fleck
      -.026*stone.worn+.017*lip+.017*joint+.030*matrix+.019*patina+.055*cavity-.074*glint)
    state.fault=joint*blunting
    state.spall=clamp(fresh)
    return state
  }
}
