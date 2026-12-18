import {clamp,noise,smooth,stream,wrap,type Context,type Surface} from './kit.ts'
import {cyclicCuts,extent,expandSampler} from './period.ts'
import {detailWeight,compensateRoughness} from './scales.ts'

const tau=2*Math.PI

// Exact box coverage of a 1.4 mm gap, so a subpixel butt joint cannot turn
// into a fully black row when its centre happens to land on a texel centre.
function gap(d:number,pixel:number){
  return clamp((Math.min(.7,d+pixel*.5)-Math.max(-.7,d-pixel*.5))/pixel)
}

// A long plank is a finite cut through a gently leaning growth cylinder.
// Local distances are millimetres. Stagger the butt joints *inside* the period.
function cut(seed:number,id:number,length:number,width:number){
  const r=stream(seed,'saw/'+id),k=stream(seed,'branch/'+id)
  const slope=(r()<.5?-1:1)*(.014+.039*r())
  const knots=Array.from({length:k()<.21?0:k()<.33?2:1},(_,j)=>{
    const radius=5+15*k()**2
    return {x:(k()-.5)*.62*width,y:(j===0?.18+.34*k():.64+.21*k())*length,
      rx:radius,ry:radius*(1.03+1.29*k()),lean:(k()-.5)*.55,scar:k()}
  })
  return {
    shift:wrap(id*.38+.12+.17*r(),1),key:Math.floor(r()*1e8),
    pith:(r()-.5)*width*(id%3===0?1.75:.77),depth:54+85*r(),lean:(r()-.5)*.054,
    slope,bow:(r()-.5)*23,spacing:3.65+2.4*r(),lift:.16*r(),
    light:.91+.19*r(),tint:r()-.5,sap:r(),knots
  }
}

export default function generate(ctx:Context):Surface{
  const {width:w,height:h,sizeM,params,seed}=ctx
  const n=w*h,plane=()=>new Float32Array(n)
  const baseColorLinear=new Float32Array(3*n),metallic=plane(),roughness=plane(),heightM=plane()
  const board=plane(),grain=plane(),knot=plane(),pore=plane(),ray=plane(),waxable=plane()
  const W=1000*sizeM[0],totalH=1000*sizeM[1],columns=Math.max(1,Math.round(W/200)),pitch=W/columns
  const {p}=extent(ctx),tileNoise=expandSampler(p,noise)
  const filtering=clamp(params.filterDetail??0)
  const poreWeight=1-filtering*(1-detailWeight(ctx,[.0014,.012]))
  const speckWeight=1-filtering*(1-detailWeight(ctx,.00085))
  const boards=Array.from({length:columns},(_,id)=>{
    const first=cut(seed,id,totalH,pitch)
    const run=cyclicCuts(p,seed,'joint/'+id,first.shift/p,.44)
    return {run,pieces:run.spans.map((fraction,j)=>p===1?first:cut(seed,id+j*columns,totalH*fraction,pitch))}
  })
  const wax=clamp(params.wax??.68),flow=clamp(params.flow??1)
  const dx=W/w,dy=totalH/h,footprint=Math.max(dx,dy)
  const micro=1-smooth(.55,3.1,footprint)
  for(let row=0,i=0;row<h;row++)for(let col=0;col<w;col++,i++){
    const u=(col+.5)/w,v=(row+.5)/h
    const along=wrap(u*columns+.37,columns),id=Math.floor(along),segment=boards[id].run.at(v)
    const b=boards[id].pieces[segment.id],s=b.key,H=totalH*segment.span
    const x=(along-id-.5)*pitch,t=segment.local,y=t*H
    const side=.5*pitch-Math.abs(x),end=Math.min(y,H-y)
    const margin=Math.min(side,end)
    const joint=1-(1-gap(side,dx))*(1-gap(end,dy))
    const bevel=1-smooth(.55,2.6+.4*footprint,margin)
    board[i]=(1-joint)*(id+1+segment.id*columns)/(columns*p)

    // Potential flow around an inclined elliptical branch, plus a shallow bulge in depth.
    // Knots have their own eccentric growth and occasional inner checks.
    let lateral=0,dome=0,radius=12,branch=0,check=0
    for(const k of b.knots){
      const py=y-k.y
      if(Math.abs(py)>7*k.ry)continue
      const px=x-k.x-py*k.lean
      const ex=px/k.rx,ey=py/k.ry,rr=ex*ex+ey*ey
      if(rr>49)continue
      const envelope=1-smooth(2.1,6.7,Math.sqrt(rr))
      lateral+=px*envelope*2.12/(.80+rr)
      dome+=k.rx*.69*envelope/(1+.57*rr)
      if(rr>4)continue
      const q=Math.sqrt(rr)+.17*(tileNoise(u,v,76,86,s+12)-.5)+.062*(tileNoise(u,v,231,287,s+10)-.5)
        +.25*ex*ey*(k.scar-.32)
      if(q>=radius)continue
      radius=q
      const knotBand=.5+.5*Math.cos(tau*(q*(2.8+1.6*k.scar)+.26*ey+.21*k.lean*ex))
      const cleft=ex+.07*Math.sin(ey*5)+.083*Math.sin(ey*11+k.lean*9)+.1*(tileNoise(u,v,181,198,s+13)-.5)
      check=(1-smooth(.004,.049+dx/k.rx*.44,Math.abs(cleft)))*(1-smooth(.31,.9,Math.abs(ey)))*k.scar**2
      branch=.29+.30*knotBand+.39*(1-smooth(.12,.9,q))+.17*k.scar+.28*tileNoise(u,v,343,519,s+55)
    }
    const core=knot[i]=1-smooth(.73,1.05,radius)
    const edge=(1-smooth(.03,.19,Math.abs(radius-.91)))
    const near=1-smooth(.9,1.76,radius)
    const guide=x-flow*lateral
    const a=guide/1200
    const longAxis=y/1200
    const sweep=19*(noise(a,longAxis,9,3,s+2)-.5)+4.7*(noise(a,longAxis,32,9,s+3)-.5)
      +1.4*(noise(a,longAxis,73,13,s+6)-.5)
    const X=guide+b.pith+sweep+(t-.5)*H*b.lean
    const Z=b.depth+b.slope*(t-.5)*H+b.bow*(4*t*(1-t)-.5)
      +10*(noise(a,longAxis,6,4,s+8)-.5)+1.48*(noise(a,longAxis,41,12,s+23)-.5)+dome*flow
    const rho=Math.hypot(X,Z)
    // Wide tangent cuts reveal cathedral arches. Annual growth varies along radius.
    const radial=rho/1200
    const phase=rho/b.spacing+1.12*noise(radial,longAxis,37,3,s+17)+.45*noise(radial,longAxis,112,5,s+18)
      +.17*(noise(a,longAxis,126,18,s+7)-.5)+.067*(noise(a,longAxis,288,67,s+65)-.5)
    const period=phase-Math.floor(phase)
    const ringWidth=.23+.14*noise(radial,longAxis,49,6,s+91)
    const early=1-smooth(.028,ringWidth,Math.abs(period-.42))
    const boundary=1-smooth(.018,.123,Math.abs(period-.30))
    const projected=Math.hypot(dx*X,dy*Z*b.slope)/Math.max(.1,rho*b.spacing)
    const resolved=1-smooth(.16,.64,projected)
    const band=grain[i]=(.54*early+.46*boundary)*resolved+.24*(1-resolved)
    // Longitudinal stringers and intermittent vessels use the deflected coordinate.
    const fiber=(guide+.89*sweep+.025*X+(t-.5)*H*.7*b.lean+.66*(noise(a,longAxis,99,23,s+75)-.5))/1200
    const thread=noise(fiber,longAxis,413,29,s+31)
    const ribbon=noise(fiber,longAxis,93,8,s+4)-.5
    const cell=noise(fiber,longAxis,1083,181,s+46)
    const fine=noise(fiber,longAxis,1593,66,s+39)
    const open=pore[i]=clamp((.29+.82*band)*(.64*smooth(.52,.89,cell)+.44*smooth(.6,.91,fine)+.14*thread)
      *(.28+.72*micro)*(1-core))
    // Rays are confined to short lenticular flecks. They are most conspicuous on radial cuts.
    const rayAxis=(y+(.07+1.2*b.lean)*X+2.4*noise(a,longAxis,44,56,s+22))/1200
    const rayField=noise(fiber,rayAxis,126,535,s+27)
    const fleck=ray[i]=smooth(.78,.94,rayField)*smooth(.41,.76,noise(fiber,longAxis,33,18,s+32))
      *(.35+.65*Math.abs(X)/rho)*(.38+.62*micro)*(1-near)
    const speck=(tileNoise(u,v,1431,1397,s+53)-.5)*(.3+.7*micro)*speckWeight
    const variation=noise(a,longAxis,17,5,s+33)-.5
    const sap=smooth(.59,1.1,b.sap)*smooth(.41,.03,.5-(b.lean<0?x:-x)/pitch+.11*variation)
    const pigment=band*(.59+.41*thread)
    const dark=clamp(.232*pigment+.59*open+.15*edge+.064*near+.47*core*branch+.28*check)
    const warm=b.tint+.47*variation-.35*dark
    const tone=b.light*(1+.34*variation+.26*ribbon+.24*(thread-.5)+.23*(fine-.5)*micro*poreWeight+.24*speck)
    const body=(1-dark)*tone*(1-.90*joint)
    const silver=(1-joint)*(.21*sap+.235*fleck)
    // Thin clear wax shifts colour and roughness. Keep material geometry unchanged.
    const coat=waxable[i]=Math.round(255*(1-joint)*smooth(1.3,4.5,margin)*(1-.64*open)*(1-.42*core)*(1-.9*check))/255
    const polish=wax*coat
    baseColorLinear[3*i]=clamp(.431*(body+silver)*(1-.055*polish))
    baseColorLinear[3*i+1]=clamp(.237*(body*(1+.17*warm-.16*dark)+1.45*silver)*(1-.112*polish))
    baseColorLinear[3*i+2]=clamp(.109*(body*(1+.34*warm-.28*dark)+2.15*silver)*(1-.174*polish))
    roughness[i]=clamp(.598+.15*open+.084*core+.065*pigment+.053*speck+.09*ribbon+.19*joint
      -.31*polish-.048*fleck)
    if(filtering)roughness[i]=compensateRoughness(roughness[i],.038*(1-joint),poreWeight)
    heightM[i]=.001*(b.lift+.067*variation+.092*ribbon+.066*(thread-.5)+.027*speck-.14*open*(.45+.55*poreWeight)
      -.041*pigment+.015*fleck-.14*core-.095*edge-.39*check-.36*bevel-.72*joint)
  }
  return {baseColorLinear,heightM,roughness,metallic,debug:{board,knot,grain,pore,ray,waxable}}
}
