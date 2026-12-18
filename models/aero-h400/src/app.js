import * as THREE from 'three'
import { createModel,systems, reserved } from './model.js'
import { clamp, demoInput, initialInput, limits, rad, solveKinematics, tau } from './kin.js'
import { maintenance, serviceOffset } from './maintenance.js'
import { createMaterials,createStudio } from './studio.js'
import { createWorkbench } from './workbench.js'

const initial = ()=>({input:{...initialInput},standalone:null,local:null,explode:0,stripShell:false,theme:'dark_lab',lab:true,clean:false,mode:'perspective',style:'pbr',hidden:[],highlight:[],removed:[],brokenChains:[],message:'',motor:false,
  section:{enabled:false,axis:'X',offset_mm:0,excludeFasteners:true},selected:null,playing:false,speed:.1})
const orientations = [[56,20],[43,18],[40,18],[58,22],[60,18],[51,19],[60,20],[55,17],[39,22]]
const valid = id=>systems.some(system=>system.id===id)
const datum = {X:0,Y:1930,Z:-1184}
const serial = part=>{
  const {object,frame,pose,spatialAudit,...data}=part
  return structuredClone(data)
}

async function start() {
  const materials = await createMaterials()
  const model = createModel(materials), ui = createWorkbench(model), service = maintenance(model)
  const studio = createStudio(ui.canvas,model,materials), {renderer,camera,scene,view} = studio
  const state = initial(), ghostLayer = new THREE.Group()
  ghostLayer.name='Maintenance reference'
  scene.add(ghostLayer)
  const ghostFinish = new THREE.MeshBasicMaterial({color:0xff904e,transparent:true,opacity:.17,depthWrite:false,wireframe:true})
  let lastFrame=0, lastCharts=0, epoch=0, pictureReady=false, recordedInput=null, drawing=false
  const thumbnailKeys=new Map()
  let serviceFrame=0,thumbnailTimer=0
  function cameraOverlay() {
    studio.draw()
    if (!state.clean) ui.axis(studio)
  }
  function frame(orient=false) {
    const index=systems.findIndex(system=>system.id===state.standalone)
    const [azimuth,elevation] = orientations[index]??[55,19]
    studio.fit(model.parts,state.clean?1.12:1.16,orient?{azimuth,elevation}:null)
    if (!state.clean && state.mode!=='quad') {
      const short = ui.canvas.clientHeight<550
      view.target.y+=view.height*(short?.007:.005)
    }
    if (state.mode==='quad') {
      const bounds = new THREE.Box3()
      for (const part of model.parts) if (part.object.visible) bounds.expandByObject(part.object,true)
      if (!bounds.isEmpty()) {
        const size = bounds.getSize(new THREE.Vector3())
        bounds.getCenter(view.target)
        view.height=Math.max(size.z,size.x,size.y)*1.06
      }
    }
  }
  function refresh({fit=false,orient=false,fast=false,charts=true}={}) {
    if (serviceFrame) {cancelAnimationFrame(serviceFrame);serviceFrame=0}
    const input = {...state.input,removed:state.removed,holdTail:state.holdTail}
    const snapshot = solveKinematics(input)
    state.brokenChains = snapshot.brokenChains
    model.update(snapshot,state)
    if (!fast) {
      ui.update(state)
      studio.setQuad(state.mode==='quad')
      studio.appearance(state)
      studio.ground.visible = !state.standalone && !state.explode && state.mode!=='quad'
      studio.shadow.visible = studio.ground.visible && !state.hidden.length
      studio.paths(!state.clean&&!!state.explode&&state.explode===1&&!!state.standalone)
      ghostLayer.clear()
      if (state.selected && state.removed.includes(state.selected)) {
        const part = model.registry.get(state.selected)
        const ghost = part.object.clone()
        ghost.visible=true
        ghost.traverse(node=>{node.userData.isGhost=true;if (node.isMesh) node.material=ghostFinish})
        ghostLayer.add(ghost)
      }
    }
    if (fit) frame(orient)
    if (!state.clean && charts && state.lab) {
      ui.instruments(snapshot)
      if (fast) ui.sliders(state)
    }
    cameraOverlay()
    if (pictureReady&&!fast) queueThumbnails()
  }
  function issue(message) {state.message=message;ui.update(state);return false}
  function clear() {state.message='';state.highlight=[]}
  function stop() {state.playing=false;epoch++;lastFrame=0}
  function focus(id,zoom=false) {
    if (id && !model.registry.has(id)) return issue('未知零件')
    clear()
    state.selected=id??null
    refresh()
    if (id && zoom) {studio.fit([model.registry.get(id)],1.9);cameraOverlay()}
    if (!state.lab) document.querySelector('.row.chosen')?.scrollIntoView({block:'nearest'})
    return true
  }
  function play(enabled=true) {
    stop()
    if (!enabled) {ui.update(state);return false}
    if (state.explode) return issue('请先将爆炸视图归零')
    if (state.removed.some(id=>['mast','hub-star','planet-carrier','sun-gear','engine-n2'].includes(id))) return issue('动力链已拆开，无法驱动')
    clear()
    const ticket = epoch
    state.playing = true
    ui.update(state)
    const tick = now=>{
      if (ticket!==epoch||!state.playing) return
      const dt = lastFrame? Math.min(.06,(now-lastFrame)/1000)*state.speed:0
      lastFrame=now
      const kin = model.kin
      state.input.rotorAngle+=dt*kin.omega
      state.input.n1Angle=kin.n1Angle+dt*kin.n1Rpm*tau/60
      state.input.n2Angle=kin.n2Angle-dt*kin.n2Rpm*tau/60
      const charts = now-lastCharts>55
      if (charts) lastCharts=now
      refresh({fast:true,charts})
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    return true
  }
  function setExplode(factor,scope='ALL',orient=false) {
    const local=scope==='ALL'?null:scope.startsWith('SUB:')?scope.slice(4):''
    if (!Number.isFinite(factor)||local!==null&&!valid(local)) return issue('无效爆炸范围')
    stop();clear()
    if (!state.explode && factor>0) {
      recordedInput={...state.input}
      state.input={...state.input,rotorAngle:0,rotorRpm:0,n1Angle:0,n2Angle:0,collective:0,cyclicRoll:0,cyclicPitch:0,pedal:0,leftDoor:0,rightDoor:0,slidingDoor:0}
    }
    if (factor<=0 && recordedInput) {state.input=recordedInput;recordedInput=null}
    state.local=local
    state.explode=clamp(factor)
    refresh({fit:true,orient})
    return state.explode
  }
  function setStandaloneExplode(id,factor=0) {
    if (id!==null && !valid(id)) return issue('未知总成')
    state.standalone=id
    state.selected=null
    state.hidden=[]
    setExplode(factor,'ALL',true)
    return {id,factor:state.explode}
  }
  function setSection(config) {
    const value = typeof config==='boolean'?{enabled:config}:config
    if (!value||value.axis && !Object.hasOwn(datum,value.axis)||value.offset_mm!==undefined&&!Number.isFinite(value.offset_mm)) return issue('无效剖切平面')
    state.section={...state.section,...value}
    if (value.axis && value.offset_mm===undefined) state.section.offset_mm=datum[value.axis]
    refresh()
    return {...state.section}
  }
  function setMode(mode) {
    if (!['perspective','quad','single','iso'].includes(mode)) return issue('未知视图')
    state.mode=mode==='quad'?'quad':'perspective'
    refresh({fit:true})
    return state.mode
  }
  function setRenderStyle(style) {
    if (!['glass','clay','wireframe','pbr'].includes(style)) return issue('未知渲染模式')
    state.style=style
    refresh();return style
  }
  function setActuatorValue(key,value) {
    if (!Object.hasOwn(limits,key) && key!=='rotorAngle' || !Number.isFinite(value)) return issue('无效操纵输入')
    if (state.explode) return issue('分解期间锁止，先将爆炸视图归零')
    if (key==='rotorAngle') stop()
    clear()
    state.input[key]=key==='rotorAngle'?value:clamp(value,...limits[key])
    if (key==='rotorRpm') state.input.n2Pct=state.input.rotorRpm/4.2
    refresh()
    return state.input[key]
  }
  function setStripShell(enabled=true) {
    state.stripShell=!!enabled
    clear();refresh()
    return state.stripShell
  }
  function setLabView(enabled=true,clean=false) {
    if (clean) stop()
    state.lab=!!enabled;state.clean=!!clean
    if (!state.clean) state.mode='perspective'
    refresh({fit:true})
    return {lab:state.lab,clean:state.clean}
  }
  function setTheme(theme) {
    if (!['dark_lab','light_study'].includes(theme)) return issue('无效主题')
    state.theme=theme;studio.theme(theme==='light_study');refresh();thumbnails()
    return theme
  }
  function preview(options={},input={}) {
    stop();clear()
    if (options.systems) {
      if (!options.systems.length||!options.systems.every(valid)) return issue('未知总成')
      state.hidden=systems.map(system=>system.id).filter(id=>!options.systems.includes(id))
    }
    const kin=solveKinematics({...state.input,...input})
    state.input=kin.input
    for (const key of ['azimuth','elevation','height','zoom']) if (Number.isFinite(options[key])) view[key]=options[key]
    if (options.target) view.target.fromArray(options.target)
    refresh();return {...state.input}
  }
  function seek(value) {
    if (!Number.isFinite(value)) return false
    stop()
    const time = value===1?0:clamp(value)
    state.input=demoInput(time)
    const opening=state.input.leftDoor
    if (state.clean&&!state.standalone&&!state.explode) {
      Object.assign(view,{azimuth:52+16*opening,elevation:17+6*Math.sin(tau*time),height:7880+570*opening,zoom:1})
      view.target.set(0,1490,-490-388*opening)
    }
    refresh({fast:true})
    return value
  }
  function reset() {
    stop();service.reset();recordedInput=null
    const {lab,clean}=state
    Object.assign(state,initial(),{lab,clean,holdTail:0})
    studio.theme(false)
    studio.floor(0,1)
    document.getElementById('query').value=''
    refresh({fit:true,orient:true})
    if (pictureReady) thumbnails()
    return true
  }
  function applyChange(result,animate=true) {
    clear()
    if (!result.ok) {state.highlight=result.blocked??[];state.message=result.message}
    if (result.ok && result.id) state.selected=result.id
    if (!state.brokenChains.length) state.holdTail=model.kin.tailDriveAngle
    state.removed=Array.from(service.removed)
    refresh()
    if (animate&&result.ok&&result.id&&!state.clean) {
      const part=model.registry.get(result.id),mate=model.coaxialInsertPairs.find(pair=>pair.pin===result.id)
      if (state.standalone && state.standalone!==part.subassemblyId) return true
      const started=performance.now(), duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:650
      const move=now=>{
        const progress=duration?clamp((now-started)/duration):1
        if (progress>=1) {
          serviceFrame=0
          part.object.visible=!result.take && !state.hidden.includes(result.id) && !state.hidden.includes(part.subassemblyId)
          part.object.position.set(0,0,0)
        } else {
          part.object.visible=true
          part.object.position.fromArray(serviceOffset(part,mate,result.take?progress:1-progress))
          serviceFrame=requestAnimationFrame(move)
        }
        cameraOverlay()
      }
      move(started)
    }
    return result.ok
  }
  function change(id,take) {
    if (state.explode) return issue('分解视图中无法操作维修托盘')
    stop()
    return applyChange(service.change(id,take))
  }
  function batch(take,one=false) {
    if (state.explode) return issue('分解视图中无法操作维修托盘')
    stop()
    let result
    for (const id of take?service.order:[...service.order].reverse()) {
      if (service.removed.has(id)===take || take&&state.standalone&&model.registry.get(id).subassemblyId!==state.standalone) continue
      result=service.change(id,take)
      if (one||!result.ok) break
    }
    return applyChange(result??{ok:true},one)
  }
  function queueThumbnails() {
    clearTimeout(thumbnailTimer)
    if (!state.clean&&!state.explode&&!state.playing) thumbnailTimer=setTimeout(thumbnails,110)
  }
  function thumbnails() {
    if (state.clean||state.explode||drawing||serviceFrame) return
    drawing=true
    let dirty=false
    const {leftDoor,rightDoor,slidingDoor,rotorAngle,collective,cyclicPitch,cyclicRoll,pedal}=state.input
    const version=[state.theme,state.style,ui.canvas.clientWidth,ui.canvas.clientHeight,state.section.enabled,state.section.offset_mm]
    const motion=[[rotorAngle,collective],[rotorAngle,collective,cyclicPitch,cyclicRoll],[rotorAngle],[model.kin.n1Angle,model.kin.n2Angle],[rotorAngle,pedal],[],[],[leftDoor,rightDoor,slidingDoor],[leftDoor,rightDoor]]
    const options = [{target:new THREE.Vector3(0,3020,0),height:1170,elevation:27,azimuth:44},{height:1230,target:new THREE.Vector3(0,2580,0)}, {height:922}, {height:1310}, {height:2050,target:new THREE.Vector3(0,1740,-6570),azimuth:48}, {height:2300},{height:4860}]
    systems.forEach((system,index)=>{
      const key=[...version,...motion[index]].join(':')
      if (thumbnailKeys.get(system.id)===key) return
      const url = studio.thumbnail(system,options[index])
      for (const element of document.querySelectorAll(`[data-system="${system.id}"] img`)) element.src=url
      thumbnailKeys.set(system.id,key)
      dirty=true
    })
    drawing=false
    if (dirty) cameraOverlay()
  }
  const actions = {
    strip:()=>setStripShell(!state.stripShell),
    lab:()=>setLabView(true),cad:()=>setLabView(false),theme:()=>setTheme(state.theme==='light_study'?'dark_lab':'light_study'),reset,
    fullscreen:()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen(),
    glass:()=>setRenderStyle(state.style==='glass'?'pbr':'glass'),section:()=>setSection(!state.section.enabled),
    quad:()=>setMode(state.mode==='quad'?'perspective':'quad'),all:()=>setStandaloneExplode(null),
    fit:()=>{frame();cameraOverlay()},home:()=>{frame(true);cameraOverlay()},play:()=>play(!state.playing),
    speed:()=>{const speeds=[.02,.05,.1,.25,.5,1];state.speed=speeds[(speeds.indexOf(state.speed)+1)%speeds.length];ui.update(state)},
    neutral:()=>{if (!state.explode) Object.assign(state.input,{cyclicRoll:0,cyclicPitch:0,pedal:0,collective:0});refresh()},
    motor:()=>{state.motor=!state.motor;ui.update(state)},isolate:()=>setStandaloneExplode(model.registry.get(state.selected)?.subassemblyId),deselect:()=>focus(null),
    remove:()=>change(state.selected,true),install:()=>change(state.selected,false),undo:()=>applyChange(service.undo()),step:()=>batch(true,true),
    'remove-all':()=>batch(true),'install-all':()=>batch(false),local:()=>{
      const id=model.registry.get(state.selected)?.subassemblyId
      if (state.local) return setExplode(0)
      if (!id) return issue('请先选择一个零件')
      state.standalone=null
      return setExplode(1,`SUB:${id}`)
    }
  }
  document.addEventListener('click',event=>{
    const button = event.target.closest('button')
    if (!button) return
    const {system,action,part,eye} = button.dataset
    if (system||eye) event.preventDefault()
    if (system) setStandaloneExplode(state.standalone===system?null:system)
    else if (part) focus(part)
    else if (eye) {
      if (state.hidden.includes(eye)) state.hidden=state.hidden.filter(id=>id!==eye)
      else state.hidden.push(eye)
      refresh()
    } else actions[action]?.()
  })
  document.addEventListener('input',event=>{
    const {id,value,dataset} = event.target
    if (id==='query') ui.tree(state)
    if (id==='style') setRenderStyle(value)
    if (id==='cut-axis') setSection({axis:value})
    if (id==='cut-depth') setSection({offset_mm:Number(value)})
    if (!dataset.control) return
    if (dataset.control==='explode') setExplode(Number(value),state.local?`SUB:${state.local}`:'ALL')
    else setActuatorValue(dataset.control,Number(value)*(dataset.control==='rotorAngle'?rad:1))
  })
  document.addEventListener('keydown',event=>{
    if (event.target.matches('input,select')||event.ctrlKey||event.metaKey) return
    const action = {KeyC:()=>setLabView(!state.lab),Space:actions.play,KeyF:actions.fit,Escape:()=>{focus(null);if(state.standalone)setStandaloneExplode(null)},KeyG:actions.glass,KeyX:actions.section,KeyR:reset}[event.code]
    if (action) {event.preventDefault();action()}
  })
  let drag=null
  ui.canvas.addEventListener('contextmenu',event=>event.preventDefault())
  ui.canvas.addEventListener('pointerdown',event=>{
    drag={startX:event.clientX,startY:event.clientY,lastX:event.clientX,lastY:event.clientY,pan:event.button!==0||event.shiftKey}
    ui.canvas.setPointerCapture(event.pointerId)
  })
  ui.canvas.addEventListener('pointermove',event=>{
    if (!drag) return
    const horizontal=event.clientX-drag.lastX,vertical=event.clientY-drag.lastY
    drag.lastX=event.clientX;drag.lastY=event.clientY
    if (drag.pan) {
      const scale=view.height/ui.canvas.clientHeight/view.zoom
      view.target.add(new THREE.Vector3(-horizontal*scale,vertical*scale,0).applyQuaternion(camera.quaternion))
    } else {view.azimuth-=horizontal*.28;view.elevation=clamp(view.elevation+vertical*.28,-88,88)}
    cameraOverlay()
  })
  ui.canvas.addEventListener('pointerup',event=>{
    if (drag&&!drag.pan&&Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)<4) focus(studio.pick(event.clientX,event.clientY),event.detail===2)
    drag=null
  })
  ui.canvas.addEventListener('pointercancel',()=>drag=null)
  ui.canvas.addEventListener('dblclick',event=>focus(studio.pick(event.clientX,event.clientY),true))
  ui.canvas.addEventListener('wheel',event=>{
    event.preventDefault()
    view.zoom=clamp(view.zoom*Math.exp(-event.deltaY*.00135),.17,150)
    cameraOverlay()
  },{passive:false})
  new ResizeObserver(()=>{if (pictureReady&&!state.clean) {frame();cameraOverlay();queueThumbnails()}}).observe(ui.canvas)
  const api = window.__CAD_APP__ = {ready:false,model,scene,camera,renderer,studio,systems,reserved,play,reset,seek,preview,setMode,setLabView,setTheme,setRenderStyle,setSection,setExplode,setStandaloneExplode,setActuatorValue,setStripShell,
    selectPart:focus,disassemblePart:id=>change(id,true),reassemblePart:id=>change(id,false),undo:actions.undo,disassembleAll:actions['remove-all'],reassembleAll:actions['install-all'],
    getState:()=>structuredClone({...state,kin:model.kin}),getBOM:()=>model.parts.map(serial),
    getBOMSummary:()=>({parts:model.parts.length,partNumbers:new Set(model.parts.map(part=>part.partNumber)).size,groups:systems.map(system=>({...system,count:model.parts.filter(part=>part.subassemblyId===system.id).length}))}),
    runDiagnostics:()=>({ok:model.kin.maxBallErrorMm<.05&&model.parts.every(part=>part.frame.matrixWorld.elements.every(Number.isFinite)),maxBallErrorMm:model.kin.maxBallErrorMm,brokenChains:state.brokenChains,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles})}
  ui.update(state)
  await document.fonts.ready
  studio.resize()
  await renderer.compileAsync(scene,camera)
  reset()
  thumbnails()
  await Promise.all([...document.images].map(image=>image.decode()))
  pictureReady=true
  api.ready=true
}

start().catch(error=>{document.getElementById('app').textContent=String(error);console.error(error);throw error})
