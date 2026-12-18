import * as THREE from 'three'
import {auditSceneMetricUV0} from '../templates/check-metric-uv.mjs'
import {createModel,systems,bom,sortBOM,displacement} from './model.js'
import {solveKinematics,modes,smooth,clamp} from './kin.js'
import {loadMaterials} from './materials.js'
import {makeStudio,showcaseHidden} from './studio.js'
import {icon} from './icons.js'
import {shellHTML,views,tool} from './interface.js'
import {byId,compass,updateLab,setRange} from './charts.js'
import {workshop} from './workbench.js'
import timeline from './timeline.json'

const defaults=()=>({doorOpen:38/88,rackSlide:0,targetTempC:220,mode:'convection',timeSec:420})
const initial=()=>({input:defaults(),chart:'pid',theme:'dark_lab',projection:'cutaway',section:{enabled:false,axis:'X',offset_mm:0,excludeFasteners:true,flip:false},
  lab:true,clean:false,mode:'single',renderStyle:'solid',standalone:null,scope:null,explode:0,hidden:[],removed:[],blocked:[],isolated:null,selected:null,playing:false,simulating:false,speed:1,showGuides:false})
const state=initial()
document.body.innerHTML=shellHTML()
const stage=byId('stage'),assets=__TEXTURES__
const palette=await loadMaterials(assets)
const model=createModel(palette),studio=makeStudio(stage,model),work=workshop(model)
const {renderer,scene,camera,view,canvas}=studio
const lookup=id=>model.registry.get(id),group=id=>systems.find(system=>system.id===id)
let kin,noticeTimer,animation=0,phase=0,drag=null,transfer=0
const overview={azimuth:34,elevation:17,height:861,zoom:1}
function notice(message) {
  clearTimeout(noticeTimer);byId('notice').textContent=message
  noticeTimer=setTimeout(()=>byId('notice').textContent='',3150)
}
function layout() {
  const root=document.documentElement
  root.classList.toggle('clean',state.clean)
  root.classList.toggle('cad',!state.lab)
  root.classList.toggle('quad',state.mode==='quad')
  root.classList.toggle('light',state.theme==='light_study')
  studio.setQuad(state.mode==='quad');studio.resize()
}
function home() {
  Object.assign(view,overview)
  const narrow=camera.aspect<1.25
  view.height=Math.max(state.clean?832:state.lab?924:975,(state.clean?1060:1140)/camera.aspect)
  view.target.set(-40,state.clean?263:219,narrow?87:70)
  if (state.input.doorOpen>.64)studio.frameVisible(state.clean?.87:.76,state.clean?0:.045)
  if (state.explode||state.standalone||state.isolated||state.mode==='quad') {
    studio.fit(1.14)
    if(state.mode!=='quad')studio.frameVisible(state.clean?.88:.78,state.clean?0:.035)
  }
}
function syncInterface() {
  updateLab(state,kin)
  for (const button of document.querySelectorAll('[data-view]')) button.classList.toggle('active',state.projection===button.dataset.view)
  for(const button of document.querySelectorAll('nav button,#cadbar button')) button.classList.toggle('active',[state.lab?'lab':'cad',state.mode].includes(button.dataset.action))
  byId('explode-label').classList.toggle('active',state.explode>0)
  byId('theme').innerHTML=icon(state.theme==='dark_lab'?'sun':'moon')
  byId('view-name').textContent=group(state.standalone)?.name??(state.explode?'分解视图':views.find(([key])=>key===state.projection)[2]+'视图')
  byId('projection-name').textContent=state.explode?`${Math.round(state.explode*100)}%`:'透视投影'
  byId('render').value=state.renderStyle
  byId('section-controls').classList.toggle('enabled',state.section.enabled)
  byId('cut-axis').value=state.section.axis
  byId('offset').min=state.section.axis==='Y'?0:-298;byId('offset').max=state.section.axis==='Y'?595:298
  setRange('offset',state.section.offset_mm,`${state.section.offset_mm} mm`)
  const item=lookup(state.selected)
  const local=byId('local-controls')
  const mechanism=state.standalone==='oven_door_hinges'?'doorOpen':state.standalone==='racks_controls'?'rackSlide':null
  if(mechanism&&state.explode===0&&!state.lab){
    const door=mechanism==='doorOpen'
    if(local.dataset.mechanism!==mechanism){
      local.dataset.mechanism=mechanism
      local.innerHTML=`${icon(door?'door':'tray',17)}${door?'门角':'轨程'}<input type="range" id="local-motion" min="0" max="${door?88:320}" aria-label="独立运动"><span id="local-motion-out"></span>${door?'<button data-action="release">翻起锁扣</button>':''}`
    }
    const value=door?kin.doorDeg:kin.slideMm
    setRange('local-motion',value,`${Math.round(value)}${door?'°':' mm'}`)
    if(door){local.querySelector('button').disabled=kin.doorDeg<=80;local.querySelector('button').textContent=kin.releaseAngle?'落下锁扣':'翻起锁扣'}
  } else {local.innerHTML='';delete local.dataset.mechanism}
  byId('part-tag').innerHTML=item?`${icon('cube',15)}${item.name} <span>${item.partNumber}</span><button data-action="cad">查看属性 ${icon('arrow',13)}</button>${tool('clear','取消选取','close',14)}`:''
  if(!state.lab)work.tree(state)
}
function render(frame=false) {
  cancelAnimationFrame(transfer)
  const options={...state,hidden:[...state.hidden]}
  if(!state.standalone&&!state.explode) {
    if (state.projection==='cutaway') options.hidden.push(...showcaseHidden)
    if (['stripped','glass'].includes(state.projection)) options.hidden.push(...model.parts.filter(part=>['outer_chassis','insulation_blanket'].includes(part.subassemblyId)).map(part=>part.id))
  }
  kin=solveKinematics({...state.input,removed:state.removed,...(state.explode?{doorOpen:0,rackSlide:0,timeSec:0}:null)})
  model.update(kin,options);studio.lcd(kin);studio.style(state)
  if (!state.clean||!frame)syncInterface()
}
function refresh(reframe=false) {
  layout();render();if(reframe)home();studio.draw()
}
function stop() {
  cancelAnimationFrame(animation);animation=0
  state.playing=false;state.simulating=false
  byId('tour').innerHTML=icon('play',14)+'<span>播放演示</span>'
  byId('sim-icon').innerHTML=icon('play',14)
}
function reset() {
  stop();Object.assign(state,initial());work.clear();byId('search').value='';byId('notice').textContent='';phase=0
  refresh(true);return true
}
function setLabView(enabled=true,clean=false) {
  stop();state.lab=Boolean(enabled);state.clean=Boolean(clean)
  if(!enabled&&state.projection==='cutaway')state.projection='full'
  if(enabled)state.mode='single'
  if(!enabled&&state.selected)work.expand(state.selected)
  refresh(true);return {lab:state.lab,clean:state.clean}
}
function setTheme(theme) {
  if(!['dark_lab','light_study'].includes(theme))return false
  state.theme=theme;refresh();return theme
}
function setMode(mode) {
  if(['lab','cad'].includes(mode))return setLabView(mode==='lab')
  if(!['single','quad','perspective'].includes(mode))return false
  state.mode=mode==='perspective'?'single':mode
  if(state.mode==='quad'&&!state.clean)state.lab=false
  refresh(true);return state.mode
}
function setRenderStyle(style) {
  if(!['solid','wireframe','clay'].includes(style))return false
  state.renderStyle=style;refresh();return style
}
function setSection(settings={}) {
  const next={...state.section,...(typeof settings==='boolean'?{enabled:settings}:settings)}
  if(!['X','Y','Z'].includes(next.axis)||!Number.isFinite(next.offset_mm))return false
  next.offset_mm=next.axis==='Y'?clamp(next.offset_mm,0,595):clamp(next.offset_mm,-298,298)
  state.section=next;state.projection=next.enabled?'section':'full';refresh();return next
}
function project(projection) {
  if(!views.some(([key])=>key===projection))return false
  state.projection=projection;state.section.enabled=projection==='section';state.isolated=null
  if(!state.standalone){state.explode=0;state.scope=null}
  if(projection==='glass'){state.input.doorOpen=.95;state.input.rackSlide=0;if(kin.locked)state.input.doorOpen=0}
  refresh(true);return projection
}
function setExplode(factor,scope='ALL') {
  if(!Number.isFinite(factor)||!(scope==='ALL'||(scope.startsWith('SUB:')&&group(scope.slice(4)))))return false
  stop();state.scope=scope==='ALL'?null:scope.slice(4);state.standalone=null;state.explode=clamp(factor);state.isolated=null
  refresh(true);return {factor:state.explode,scope}
}
function setStandaloneExplode(id,factor=0) {
  if((id!==null&&!group(id))||!Number.isFinite(factor))return false
  stop();Object.assign(state,{standalone:id,scope:null,explode:clamp(factor),hidden:[],isolated:null,selected:null,blocked:[]})
  if(id) {state.projection='full';state.section.enabled=false}
  refresh(true);return {id,explode:state.explode}
}
function setActuatorValue(key,value) {
  if (key==='mode') {
    if(!modes.includes(value))return false
    state.input.mode=value
    state.input.targetTempC=[220,190,265,480][modes.indexOf(value)]
    if(value==='pyrolytic') {state.input.doorOpen=0;state.input.rackSlide=0}
  } else {
    const limits={doorOpen:[0,1],rackSlide:[0,1],targetTempC:[50,480],timeSec:[0,7200],knobTemp:[-Math.PI,Math.PI],knobMode:[0,Math.PI*2]}
    if(!Object.hasOwn(limits,key)||!Number.isFinite(value))return false
    if(key==='doorOpen'&&value>0&&kin.locked){notice('高温锁止 · 请先降低目标温度');return false}
    if(key==='rackSlide'&&value>0&&kin.rackBlocked){notice('炉门需开启至 70°');return false}
    if(['doorOpen','rackSlide'].includes(key)&&state.explode)return false
    state.input[key]=clamp(value,...limits[key])
    if(key==='doorOpen'&&value*88<70)state.input.rackSlide=0
  }
  refresh()
  if(key==='doorOpen'&&!state.standalone&&!state.isolated&&state.mode==='single'&&view.zoom===1) {
    studio.frameVisible(state.clean?.88:.79,state.clean?0:.047);studio.draw()
  }
  return {key,value:state.input[key]}
}
function preview(options={},input={}) {
  stop()
  if(options.projection)project(options.projection)
  if(options.hidden)state.hidden=options.hidden.filter(lookup)
  const candidate={...state.input,...input}
  solveKinematics(candidate);state.input=candidate;render()
  if(options.fit)home()
  for(const key of ['azimuth','elevation','height','zoom']) if(Number.isFinite(options[key]))view[key]=options[key]
  if(options.target||options.center)view.target.fromArray(options.target??options.center)
  studio.draw();return true
}
function seek(value) {
  if(!Number.isFinite(value))return false
  phase=clamp(value)
  const fraction=phase===1?0:phase,cycle=Math.sin(fraction*Math.PI)**2
  const open=smooth(fraction,...timeline.door)-smooth(fraction,...timeline.returnDoor)
  const rack=smooth(fraction,...timeline.slide)-smooth(fraction,...timeline.returnSlide)
  Object.assign(state.input,{doorOpen:.12+.88*open,rackSlide:rack,timeSec:330+fraction*timeline.seconds,mode:'convection',targetTempC:220})
  state.projection='cutaway';state.section.enabled=false;state.standalone=null;state.explode=0
  view.azimuth=32-20*cycle;view.elevation=15+10*cycle
  render(true);studio.frameVisible(state.clean?.887:.785,state.clean?0:.044);studio.draw();return phase
}
function play(enabled=true,simulation=false) {
  stop();if(!enabled)return {playing:false}
  if(simulation)state.simulating=true
  else {state.playing=true;state.mode='single';state.isolated=null;state.hidden=[];state.selected=null;layout()}
  const start=performance.now(),offset=phase,clock=state.input.timeSec
  function animate(now) {
    const elapsed=(now-start)*.001
    if(state.playing)seek((offset+elapsed/timeline.seconds)%1)
    else if(state.simulating){state.input.timeSec=(clock+elapsed*state.speed)%7200;render(true);studio.draw()}
    else return
    animation=requestAnimationFrame(animate)
  }
  syncInterface();animation=requestAnimationFrame(animate);return {playing:state.playing,simulating:state.simulating}
}
const getState=()=>structuredClone({...state,kin,view:{...view,target:view.target.toArray()}})
function setSelected(id,center=false) {
  if(id&&!lookup(id))return false
  state.selected=id??null;state.blocked=[]
  if (id)work.expand(id)
  if (id&&center) {
    const area=new THREE.Box3().setFromObject(lookup(id).object,true)
    area.getCenter(view.target);view.height=Math.max(104,area.getSize(new THREE.Vector3()).length()*1.3);view.zoom=1
  }
  refresh();return true
}
function remove(id,reverse=false,redraw=true) {
  const part=lookup(id)
  const result=work.disassemble(state,id,reverse)
  if(!result.ok)notice(result.message)
  if(!reverse&&result.ok){state.input.holdFan=kin.fanAngle;state.input.holdBlower=kin.blowerAngle}
  if(redraw){
    refresh()
    if(result.ok&&!state.explode&&!state.clean&&!state.lab&&part) {
      const start=performance.now(),path=state.standalone?part.localPath:part.path
      const origin=Math.min(...path.map(step=>step[3])),finish=Math.max(...path.map(step=>step[4]))
      function move(now) {
        const ratio=clamp((now-start)/590)
        if(ratio===1){refresh();return}
        const fraction=reverse?1-ratio:ratio
        const progress=origin+fraction*(finish-origin)
        part.object.visible=true
        displacement(path,progress,part.object.position)
        studio.draw();transfer=requestAnimationFrame(move)
      }
      transfer=requestAnimationFrame(move)
    }
  }
  return result
}
function all(reverse) {
  for(const id of reverse?[...model.order].reverse():model.order) if(state.removed.includes(id)===reverse&&(!state.standalone||lookup(id).subassemblyId===state.standalone))remove(id,reverse,false)
  state.selected=null;refresh();return state.removed.length
}
function toggleVisibility(id) {
  if(!lookup(id)&&!group(id))return false
  const keys=[id,...model.parts.filter(part=>part.subassemblyId===id).map(part=>part.id)]
  state.hidden=state.hidden.includes(id)?state.hidden.filter(item=>!keys.includes(item)):[...new Set([...state.hidden,...keys])]
  refresh();return {visible:!state.hidden.includes(id)}
}
function isolate(id) {
  if(id&&!lookup(id)&&!group(id))return false
  state.isolated=state.isolated===id?null:id;state.standalone=null;state.hidden=[];state.projection='full';state.explode=0
  refresh(true);return {isolated:state.isolated}
}
function exportParts() {
  const anchor=document.createElement('a');anchor.download='PYRO-600-BOM.json'
  anchor.href=URL.createObjectURL(new Blob([JSON.stringify(bom(model),null,2)],{type:'application/json'}));anchor.click();URL.revokeObjectURL(anchor.href)
}
function toggleFullscreen() {
  if(document.fullscreenElement)document.exitFullscreen()
  else document.documentElement.requestFullscreen().catch(()=>notice('当前浏览器不允许全屏'))
}
function step() {
  const id=model.order.find(item=>!state.removed.includes(item)&&(!state.standalone||lookup(item).subassemblyId===state.standalone))
  if (id)remove(id)
}
function undo() {const result=work.undo(state);refresh();return result}
const actions={reset,lab:()=>setLabView(true),cad:()=>setLabView(false),theme:()=>setTheme(state.theme==='dark_lab'?'light_study':'dark_lab'),
  fullscreen:toggleFullscreen,help:()=>byId('help').showModal(),close:()=>byId('help').close(),tour:()=>play(!state.playing),sim:()=>play(!state.simulating,true),
  speed:()=>{state.speed=({1:10,10:30,30:1})[state.speed];if(state.simulating)play(true,true);else refresh()},
  restoreInputs:()=>{state.input=defaults();state.explode=0;refresh(true)},single:()=>setMode('single'),quad:()=>setMode('quad'),
  fit:()=>{if (state.selected)setSelected(state.selected,true);else {home();studio.draw()}},in:()=>studio.zoom(view.zoom*1.17),out:()=>studio.zoom(view.zoom/1.17),
  flip:()=>setSection({flip:!state.section.flip}),explode:()=>explode(state.explode?0:1),showAll:()=>{state.hidden=[];state.isolated=null;setStandaloneExplode(null,0)},
  'exit-part':()=>setStandaloneExplode(null,0),clear:()=>setSelected(null),center:()=>setSelected(state.selected,true),remove:()=>remove(state.selected,state.removed.includes(state.selected)),
  step,undo,release:()=>{state.input.release=!state.input.release;refresh()},prerequisite:()=>setSelected(state.blocked[0]),all:()=>all(state.removed.some(id=>!state.standalone||lookup(id).subassemblyId===state.standalone)),export:exportParts}
function explode(value){return state.standalone?setStandaloneExplode(state.standalone,value):setExplode(value)}
document.addEventListener('click',event=>{
  const target=event.target.closest('button,[data-axis]');if(!target)return
  const {action,chart,heating,axis,view:projection,group:assembly,part,system,hide,isolate:solo}=target.dataset
  if(!['tour','sim','speed'].includes(action))stop()
  if(action)actions[action]?.()
  else if(chart){state.chart=chart;syncInterface()}
  else if(heating)setActuatorValue('mode',heating)
  else if(axis){[view.azimuth,view.elevation]=({X1:[90,0],'X-1':[-90,0],Y1:[0,89.99],'Y-1':[0,-89.99],Z1:[0,0],'Z-1':[180,0]})[axis];studio.draw()}
  else if(projection)project(projection)
  else if(assembly){work.expand(assembly);work.tree(state)}
  else if(part)setSelected(part)
  else if(hide)toggleVisibility(hide)
  else if(solo)isolate(solo)
  else if(system)setStandaloneExplode(system===state.standalone?null:system,0)
})
document.addEventListener('input',event=>{
  stop();const {id,value}=event.target
  if(id==='explode')explode(Number(value)/100)
  else if(id==='cut-axis')setSection({axis:value,offset_mm:value==='Y'?270:0})
  else if(id==='offset')setSection({offset_mm:Number(value)})
  else if(id==='local-motion'){
    if(state.standalone==='oven_door_hinges')setActuatorValue('doorOpen',Number(value)/88)
    else {if(kin.rackBlocked)setActuatorValue('doorOpen',1);setActuatorValue('rackSlide',Number(value)/320)}
  }
  else if(id==='search')work.tree(state)
  else if(id==='render')setRenderStyle(value)
  else setActuatorValue(id,Number(value)/(id==='doorOpen'?88:id==='rackSlide'?320:1))
})
canvas.addEventListener('contextmenu',event=>event.preventDefault())
canvas.addEventListener('pointerdown',event=>{
  stop();canvas.setPointerCapture(event.pointerId)
  drag={horizontal:event.clientX,vertical:event.clientY,pan:event.button!==0||event.shiftKey,travel:0}
})
canvas.addEventListener('pointermove',event=>{
  if (!drag)return
  const horizontal=event.clientX-drag.horizontal,vertical=event.clientY-drag.vertical
  drag.horizontal=event.clientX;drag.vertical=event.clientY;drag.travel+=Math.hypot(horizontal,vertical)
  if(drag.pan)studio.pan(horizontal,vertical)
  else {view.azimuth-=horizontal*.34;view.elevation=clamp(view.elevation+vertical*.34,-89.95,89.95);studio.draw()}
})
canvas.addEventListener('pointerup',event=>{
  if(drag&&drag.travel<5&&!drag.pan){const bounds=canvas.getBoundingClientRect();setSelected(studio.pick(event.clientX-bounds.left,event.clientY-bounds.top))}
  drag=null
})
canvas.addEventListener('pointercancel',()=>drag=null)
canvas.addEventListener('dblclick',()=>state.selected&&setSelected(state.selected,true))
canvas.addEventListener('wheel',event=>{event.preventDefault();stop();studio.zoom(view.zoom*Math.exp(-event.deltaY*.0011))},{passive:false})
document.addEventListener('keydown',event=>{
  if(['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)||event.ctrlKey||event.metaKey||event.altKey||byId('help').open)return
  const command=({c:state.lab?'cad':'lab',r:'reset',f:'fullscreen','0':'fit',' ':'sim',escape:'clear'})[event.key.toLowerCase()]
  if(command){event.preventDefault();if(command!=='sim')stop();actions[command]()}
})
studio.onDraw=()=>{if(!state.clean)compass(studio)}
const summary=()=>({parts:model.parts.length,partNumbers:new Set(model.parts.map(part=>part.partNumber)).size,subassemblies:systems.map(system=>({...system,count:model.parts.filter(part=>part.subassemblyId===system.id).length}))})
byId('totals').textContent=`${model.parts.length} 零件 · ${summary().partNumbers} 料号 · ${systems.length} 子总成`
const diagnostics=()=>{
  const metric=auditSceneMetricUV0(model.root),order=sortBOM(model.parts)
  return {ok:metric.ok&&order.length===model.parts.length&&kin.hinge.residualMm<.05,metric,parts:order.length,hingeErrorMm:kin.hinge.residualMm}
}
const app=window.__CAD_APP__={ready:false,scene,camera,renderer,studio,model,systems,getState,getBOM:()=>bom(model),getBOMSummary:summary,runDiagnostics:diagnostics,
  reset,seek,play,preview,setMode,setTheme,setRenderStyle,setSection,setLabView,setActuatorValue,setExplode,setStandaloneExplode,setProjection:project,
  setStripShell:enabled=>project(enabled?'stripped':'full'),setGlassTracking:enabled=>project(enabled?'glass':'full'),setGuides:enabled=>{state.showGuides=enabled;refresh();return {enabled}},
  disassemblePart:id=>remove(id),reassemblePart:id=>remove(id,true),disassembleAll:()=>all(false),reassembleAll:()=>all(true),undo,selectPart:setSelected,isolatePart:isolate,toggleVisibility}
await document.fonts.ready
layout();render();home()
await renderer.compileAsync(scene,camera)
work.setImages(await studio.thumbnails(systems))
refresh(true)
let lastWidth=window.innerWidth
const observer=new ResizeObserver(()=>{studio.resize();if(!state.clean&&lastWidth!==window.innerWidth)home();lastWidth=window.innerWidth;studio.draw()});observer.observe(stage)
app.ready=true
