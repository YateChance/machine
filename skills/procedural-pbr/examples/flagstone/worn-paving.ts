import {clamp,smooth,stream,tintPigment,type Context,type Surface} from './kit.ts'
import {lattice,linear} from './lattice.ts'
import {rubbleMesh} from './rubble-mesh.ts'

function mineral(ctx:Context,id:number){
  const next=stream(ctx.seed,'worn/sandstone/'+id)
  const {warmMix=.5,variation=.8}=ctx.params
  const angle=next()*Math.PI
  const warm=clamp(warmMix+variation*(next()-.5)*1.42)
  const level=(next()-.5)*variation*36,iron=(next()-.5)*variation*16
  const colour=linear([112+43*warm+level+iron,106+14*warm+.92*level,101-8*warm+.87*level-iron])
  return {colour,tx:Math.cos(angle),ty:Math.sin(angle),ox:next(),oy:next(),
    level:.009+.009*next(),dx:(next()-.5)*.039,dy:(next()-.5)*.039,
    split:next()<.29,offset:(next()-.5)*.172,slope:(next()-.5)*1.37,
    clean:next(),wear:.25+.72*next(),hard:next()}
}

export function wornPaving(ctx:Context):Surface {
  const {width:w,height:h,params:p,sizeM:[sx,sy]}=ctx,n=w*h
  const aa=.58*Math.max(sx/w,sy/h)
  const {bedding=1,deposition=1,mossCoverage=.4}=p
  const layout=rubbleMesh(ctx),quarry:ReturnType<typeof mineral>[]=[]
  const f=(x:number,y:number,id:number)=>lattice(ctx,x,y,id)
  const damp=f(8,9,661),runoff=f(17,19,662),banks=f(46,42,663),clumps=f(79,81,664)
  const gravel=f(176,167,665),sand=f(523,567,666),earth=f(938,989,667)
  const roots=f(126,135,668),tips=f(416,457,669),leaf=f(826,779,670)
  const fold=f(7,11,681),bed=f(14,29,682),grain=f(43,67,683),weather=f(79,82,684)
  const crystal=f(209,226,685),quartz=f(539,541,686),pore=f(1041,1016,687)
  const clay=linear([130,105,78]),humus=linear([66,47,34]),mossGreen=linear([66,71,33])
  const straw=linear([136,119,61]),silica=linear([195,175,149])
  const baseColorLinear=new Float32Array(n*3),heightM=new Float32Array(n),roughness=new Float32Array(n)
  const paving=new Float32Array(n),sediment=new Float32Array(n),moss=new Float32Array(n)
  const fracture=new Float32Array(n),flakes=new Float32Array(n)
  for(let j=0,i=0;j<h;j++)for(let k=0;k<w;k++,i++){
    const u=(k+.5)/w,v=(j+.5)/h
    const tile=layout(u,v),d=tile.distance
    const body=paving[i]=smooth(-aa,aa,d)
    // Rain carries fine soil onto some shoulders and leaves others bare.
    // Use the same undisturbed ground profile on both sides of the joint.
    let stone=1,bank=0,wear=0,soil=0,rough=0
    const edge=.036+.019*deposition+aa
    if(d<edge){
      const wet=damp(u,v),flow=runoff(u,v)
      const a=u+.014*flow,b=v+.016*wet
      const clod=banks(a,b),lump=clumps(a+.006*clod,b+.004*flow)
      const grit=gravel(u+.004*lump,v+.003*clod),grain=sand(u+.001*grit,v),fines=earth(u,v)
      const drift=smooth(-.33,.31,flow+.83*clod+.42*lump+.19*grit)
      const reach=.002+.018*deposition*drift**2+.003*(.5+grit)
      bank=clamp(deposition*drift)*(1-smooth(.001,edge,d))
      sediment[i]=body*bank*(1-smooth(-aa,reach+aa,d))
      wear=clamp(.5+clod+.32*lump+.21*grit)
      const tuft=roots(a+.007*clod,b+.006*lump)
      const branch=tips(u+.001*tuft,v+.001*grit),end=leaf(u+.001*branch,v+.001*grain)
      const patch=wet+.71*clod+.51*lump+.30*tuft+.18*grit
      const colony=smooth(0,.1,mossCoverage)*smooth(-.125,.12,patch+(mossCoverage-.54)*1.34)
        *(1-smooth(-.003,.007+.004*bank,d))
      const green=smooth(-.12,.27,tuft+.85*branch+.63*end+.33*grain)
      const mossMix=colony*(.40+.60*green)
      stone=body*(1-.91*sediment[i])*(1-.8*mossMix)*(.64+.36*smooth(-aa,.007+aa,d))
      moss[i]=mossMix*(1-stone)
      const twig=smooth(.21,.43,end+.71*branch+.37*tuft)
      const fleck=smooth(.19,.41,grit+.51*grain+.25*fines)
      const dark=clamp(.22+.50*wet+.29*flow+.51*colony+.33*lump)
      const dirt=1+.26*clod+.45*lump+.53*grit+.64*grain+.38*fines+.19*fleck
      const gold=clamp(.12+.38*lump+.30*tuft+.51*branch+.62*twig)
      for(let c=0;c<3;c++){
        const dust=(clay[c]+dark*(humus[c]-clay[c]))*dirt
        const sprig=(mossGreen[c]+gold*(straw[c]-mossGreen[c]))*(.83+.36*tuft+.65*branch+.57*end)
        baseColorLinear[3*i+c]=clamp(dust+(sprig-dust)*mossMix)
      }
      soil=.001+.005*bank+.0025*clod+.0023*lump+.0018*grit+.0012*fleck+.0008*grain+.00048*fines
        +colony*(.0022+.003*green+.001*twig)
      rough=.858+.059*grit+.048*fines+.053*colony-.062*dark-.02*fleck
      if(!stone){
        heightM[i]=soil;roughness[i]=clamp(rough)
        continue
      }
    }
    // Broad tilted planes polished by traffic. A few beds retain a narrow
    // discontinuity or an exposed quartz seam after the softer layers wear.
    const m=quarry[tile.id]??=mineral(ctx,tile.id)
    const x=tile.x*m.tx+tile.y*m.ty,y=tile.y*m.tx-tile.x*m.ty
    const a=x+m.ox,b=y+m.oy
    const arch=fold(a,b),wave=bed(a+.034*arch,b+.021*arch)
    const streak=grain(a+.021*wave,b+.017*arch+.009*wave)
    const spot=weather(a+.006*streak,b+.006*wave)
    const flint=crystal(a+.003*wave,b+.002*streak),spark=quartz(a,b),pit=pore(a,b)
    const plane=wave+.45*arch+.21*streak+.11*spot+.044*flint
    const island=smooth(-.26,.22,arch-.42*streak+.34*spot)
    const shelf=smooth(-.048,.061,plane)*island*m.wear
    const band=1-smooth(.014,.079,Math.abs(plane+.12))
    const terrace=y+.049*arch+.016*wave+.007*streak+.003*spot+m.offset
    const layer=terrace/(.039+.043*m.hard)
    const lip=1-smooth(.022,.106,Math.abs(layer-Math.round(layer)))
    const vein=clamp(.48*band+lip)*island*m.clean
    let crack=0
    if(m.split){
      const seam=y-m.offset-m.slope*Math.max(0,x-.018)+.039*arch+.014*streak+.006*spot+.002*flint
      crack=(1-smooth(.00035,.0021+aa,Math.abs(seam)))*(.79+.42*spot)
        *smooth(-.102,-.024,x)*(.0021/(.0021+aa))
    }
    const chip=smooth(.17,.42,flint+.53*spark-.27*spot)
    const grainPull=smooth(.23,.50,pit-.63*spark-.38*flint)
    const eroded=bedding*(.0039*shelf+.0021*wave+.00089*streak-.0028*crack
       -island*(.00063*band+.0011*lip*m.wear))
    const top=m.level+m.dx*x+m.dy*y+.0031*arch+.0012*wave+.00068*spot+eroded
       +.00036*flint+.00018*spark+.000092*pit+.00015*chip-.00024*grainPull
    const rise=smooth(-aa,.0045+.014*wear+.005*bank+aa,d)
    const apron=smooth(-aa,.008,d)*bank*.6
    heightM[i]=soil+(top-soil)*(rise+(1-rise)*apron)
    const bright=1+.28*arch+.26*wave+.18*streak+.14*spot+.14*flint+.12*spark+.092*pit
       +bedding*(.13*shelf-.31*crack)-.17*grainPull
    const quartzMix=clamp(.083*chip+.39*vein*bedding+.052*island*m.hard)
    for(let c=0;c<3;c++){
      const idx=i*3+c,paint=m.colour[c]*bright
      const pigment=paint+(silica[c]-paint)*quartzMix
      baseColorLinear[idx]=clamp(baseColorLinear[idx]+stone*(pigment-baseColorLinear[idx]))
    }
    const rock=.81-.061*m.hard+.060*spot+.053*flint+.034*pit-.089*quartzMix+.057*grainPull+.045*(1-rise)
    roughness[i]=clamp(rough+stone*(rock-rough))
    fracture[i]=stone*crack;flakes[i]=stone*shelf
  }
  tintPigment(baseColorLinear,p)
  return {baseColorLinear,heightM,roughness,metallic:new Float32Array(n),debug:{paving,sediment,moss,fracture,flakes}}
}
