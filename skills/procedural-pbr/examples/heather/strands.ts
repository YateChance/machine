// Tapered, bent fibres carry the colour of their roots over the edge of a
// stripe. Rasterize in the major-axis frame and wrap all destination pixels.
import { clamp, smooth, stream, wrap, type Context } from './kit.ts'
import { lattice } from './lattice.ts'

type Coat={rgb:Float32Array,h:Float32Array,rough:Float32Array,cream:Float32Array}

export function comb(ctx:Context,coat:Coat,nap:number,lengthM:number){
  const {width:w,height:h,seed,sizeM:[sx,sy]}=ctx
  const {rgb,rough,cream}=coat,ground=rgb.slice()
  const flow=lattice(ctx,13,12,75),kink=lattice(ctx,61,54,81)
  const strength=ctx.params.marling??1
  const px=sx/w,py=sy/h,pitch=Math.max(px,py)
  for(const pass of ['lock','fine','loose'] as const){
    const next=stream(seed,'staples/'+pass)
    const fine=pass==='fine',loose=pass==='loose'
    // Preserve the same prefix of the stream at each resolution. The softer
    // undercoat already represents smaller, unresolved fibres in the previews.
    const density=fine?9.6e6:loose?4.7e5:2.35e6
    const resolved=smooth(.15,1.4,(fine?.00014:loose?.00034:.00048)/pitch)
    const count=Math.round(Math.min(6e5,density*sx*sy)*resolved)
    for(let k=0;k<count;k++){
      const u=next(),v=next()
      const root=Math.floor(v*h)*w+Math.floor(u*w)
      const a=nap+1.48*flow(u,v)+1.31*kink(u,v)+(next()-.5)*(loose?3.5:fine?1.78:1.28)
      const len=lengthM*(loose?.54+next()**2*1.5:fine?.14+next()**1.5*.63:.28+next()**1.5*.89)
      const radius=.0001*(loose?.24+next()*.54:fine?.30+next()*.84:.85+next()*1.92)
      const tx=Math.cos(a),ty=Math.sin(a),vertical=Math.abs(ty/py)>Math.abs(tx/px)
      const major=vertical?ty:tx,minor=vertical?tx:ty
      const start=vertical?v*h:u*w,cross=vertical?u*w:v*h
      const delta=major*len/(vertical?py:px),end=start+delta
      const across=vertical?px:py
      const from=Math.ceil(Math.min(start,end)-.5),to=Math.floor(Math.max(start,end)-.5)
      const curl=len*(next()-.5)*(loose?.70:.44),crimp=len*(next()-.5)*.17
      const tone=(next()-.5)*(cream[root]>.7?.46:.98)
      const rare=next(),lift=(rare<.033?.82:1)+strength*tone
      const pale=strength*(rare>.97?.075:.01)*next()
      const red=clamp(ground[root*3]*lift+pale)
      const green=clamp(ground[root*3+1]*lift+pale*.95)
      const blue=clamp(ground[root*3+2]*lift+pale*.86)
      const opacity=(fine?.67:loose?.54:.62)*(.64+.36*next())
      const rise=(.000018+.000020*next())*(fine?.72:loose?.65:1.4)
      for(let line=from;line<=to;line++){
        const t=clamp((line+.5-start)/delta),arc=4*t*(1-t)
        const centre=cross+(minor*len*t+arc*(curl+crimp*(2*t-1)))/across
        const halfWidth=radius*(.15+.85*Math.sqrt(arc))/(Math.abs(major)*across)
        const reach=Math.sqrt(halfWidth*halfWidth+.45)
        const alpha=opacity*halfWidth/reach*(.35+.65*arc)
        const row=wrap(line,vertical?h:w)
        for(let side=Math.ceil(centre-reach-.5);side<=centre+reach-.5;side++){
          const coverage=alpha*(1-smooth(0,reach,Math.abs(side+.5-centre)))
          const i=vertical?row*w+wrap(side,w):wrap(side,h)*w+row
          const j=i*3
          rgb[j]+=coverage*(red-rgb[j])
          rgb[j+1]+=coverage*(green-rgb[j+1])
          rgb[j+2]+=coverage*(blue-rgb[j+2])
          coat.h[i]+=coverage*rise
          rough[i]-=coverage*.0019
        }
      }
    }
  }
}
