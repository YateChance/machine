import { fbm, noise, type Context, type Surface } from './kit.ts'
import { anisotropic, scratches } from './signals.ts'

export default function generate(ctx:Context):Surface {
  const {width,height,params,seed} = ctx
  const field = () => new Float32Array(width*height)
  const baseColorLinear = new Float32Array(width*height*3), heightM = field(), metallic = field(), roughness = field()
  const tool = anisotropic(ctx,{lengthM:.012,widthM:.000145,spread:.005,seed:seed+1})
  const satin = anisotropic(ctx,{lengthM:.0045,widthM:.00043,spread:.023,seed:seed+2})
  const marks = scratches(ctx,{lengthM:.005,widthM:.000113,density:params.hairlines,angle:.86,spread:1.27,bendM:.00011,seed:seed+3})
  for(let row=0,index=0;row<height;row++) for(let col=0;col<width;col++,index++) {
    const across = (col+.5)/width, along = (row+.5)/height
    const buff = fbm(across,along,5,9,seed+4,4,.47)-.5
    const feed = noise(across,along,2,143,seed+5)-.5
    const turn = tool[index]-.5+.53*feed, brush = satin[index]-.5
    const reflectance = .625+.056*turn+.048*brush+.044*buff-.028*marks[index]
    baseColorLinear[3*index] = reflectance*.94
    baseColorLinear[3*index+1] = reflectance*.978
    baseColorLinear[3*index+2] = reflectance*1.032
    metallic[index] = .989+.02*buff-.026*marks[index]
    roughness[index] = Math.max(.11,Math.min(.26,params.roughness+.098*turn+.054*brush+.088*buff+.137*marks[index]))
    heightM[index] = 1e-6*(params.toolUm*turn+3.2*brush-8*marks[index])
  }
  return {baseColorLinear,heightM,roughness,metallic}
}
