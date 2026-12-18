import {clamp,smooth,stream,wrap,type Context} from './kit.ts'

type Coat={baseColorLinear:Float32Array,roughness:Float32Array,heightM:Float32Array,ivory:Float32Array}
type Field=(u:number,v:number)=>number

// Each root fans out into a group of cut ends. Deposit the curved filaments
// in physical arc steps, spreading each sample over four wrapping texels.
export function scatterTips(ctx:Context,coat:Coat,nap:number,flow:Field,breaks:Field){
  const {width:w,height:h,sizeM:[sx,sy],params:p}=ctx
  const {baseColorLinear:rgb,roughness,heightM,ivory}=coat
  const pitch=Math.max(sx/w,sy/h),resolved=smooth(.045,1,.00011/pitch)
  const length=(p.lockMm??4)*.001,strength=p.marling??1
  const count=Math.max(1,Math.round(Math.min(46000,sx*sy/(length*.40)**2)))
  const ends=Math.max(2,Math.round(Math.min(63,13.8e6*sx*sy/count)*(.065+.935*resolved)))
  const roots=stream(ctx.seed,'flock/roots')
  const ground=rgb.slice()
  const px=w/sx,py=h/sy
  function deposit(i:number,amount:number,r:number,g:number,b:number,z:number,sheen:number){
    const j=3*i
    rgb[j]+=amount*(r-rgb[j])
    rgb[j+1]+=amount*(g-rgb[j+1])
    rgb[j+2]+=amount*(b-rgb[j+2])
    heightM[i]+=amount*z
    roughness[i]+=amount*(sheen-roughness[i])
  }
  for(let group=0;group<count;group++){
    const u=roots(),v=roots()
    const tilt=nap+1.72*flow(u,v)+1.53*breaks(u,v)+(roots()-.5)*2.16
    const bend=(roots()-.5)*1.21
    const next=stream(ctx.seed,'flock/ends/'+group)
    for(let j=0;j<ends;j++){
      const fan=next()-.5
      const angle=tilt+1.34*fan+(next()-.5)*1.17
      const tx=Math.cos(angle),ty=Math.sin(angle)
      const loose=next()<.025
      const len=length*(.11+next()**1.55*.32)*(loose?2.35:1)
      const span=(.26+.12*next())*length
      const x0=u*w+px*span*((next()-.5)*tx-fan*ty)
      const y0=v*h+py*span*((next()-.5)*ty+fan*tx)
      const index=wrap(Math.floor(y0),h)*w+wrap(Math.floor(x0),w)
      const curve=bend+.77*fan+.6*(next()-.5)
      const curl=(next()-.5)*.75
      const samples=Math.max(1,Math.ceil(1.14*len*Math.hypot(tx*px,ty*py)))
      const gain=1+(next()-.5)*strength*(1.07-.58*ivory[index])
      const r=clamp(ground[index*3]*gain),g=clamp(ground[index*3+1]*gain),b=clamp(ground[index*3+2]*gain)
      const lustre=next(),rise=.000022+.000032*next()
      const opacity=(.45+.52*next())*Math.min(.96,.000085/pitch)
      for(let k=0;k<samples;k++){
        const t=(k+.5)/samples
        const lateral=t*(curve*(t-.4)+curl*(1-t)*(1-2*t))
        const x=x0+px*len*(t*tx-lateral*ty)-.5,y=y0+py*len*(t*ty+lateral*tx)-.5
        const ix=Math.floor(x),iy=Math.floor(y),a=x-ix,beta=y-iy
        const left=wrap(ix,w),right=left===w-1?0:left+1
        const row=wrap(iy,h)*w,below=row===w*(h-1)?0:row+w
        // Sparse, upward cut surfaces narrow the specular lobe. No fixed
        // reflection is added to the diffuse dye.
        const cut=lustre>.86&&k===samples-1
        const opacityAt=cut?Math.min(1,2*opacity):opacity*(1-.45*t*t)
        const sheen=cut?.22:.76+.15*lustre
        const z=rise*(.52+.48*t)
        deposit(row+left,opacityAt*(1-a)*(1-beta),r,g,b,z,sheen)
        deposit(row+right,opacityAt*a*(1-beta),r,g,b,z,sheen)
        deposit(below+left,opacityAt*(1-a)*beta,r,g,b,z,sheen)
        deposit(below+right,opacityAt*a*beta,r,g,b,z,sheen)
      }
    }
  }
}
