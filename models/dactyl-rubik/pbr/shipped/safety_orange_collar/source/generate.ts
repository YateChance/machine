import { clamp, fbm, noise, smooth, type Context, type Surface } from './kit.ts'
import { anisotropic, scratches, simplex } from './signals.ts'

export default function generate(ctx:Context):Surface {
  const {width,height,seed,params} = ctx
  const field = () => new Float32Array(width*height)
  const baseColorLinear = new Float32Array(width*height*3), heightM = field(), metallic = field(), roughness = field()
  const print = anisotropic(ctx,{angle:.47,spread:.41,lengthM:.011,widthM:.0023,seed:seed+1})
  const knocks = scratches(ctx,{lengthM:.0022,widthM:.0014,density:7800,angle:.3,spread:1.54,seed:seed+2})
  const scuff = scratches(ctx,{lengthM:.009,widthM:.00022,density:5100,angle:-.5,spread:.64,bendM:.00029,seed:seed+3})
  for(let row=0,index=0;row<height;row++) for(let col=0;col<width;col++,index++) {
    const across = (col+.5)/width, along = (row+.5)/height
    const orangePeel = simplex(across,along,86,86,seed+4)-.5
    const sand = noise(across,along,361,361,seed+5)-.5
    const flow = fbm(across,along,7,6,seed+6,4,.6)-.5
    const oil = smooth(.5,.81,print[index]+.58*flow)
    const lip = 1-smooth(.0004,.0032,Math.abs(Math.abs(along-.5)*ctx.sizeM[1]-.016))
    const flake = fbm(across,along,46,39,seed+7,3,.68)
    const pit = smooth(.71,.98,noise(across,along,94,105,seed+8))
    const damage = params.wear*(.64*knocks[index]+.38*scuff[index]+lip*(.235+.5*(flake-.5))
      +.26*sand+.18*orangePeel+pit*(.245+.34*flow)+.29*(flake-.5))
    const lost = smooth(.43,.55,damage), bare = smooth(.625,.73,damage)
    const enamel = 1-lost, primer = lost-bare
    const tint = 1+.15*flow+.06*orangePeel+.042*sand-.045*oil
    baseColorLinear[3*index] = clamp(enamel*.944*tint+primer*.063+bare*.685)
    baseColorLinear[3*index+1] = enamel*params.green*tint+primer*.052+bare*.714
    baseColorLinear[3*index+2] = enamel*.014*tint+primer*.042+bare*.74
    const gloss = Math.max(.3,Math.min(.62,.476+.16*flow+.12*orangePeel+.095*sand-params.gloss*oil+.19*scuff[index]))
    roughness[index] = enamel*gloss+primer*.61+bare*.302
    metallic[index] = .968*bare
    heightM[index] = 1e-6*(enamel*(49+params.peelUm*orangePeel)+18*(1-bare)+19*sand-12*bare-18*scuff[index])
  }
  return {baseColorLinear,heightM,roughness,metallic}
}
