import { clamp, fbm, noise, smooth, wrap, type Context, type Surface } from './kit.ts'
import { anisotropic, scratches, simplex } from './signals.ts'

const oxide = [
  [0, .68, .225, .093], [.12, .44, .152, .197], [.23, .24, .102, .336],
  [.35, .42, .174, .415], [.431, .68, .234, .208], [.493, .94, .371, .128],
  [.542, .84, .346, .142], [.597, .238, .225, .241], [.662, .048, .172, .325],
  [.758, .03, .101, .207], [.86, .232, .186, .209], [1, .68, .225, .093]
]

export default function generate(ctx:Context):Surface {
  const {width,height,params,seed} = ctx
  const field = () => new Float32Array(width*height)
  const baseColorLinear = new Float32Array(width*height*3), heightM = field(), metallic = field(), roughness = field()
  const cut = anisotropic(ctx,{angle:Math.PI/2,spread:.004,lengthM:.028,widthM:.00031,seed:seed+1})
  const rub = scratches(ctx,{angle:-.83,spread:.52,lengthM:.009,widthM:.00036,bendM:.00026,density:4200,seed:seed+2})
  const nicks = scratches(ctx,{angle:.63,spread:1.6,lengthM:.0017,widthM:.0011,density:3700,seed:seed+3})
  for(let row=0,index=0;row<height;row++) for(let col=0;col<width;col++,index++) {
    const axial = (col+.5)/width, around = (row+.5)/height
    const wash = fbm(axial,around,3,13,seed+4,5,.62)-.5
    const bloom = simplex(axial+.08*wash,around,8,46,seed+5)-.5
    const grit = noise(axial,around,256,343,seed+6)-.5
    const phase = wrap(around+params.cloud*(wash+.23*bloom)+.006*grit,1)
    const stop = oxide.findIndex(mark=>mark[0]>phase)
    const left = oxide[stop-1], right = oxide[stop], blend = smooth(left[0],right[0],phase)
    const tool = cut[index]-.5, scratch = rub[index]
    const edge = 1-smooth(.002,.007,Math.min(axial,1-axial)*ctx.sizeM[0])
    const exposure = smooth(.36,.68,params.abrasion*(nicks[index]*(1+.7*edge)+.59*scratch+.32*grit+.22*bloom))
    const tint = 1+.23*wash+.08*bloom+.088*tool+.055*grit
    for(let channel=0;channel<3;channel++) {
      const film = left[channel+1]*(1-blend)+right[channel+1]*blend
      baseColorLinear[3*index+channel] = clamp(film*tint*(1-exposure)+(.71+.018*channel)*exposure)
    }
    metallic[index] = (.685+.13*wash)*(1-exposure)+.96*exposure
    roughness[index] = Math.max(.24,Math.min(.52,params.roughness+.24*wash+.085*bloom+.17*tool+.08*grit+.15*scratch-.13*exposure))
    heightM[index] = 1e-6*(params.grooveUm*tool+6*grit-17*scratch-36*exposure)
  }
  return {baseColorLinear,heightM,metallic,roughness}
}
