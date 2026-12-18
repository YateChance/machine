import * as THREE from 'three'
import { createModel, systems } from './model.js'
import { clamp, defaults, DEG, ranges, solveKinematics } from './kin.js'
import { makeStudio } from './studio.js'
import { $, controls, layout, pct, plot, setSlider, timeline } from './layout.js'
import { icon } from './icons.js'
import { agedSurface } from './geometry.js'

const model=createModel(), systemIds=systems.map(system=>system.id)
const groups=systems.map(system=>model.parts.filter(part=>part.system===system.index))
const bom=model.parts.map(({instanceId,partNumber,name,material,dimensions,massKg,massSource,subassemblyId,followId,joint,datum,blockedBy,drives,path,globalPath})=>
  ({instanceId,partNumber,name,material,dimensions,massKg,massSource,subassemblyId,followId,joint,datum,blockedBy,drives,globalPath,explodePath:typeof path==='function'?path(solveKinematics()):path}))
const summary=systems.map(({id,name,index})=>({id,name,count:groups[index].length,partNumbers:new Set(groups[index].map(part=>part.partNumber)).size}))
const names=['橄榄钛灰装甲','深枪灰结构钢','拉丝钢','液压铜合金','热变色合金','硫化橡胶']
layout(model)
const canvas=$('cad-canvas'), shell=$('shell'), studio=await makeStudio(canvas,model,window.__PBR__)
delete window.__PBR__
const {scene,camera,renderer,view}=studio
const initial=()=>({ input:{...defaults},mode:'lab',quad:false,clean:false,theme:'dark_lab',style:'solid',
  section:false,axis:'x',cut:0,standalone:null,local:null,explode:0,playing:false,selected:null,drawer:false,stripShell:false })
const state=initial(), hidden=new Set(), removed=new Set(), history=[],expanded=new Set(), special=new Map()
const plane=new THREE.Plane(new THREE.Vector3(-1,0,0),0)
const ghost=new THREE.Group(), ghostFinish=new THREE.MeshBasicMaterial({color:0xf6ae5d,wireframe:true,transparent:true,opacity:.15,depthWrite:false})
ghost.name='装回基准'
ghost.userData.isGhost=true
scene.add(ghost)
const fitBox=new THREE.Box3()
function updateGhost() {
  const selected=byId(state.selected)
  const visible=Boolean(selected&&removed.has(selected.id)&&selected.object.visible&&!state.clean)
  ghost.visible=visible
  if(!visible)return
  if(ghost.userData.owner!==selected.id) {
    ghost.clear()
    ghost.userData.owner=selected.id
    for(const mesh of selected.frame.children) {
      const outline=new THREE.Mesh(mesh.geometry,ghostFinish)
      outline.userData.isGhost=true
      outline.position.copy(mesh.position)
      outline.quaternion.copy(mesh.quaternion)
      ghost.add(outline)
    }
  }
  ghost.position.copy(selected.frame.position)
  ghost.quaternion.copy(selected.frame.quaternion)
}
let notification,freeze=null,playingToken=0,autoFit=true
const signal=message=>{
  $('toast').textContent=message
  $('toast').hidden=false
  clearTimeout(notification)
  notification=setTimeout(()=>$('toast').hidden=true,2900)
}
const byId=id=>model.registry.get(id)
const partName=id=>byId(id)?.name
const all=(selector)=>[...document.querySelectorAll(selector)]
function getState() {
  return {...state,input:{...state.input},removed:[...removed],hidden:[...hidden],faults:model.kin.faults,
    view:{azimuth:view.azimuth,elevation:view.elevation,height:view.height,zoom:view.zoom,target:view.target.toArray()}}
}
function active(id,enabled) {
  $(id).classList.toggle('active',enabled)
  $(id).setAttribute('aria-pressed',enabled)
}
function fit(resetAngle=false) {
  if(resetAngle) {
    const index=systemIds.indexOf(state.standalone)
    view.azimuth=[50,53,50,37,61,43,132,46,42][index]??56
    view.elevation=[29,22,21,29,20,28,23,29,23][index]??20
  }
  const {width,height}=studio.state, bench=state.mode==='cad', quad=state.quad
  const narrow=width<=660, compact=width<=850
  let left=0,right=0,top=0,bottom=0
  const offsetUI=!state.clean&&!quad
  if (offsetUI) {
    left=bench?14:narrow?6:compact?15:Math.max(185,width*.18)
    right=bench?44:narrow?39:63
    top=bench?43:narrow?104:compact?89:22
    bottom=bench?62:narrow?183:89
  }
  const normal=studio.basis().clone(), across=new THREE.Vector3(Math.cos(view.azimuth*DEG),0,-Math.sin(view.azimuth*DEG))
  const up=new THREE.Vector3().crossVectors(normal,across)
  const points=[],point=new THREE.Vector3(),bounds=new THREE.Box3()
  fitBox.makeEmpty()
  for(const part of model.parts) if(part.object.visible) part.frame.traverseVisible(mesh=>{
    if(!mesh.isMesh) return
    const box=mesh.geometry.boundingBox
    for(let corner=0;corner<8;corner++) {
      point.set(corner&1?box.max.x:box.min.x,corner&2?box.max.y:box.min.y,corner&4?box.max.z:box.min.z).applyMatrix4(mesh.matrixWorld)
      fitBox.expandByPoint(point)
      const local=new THREE.Vector3(across.dot(point),up.dot(point),normal.dot(point))
      bounds.expandByPoint(local)
      points.push(local)
    }
  })
  if(!points.length) return
  fitBox.getCenter(studio.state.orthoCenter)
  fitBox.getSize(studio.state.orthoSize)
  const center=bounds.getCenter(new THREE.Vector3()), slope=Math.tan(camera.fov*DEG/2)
  const usableWidth=Math.max(.3,(width-left-right)/height),usableHeight=Math.max(.3,(height-top-bottom)/height)
  let distance=0
  for(const point of points) distance=Math.max(distance,Math.max(Math.abs(point.x-center.x)/usableWidth,Math.abs(point.y-center.y)/usableHeight)/slope+point.z-center.z)
  view.target.copy(across).multiplyScalar(center.x).addScaledVector(up,center.y).addScaledVector(normal,center.z)
  view.height=distance*2*slope*(quad?1.13:state.clean?1.085:1.018)
  view.zoom=1
  studio.state.offsetX=(left-right)/2+(offsetUI&&!narrow?width*.029:0)
  studio.state.offsetY=(top-bottom)/2
  autoFit=true
}
function tint(base,kind) {
  const key=`${base.name}/${kind}`
  if(special.has(key)) return special.get(key)
  const material=base.clone()
  material.onBeforeCompile=agedSurface
  if(kind==='glass') Object.assign(material,{transparent:true,opacity:.16,depthWrite:false,side:THREE.FrontSide})
  if(kind==='selected') {
    material.emissive.set(0xff7a11)
    material.emissiveIntensity=.51
    material.color.setRGB(1.38,.83,.46)
  }
  if(kind==='wireframe') {material.wireframe=true;material.emissive.set(0x434a50)}
  if(kind==='cut') {
    material.clippingPlanes=[plane]
    material.clipShadows=true
    material.onBeforeCompile=shader=>{
      agedSurface(shader)
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        if (!gl_FrontFacing) {
          float hatch = step(.67,fract((gl_FragCoord.x + gl_FragCoord.y)/9.));
          outgoingLight=mix(vec3(.43,.215,.077),vec3(.91,.59,.22),hatch);
        }
        #include <opaque_fragment>`)
    }
  }
  special.set(key,material)
  return material
}
function styleScene() {
  updateGhost()
  const normal=new THREE.Vector3()
  normal[state.axis]=-1
  const bound={x:1880,y:1400,z:5100}[state.axis]
  plane.set(normal,bound*state.cut+(state.axis==='y'?1300:0))
  const focused=byId(state.selected)?.system
  for(const part of model.parts) {
    let kind=state.style==='wireframe'?'wireframe':null
    const removableSurface=part.envelope || (part.system===0 && !part.id.startsWith('anchor-')) || /^(rack-panel|road-outer|engine-valves|gun-support|gun-receiver|cooler-duct|cooler-core|gun-cheek|ring-upper|rack-sill)/.test(part.id)
    if(state.style==='glass'&&removableSurface&&(focused==null||part.system===focused||part.system===0)) kind='glass'
    if(state.section&&removableSurface) kind='cut'
    if(part.id===state.selected) kind='selected'
    for (const mesh of part.frame.children) {
      const base=model.surfaces[mesh.material.userData.family]
      mesh.material=kind?tint(base,kind):base
      mesh.castShadow=kind!=='glass'
    }
  }
}
function orientGizmo() {
  if(state.clean||state.quad) return
  const vectors=[['X',0,'#e78d78'],['Y',1,'#a9c389'],['Z',2,'#7daee6']]
  const inverse=camera.quaternion.clone().invert()
  const segments=vectors.map(([name,index,color])=>{
    const axis=new THREE.Vector3().setComponent(index,1).applyQuaternion(inverse)
    const across=axis.x*30,up=-axis.y*30
    return {depth:axis.z,markup:`<g stroke="${color}"><path d="M48 48l${across} ${up}" stroke-width="1.6"/><path d="M48 48l${-across} ${-up}" opacity=".35" stroke-dasharray="2 3"/><circle fill="${color}" cx="${48+across}" cy="${48+up}" r="2.8"/></g><text x="${48+across*1.4}" y="${51.5+up*1.4}" text-anchor="middle" fill="${color}">${name}</text>`}
  })
  $('gizmo').innerHTML=`<circle cx="48" cy="48" r="33" fill="none" stroke="currentColor" opacity=".09"/>${segments.sort((first,second)=>first.depth-second.depth).map(item=>item.markup).join('')}<circle cx="48" cy="48" r="3.2" fill="#bbbfc3"/>`
}
studio.afterDraw=orientGizmo
function updateTree() {
  const query=$('search').value.trim().toLowerCase(), scroll=$('tree').scrollTop
  $('tree').innerHTML=systems.map(({id,index,name})=>{
    const matching=groups[index].filter(part=>[part.id,part.name,part.partNumber,name].some(text=>text.toLowerCase().includes(query)))
    if(!matching.length) return ''
    const open=expanded.has(id)||query
    const row=(key,label,part=false)=>`<div class="tree-row ${part?'child':''} ${state.selected===key||state.standalone===key?'selected':''} ${hidden.has(key)?'off':''}">
      <button data-action="${part?'select':'fold'}" data-key="${key}">${icon(part?'cube':open?'down':'next',13)}<span class="label">${label}</span>${part?'':`<small>${matching.length}</small>`}</button>
      <button title="显隐" data-action="hide" data-key="${key}">${icon(hidden.has(key)?'hide':'view',14)}</button>
      <button title="独显" data-action="solo" data-key="${key}">${icon('fit',13)}</button></div>`
    return row(id,name)+(open?matching.map(part=>row(part.id,`${removed.has(part.id)?'[拆] ':''}${part.name} · ${part.id.split('-').at(-1)}`,true)).join(''):'')
  }).join('')||'<p>未找到零件</p>'
  $('tree').scrollTop=scroll
}
function properties() {
  const item=byId(state.selected), detached=removed.has(state.selected)
  $('part-tag').hidden=!item
  if(item) $('part-tag').innerHTML=`<small>${item.partNumber}</small><br>${item.name}`
  if(state.mode!=='cad')return
  const system=systems.find(group=>group.id===state.standalone)
  const rows=item?[
    ['所属总成',systems[item.system].name],['材料',names[item.family]],['尺寸 / mm',item.dimensions.map(Math.round).join(' × ')],['质量估算',`${item.massKg.toFixed(2)} kg`],
    ['运动副',item.joint],['安装基准',item.datum],['状态',detached?'已拆卸':'在位']
  ]:[['零件',system?groups[system.index].length:bom.length],['独立料号',new Set((system?groups[system.index]:bom).map(part=>part.partNumber)).size],['世界单位','mm'],['基准','Y ↑   /   Z 前']]
  $('properties').innerHTML=`<h3>${item?.name??system?.name??'AEGIS–M2A'}</h3><small>${item?.partNumber??(system?.english||'核心机械总成')}</small><dl>${rows.map(([key,value])=>`<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')}</dl>`+
    (item?.blockedBy.length?`<small>前置件</small>`+item.blockedBy.map(id=>`<button class="dependency" data-part="${id}">${partName(id)} ${removed.has(id)?'已拆':'→'}</button>`).join(''):'')
  $('remove').disabled=!item||detached
  $('replace').disabled=!detached
  $('assemble').disabled=!removed.size
  $('undo').disabled=!history.length
  $('inventory').innerHTML=`<span>已拆卸 ${removed.size} / ${bom.length}</span><span>${model.kin.faults[0]||'装配库存'}</span>`
  updateTree()
}
function sync() {
  const cad=state.mode==='cad'
  shell.classList.toggle('cad',cad)
  shell.classList.toggle('clean',state.clean)
  shell.classList.toggle('quad',state.quad)
  document.documentElement.classList.toggle('light',state.theme==='light_study')
  studio.state.quad=state.quad
  studio.state.theme=state.theme
  for(const [id,enabled] of Object.entries({'lab-mode':!cad,'cad-mode':cad,glass:state.style==='glass',cut:state.section,orthos:state.quad,
    'cad-section':state.section,'cad-glass':state.style==='glass',wire:state.style==='wireframe',solid:state.style==='solid',parameters:state.drawer})) active(id,enabled)
  $('theme').innerHTML=icon(state.theme==='dark_lab'?'sun':'moon')
  active('strip',state.stripShell)
  $('strip').querySelector('span').textContent=state.stripShell?'恢复外壳':'剥离外壳'
  $('strip').disabled=Boolean(state.standalone)
  $('drawer').hidden=!state.drawer
  $('section-bar').hidden=!state.section
  $('section-axis').textContent=state.axis.toUpperCase()
  setSlider($('section-value'),state.cut)
  $('isolated').hidden=!state.standalone
  $('isolated-name').textContent=systems.find(group=>group.id===state.standalone)?.name??''
  all('.module-card').forEach(card=>card.classList.toggle('active',state.standalone===card.dataset.system))
  $('play').innerHTML=icon(state.playing?'pause':'play',19)
  $('play').setAttribute('aria-label',state.playing?'暂停演示':'运行演示')
  studio.resize()
  styleScene()
  properties()
}
function render(refit=false,resetAngle=false) {
  const snapshot=solveKinematics({...state.input,removed,hold:freeze})
  model.update(snapshot,{...state,removed,hidden})
  updateGhost()
  if(refit)fit(resetAngle)
  studio.floor(0,!state.standalone&&state.explode===0&&!state.quad)
  if(!state.clean) {
    setSlider($('explode'),state.explode)
    $('explode-value').textContent=pct(state.explode)
    plot(snapshot)
    for (const [id,,unit,step,scale=1] of controls) {
      const value=state.input[id]*scale
      setSlider($(id),value)
      $('out-'+id).textContent=`${value.toFixed(step<1?1:0)} ${unit}`
    }
  }
  studio.draw()
  scheduleCards()
}
function refresh(refit=false,resetAngle=false) { sync();render(refit,resetAngle) }
function pause() {
  const wasPlaying=state.playing
  state.playing=false
  cancelAnimationFrame(playingToken)
  if(wasPlaying)scheduleCards()
  $('play').innerHTML=icon('play',19)
  $('play').setAttribute('aria-label','运行演示')
}
function play(enabled=true,onlyCycle=false) {
  pause()
  if(!enabled) return false
  if(state.explode>0) {signal('请先合拢总成');return false}
  state.playing=true
  $('play').innerHTML=icon('pause',19)
  $('play').setAttribute('aria-label','暂停演示')
  const start=performance.now(), base={...state.input}, current=model.kin
  const automatic=!onlyCycle&&!base.driveSpeed&&!base.pivotSteer
  function animate(now) {
    if(!state.playing) return
    const seconds=(now-start)/1000
    if(onlyCycle) state.input.fireRecoil=clamp(seconds/2.4)
    else if(automatic) state.input={...base,...timeline(seconds%6/6)}
    else {
      state.input.time=(base.time??0)+seconds
      state.input.sL=current.sL+current.tracks[0].speed*seconds
      state.input.sR=current.sR+current.tracks[1].speed*seconds
    }
    render()
    if(onlyCycle&&seconds>=2.4) pause()
    else playingToken=requestAnimationFrame(animate)
  }
  playingToken=requestAnimationFrame(animate)
  return true
}
function seek(time) {
  if(!Number.isFinite(time))return false
  pause()
  state.input={...defaults,...timeline(clamp(time))}
  render()
  return clamp(time)
}
function setMode(mode) {
  if(!['lab','cad','quad','assembly','explode'].includes(mode)) return false
  if(mode==='quad')state.quad=true
  else if(mode==='assembly'||mode==='explode')return setExplode(mode==='explode'?1:0)
  else {state.mode=mode;state.quad=false;state.clean=false}
  refresh(true)
  return mode
}
function setLabView(enabled=true,clean=false) {
  Object.assign(state,{mode:enabled?'lab':'cad',clean:Boolean(clean),quad:false,drawer:false})
  refresh(true)
  return true
}
function setExplode(factor,scope='ALL') {
  const local=scope.startsWith('SUB:')?scope.slice(4):null
  if(!Number.isFinite(factor)||scope!=='ALL'&&!systemIds.includes(local))return false
  pause()
  state.local=local
  state.explode=clamp(factor)
  render(true)
  return state.explode
}
function setStandaloneExplode(id,factor=0) {
  if((id!==null&&!systemIds.includes(id))||!Number.isFinite(factor))return false
  pause()
  hidden.clear()
  Object.assign(state,{standalone:id,local:null,selected:null,explode:clamp(factor),stripShell:false})
  refresh(true,true)
  return true
}
function setRenderStyle(style) {
  const actual={pbr:'solid',xray:'glass',wire:'wireframe',realistic:'solid'}[style]||style
  if(!['solid','wireframe','glass'].includes(actual))return false
  state.style=actual
  refresh()
  return actual
}
function setSection(enabled,axis=state.axis,value=state.cut) {
  if(typeof enabled==='object')return setSection(enabled.enabled??true,enabled.axis??state.axis,enabled.value??enabled.offset??state.cut)
  if(!['x','y','z'].includes(axis)||!Number.isFinite(value))return false
  Object.assign(state,{section:Boolean(enabled),axis,cut:clamp(value,-1,1)})
  refresh()
  return state.section
}
function setTheme(theme) {
  if(!['light_study','dark_lab'].includes(theme))return false
  state.theme=theme
  refresh()
  return theme
}
function setStripShell(enabled=true) {
  if(state.standalone)return false
  pause()
  state.stripShell=Boolean(enabled)
  if(byId(state.selected)?.strip)state.selected=null
  refresh(true)
  return state.stripShell
}
function setActuatorValue(name,value) {
  if(!ranges[name]||!Number.isFinite(value))return false
  if(model.kin.faults.length&&((name==='turretYaw'&&model.kin.faults.some(fault=>fault.includes('方向机')))||(['driveSpeed','pivotSteer'].includes(name)&&model.kin.faults.some(fault=>!fault.includes('方向机'))))) {
    signal(model.kin.faults.join(' / '));return false
  }
  pause()
  state.input[name]=clamp(value,...ranges[name])
  if(name==='driveSpeed'||name==='pivotSteer') {
    state.input.sL=model.kin.sL
    state.input.sR=model.kin.sR
  }
  render()
  return state.input[name]
}
function select(id) {
  if(id&&!byId(id))return false
  state.selected=id||null
  if(id)expanded.add(byId(id).subassemblyId)
  properties();styleScene();studio.draw()
  return true
}
function transfer(id,remove,record=true) {
  pause()
  const item=byId(id)
  if(!item||removed.has(id)===remove) return false
  const blocker=remove?item.blockedBy.find(key=>!removed.has(key)):
    model.parts.find(part=>removed.has(part.id)&&part.blockedBy.includes(id))?.id
  if(blocker) {
    signal(`${remove?'请先拆卸':'请先装回'} · ${partName(blocker)} / ${blocker}`)
    select(blocker)
    return false
  }
  if(remove) {
    freeze={...model.kin}
    removed.add(id)
  } else removed.delete(id)
  if(record) history.push([id,remove])
  if(!removed.size)freeze=null
  state.selected=id
  render(true)
  refresh()
  if(model.kin.faults.length)signal(model.kin.faults.join(' · '))
  return true
}
function reassemble() {
  for(const id of model.order.slice().reverse())if(removed.has(id))removed.delete(id)
  history.length=0
  freeze=null
  render(true)
  properties()
}
function reset() {
  pause();hidden.clear();removed.clear();expanded.clear();history.length=0
  freeze=null
  $('search').value=''
  $('toast').hidden=true
  shell.classList.remove('show-tree')
  Object.assign(state,initial())
  refresh(true,true)
  return true
}
function preview(settings={},input={}) {
  pause()
  state.input={...state.input,...input}
  if(!('sL' in input)&&('driveSpeed' in input||'time' in input||'pivotSteer' in input)) delete state.input.sL
  if(!('sR' in input)&&('driveSpeed' in input||'time' in input||'pivotSteer' in input)) delete state.input.sR
  for(const field of ['azimuth','elevation','height','zoom'])if(Number.isFinite(settings[field]))view[field]=settings[field]
  if(settings.target)view.target.fromArray(settings.target)
  render()
  return true
}
function diagnostics() {
  const result={parts:bom.length,partNumbers:new Set(bom.map(part=>part.partNumber)).size,
    pitchResidual:Math.max(...model.kin.tracks.map(track=>track.residual)),liftResidual:model.kin.lift.residual,
    finite:model.parts.every(part=>part.frame.matrixWorld.elements.every(Number.isFinite)),faults:model.kin.faults}
  return {...result,ok:result.finite&&result.pitchResidual<1e-6&&result.liftResidual<1e-6}
}

function zoomBy(scale) {
  view.zoom=clamp(view.zoom*scale,.19,16)
  autoFit=false
  studio.draw()
}
function toggleDrawer(open=!state.drawer) {state.drawer=open;sync();studio.draw()}
const click=(id,handler)=>$(id).addEventListener('click',handler)
click('lab-mode',()=>setMode('lab'))
click('cad-mode',()=>{if(state.mode==='cad'&&innerWidth<=660)shell.classList.toggle('show-tree');else setMode('cad')})
click('reset',reset)
click('theme',()=>setTheme(state.theme==='dark_lab'?'light_study':'dark_lab'))
click('fullscreen',async()=>{try{if(document.fullscreenElement) await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{signal('浏览器未允许全屏')}})
click('fit',()=>{fit(true);studio.draw()})
click('orthos',()=>{state.quad=!state.quad;refresh(true)})
click('glass',()=>setRenderStyle(state.style==='glass'?'solid':'glass'))
click('cut',()=>setSection(!state.section))
click('zoom-in',()=>zoomBy(1.23));click('zoom-out',()=>zoomBy(1/1.23))
click('solid',()=>setRenderStyle('solid'));click('wire',()=>setRenderStyle('wireframe'))
click('cad-glass',()=>$('glass').click());click('cad-section',()=>$('cut').click())
click('parameters',()=>toggleDrawer());click('close-drawer',()=>toggleDrawer(false))
click('strip',()=>setStripShell(!state.stripShell))
click('return',()=>setStandaloneExplode(null,0));click('show-all',()=>setStandaloneExplode(null,0))
click('play',()=>play(!state.playing));click('cycle',()=>play(true,true))
click('explode-toggle',()=>setExplode(state.explode>.5?0:1))
click('section-axis',()=>setSection(true,{x:'y',y:'z',z:'x'}[state.axis],0))
click('remove',()=>transfer(state.selected,true));click('replace',()=>transfer(state.selected,false))
click('undo',()=>{const action=history.pop();if(action)transfer(action[0],!action[1],false)})
click('assemble',reassemble)
click('properties',event=>{const link=event.target.closest('[data-part]');if(link)select(link.dataset.part)})
click('tree',event=>{
  const target=event.target.closest('[data-key]')
  if(!target)return
  const {action,key}=target.dataset
  if(action==='select')select(key)
  if(action==='fold'){if(expanded.has(key))expanded.delete(key);else expanded.add(key);updateTree()}
  if(action==='hide') {if(hidden.has(key))hidden.delete(key);else hidden.add(key);updateTree();render()}
  if(action==='solo') {
    if(systemIds.includes(key))setStandaloneExplode(key,0)
    else {hidden.clear();for(const part of model.parts)if(part.id!==key)hidden.add(part.id);state.standalone=null;select(key);render(true);sync()}
  }
})
$('search').oninput=updateTree
$('explode').oninput=event=>setExplode(Number(event.target.value))
$('section-value').oninput=event=>setSection(true,state.axis,Number(event.target.value))
for (const [id,,,step,scale=1] of controls) $(id).oninput=event=>setActuatorValue(id,Number(event.target.value)/scale)
for(const card of all('.module-card')) card.onclick=()=>setStandaloneExplode(card.dataset.system===state.standalone?null:card.dataset.system,0)
for(const [id,channel] of [['recoil-plot','fireRecoil'],['travel-plot','suspensionWave']]) {
  const chart=$(id)
  const scrub=event=>{const box=chart.getBoundingClientRect();setActuatorValue(channel,clamp((event.clientX-box.left)/box.width))}
  chart.onpointerdown=event=>{chart.setPointerCapture(event.pointerId);scrub(event)}
  chart.onpointermove=event=>{if(chart.hasPointerCapture(event.pointerId))scrub(event)}
}
let drag=null
canvas.oncontextmenu=event=>event.preventDefault()
canvas.onpointerdown=event=>{
  pause()
  canvas.setPointerCapture(event.pointerId)
  drag={across:event.clientX,down:event.clientY,pan:event.button!==0||event.shiftKey,moved:0}
}
canvas.onpointermove=event=>{
  if(!drag)return
  const across=event.clientX-drag.across,down=event.clientY-drag.down
  drag.moved+=Math.abs(across)+Math.abs(down)
  drag.across=event.clientX;drag.down=event.clientY
  if(drag.pan) {
    const perPixel=view.height/studio.state.height/view.zoom
    view.target.add(new THREE.Vector3(-across*perPixel,down*perPixel,0).applyQuaternion(camera.quaternion))
  } else {
    view.azimuth-=across*.32
    view.elevation=clamp(view.elevation+down*.32,-86,88)
  }
  autoFit=false
  studio.draw()
}
canvas.onpointerup=event=>{
  if(drag&&drag.moved<5)select(studio.pick(event.clientX,event.clientY))
  drag=null
}
canvas.onpointercancel=()=>drag=null
canvas.onwheel=event=>{event.preventDefault();pause();zoomBy(Math.exp(-event.deltaY*.0011))}
window.onkeydown=event=>{
  if(event.target.tagName==='INPUT'&&event.target.type!=='range')return
  const key=event.key.toLowerCase()
  if(key==='c')setMode(state.mode==='cad'?'lab':'cad')
  if(key===' '){event.preventDefault();play(!state.playing)}
  if(key==='escape'){if(state.drawer)toggleDrawer(false);else if(state.selected)select(null);else setStandaloneExplode(null,0)}
  const action={r:'reset',g:'glass',x:'cut',s:'strip',f:'fit','4':'orthos'}[key]
  if(action)$(action).click()
}
const app=window.__CAD_APP__={ready:false,scene,camera,renderer,studio,model,getState,getBOM:()=>bom,getBOMSummary:()=>summary,
  runDiagnostics:diagnostics,reset,seek,play,preview,setMode,setTheme,setExplode,setStandaloneExplode,setStripShell,setLabView,setSection,setRenderStyle,setActuatorValue,
  disassemblePart:id=>transfer(id,true),reassemblePart:id=>transfer(id,false),selectPart:select,
  setFourView(enabled){state.quad=Boolean(enabled);refresh(true);return state.quad}}
let cardTimer
const cardImages=all('.thumb')
async function updateCards() {
  const changed=studio.thumbnails()
  await Promise.all(cardImages.map(image=>{
    const bitmap=changed.get(Number(image.dataset.index))
    if(!bitmap)return
    image.src=bitmap
    return image.decode()
  }))
}
function scheduleCards() {
  clearTimeout(cardTimer)
  if(!state.clean&&!state.playing)cardTimer=setTimeout(updateCards,180)
}
await document.fonts.ready
await updateCards()
reset()
$('loading').remove()
app.ready=true
new ResizeObserver(()=>{
  if(canvas.clientWidth===studio.state.width&&canvas.clientHeight===studio.state.height)return
  studio.resize()
  scheduleCards()
  if(autoFit)fit()
  studio.draw()
}).observe(canvas)
