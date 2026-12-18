import {TextureLoader,SRGBColorSpace,Raycaster,Vector2,Vector3} from 'three'
import {surfaces} from './materials.js'
import {createModel,auditUV} from './model.js'
import {stage} from './stage.js'
import {trajectory,limits,clamp} from './rig.js'
import {diagnose} from './diagnostics.js'
import {assembly} from './assembly.js'
import {sections} from './section.js'
import {display} from './render.js'
import {ui} from './ui.js'

async function main() {
  await document.fonts.load('16px Inter')
  const materials=await surfaces(MAPS)
  const lab=await new TextureLoader().loadAsync(LAB)
  lab.colorSpace=SRGBColorSpace
  const model=createModel(materials),view=stage(model,lab)
  const {rig,byId,parts,removed}=model
  const audit=auditUV(parts)
  const state={mode:'motion',lab:true,clean:false,style:'pbr_clean',flat:false,explode:0,scope:'ALL',guides:true,
    time:.235,playing:true,speed:1,preset:'auto',selected:null,isolate:null,labels:true,dimensions:true,triangles:audit.faces,
    section:{axis:'z',offset_mm:1,excludeFasteners:true},noTree:innerWidth<=900,noInspector:innerWidth<=900}
  const section=sections(model,view),drawing=display(model,view,materials,state,section),assemblyView=assembly(model,view,state)
  const panel=ui(model,view,state,drawing,{dispatch,input,seek})
  let dirty=true,busy=false,clock=state.time*20,lastTime=performance.now(),timer
  function render() {
    view.render();panel.overlay();dirty=false
  }
  function solve(pose=trajectory(state.time)) {
    rig.update(pose,clock,removed);rig.flex()
  }
  function refresh() {
    assemblyView.refresh()
    if(state.mode==='section')state.caps=section.update(state.section)
    else section.clear()
    drawing.style();panel.refresh();render()
  }
  function pause() {state.playing=false;panel.layout()}
  function seek(time) {
    state.time=clamp(time);clock=state.time*20
    pause();solve();refresh()
  }
  function camera(name) {
    const alias={palmar:'core',dorsal:'back',macro:'knuckle_macro'}
    view.presetCamera(alias[name]||name);panel.layout();render()
  }
  function fit() {
    const mode=state.mode
    if(state.flat)camera('front')
    else if(state.lab) camera('hero')
    else if(mode==='exploded')camera(state.scope==='SUB:gyro_core'?'local':state.scope==='TOOL'?'core':'exploded')
    else if(mode==='section')camera('section')
    else if(mode==='disassemble')camera('service')
    else camera('iso')
    if(state.flat){view.controls.target.set(0,0,0);view.ortho.position.set(0,0,1200);view.ortho.zoom=Math.min(1,view.ortho.top/297);view.controls.update();render()}
  }
  function mode(name) {
    const previous=state.mode
    if(!['assembly','motion','exploded','disassemble','section','quad'].includes(name))throw Error('Unsupported mode '+name)
    state.flat=false;state.mode=name;view.quad=name==='quad'
    state.playing=false;state.clean=false
    if(name!=='motion')state.lab=false
    if(name!=='exploded')state.explode=0
    else if(!state.explode)state.explode=.55
    if(name==='motion') {
      state.playing=true;state.preset='auto';state.isolate=null;state.selected=null
      solve()
    }
    if(previous==='motion'&&name!=='motion'&&state.style==='pbr_clean')state.style='pbr_edges'
    if(name==='assembly'&&!state.selected)state.selected='housing'
    if(name==='disassemble'&&!state.selected)state.selected='reticle'
    panel.layout();fit();refresh()
  }
  function laboratory(enabled,clean=false) {
    if(!enabled){state.lab=false;state.style='pbr_edges';mode('assembly');return}
    state.lab=true;state.mode='motion';state.flat=false;view.quad=false;state.clean=clean;state.explode=0
    state.style='pbr_clean';state.selected=null;state.hover=null;state.isolate=null
    panel.layout();fit();refresh()
  }
  function pick(id,reveal=true) {
    if(id&&!byId.has(id))throw Error('Unknown part '+id)
    state.selected=id
    refresh()
    if(id&&reveal)panel.reveal(id)
  }
  function focus(id) {
    const item=byId.get(id)
    if(!item)return panel.notice('请先选择一个零件')
    if(view.quad||state.flat)return
    const center=item.node.localToWorld(item.center.clone())
    const distance=Math.max(68,Math.max(...item.meta.dimensions_mm)*3.6)
    view.controls.target.copy(center)
    view.active.position.copy(center).addScaledVector(new Vector3(.65,.4,.93).normalize(),distance)
    if(view.active.isOrthographicCamera)view.ortho.zoom=440/distance
    view.active.updateProjectionMatrix();view.controls.update();render()
  }
  function actuator(key,value) {
    if(!limits[key])throw Error('Unknown actuator: '+key)
    if(state.mode!=='motion')mode('motion')
    pause()
    const pose={...rig.pose,[key]:clamp(value,...limits[key])}
    if(key==='J4'&&pose.grip>=.94&&pose.stroke===0)pose.twist=clamp(value,0,60)
    solve(pose);panel.values();render()
  }
  function preset(name) {
    if(state.mode!=='motion')mode('motion')
    state.preset=name
    if(name==='auto'){state.time=0;state.playing=true;solve()}
    else {
      state.playing=false
      state.time=name==='inspect'?.6:0
      const request=trajectory(state.time)
      if(name==='open')Object.assign(request,{J2:64,J1:-12,J3:24,splay:12,grip:0})
      if(name==='zero')Object.assign(request,{J1:0,J2:45,J3:0,J4:0,fore:-45,grip:0,splay:0})
      solve(request)
    }
    if(name==='inspect')camera('inspect');else fit()
    refresh()
  }
  const ray=new Raycaster(),pointer=new Vector2()
  let down,hoverTime=0
  const tip=document.querySelector('#tip')
  function hit(event) {
    const bounds=view.canvas.getBoundingClientRect()
    let across=(event.clientX-bounds.left)/bounds.width,up=(event.clientY-bounds.top)/bounds.height
    let projection=view.active
    if(view.quad) {
      const index=(across>=.5?1:0)+(up>=.5?2:0)
      projection=[view.drawings[0],view.camera,view.drawings[1],view.drawings[2]][index]
      across=across*2%1;up=up*2%1
    }
    pointer.set(across*2-1,1-up*2)
    ray.setFromCamera(pointer,projection)
    const visible=parts.filter(item=>item.node.visible).flatMap(item=>item.meshes)
    const result=ray.intersectObjects(visible,false).find(({object,point})=>!object.material.clippingPlanes?.length||section.plane.distanceToPoint(point)>=0)
    return result?.object.userData.id
  }
  view.canvas.addEventListener('pointerdown',event=>{down=[event.clientX,event.clientY]})
  view.canvas.addEventListener('pointerup',event=>{
    if(!down||event.button!==0||Math.hypot(event.clientX-down[0],event.clientY-down[1])>4||state.lab||busy)return
    const id=hit(event)
    if(state.mode==='disassemble'&&id)operate(id,removed.has(id))
    else pick(id||null)
  })
  function hover(id,event) {
    if(state.hover!==id){state.hover=id;drawing.style();dirty=true}
    tip.style.display=id?'block':'none'
    view.canvas.style.cursor=id?'pointer':'grab'
    if(id) {
      tip.style.left=Math.min(view.width-185,event.offsetX+15)+'px';tip.style.top=(event.offsetY+18)+'px'
      const meta=byId.get(id).meta
      tip.textContent=meta.partNumber+'　'+meta.nameZh
    }
  }
  view.canvas.addEventListener('pointermove',event=>{
    if(state.lab||busy||event.buttons||performance.now()-hoverTime<55)return
    hoverTime=performance.now();hover(hit(event),event)
  })
  view.canvas.addEventListener('pointerleave',()=>{if(state.hover)hover(null)})
  view.controls.addEventListener('change',()=>{dirty=true})
  const narrow=matchMedia('(max-width:900px)')
  narrow.addEventListener('change',event=>{
    state.noInspector=state.noTree=event.matches
    panel.layout();dirty=true
  })
  window.addEventListener('resize',()=>{view.resize();dirty=true})
  window.addEventListener('keydown',event=>{
    if(event.target.matches('input,select')||event.metaKey||event.ctrlKey||event.altKey)return
    if(event.code==='KeyC')dispatch('switch')
    if(event.code==='Space'&&state.mode==='motion'){event.preventDefault();dispatch('play')}
    if(event.code==='KeyF')fit()
    if(event.code==='Escape'){if(state.lab){state.clean=false;panel.layout()}else dispatch('restore-view')}
    if(event.code==='KeyH'&&state.lab){state.clean=!state.clean;panel.layout()}
  })
  function advance(dt) {
    state.time=(state.time+dt/20)%1
    clock+=dt;solve();panel.values();dirty=true
  }
  function tick(now) {
    const dt=Math.min(.1,(now-lastTime)/1000)
    lastTime=now
    if(state.playing&&!busy&&!document.hidden)advance(dt*state.speed)
    if(dirty)render()
    requestAnimationFrame(tick)
  }
  function explode(factor,scope='ALL') {
    if(state.mode!=='exploded')mode('exploded')
    const changed=scope!==state.scope
    state.explode=clamp(factor);state.scope=scope
    if(changed)fit()
    refresh()
  }
  async function move(ids,install,instant=false) {
    if(busy||!ids.length)return false
    busy=true
    try {
      pause()
      for(const id of ids) {
        if(!instant)await assemblyView.animate(id,install,ids.length>1?125:380)
        if(!model.move(id,install))throw Error('Locked mate: '+id)
        if(!instant)assemblyView.refresh()
      }
      state.selected=ids.at(-1)
      solve(rig.pose);refresh()
      return true
    } finally {busy=false}
  }
  function operate(id,install=false,{autoPrerequisites=false,instant=false}={}) {
    if(!byId.has(id)) {panel.notice('请先选择零件');return false}
    const targets=install?model.required(id):model.blocked(id)
    if(targets.length&&!autoPrerequisites) {
      state.warning=targets
      clearTimeout(timer);timer=setTimeout(()=>{state.warning=[];drawing.style();dirty=true},1200)
      panel.notice(`锁止中 · 需先${install?'拼装':'拆卸'}：${targets.slice(0,3).map(key=>byId.get(key).meta.nameZh).join('、')}`)
      pick(id);return false
    }
    return move(model.plan(id,install),install,instant)
  }
  const step=({instant=false}={})=>{
    const id=model.order.find(key=>!removed.has(key))
    return id?move([id],false,instant):false
  }
  const undo=({instant=false}={})=>{
    const id=[...removed].reverse().find(key=>!model.required(key).length)
    return id?move([id],true,instant):false
  }
  const strip=({instant=false}={})=>move(model.order.filter(id=>!removed.has(id)),false,instant)
  const assemble=({instant=false}={})=>move([...removed].reverse(),true,instant)
  function input(key,value) {
    if(key==='time'){state.playing=false;state.time=value;clock=value*20;solve();panel.layout()}
    else if(key==='explode'){state.explode=value;assemblyView.refresh()}
    else if(key==='cut'){state.section.offset_mm=value;state.caps=section.update(state.section)}
    else return actuator(key,value)
    panel.values();dirty=true
  }
  function dispatch(action,key) {
    if(busy)return
    const id=state.selected,item=byId.get(id)
    switch(action) {
      case 'switch':return laboratory(!state.lab)
      case 'play':state.playing=!state.playing;panel.layout();return
      case 'reset-motion':seek(0);state.playing=true;panel.layout();return
      case 'speed':state.speed=+key;return
      case 'mode':return mode(key)
      case 'camera':case 'view':return camera(key)
      case 'style':state.style=key;break
      case 'tree':state.noTree=!state.noTree;if(innerWidth<=900)state.noInspector=true;break
      case 'inspector':state.noInspector=!state.noInspector;if(innerWidth<=900)state.noTree=true;break
      case 'pick':return pick(key)
      case 'deselect':return pick(null)
      case 'lens':return view.preset==='knuckle_macro'?fit():camera('knuckle_macro')
      case 'fit':return fit()
      case 'focus':return focus(id)
      case 'full':return document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
      case 'visibility':case 'hide':case 'isolate':case 'ghost': {
        const target=key?byId.get(key):item
        if(!target)return panel.notice('请先选择一个零件')
        if(action==='ghost')target.ghost=!target.ghost
        else if(action==='isolate'){state.isolate=state.isolate?null:id;if(state.isolate)focus(id);else fit()}
        else target.hidden=!target.hidden
        break
      }
      case 'restore-view':state.isolate=null;parts.forEach(part=>{part.hidden=false;part.ghost=false});fit();break
      case 'scope':return explode(state.explode,key)
      case 'stage':return explode([.2,.42,.65,.85,1][+key-1],state.scope)
      case 'fold':return explode(0,state.scope)
      case 'zero-explode':solve({...trajectory(0),J1:0,J2:45,J3:0,J4:0,fore:-45,splay:0});break
      case 'flat':state.flat=key;fit();break
      case 'guides':case 'labels':case 'dimensions':state[action]=key;break
      case 'step':return step()
      case 'undo':return undo()
      case 'strip':return strip({instant:true})
      case 'assemble':return assemble({instant:true})
      case 'tray':return operate(key,true)
      case 'remove':return operate(id)
      case 'install':return operate(id,true)
      case 'auto-remove':return operate(id,removed.has(id),{autoPrerequisites:true})
      case 'motion':return preset(key)
      case 'axis':state.section.axis=key;state.section.offset_mm={x:147,y:98,z:1}[key];break
      case 'excludeFasteners':state.section.excludeFasteners=key;break
      default:return
    }
    refresh()
  }
  function diagnostics() {
    return {...diagnose(rig),dagIsAcyclic:model.order.length===parts.length,triangleCount:audit.faces,drawCalls:view.renderer.info.render.calls,
      uv:audit,section:state.mode==='section'?state.caps:null,visibleInstances:parts.filter(part=>part.node.visible).length}
  }
  solve();refresh()
  window.__CAD_APP__={
    getBOMSummary:model.summary,getBOM:()=>parts.map(item=>structuredClone(item.meta)),runDiagnostics:diagnostics,
    getState:()=>({...state,pose:rig.pose,grips:rig.digits.map(digit=>digit.grip),camera:view.preset,layout:view.quad?'quad':'single',removed:[...removed]}),
    setMode:mode,setRenderStyle:style=>dispatch('style',style),setViewportLayout:layout=>mode(layout==='quad'?'quad':'assembly'),
    setLabView:laboratory,setCameraPreset:camera,selectPart:pick,focusPart:focus,setExplode:explode,
    setFlatLayCatalog(enabled){if(state.mode!=='exploded')mode('exploded');dispatch('flat',enabled)},
    setMotionPreset:preset,setActuatorValue(key,value){const [low,high]=limits[key];actuator(key,low+clamp(value)*(high-low))},
    setManualAxis:actuator,stepSimulation(dt){pause();advance(dt);render()},seek,
    play(playing=true){state.playing=playing&&state.mode==='motion';panel.layout()},
    disassemblePart:(id,options)=>operate(id,false,options),reassemblePart:(id,options)=>operate(id,true,options),
    disassembleStep:step,reassembleStep:undo,assembleAll:assemble,disassembleAll:strip,
    setSection({enabled=true,axis='z',offset_mm=0,excludeFasteners=true}={}) {
      state.section={axis,offset_mm,excludeFasteners};mode(enabled?'section':'assembly')
    }
  }
  requestAnimationFrame(tick)
}
main()
