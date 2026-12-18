import {Vector3} from 'three'
import {clamp} from './kin.js'
import {icon} from './icons.js'

export const byId=id=>document.getElementById(id)
export function setRange(id,value,label,locked=false) {
  const slider=byId(id)
  slider.value=value;slider.disabled=locked
  slider.style.setProperty('--pct',`${100*(slider.value-slider.min)/(slider.max-slider.min)}%`)
  if (label!==undefined) byId(`${id}-out`).innerHTML=label
}
const text=(right,up,value,align='middle')=>`<text x="${right}" y="${up}" text-anchor="${align}">${value}</text>`
const line=(first,second,color='var(--line)',dash='')=>`<path d="M${first} L${second}" stroke="${color}" fill="none" stroke-dasharray="${dash}"/>`
const key=(color,label)=>`<span><i style="background:var(--${color})"></i>${label}</span>`
function pid(kin) {
  const {curve,sampleEnd,targetTempC:target}=kin
  const max=Math.ceil((target+18)/50)*50
  const across=time=>28+time/sampleEnd*243,up=temp=>93-82*temp/max
  const plot=field=>curve.map(sample=>`${across(sample.timeSec).toFixed(2)},${up(sample[field]).toFixed(2)}`).join(' ')
  const pointX=across(kin.timeSec),pointY=up(kin.cavityTempC)
  let output=`<defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--accent)" stop-opacity=".27"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".01"/></linearGradient><clipPath id="now"><rect x="27" width="${pointX-27}" height="95"/></clipPath></defs>`
  for (let tick=0;tick<5;tick++) {
    const height=up(max*tick/4),position=across(tick*sampleEnd/4)
    output+=line([28,height],[271,height])+text(21,height+3,Math.round(max*tick/4),'end')+text(position,110,`${Math.round(tick*sampleEnd/240)}${tick===4?'m':''}`,tick===4?'end':'middle')
  }
  output+=line([28,up(target)],[271,up(target)],'var(--dim)','4,4')
  output+=`<polyline points="${plot('cavity')}" fill="none" stroke="var(--accent)" stroke-width="1.5" opacity=".52" stroke-dasharray="2.5 2.5"/>
    <g clip-path="url(#now)"><polygon points="28,93 ${plot('cavity')} 271,93" fill="url(#fill)"/><polyline points="${plot('cavity')}" stroke="var(--accent)" stroke-width="2.3" fill="none"/>
    <polyline points="${plot('glass')}" stroke="var(--blue)" stroke-width="1.8" fill="none"/></g>`
  output+=line([pointX,pointY],[pointX,94],'var(--accent)','2,3')+`<circle cx="${pointX}" cy="${pointY}" r="6.5" fill="var(--accent)" opacity=".19"/><circle cx="${pointX}" cy="${pointY}" r="3.5" fill="var(--accent)" stroke="var(--panel)" stroke-width="1.2"/>`
  return [output,key('accent','炉腔')+key('blue',`外玻璃 ${kin.outerGlassTempC.toFixed(1)}°`)+`<span style="margin-left:auto">PID <b>${Math.round(kin.duty*100)}%</b></span>`]
}
function glass(kin) {
  let output=''
  const colors=['accent','mint','blue']
  for (const [index,temp] of kin.glassTempsC.entries()) {
    const up=11+index*37
    output+=text(0,up+8,['内层','中层','外层'][index],'start')+`<rect x="32" y="${up}" width="182" height="9" rx="4" fill="var(--line)"/><rect x="32" y="${up}" width="${182*clamp(temp/kin.targetTempC)}" height="9" rx="4" fill="var(--${colors[index]})"/>`+text(273,up+8,`${temp.toFixed(1)} °C`,'end')
  }
  return [output,key('blue',`隔热层外表 ${kin.blanketTempC.toFixed(1)} °C`)+key('accent','热侧 → 冷侧')]
}
function flow(kin) {
  const arrows=(active,points,color)=>`<path d="${points}" fill="none" stroke="${active?`var(--${color})`:'var(--track)'}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`
  const output=`<rect x="48" y="30" width="178" height="82" rx="6" fill="none" stroke="var(--dim)"/><rect x="59" y="40" width="155" height="61" rx="4" fill="none" stroke="var(--line)"/>`+
    arrows(kin.blowerRpm,'M21 22H253l-6-5m6 5-6 5','blue')+arrows(kin.blowerRpm,'M164 52V22l-4 5m4-5 4 5','blue')+
    arrows(kin.fanRpm,'M84 70Q84 51 110 51H142l-6-5m6 5-6 5M190 70Q190 88 159 88H107l5-5m-5 5 5 5','accent')+
    text(78,12,`贯流 ${kin.blowerRpm} rpm`)+text(224,12,'前排气')+text(137,73,`对流 ${kin.fanRpm} rpm`)+text(12,76,'后')+text(263,76,'门')
  return [output,key('accent',`热源 ${Math.round(kin.powerW)} W`)+key('blue','夹层冷却风')]
}
function hinge(kin) {
  const {anchor,pivot,fixed,joint,crank,springForceN,springLength}=kin.hinge
  const project=point=>[8+point[1]*.82,108-point[0]*.81]
  const handle=project(pivot),moving=project(crank),base=project(fixed),end=project(joint),start=project(anchor)
  const length=Math.hypot(end[0]-start[0],end[1]-start[1]),angle=Math.atan2(end[1]-start[1],end[0]-start[0])*180/Math.PI
  const zig=Array.from({length:29},(_,index)=>[8+(length-16)*index/28,index%2===0?-4:4])
  const output=`<path d="M${start} L${base} L${handle}" stroke="var(--dim)" fill="none" stroke-dasharray="3 3"/>
    <g stroke-width="4" stroke-linecap="round">${line(handle,moving,'var(--accent)')+line(moving,end,'var(--blue)')+line(base,end,'var(--muted)')}</g>
    <polyline points="0,0 ${zig.join(' ')} ${length},0" transform="translate(${start}) rotate(${angle})" fill="none" stroke="var(--text)" stroke-width="1.5"/>
    ${[start,base,end,moving,handle].map(point=>`<circle cx="${point[0]}" cy="${point[1]}" r="4" stroke="var(--muted)" stroke-width="1.5" fill="var(--panel)"/>`).join('')}
    ${text(2,14,`门角 ${kin.doorDeg.toFixed(1)}°`,'start')}${text(2,31,`摇臂 ${(90-kin.hinge.rockerAngle*180/Math.PI).toFixed(1)}°`,'start')}`
  return [output,key('accent',`簧长 ${springLength.toFixed(1)} mm`)+key('blue',`估算拉力 ${springForceN.toFixed(1)} N`)]
}
export function updateLab(state,kin) {
  const {chart,playing,simulating,explode}=state
  const alert=kin.alarms[0]
  byId('status').textContent=alert??(kin.locked?'热解锁止':kin.duty>.5?'加热中':'保温中')
  byId('status').classList.toggle('fault',Boolean(alert))
  byId('temp').textContent=kin.cavityTempC.toFixed(1)
  byId('watts').textContent=Math.round(kin.powerW).toLocaleString('en-US')
  byId('rpm').textContent=kin.fanRpm.toLocaleString('en-US')
  const [plot,legend]=({pid,glass,flow,hinge})[chart](kin)
  byId('plot').innerHTML=plot;byId('legend').innerHTML=legend
  byId('timeSec').max=kin.sampleEnd
  setRange('timeSec',kin.timeSec)
  byId('timer').textContent=`${String(Math.floor(kin.timeSec/60)).padStart(2,'0')}:${String(Math.floor(kin.timeSec%60)).padStart(2,'0')}`
  byId('speed').textContent=`${state.speed}×`
  byId('sim-icon').innerHTML=icon(simulating?'pause':'play',14)
  byId('tour').innerHTML=icon(playing?'pause':'play',14)+`<span>${playing?'暂停演示':'播放演示'}</span>`
  for (const button of document.querySelectorAll('[data-chart]')) button.classList.toggle('active',button.dataset.chart===chart)
  for (const button of document.querySelectorAll('[data-heating]')) button.classList.toggle('active',button.dataset.heating===kin.mode)
  setRange('targetTempC',kin.targetTempC,`${kin.targetTempC} <small>°C</small>`)
  setRange('doorOpen',kin.doorDeg,kin.locked?`${icon('lock',12)}高温锁止`:`${+kin.doorDeg.toFixed(1)}°`,kin.locked||explode>0)
  setRange('rackSlide',kin.slideMm,kin.rackBlocked?`${icon('lock',12)}开门至 70°`:`${Math.round(kin.slideMm)} <small>mm</small>`,kin.rackBlocked||explode>0)
  setRange('explode',explode*100,`${Math.round(explode*100)}%`)
}
export function compass(studio) {
  const {camera,view}=studio
  byId('zoom-value').textContent=`${Math.round(view.zoom*100)}%`
  const scale=studio.canvas.clientHeight*view.zoom/view.height
  const length=[1,2,5,10,20,50,100,200,500,1000].find(value=>value*scale>=38)??1000
  byId('scale').innerHTML=`<i style="display:inline-block;vertical-align:middle;width:${Math.min(length*scale,100)}px;border:solid currentColor;border-width:0 1px 1px;height:5px;background:none;margin:0 8px 3px 0"></i>${length} mm`
  const inverse=camera.quaternion.clone().invert()
  const axes=['X','Y','Z'].flatMap((label,index)=>[-1,1].map(sign=>{
    const point=new Vector3().setComponent(index,sign).applyQuaternion(inverse).multiplyScalar(32)
    const right=47+point.x,up=47-point.y,color=['#e87d68','#71c994','#76a6e5'][index]
    const style=sign===1?color:'var(--dim)'
    return {depth:point.z,svg:`<g data-axis="${label}${sign}" opacity="${sign===1?1:.52}"><path stroke="${style}" stroke-width="1.5" d="M47 47L${right} ${up}"/><circle cx="${right}" cy="${up}" r="${sign===1?9:3.6}" fill="${style}"/>${sign===1?`<text x="${right}" y="${up+3.4}" fill="#141b20" text-anchor="middle">${label}</text>`:''}</g>`}
  })).sort((first,second)=>first.depth-second.depth)
  byId('axis').innerHTML=axes.map(value=>value.svg).join('')
}
