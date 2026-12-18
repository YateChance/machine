import * as THREE from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {vehicle} from './model.js'
import {studio,paintLibrary} from './studio.js'
import {Inspection} from './inspect.js'
import {makeViews} from './viewports.js'
import {groups,groupIds} from './assembly.js'
import {vec,tau,rad,clamp,smooth,mix} from './geometry.js'
import {diagnose} from './diagnostics.js'
import {interfaceFor} from './interface.js'

async function start(){
  const canvas=document.querySelector('#view')
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true})
  renderer.info.autoReset=false;renderer.setPixelRatio(Math.min(2,devicePixelRatio))
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(26,innerWidth/innerHeight,5,40000)
  const stage=studio(renderer,scene),model=vehicle(await paintLibrary());scene.add(model.root)
  const controls=new OrbitControls(camera,canvas)
  camera.position.set(-6210,3450,-3060);controls.target.set(0,650,0);controls.update()
  controls.minDistance=55;controls.maxDistance=31000;controls.maxPolarAngle=Math.PI*.955
  controls.zoomSpeed=1.16;controls.rotateSpeed=.81;controls.zoomToCursor=true
  const state={lab:true,clean:false,mode:'assembly',layout:'single',playing:true,time:0,preset:'showcase',manual:{},speed:1,selectScope:null,showLines:true}
  const inspect=new Inspection(model,scene,stage,camera,controls)
  const views=makeViews(renderer,scene,camera,controls,inspect,state)
  const render=views.render
  let lastTime=performance.now(),dirty=true,ui,task=0,animation=null,fade=null,blockerTimer
  const refresh=(layout=false)=>{
    if(!ui||!api.uiDrag)ui?.sync();if(layout)views.resize();dirty=true
  }
  const reframe=(animate=false)=>{
    inspect.arrange();inspect.fit(inspect.preset,animate,state.lab?1.24:1.14);refresh()
  }
  const setSelected=(id,focus=false)=>{
    if(id&&!model.byId.has(id))return
    inspect.selection=id;inspect.blockers=[];inspect.updateTray();inspect.mark();refresh()
    if(focus&&id){
      const part=model.byId.get(id),replica=inspect.trayObjects.find(item=>item.part===part)?.replica
      const box=new THREE.Box3().setFromObject(replica||part.node),center=box.getCenter(vec([]))
      const distance=box.getSize(vec([])).length()*2.6/Math.min(1,camera.aspect)
      inspect.to(center.clone().addScaledVector(camera.position.clone().sub(controls.target).normalize(),distance),center,true)
    }
  }
  const poseAt=time=>{
    const cycle=time*tau,sine=Math.sin(cycle),travel=.5-.5*Math.cos(cycle)
    const preset=state.preset
    const pose={angle:cycle*10,steer:0,jump:0,door:0,wing:0}
    if(preset==='showcase'){pose.rightDoor=.73+.085*Math.cos(cycle);pose.wing=travel*.75;pose.angle=cycle*2}
    if(preset==='doors'||preset==='all'){pose.door=travel;pose.wing=travel}
    if(preset==='wing')pose.wing=travel
    if(preset==='steering'||preset==='all')pose.steer=sine*24*rad
    if(preset==='suspension'||preset==='all')pose.jump=sine*28
    if(preset==='engine'||preset==='v12')pose.angle=cycle*2
    if(preset==='still')pose.angle=0
    const manual=state.manual
    if('door'in manual){pose.rightDoor=manual.door;pose.leftDoor=manual.door}
    if('steering'in manual)pose.steer=(manual.steering*2-1)*24*rad
    if('suspension'in manual)pose.jump=(manual.suspension*2-1)*28
    for(const key of ['leftDoor','rightDoor','wing'])if(key in manual)pose[key]=manual[key]
    if('crank'in manual)pose.angle=manual.crank*2*tau
    model.pose(pose)
    if(inspect.factor)inspect.updateLines()
    if(inspect.selection)inspect.mark()
    dirty=true
  }
  const setStandalone=(id,factor=0,animate=false)=>{
    if(id&&!groups[id])throw Error('Unknown subassembly: '+id)
    const changed=inspect.standalone!==id
    inspect.standalone=id;inspect.scope=id?'SUB:'+id:'ALL';inspect.factor=clamp(factor);inspect.flat=false;inspect.isolated=null
    if(changed){
      inspect.selection=null;inspect.blockers=[];state.manual={};state.preset=id?'engine':'still';state.time=0
      inspect.preset=({powertrain_v12:'engine',transaxle_drivetrain:'transmission',wheels_brakes:'brakes',front_suspension:'iso',rear_suspension:'iso',aero_bodywork:'aero'})[id]||(id?'iso':'hero')
      if(id==='wheels_brakes'||id==='transaxle_drivetrain')state.preset='drive'
      if(id?.includes('suspension'))state.preset=id==='front_suspension'?'steering':'suspension'
      if(id==='aero_bodywork')state.preset='doors'
      if(id==='cockpit_interior')state.preset='steering'
      poseAt(0)
    }
    if(id&&state.mode==='assembly')state.mode='exploded'
    reframe(animate&&changed)
    if(changed&&animate&&id){
      const destination=model.root.position.clone()
      fade={start:performance.now(),destination};model.root.position.set(0,0,0)
    }else fade=null
    if(inspect.section.enabled)inspect.materials()
  }
  const setExplode=(factor,scope='ALL')=>{
    if(inspect.standalone)setStandalone(null,0)
    inspect.flat=false;inspect.factor=clamp(factor);inspect.scope=scope
    if(scope.startsWith('SUB:')&&!groups[scope.slice(4)])throw Error('Unknown scope')
    if(inspect.factor>0&&state.mode==='assembly')state.mode='exploded'
    reframe()
  }
  const setSection=(options={})=>{
    const merged={enabled:true,axis:'x',offset_mm:0,excludeFasteners:true,...options}
    if(!['x','y','z'].includes(merged.axis))throw Error('Section axis')
    inspect.section=merged;inspect.materials();inspect.arrange();refresh()
  }
  const stopPath=()=>{task++;if(animation){animation.finish();animation=null}}
  const setMode=mode=>{
    if(!['assembly','motion','exploded','disassemble','section','quad'].includes(mode))throw Error('Unknown mode')
    state.mode=mode;state.layout=mode==='quad'?'quad':'single'
    if(mode!=='section'&&inspect.section.enabled)setSection({enabled:false})
    if(mode==='section')setSection({axis:'x'})
    if(mode==='assembly'){inspect.flat=false;inspect.factor=0;inspect.isolated=null;inspect.scope=inspect.standalone?'SUB:'+inspect.standalone:'ALL'}
    if(mode==='motion'){state.playing=true;if(!inspect.standalone){state.preset='all';state.manual={}}}
    if(mode==='disassemble'||mode==='quad')state.playing=false
    if(mode==='quad'){inspect.preset='iso';inspect.factor=0;inspect.flat=false}
    refresh(true);reframe()
  }
  const setLabView=(enabled,clean=false)=>{
    state.lab=enabled;state.clean=clean;refresh(true);reframe()
  }
  const movePart=(id,install)=>new Promise(resolve=>{
    const part=model.byId.get(id),replica=inspect.clone(part),node=part.node
    const previous=inspect.trayObjects.find(item=>item.part===part)?.replica
    node.matrixWorld.decompose(replica.position,replica.quaternion,replica.scale)
    const origin=replica.position.clone(),baseScale=replica.scale.clone()
    if(!install){model.detach(id);inspect.arrange()}
    const slot=previous||inspect.trayObjects.find(item=>item.part===part)?.replica
    if(!slot){if(install)model.detach(id,true);resolve();return}
    const end=slot.position.clone(),endScale=slot.scale.clone()
    slot.visible=false;scene.add(replica)
    const axis=part.axis.clone().applyQuaternion(part.support.getWorldQuaternion(new THREE.Quaternion()))
    const elbow=origin.clone().addScaledVector(axis,Math.min(part.info.explodeDistMm,408))
    const finish=()=>{scene.remove(replica);if(install)model.detach(id,true);inspect.arrange();resolve()}
    animation={start:performance.now(),finish,update(progress){
      const amount=install?1-progress:progress
      if(amount<.47)replica.position.lerpVectors(origin,elbow,smooth(amount/.47))
      else{
        const fraction=smooth((amount-.47)/.53)
        replica.position.lerpVectors(elbow,end,fraction);replica.position.y+=Math.sin(fraction*Math.PI)*320
      }
      replica.scale.lerpVectors(baseScale,endScale,smooth((amount-.47)/.53))
    }}
  })
  const operate=async(id,install=false,{autoPrerequisites=false,instant=false}={})=>{
    if(!id)return {ok:false,reason:'empty'}
    stopPath();const generation=task
    const sequence=model.plan(id,install);inspect.selection=id;inspect.blockers=[]
    if(!autoPrerequisites&&sequence.length>1){
      inspect.blockers=sequence.slice(0,-1);inspect.mark();refresh()
      clearTimeout(blockerTimer);blockerTimer=setTimeout(()=>{inspect.blockers=[];inspect.mark();dirty=true},1250)
      return {ok:false,blockedBy:sequence.slice(0,-1)}
    }
    for(const key of sequence){
      if(task!==generation)return {ok:false,reason:'interrupted'}
      if(instant)model.detach(key,install)
      else{await movePart(key,install);refresh()}
    }
    poseAt(state.time);reframe(!instant);return {ok:true,processed:sequence}
  }
  const step=(install,options={})=>{
    const list=install?model.tray.toReversed().map(id=>model.byId.get(id)):model.order
    const choice=list.find(part=>part.removed===install&&(!inspect.standalone||part.info.subassemblyId===inspect.standalone)&&model.plan(part.id,install).length===1)
    return operate(choice?.id,install,options)
  }
  const all=async(install,{instant=false}={})=>{
    stopPath();const generation=task
    const sequence=install?model.order.toReversed():model.order
    for(const part of sequence){
      if(generation!==task)return false
      if(part.removed!==install)continue
      if(instant)model.detach(part.id,install)
      else{await movePart(part.id,install);refresh()}
    }
    inspect.selection=null;poseAt(state.time);reframe();return true
  }
  const setMotionPreset=preset=>{
    state.preset=preset;state.manual={};state.time=0;poseAt(0);refresh()
  }
  const setActuatorValue=(id,value)=>{
    const alias={steer:'steering',jump:'suspension',doors:'door',doorL:'leftDoor',doorR:'rightDoor',spoiler:'wing',engine:'crank'}
    state.manual[alias[id]||id]=clamp(value);poseAt(state.time);refresh()
  }
  const play=(enabled=true)=>{state.playing=enabled;lastTime=performance.now();refresh()}
  function reset(){
    stopPath();for(const part of model.parts){part.hidden=false;part.transparent=false;part.removed=false}
    model.tray.length=0;inspect.selection=null;inspect.isolated=null;inspect.blockers=[];inspect.style='pbr_clean';inspect.section.enabled=false
    inspect.preset='hero';state.layout='single';state.mode='assembly';inspect.materials();setStandalone(null,0);setMotionPreset('showcase');play(true);refresh(true);reframe()
  }
  const api={ready:false,renderer,stage,camera,scene,controls,model,root:model.root,assembly:model.root,inspect,views,render,
    getBOM:()=>model.parts.map(part=>structuredClone(part.info)),
    getBOMSummary:()=>({totalInstances:model.parts.length,uniquePartNumbers:model.partNumbers.size,subassemblies:groupIds.map(id=>({id,nameZh:groups[id][0],count:model.parts.filter(part=>part.info.subassemblyId===id).length})),installedCount:model.parts.length-model.tray.length,removedCount:model.tray.length}),
    getState:()=>({...state,standalone:inspect.standalone,standaloneId:inspect.standalone,explode:inspect.factor,explodeFactor:inspect.factor,scope:inspect.scope,flatLay:inspect.flat,style:inspect.style,cameraPreset:inspect.preset,selection:inspect.selection,section:inspect.section,removed:[...model.tray],brokenChains:model.broken,activeBlockers:inspect.blockers,ghost:inspect.ghostTarget,actuators:model.current}),
    setLabView,setMode,setSection,setExplode,setStandaloneExplode:setStandalone,setActuatorValue,setMotionPreset,play,reset,
    setRenderStyle(style){inspect.style=style;inspect.materials();refresh()},
    setViewportLayout(layout){state.layout=layout;views.resize();if(layout==='quad')inspect.preset='iso';reframe()},
    setCameraPreset(preset,animate=false){inspect.fit(preset,animate);if(inspect.section.enabled)inspect.materials();refresh()},
    setFlatLayCatalog(enabled){inspect.flat=enabled;state.playing=false;inspect.preset=enabled?'top':inspect.standalone?'iso':'hero';reframe()},
    disassemblePart:(id,options)=>operate(id,false,options),reassemblePart:(id,options)=>operate(id,true,options),
    disassembleStep:options=>step(false,options),reassembleStep:options=>step(true,options),
    assembleAll:options=>all(true,options),disassembleAll:options=>all(false,options),
    seek(time){state.time=clamp(time);poseAt(state.time);render()},
    selectPart:setSelected,
    runDiagnostics(){render();return {...diagnose(model,true),drawCalls:renderer.info.render.calls}},
    reframe,refresh,stopPath,
    setLines(enabled){state.showLines=enabled;inspect.guides.visible=enabled;refresh()}
  }
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2()
  let pressed=null
  canvas.addEventListener('pointerdown',event=>{pressed=[event.clientX,event.clientY];inspect.transition=null})
  canvas.addEventListener('pointerup',event=>{
    if(!pressed||Math.hypot(event.clientX-pressed[0],event.clientY-pressed[1])>4||event.button!==0)return
    const rect=canvas.getBoundingClientRect()
    let horiz=(event.clientX-rect.left)/rect.width,vert=(event.clientY-rect.top)/rect.height,active=camera
    if(state.layout==='quad'){
      const index=vert<.5?(horiz<.5?0:3):(horiz<.5?1:2)
      active=views.ortho[index]||camera;horiz=horiz*2%1;vert=vert*2%1
    }
    pointer.set(horiz*2-1,1-vert*2);raycaster.setFromCamera(pointer,active)
    const objects=model.parts.filter(part=>part.carrier.visible).flatMap(part=>part.meshes)
    inspect.tray.traverse(node=>{if(node.isMesh)objects.push(node)})
    const hit=raycaster.intersectObjects(objects,false).find(item=>item.object.userData.partId&&(!item.object.material.clippingPlanes||inspect.plane.distanceToPoint(item.point)>=0))
    const id=hit?.object.userData.partId
    if(id&&model.byId.get(id).removed&&state.mode==='disassemble')operate(id,true)
    else setSelected(id||null)
  })
  canvas.addEventListener('dblclick',()=>{if(inspect.selection)setSelected(inspect.selection,true);else reframe(true)})
  controls.addEventListener('change',()=>dirty=true)
  window.addEventListener('resize',()=>{views.resize();reframe()})
  window.addEventListener('keydown',event=>{
    if(event.target.matches('input,select,textarea')||event.ctrlKey||event.metaKey)return
    if(event.key.toLowerCase()==='c')setLabView(!state.lab)
    if(event.code==='Space'){event.preventDefault();play(!state.playing)}
    if(event.key.toLowerCase()==='f')reframe(true)
    if(event.key==='Escape'){
      if(ui.close())return
      if(inspect.selection)setSelected(null)
      else if(inspect.standalone)setStandalone(null,0,true)
      else if(!state.lab||state.clean)setLabView(true)
    }
  })
  ui=interfaceFor(api,state);views.resize();poseAt(0);reframe();render()
  await document.fonts.ready
  window.__CAD_APP__=api;api.ready=true
  const tick=now=>{
    const elapsed=Math.min(.07,(now-lastTime)/1000);lastTime=now
    if(state.playing&&!inspect.flat){state.time=(state.time+elapsed*state.speed/12)%1;poseAt(state.time)}
    if(animation){
      const progress=clamp((now-animation.start)/380);animation.update(progress)
      if(progress>=1){const previous=animation;animation=null;previous.finish()}dirty=true
    }
    if(fade){
      const progress=smooth((now-fade.start)/590);model.root.position.copy(fade.destination).multiplyScalar(progress);model.root.updateMatrixWorld(true);inspect.updateLines();dirty=true
      if(progress>=1)fade=null
    }
    if(inspect.transition||inspect.blockers.length){inspect.tick(now);dirty=true}
    if(dirty){render();ui.tick();dirty=false}
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
start()
