import { fbm, noise, smooth, type Context, type Surface } from './kit.ts'
import { anisotropic, scratches, simplex } from './signals.ts'

export default function generate(ctx:Context):Surface {
  const {width,height,params,seed} = ctx
  const field = () => new Float32Array(width*height)
  const baseColorLinear = new Float32Array(width*height*3), heightM = field(), metallic = field(), roughness = field()
  const wipe = anisotropic(ctx,{lengthM:.037,widthM:.0021,angle:-.43,spread:.18,seed:seed+1})
  const dust = scratches(ctx,{lengthM:.0019,widthM:.0011,density:11800,angle:.86,spread:1.52,seed:seed+2})
  for(let row=0,index=0;row<height;row++) for(let col=0;col<width;col++,index++) {
    const across = (col+.5)/width, along = (row+.5)/height
    const flow = fbm(across,along,8,8,seed+3,4,.6)-.5
    const melt = simplex(across,along,118,118,seed+4)-.5
    const powder = noise(across,along,322,322,seed+5)-.5
    const peel = melt+.51*powder
    const clean = smooth(.45,.84,wipe[index]+.5*flow)
    const deposit = (1-clean)*(.35*smooth(.17,.46,-peel)+dust[index])
    const value = 1+.064*flow+.048*peel-params.dust*deposit
    baseColorLinear[3*index] = .841*value
    baseColorLinear[3*index+1] = .793*value
    baseColorLinear[3*index+2] = .683*value
    roughness[index] = Math.max(.38,Math.min(.64,params.roughness+.094*peel+.13*flow-.099*clean+.148*deposit))
    heightM[index] = 1e-6*(params.peelUm*peel+12*deposit+15*flow)
  }
  return {baseColorLinear,heightM,roughness,metallic}
}
