import { tintPigment, clamp, smooth, stream, type Context, type Surface } from './kit.ts'
import { fibers } from './signals.ts'
import { detailWeight } from './scales.ts'
import { lattice, linear } from './lattice.ts'
import { lockField } from './pile.ts'
import { comb } from './strands.ts'
import { flockYarn } from './flock-yarn.ts'

export default function generate(ctx:Context):Surface {
  if(ctx.params.recipe===1)return flockYarn(ctx)
  const {width:w,height:h,seed,params:p,sizeM:[sx,sy]}=ctx
  const field=(x:number,y:number,salt:number)=>lattice(ctx,x,y,salt)
  const axisU=Math.round(p.axisU??2),axisV=Math.round(p.axisV??4)
  if(!axisU&&!axisV)throw RangeError('At least one stripe frequency must be nonzero')
  const phase=stream(seed,'dye offset')()
  const fraction=clamp(p.creamFraction??.44),contrast=p.bandContrast??1
  const nap=(p.napDegrees??-65)*Math.PI/180,strength=p.marling??1
  const lengthMm=p.lockMm??4
  const crown=lockField(ctx,nap,lengthMm),roving=lockField(ctx,nap,p.spotMm??5,true)
  const waviness=field(5,6,123),join=field(29,32,32)
  const clump=field(41,35,48),tip=field(116,95,49),fine=field(243,159,24)
  const across=field(27,22,51),along=field(41,38,52)
  const shell=field(77,47,128),mottling=field(19,18,31),dye=field(42,35,15)
  const tick=field(388,152,86),fuzz=field(628,375,88),grain=field(206,107,53)
  const split=field(119,83,414),skein=field(192,101,415),flecks=field(276,162,418)
  const detailGain=detailWeight(ctx,.00034)
  const filament=detailGain?fibers(ctx,{density:1.2e6,angle:nap,spread:1.05,
    lengthM:.00075*lengthMm,widthM:.00017,bendM:.00022,seed:seed+701}):undefined
  const creamRGB=linear([216,211,195]),cold=linear([87,100,118])
  const fawn=linear([180,147,111]),ash=linear([154,151,148])
  const mid=creamRGB.map((light,c)=>.37*light+.63*cold[c])
  const n=w*h,rgb=new Float32Array(n*3),heightM=new Float32Array(n)
  const cream=new Float32Array(n),marl=new Float32Array(n),tuft=new Float32Array(n)
  const rough=new Float32Array(n)
  // A fixed physical edge feather is converted to stripe phase units.
  const perM=Math.hypot(axisU/sx,axisV/sy)
  const feather=Math.hypot(.00145*perM,.62*axisU/w,.62*axisV/h)
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const u=(x+.5)/w,v=(y+.5)/h
    const a=across(u,v),b=along(u,v)
    const q=u+.020*a+.005*tip(u,v),r=v+.018*b+.0045*fine(u,v)
    const pack=clump(q,r),part=shell(q,r),under=dye(q,r),cloud=mottling(q,r)
    const drift=.0095*a+.0052*part+.0014*tip(q,r)
    const staple=tick(u+drift,v+.002*part),wisps=fuzz(u+drift,v+.0014*b)
    const flake=grain(u+.010*a+.0023*part,v+.005*b)
    const cu=q+.0043*flake,cv=r+.0022*part
    const lock=tuft[i]=crown(cu,cv)
    const s=axisU*u+axisV*v+phase+.0027*perM*(waviness(u,v)+1.85*join(q,r)
      +1.4*pack+.66*part+.42*flake+.24*staple)
    const stripeDistance=.5*fraction-Math.abs(s-Math.round(s))
    const milk=cream[i]=smooth(-feather,feather,stripeDistance)

    // Individual ends reveal the undercoat inside a broader fawn tuft.
    const splitU=u+.021*a+.009*part+.003*flake,splitV=v+.011*b+.004*pack
    const tufts=split(splitU,splitV)
    const yarnlets=skein(splitU+.003*tufts,splitV+.002*part)
    const ends=flecks(splitU+.004*yarnlets,splitV+.002*tufts)
    const dyeEnds=.22*tufts+.24*yarnlets+.14*ends
    const warm=marl[i]=clamp(roving(cu,cv)*(1.05+.42*part+.28*flake+1.35*dyeEnds))
    const greys=clamp(.24+.68*under+.32*cloud+.17*flake+.33*tufts)
    const crownTone=.44*(lock-.35)
    const darkGain=1+strength*(.47*pack+.34*part+.19*under+.32*flake+.16*staple
      +.12*wisps+.59*tufts+.49*yarnlets+.32*ends+crownTone)
    const warmGain=1+strength*(.34*pack+.20*part+.23*flake+.13*staple
      +.46*tufts+.44*yarnlets+.26*ends+.72*crownTone)
    const lightGain=1+strength*(.12*cloud+.13*pack+.095*part+.09*flake+.061*staple
      +.04*wisps+.074*tufts+.081*yarnlets+.064*ends+.24*crownTone)
    for(let c=0;c<3;c++){
      const yarn=(cold[c]*(1-greys)+ash[c]*greys)*darkGain
      const dyed=yarn+(fawn[c]*warmGain-yarn)*warm
      const ivory=creamRGB[c]*lightGain
      rgb[i*3+c]=clamp(mid[c]+contrast*(dyed+(ivory-dyed)*milk-mid[c]))
    }
    // Pigment boundaries never enter the mechanical height or roughness.
    const strand=filament?.[i]??0
    heightM[i]=.00020*cloud+.000185*pack+.00015*part+.000093*flake
      +.000185*(lock-.35)+detailGain*(.000041*staple+.000030*wisps+.000073*strand)
    rough[i]=clamp(.897+.075*cloud+.080*part+.058*flake+.030*staple-.046*lock-.046*strand)
  }
  comb(ctx,{rgb,h:heightM,rough,cream},nap,lengthMm*.001)
  tintPigment(rgb,p)
  return {baseColorLinear:rgb,heightM,roughness:rough,metallic:new Float32Array(n),
    debug:{ivory:cream,roving:marl,crown:tuft}}
}
