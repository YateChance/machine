import { clamp, fbm, noise, normals, smooth, stream, wrap, type Context, type Surface } from './kit.ts'
import { anisotropic, domainWarp, fibers, gabor } from './signals.ts'
import { blendNormals } from './surface.ts'
import { sample as fibersStudy } from './study-fibers.ts'

const nx=64, ny=72
const red=(x:number)=>wrap(x,nx)>=5 && wrap(x,nx)<12
// Positive for a raised warp end. The selvedge uses a 3/1 twill.
function over(x:number,y:number) {
  return red(x) ? (wrap(x-y,4)===0 ? -1:1) : ((x+y)%2===0 ? 1:-1)
}
const lift=(t:number,a:number,b:number)=>a+(b-a)*(.5-.5*Math.cos(t*Math.PI))
const crown=(r:number)=>Math.sqrt(Math.max(0,1-r*r))
const flax=[.438,.350,.228], weft=[.345,.279,.188], madder=[.154,.015,.018]

export default function generate(ctx:Context):Surface {
  const {width:w,height:h,seed:s,params}=ctx
  const plane=()=>new Float32Array(w*h)
  const baseColorLinear=new Float32Array(3*w*h)
  const roughness=plane(), metallic=plane(), heightM=plane()
  const warp=plane(), selvage=plane(), lint=plane(), abrasion=plane()
  const fibreM=plane(), napM=plane()
  const dye=clamp(params.dye??1), fuzz=params.fuzz??1
  const detail=clamp(params.detail??.5)
  const twillX=anisotropic(ctx,{angle:Math.PI/2+.12,lengthM:.005,widthM:.00047,spread:.09})
  const twillY=anisotropic(ctx,{angle:.11,lengthM:.004,widthM:.00043,spread:.1,seed:s+3})
  const twist=gabor(ctx,{angle:.28,wavelengthM:.001,radiusM:.0029,spread:.08,seed:s+11})
  const core={spread:.16,lengthM:.0045,widthM:.00021,bendM:.00013,density:2400000}
  const strandsX=fibers(ctx,{...core,angle:Math.PI/2+.23,seed:s+52})
  const strandsY=fibers(ctx,{...core,angle:.24,seed:s+53})
  const hairs=fibersStudy(ctx)
  const warpTone=Float32Array.from({length:nx},stream(s,'warp'))
  const weftTone=Float32Array.from({length:ny},stream(s,'weft'))
  const offsets=[.25,.75]
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const u=(x+.5)/w, v=(y+.5)/h
    const [du,dv]=domainWarp(u,v,4,4,s,.0045)
    const px=du*nx+.23*(noise(u,v,32,11,s+6)-.5)
    const py=dv*ny+.28*(noise(u,v,9,42,s+7)-.5)
    const tx=twillX[i]-.5, ty=twillY[i]-.5
    const lintZone=abrasion[i]=smooth(.53,.70,fbm(u,v,5,5,s+16,4))
    const hair=lint[i]=clamp(fuzz*lintZone*hairs[i]*1.65)
    const slubX=noise(u,v,54,13,s+19)-.5
    const slubY=noise(u,v,12,65,s+20)-.5
    let z=0,mixX=0,toneX=0,toneY=0,redWeight=0
    for(const oy of offsets)for(const ox of offsets){
      const a=px+(ox-.5)*nx/w,b=py+(oy-.5)*ny/h
      const j=Math.floor(a),k=Math.floor(b),fx=a-j-.5,fy=b-k-.5
      const crossing=over(j,k)
      const riseX=lift(fy,crossing,over(j,k+Math.sign(fy)))
      const riseY=-lift(fx,crossing,over(j+Math.sign(fx),k))
      const zx=crown(fx/(.48+.115*slubX+.025*tx))*(.73+.27*riseX+.13*slubX)
      const zy=crown(fy/(.49+.10*slubY+.025*ty))*(.72+.28*riseY+.12*slubY)
      const wx=.25*smooth(-.095,.095,zx-zy)
      const t=wx*(.80+.40*warpTone[wrap(j,nx)]+.29*slubX+.57*tx)
      toneX+=t
      toneY+=(.25-wx)*(.85+.30*weftTone[wrap(k,ny)]+.25*slubY+.52*ty)
      mixX+=wx
      if(red(j)){redWeight+=t;selvage[i]+=wx}
      z+=.25*Math.max(zx,zy)
    }
    warp[i]=mixX
    const strands=mixX*strandsX[i]+(1-mixX)*strandsY[i]-.19
    const fiber=tx*mixX+(ty+.25*(twist[i]-.5))*(1-mixX)+strands
    for(let k=0;k<3;k++){
      const dyed=toneX*flax[k]+dye*redWeight*(madder[k]-flax[k])
      const yarn=dyed+toneY*weft[k]
      baseColorLinear[i*3+k]=clamp(yarn*(1+.83*strands)+hair*(yarn*.27+flax[k]*.065))
    }
    roughness[i]=clamp(.84-.152*z+.13*fiber+.09*hair+.043*lintZone*fuzz)
    heightM[i]=.000305*z
    fibreM[i]=detail*.000112*fiber
    napM[i]=detail*.000118*hair
  }
  const detailNormalTS=detail?blendNormals(ctx,normals(fibreM,ctx),normals(napM,ctx)):undefined
  return {baseColorLinear,heightM,roughness,metallic,detailNormalTS,debug:{warp,selvage,lint,abrasion}}
}
