import {clamp,smooth,wrap,stream,noise,fbm,type Context,type Surface} from './kit.ts'
import {spectral} from './fields.ts'


// Horizontal siding with an editable, linear-light paint and wood palette.
// The grain, board edges, local knot flow, wear and the response model are authored here.
export default function generate(ctx:Context):Surface {
  const {width:w,height:h,seed:s,params,sizeM:[sx,sy]}=ctx
  const n=w*h,plane=()=>new Float32Array(n)
  const heightM=plane(),baseColorLinear=new Float32Array(n*3),roughness=plane(),metallic=plane()
  const layout=plane(),coat=plane(),wood=plane(),knot=plane(),grain=plane()
  const rowCount=params.rows??7
  if(!Number.isInteger(rowCount)||rowCount<1||rowCount>128)throw Error('rows should be an integer from 1 to 128')
  const pitch=sy/rowCount
  const paint=[params.paintR??.044,params.paintG??.132,params.paintB??.183].map(clamp)
  const faded=paint.map((v,k)=>.75*v+.25*[.39,.46,.49][k])
  const green=[.074,.096,.07],dark=[.028,.021,.016],chalk=[.48,.47,.43]
  const field=spectral(ctx,{minM:.018,maxM:.76,stretch:2.5,angle:0,beta:2.7,seed:s+93})
  const wear=clamp(params.wear??.56),bleach=clamp(params.bleach??.05)
  const relief=clamp(params.relief??.55)
  const tone=stream(s,'board face'),knots=stream(s,'knot locations')
  const boards=Array.from({length:rowCount},()=>({
    tone:tone(),aging:tone(),step:tone(),shift:tone(),phase:tone(),
    eyes:Array.from({length:knots()<.7?2:3},()=>({
      u:knots(),t:.16+.68*knots(),r:.005+.012*knots(),aspect:.5+.85*knots()
    }))
  }))
  const aa=Math.max(sx/w,sy/h)
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const u=(x+.5)/w,v=(y+.5)/h
    const row=(v+.048)*rowCount+.013*(noise(u,v,5,11,s+1)-.5)+.003*(noise(u,v,73,11,s+2)-.5)
    const id=wrap(Math.floor(row),rowCount),b=boards[id],t=wrap(row,1)
    const d=Math.min(t,1-t)*pitch
    const solid=smooth(.005-aa*.5,.005+aa*.5,d)
    const bevel=smooth(.004,.015,d)
    const lip=1-smooth(.006,.015,t*pitch)
    layout[i]=solid*(.4+.6*b.tone)
    // Flow bends around an elliptical knot. Distance is periodic across the U seam.
    let bend=0,rad=7
    for(const eye of b.eyes){
      const dy=(t-eye.t)*pitch/eye.r
      const dx=(wrap(u-eye.u+.5,1)-.5)*sx/(eye.r*eye.aspect)+.18*Math.sin(2.5*dy)+.12*dy
      const r2=dx*dx+dy*dy
      bend+=dy*eye.r*1.08/(1+r2*.31)*(1-smooth(6,27,r2))
      rad=Math.min(rad,Math.sqrt(r2))
    }
    const heart=knot[i]=solid*(1-smooth(.3,1.24,rad))
    const sw=fbm(u,t,3,4,s+id*69,3,.46)-.5
    const g=(t*pitch-bend+.012*sw+.013*b.phase)/sy
    const ribbons=fbm(u,g,5,91,s+21,4,.58)
    const strands=fbm(u,g,12,264,s+35,3,.57)
    const tooth=noise(u,g,140,877,s+42)
    const checker=noise(u,v,610,709,s+43)
    const late=.5+.5*Math.sin(2*Math.PI*(g*185+1.45*ribbons))
    const ring=(1-smooth(.55,1.8,rad))*Math.sin(rad*19+2*tooth)
    const lines=grain[i]=clamp(.49*strands+.22*ribbons+.17*tooth+.12*late+.16*ring)
    const open=1-smooth(.14,.32,strands)
    // Peeling follows long fibres, broad moisture patches and local cracks. The same
    // continuous coverage drives the colour blend, paint thickness and roughness.
    const corner=.115*(1-smooth(.004,.024,d))
    const aged=.34*(field[i]-.5)+.70*(ribbons-.5)+.36*(strands-.5)+.095*(tooth-.5)
      +.07*(checker-.5)+.17*(b.aging-.5)+.24*open+.12*heart+corner+.62*(wear-.56)
    const removed=smooth(.103,.16,aged)
    const curl=smooth(.065,.115,aged)*(1-smooth(.115,.17,aged))
    const bare=wood[i]=solid*removed
    const top=coat[i]=solid*(1-removed)
    const grime=smooth(.015,.17,aged)*(1-smooth(.16,.36,aged))
    const toneMix=clamp(.21+.48*b.tone+.72*(field[i]-.5)+.28*sw)
    const face=.64+.77*lines+.12*(checker-.5)+.25*(field[i]-.5)+.31*curl
    const fibre=(.44+1.14*lines+.24*(checker-.5))*(1-.47*heart)
    const clean=smooth(.14,.34,aged)
    const weathered=[.109,.089,.061]
    for(let k=0;k<3;k++){
      const blue=paint[k]*(1-toneMix)+faded[k]*toneMix
      const coating=(blue*(1-.57*grime)+green[k]*.57*grime)*face+.41*lip*chalk[k]*(.55+.7*ribbons)
      const exposed=(green[k]*(1-clean)+weathered[k]*clean)*fibre
      baseColorLinear[i*3+k]=clamp(top*coating+bare*exposed*(1+.52*bleach)+(1-solid)*dark[k])
    }
    roughness[i]=clamp(top*(.605+.13*grime+.16*(strands-.5))+bare*(.846-.17*bleach+.13*(tooth-.5))+(1-solid)*.93)
    const micro=(lines-.5)*.00152+(tooth-.5)*.00028+(checker-.5)*.00011
    const z=.009+.0018*b.step+.00053*sw+.00044*Math.sin(t*Math.PI)-.005*(1-bevel)-.0015*lip
    heightM[i]=solid*(z-.00073*heart+.00013*(1-removed)+relief*(micro*(.73+.9*removed)
      -.00086*open+.00033*(1-removed)+.00046*curl+.00014*Math.sin(21*rad)*heart))
  }
  return {baseColorLinear,heightM,roughness,metallic,debug:{layout,coat,wood,knot,grain}}
}
