import {noise as lattice,fbm as fractal,smooth,clamp,stream,wrap,type Context,type Surface} from './kit.ts'
import {extent,expandSampler} from './period.ts'
import {detailWeight,compensateRoughness} from './scales.ts'
import {tileSampler} from './patterns.ts'
import {scratches} from './signals.ts'

/** Corrosion nuclei and their satellite spots. Paint loss grows around the
 * same physical sites when chipping changes. Ellipses are rasterised on a torus. */
function nuclei(ctx:Context) {
  const {width:w,height:h,sizeM:[sx,sy]}=ctx
  const a=new Float32Array(w*h),rand=stream(ctx.seed,'steel/nuclei')
  function stamp(u:number,v:number,rx:number,ry:number,intensity:number) {
    const x=u*w-.5,y=v*h-.5,dx=rx*w/sx,dy=ry*h/sy
    for(let j=Math.ceil(y-dy);j<=y+dy;j++){
      const row=wrap(j,h)*w,p=((j-y)/dy)**2
      for(let i=Math.ceil(x-dx);i<=x+dx;i++){
        const k=row+wrap(i,w)
        const r=p+((i-x)/dx)**2
        a[k]=Math.max(a[k],intensity*(1-smooth(.015,1,r)))
      }
    }
  }
  const count=33*extent(ctx).area
  for(let n=0;n<count;n++){
    const u=rand(),v=rand(),r=.025+.11*rand()**2,strength=.45+.5*rand()
    stamp(u,v,r,r*(.38+.6*rand()),strength)
    for(let j=0;j<19;j++){
      const rho=r*(.04+.36*rand()**2)
      stamp(u+r*(rand()+rand()-1)*1.8/sx,v+r*(rand()+rand()-1)/sy,
        rho,rho*(.39+rand()),strength*(.58+.55*rand()))
    }
  }
  return a
}

/** A short vertical stain downstream of isolated corrosion sources. The
 * first scan primes the preceding tile; the second pass handles y=0. */
function runoffFrom(ctx:Context,feed:Float32Array){
  const {width:w,height:h,sizeM:[,sy]}=ctx,out=new Float32Array(w*h)
  const decay=1.26*sy/h/.28
  for(let x=0;x<w;x++){
    let t=0
    for(let y=0;y<2*h;y++){
      const i=(y%h)*w+x
      t=Math.max(0,t-decay,feed[i])
      if(y>=h)out[i]=t
    }
  }
  return out
}

export default function generate(ctx:Context):Surface {
  const {width:w,height:h,sizeM:[sx,sy],params,seed:s}=ctx
  const n=w*h,field=()=>new Float32Array(n)
  const baseColorLinear=new Float32Array(3*n),heightM=field(),metallic=field(),roughness=field()
  const paint=field(),undercoat=field(),primer=field(),rust=field(),joint=field(),rivet=field()
  const risk=field(),editZone=field(),runoff=field()
  const chipping=clamp(params.chipping??.58),uniform=clamp(params.uniformWear??0)
  const {p:span,unitM}=extent(ctx),noise=expandSampler(span,lattice),fbm=expandSampler(span,fractal)
  const filtering=clamp(params.filterDetail??0)
  const gritWeight=1-filtering*(1-detailWeight(ctx,unitM[0]/1201))
  const plate=tileSampler(ctx,{cols:2*span,rows:2*span,stagger:.46,jitter:.16,gapM:.0036,radiusM:.004,
    phase:[.116/span,.093/span],key:'steel/plates'})
  const scratch=scratches(ctx,{density:24,angle:-.26,spread:.46,lengthM:.19,widthM:.0024,bendM:.003,seed:s+491})
  const flecks=scratches(ctx,{density:210,angle:.65,spread:1.3,lengthM:.038,widthM:.0013,seed:s+192})
  const seedMap=nuclei(ctx),feed=field(),shade=field()
  const pitch=Math.max(sx/w,sy/h),aa=Math.max(.00065,.52*pitch),fine=clamp(.0011/pitch)
  const edge=.015+.026*clamp(pitch/.003)
  const closest=(d:number,span:number)=>{
    const interval=2*span/Math.max(1,Math.round(2*span/.146))
    return d-Math.round((d+span)/interval)*interval+span
  }
  // Structural pass in metres. Irregular panel stock, slightly dished rivet
  // seats, metal seams and two independent families of mechanical abrasion.
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const u=(x+.5)/w,v=(y+.5)/h
    const p=plate(u,v),ax=p.hxM-.027,ay=p.hyM-.027
    const dx=Math.abs(p.dxM)-ax,dy=Math.abs(p.dyM)-ay
    const r=Math.sqrt(Math.min(dx*dx+closest(p.dyM,ay)**2,dy*dy+closest(p.dxM,ax)**2))
    const head=rivet[i]=1-smooth(.011-aa,.011+aa,r)
    const socket=1-smooth(.0003,.0021+aa,Math.abs(r-.012))
    const close=1-smooth(.011,.042,r)
    const sheet=1-smooth(-aa,aa,p.distanceM)
    joint[i]=1-sheet
    const bevel=1-smooth(-.006,.0007,p.distanceM)
    const rim=1-smooth(.001,.013,-p.distanceM)
    const flange=1-smooth(.018,.056,-p.distanceM)
    const dome=.0047*head*(1-.66*clamp((r/.011)**2))
    const grain=noise(u,v,806,811,s+95)-.5,cloud=fbm(u,v,7,6,s+52,4,.49)
    const blister=fbm(u,v,62,55,s+175,4,.68)
    const pits=fbm(u,v,246,249,s+74,3,.64)
    const tear=fbm(u,v,21,22,s+81,4,.71)
    const scuff=scratch[i]=Math.max(scratch[i],.82*flecks[i])
    const contact=smooth(.33,.72,.72*cloud+.28*tear)
    const edgeSite=.47*flange+.29*rim+.45*close+.47*socket+.3*head
    const bareRisk=.18+.35*(cloud-.5)+.5*(tear-.5)+.61*(blister-.5)+.36*(pits-.5)+.09*fine*grain
      +.51*seedMap[i]+edgeSite*(.12+.68*contact)+.047*(p.variation-.5)+.5*scuff
    // The diagnostic control deliberately turns all panel lips into equal outlines.
    const r0=risk[i]=clamp(Math.max(bareRisk,uniform*(1-smooth(.011,.023,-p.distanceM))))
    const stress=r0+(chipping-.58)*.31
    const topLost=smooth(.443-edge,.443+edge,stress)
    const oldLost=smooth(.504-edge,.504+edge,stress+.07*(pits-.5))
    const broken=smooth(.561-edge,.561+edge,stress+.088*(pits-.5)+.035*(tear-.5))
    // Nested cuts guarantee a single area budget even on partially covered texels.
    const old=Math.min(topLost,oldLost),deep=Math.min(old,broken)
    const fresh=smooth(.5,.646,scuff*1.04+.4*head+.28*rim+.5*(pits-.5)+.3*(1-cloud)
      +.81*smooth(.67,.93,tear)-.21*socket)
    paint[i]=sheet*(1-topLost)
    undercoat[i]=sheet*(topLost-old)
    primer[i]=sheet*(old-deep)
    rust[i]=sheet*deep*(1-fresh)
    metallic[i]=sheet*deep*fresh
    const pulse=smooth(.4,.8,.76*noise(u,v,244,6,s+84)+.24*tear)
    // Historical oxide sites feed the stain. This history stays anchored while
    // the editable state changes the amount deposited below, within editZone.
    feed[i]=smooth(.59,.84,r0)*pulse*(.55+.45*close)*(1-fresh)*sheet
    shade[i]=p.variation
    const bow=.00055*(noise(u,v,6,6,s+27)-.5)
    heightM[i]=sheet*(.0045+.001*bevel+dome-.00079*socket+bow+.00022*p.variation)
  }
  const plume=runoffFrom(ctx,feed)
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const u=(x+.5)/w,v=(y+.5)/h
    const weather=fbm(u,v,8,9,s+162,5,.61)-.5
    const streak=fbm(u,v,148,9,s+829,4,.68)-.5
    // Do not change the material identities when filtering fine paint relief.
    const grit=fine*gritWeight*(noise(u,v,1193,1201,s+149)-.5)
    const chip=fbm(u,v,127,121,s+157,4,.69)-.5
    const sc=scratch[i],gap=joint[i],r=risk[i]
    const p=paint[i],b=undercoat[i],c=primer[i],o=rust[i],m=metallic[i]
    // Widen the permissible edit region by the full parameter range, not the current value.
    const liftStart=.382
    // Small capillary deviation. Sample horizontally across the wrapped seam.
    const tx=x+.003*(noise(u,v,49,26,s+71)-.5)*w/sx
    const l=Math.floor(tx),t=tx-l
    const tail=plume[y*w+wrap(l,w)]*(1-t)+plume[y*w+wrap(l+1,w)]*t
    editZone[i]=(r>=liftStart-(1-.58)*.31||tail>0)?1:0
    const stain=runoff[i]=clamp(tail*(.62+.78*chipping)*(1-gap)*(1+.63*streak))
    const chalk=clamp(.5+1.6*weather+.59*streak+.25*chip+.34*(shade[i]-.5))
    const dust=clamp(.18+.37*streak+.16*grit+.42*r+.7*stain)
    const tone=(.68+.29*chalk+.32*(shade[i]-.5)+.26*chip-.14*streak+.14*grit)*(1-.7*dust)
    // Keep pigment fields separate from lighting and from the packed metal coverage.
    const yellow=p*tone,grey=b*(.89+.38*chip+.14*streak),red=c*(.86+.38*chip+.23*weather)
    const orange=smooth(.23,.74,.418+.76*chip-.67*weather+.31*grit-.25*(r-.6)-.16*streak)
    const reflect=m*(.52+.08*chip+.09*grit)
    baseColorLinear[i*3]=yellow*(.54+.21*chalk)+.099*grey+.177*red+o*(.036+.194*orange)+reflect+.023*gap
    baseColorLinear[i*3+1]=yellow*(.256+.22*chalk)*(1-.71*stain)+.152*grey+.053*red+o*(.015+.061*orange)+reflect*.966+.019*gap
    baseColorLinear[i*3+2]=yellow*(.03+.151*chalk)*(1-.82*stain)+.154*grey+.023*red+o*(.009+.018*orange)+reflect*.913+.016*gap
    roughness[i]=clamp(p*(.39+.29*chalk+.19*dust+.126*streak+.12*grit)
      +b*(.57+.24*chip)+c*.71+o*(.78+.18*chip+.13*grit)+m*(.31+.15*sc+.11*grit)+.84*gap)
    if(filtering)roughness[i]=compensateRoughness(roughness[i],.04*(1-gap),gritWeight)
    const lifted=smooth(liftStart,.445,r+(chipping-.58)*.31)
    const flake=.00014*lifted*(.7+1.4*chip+.33*grit)
    heightM[i]+=p*(.00052+flake+.00013*grit+.00014*chip)+b*(.00028+.00016*grit)
      +c*(.00013+.00012*grit)+o*(.00011+.00094*chip+.00052*grit-.00054*smooth(.67,.87,r))
      +m*(.00012*grit-.00016)-.00016*sc*(1-gap)
  }
  return {baseColorLinear,roughness,metallic,heightM,
    debug:{joint,rivet,scratch,risk,editZone,paint,undercoat,primer,rust,steel:metallic,runoff}}
}
