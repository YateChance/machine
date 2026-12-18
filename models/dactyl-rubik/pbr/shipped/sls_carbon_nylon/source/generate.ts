import { fbm, noise, smooth, type Context, type Surface } from './kit.ts'
import { anisotropic, scratches, simplex } from './signals.ts'

export default function generate(ctx:Context):Surface {
  const {width,height,params,seed} = ctx
  const field = () => new Float32Array(width*height)
  const baseColorLinear = new Float32Array(width*height*3), heightM = field(), metallic = field(), roughness = field()
  const handling = anisotropic(ctx,{lengthM:.008,widthM:.0026,angle:.24,spread:.64,seed:seed+1})
  const scrape = scratches(ctx,{lengthM:.009,widthM:.00025,density:16800,angle:.33,spread:1.15,bendM:.00025,seed:seed+2})
  for(let row=0,index=0;row<height;row++) for(let col=0;col<width;col++,index++) {
    const across = (col+.5)/width, along = (row+.5)/height
    const clouds = fbm(across,along,6,7,seed+3,5,.61)-.5
    const aggregate = simplex(across,along,149,149,seed+4)-.5
    const powder = noise(across,along,413,413,seed+5)-.5
    const grain = .71*powder+.76*aggregate
    const oil = smooth(.56,.84,handling[index]+.47*clouds)
    const polish = smooth(.07,.51,scrape[index])
    const dust = smooth(.86,.985,noise(across,along,289,289,seed+6))*(1-oil)
    const charcoal = params.carbon*(1+.45*clouds+.65*grain-.18*oil+.26*polish)+.042*dust
    baseColorLinear[3*index] = .94*charcoal
    baseColorLinear[3*index+1] = charcoal
    baseColorLinear[3*index+2] = 1.075*charcoal
    const matte = Math.max(.44,Math.min(.78,params.roughness+.24*grain+.12*clouds+.08*dust-params.burnish*oil))
    roughness[index] = matte*(1-polish)+.305*polish
    heightM[index] = 1e-6*(params.grainUm*grain*(1-.38*oil-.47*polish)+17*dust-14*scrape[index]+8*clouds)
  }
  return {baseColorLinear,heightM,roughness,metallic}
}
