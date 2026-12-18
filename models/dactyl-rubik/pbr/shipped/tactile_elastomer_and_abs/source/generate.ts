import { clamp, fbm, noise, smooth, type Context, type Surface } from './kit.ts'
import { scratches, simplex } from './signals.ts'

export default function generate(ctx:Context):Surface {
  const {width,height,seed,params} = ctx
  const field = () => new Float32Array(width*height)
  const baseColorLinear = new Float32Array(width*height*3), heightM = field(), metallic = field(), roughness = field()
  const scratchesTS = scratches(ctx,{angle:.28,spread:1.55,lengthM:.0067,widthM:.00018,density:params.scuffs,bendM:.00036,seed:seed+1})
  for(let row=0,index=0;row<height;row++) for(let col=0;col<width;col++,index++) {
    const across = (col+.5)/width, along = (row+.5)/height
    const touch = fbm(across,along,6,6,seed+2,4,.66)-.5
    const stipple = simplex(across,along,146,146,seed+3)-.5
    const micro = noise(across,along,369,369,seed+4)-.5
    const pit = smooth(.69,.94,noise(across,along,104,104,seed+5)+.16*stipple)
    const wear = scratchesTS[index]
    const value = clamp(.93+.042*touch+.041*micro+.025*stipple+.084*wear)
    baseColorLinear.fill(value,3*index,3*index+3)
    roughness[index] = Math.max(.68,Math.min(.88,.781+.235*touch+.087*micro+.048*pit-.24*wear))
    heightM[index] = 1e-6*(params.particlesUm*(stipple+.74*micro)-params.pitUm*pit-23*wear)
  }
  return {baseColorLinear,heightM,roughness,metallic}
}
