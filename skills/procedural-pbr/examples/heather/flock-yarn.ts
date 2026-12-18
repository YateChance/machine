import {clamp,smooth,stream,tintPigment,type Context,type Surface} from './kit.ts'
import {lattice,linear} from './lattice.ts'
import {scatterTips} from './flock-tips.ts'

// Filtered, continuous dye distribution under the cut fibres. The pigment
// and the compressed pile have separate spatial scales and random streams.
export function flockYarn(ctx:Context):Surface {
  const {width:w,height:h,seed,params:p,sizeM:[sx,sy]}=ctx
  const {lockMm=4,spotMm=5,napDegrees=-65,warmShare=.4,marling=1,
    creamFraction=.44,bandContrast=1}=p
  const axisU=Math.round(p.axisU??2),axisV=Math.round(p.axisV??4)
  if(!axisU&&!axisV)throw RangeError('At least one stripe frequency must be nonzero')
  const nap=napDegrees*Math.PI/180,phase=stream(seed,'flock/dye shift')()
  const frequency=Math.hypot(axisU/sx,axisV/sy)
  const feather=Math.hypot(.00207*frequency,.66*axisU/w,.66*axisV/h)
  const pitch=Math.max(sx/w,sy/h)
  const cells=(metres:number,mm:number)=>Math.max(3,Math.min(1140,Math.round(1000*metres/mm)))
  const field=(mm:number,salt:number)=>lattice(ctx,cells(sx,mm),cells(sy,mm),salt)
  const sway=field(27,730),seep=field(7,731)
  const colour=field(spotMm*.58,732),pairs=field(spotMm*.32,733)
  const ends=field(spotMm*.158,734),clusters=field(spotMm*1.53,735)
  const direction=field(3.8*lockMm,741),breaks=field(lockMm*.92,742)
  const pressure=field(lockMm*1.64,743),tuft=field(lockMm*.43,744)
  const knots=field(lockMm*.22,745),fibre=field(.42,746),dust=field(.225,747)
  const n=w*h,baseColorLinear=new Float32Array(n*3),heightM=new Float32Array(n)
  const roughness=new Float32Array(n),crown=new Float32Array(n)
  const ivory=new Float32Array(n),roving=new Float32Array(n)
  const cream=linear([224,218,198]),blue=linear([72,83,103]),grey=linear([150,148,145])
  const tan=linear([171,146,130])
  const cutWidth=.20+Math.min(.22,.91*pitch/(.001*spotMm))
  const threshold=.74*(.56-warmShare)
  const thresholdWeight=smooth(0,.13,warmShare)
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const u=(x+.5)/w,v=(y+.5)/h
    const soft=pressure(u,v),angle=nap+1.72*direction(u,v)+1.53*breaks(u,v)
    const dx=.001*lockMm*Math.cos(angle)/sx,dy=.001*lockMm*Math.sin(angle)/sy
    const a=u+dx*(.49*soft+.17),b=v+dy*(.49*soft+.17)
    // Stretch the same clump along the local nap and split at the ends.
    const pad=.42*tuft(a-.13*dx,b-.13*dy)+.58*tuft(a+.10*dx,b+.10*dy)
    const split=knots(a+.17*pad*dy*sy/sx,b-.17*pad*dx*sx/sy)
    const lint=fibre(u+.10*split*dx,v+.10*split*dy)
    const grit=dust(u,v)
    const top=crown[i]=smooth(-.40,.41,pad+.59*split+.22*soft+.35*lint)
    heightM[i]=.00013*soft+.000114*(top-.5)+.000073*split+.000049*lint+.000031*grit
    roughness[i]=clamp(.918-.068*top+.046*soft+.061*split+.029*grit)
    const bleed=seep(u,v),wave=sway(u,v)
    const offset=.0037*wave+.0035*bleed+.00203*pad+.0014*split+.00085*lint
    const s=u*axisU+v*axisV+phase+offset*frequency
    const milk=ivory[i]=smooth(-feather,feather,.5*creamFraction-Math.abs(s-Math.round(s)))
    const q=u+dx*(.50*pad+.20*split+.13*lint)
    const r=v+dy*(.50*pad+.20*split+.13*lint)
    const bunch=clusters(q,r),marl=colour(q,r),fleck=pairs(q,r),thread=ends(q,r)
    const members=.91*marl+.76*fleck+.45*thread+.37*bunch+.21*pad
    const warm=roving[i]=thresholdWeight*smooth(threshold-cutWidth,threshold+cutWidth,members)
      *clamp(.83+.41*split+.34*thread+.23*lint)
    const ash=clamp(.27+.32*bunch-.26*fleck+.48*thread+.39*split+.24*pad)
    const tint=marling*(.24*soft+.32*pad+.41*split+.37*lint+.35*grit+.16*thread+.17*(top-.5))
    for(let c=0;c<3;c++){
      const cool=blue[c]+(grey[c]-blue[c])*ash
      const yarn=(cool+warm*(tan[c]-cool))*(1+tint)
      const light=cream[c]*(1+.235*tint)
      const middle=.36*cream[c]+.64*blue[c]
      baseColorLinear[3*i+c]=clamp(middle+bandContrast*(yarn+milk*(light-yarn)-middle))
    }
  }
  scatterTips(ctx,{baseColorLinear,roughness,heightM,ivory},nap,direction,breaks)
  tintPigment(baseColorLinear,p)
  return {baseColorLinear,heightM,roughness,metallic:new Float32Array(n),debug:{ivory,roving,crown}}
}
