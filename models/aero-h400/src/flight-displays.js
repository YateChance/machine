import { CanvasTexture, MeshBasicMaterial, SRGBColorSpace } from 'three'
import { rad, tau } from './kin.js'

export const displayNames=['pfd','navigation','engineDisplay']

export function displaySurface(name) {
  const canvas=document.createElement('canvas')
  canvas.width=496;canvas.height=366
  const context=canvas.getContext('2d'),map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  const material=new MeshBasicMaterial({name,map,toneMapped:false})
  let key=''
  const line=(points,color='#ecf5ff',width=2)=>{
    context.beginPath();context.strokeStyle=color;context.lineWidth=width
    for (const point of points) context.lineTo(...point)
    context.stroke()
  }
  function text(label,horizontal,vertical,color='#e7edf3',size=16) {
    context.fillStyle=color;context.font=`600 ${size}px monospace`;context.fillText(label,horizontal,vertical)
  }
  function arc(horizontal,vertical,radius,from,to,color,width) {
    context.beginPath();context.arc(horizontal,vertical,radius,from,to);context.strokeStyle=color;context.lineWidth=width;context.stroke()
  }
  material.userData.refresh=state=>{
    const {rotorRpm,swashplate,n1Rpm,n2Rpm,torqueNm,powerKW,tailThrustN}=state
    const version=[rotorRpm,swashplate.pitch,swashplate.roll,n1Rpm,n2Rpm,torqueNm].join(':')
    if (key===version) return
    key=version
    context.fillStyle='#081823';context.fillRect(0,0,496,366)
    if (name==='pfd') {
      context.save();context.translate(248,180);context.rotate(-swashplate.roll*4)
      const pitch=swashplate.pitch*800
      context.fillStyle='#3076a3';context.fillRect(-220,-220,440,220+pitch)
      context.fillStyle='#95623f';context.fillRect(-220,pitch,440,220)
      for (let step=-4;step<=4;step++) {
        const span=step===0?220:step%2?28:63,level=pitch+step*28
        line([[-span,level],[span,level]])
        if (step&&!(step%2)) text(`${Math.abs(step)*5}`,span+8,level+5)
      }
      context.restore()
      line([[113,184],[194,184],[211,202],[248,178],[285,202],[302,184],[383,184]],'#ffce48',6)
      for (const start of [0,419]) {
        context.fillStyle='#0a1624e8';context.fillRect(start,0,77,366)
        for (let mark=0;mark<13;mark++) text(`${(12-mark)*(start?10:35)}`,start+19,45+mark*22)
        context.fillStyle='#0b0e10';context.fillRect(start,163,77,42)
        text(start?`${Math.round(state.input.collective*100)}%`:rotorRpm.toFixed(0),start+10,192,'#87ffac',24)
      }
    } else if (name==='navigation') {
      for (const radius of [51,102,153,204]) arc(248,224,radius,0,tau,'#366272',2)
      for (let index=0;index<36;index++) {
        const angle=index*10*rad
        line([177,193].map(radius=>[248+radius*Math.sin(angle),224-radius*Math.cos(angle)]),'#a8bdca')
      }
      line([[83,349],[172,231],[255,211],[309,87],[469,40]],'#ee69e1',4)
      for (const [horizontal,vertical,label] of [[172,231,'P01'],[255,211,'H400'],[309,87,'P03']]) {
        arc(horizontal,vertical,7,0,tau,'#fbf9fd',3);text(label,horizontal+12,vertical-5)
      }
      line([[224,253],[248,211],[272,253],[248,242],[224,253]],'#f5cb4a',4)
      text('N',240,67);text('W',77,220);text('E',405,220)
    } else {
      for (const [index,[label,value,max]] of [['N1',n1Rpm,46300],['N2',n2Rpm,6300],['NR',rotorRpm,420]].entries()) {
        const center=86+index*162
        arc(center,137,62,2.5,6.94,'#334653',9)
        arc(center,137,62,2.5,2.5+4.44*value/max,'#5ce899',9)
        text(label,center-12,110,'#7dd4f6');text(value.toFixed(0),center-35,150,'#ffffff',22)
      }
      for (const [index,[label,value,max]] of [['PWR kW',powerKW,600],['TRQ Nm',torqueNm,15000],['TAIL N',tailThrustN,2400]].entries()) {
        const level=212+index*44
        text(label,24,level);line([[110,level-6],[365,level-6]],'#34505a',10)
        line([[110,level-6],[110+255*Math.min(1,value/max),level-6]],'#75e0ab',10);text(value.toFixed(0),392,level)
      }
    }
    context.fillStyle='#06111a';context.fillRect(0,0,496,29);context.fillRect(0,332,496,34)
    text(name==='pfd'?'ROTOR   /   MIXER':name==='navigation'?'NAV   /   SIM':'ENGINE   /   SYSTEMS',14,21,'#83dffc')
    text('H400',425,21,'#86e7a1');text('PFD     MAP     SYS     ENG     AUX     TEST',21,354,'#abedff')
    map.needsUpdate=true
  }
  return material
}
