import * as THREE from 'three'
import { createModel } from './model.js'
import { clamp, drivePose, ease, reel, solveKinematics } from './kin.js'
import { createStudio } from './studio.js'
import { materials, modes, systems } from './systems.js'
import { workbench } from './workbench.js'
import manifold from './baked/manifold.json' with {type:'json'}

async function boot() {
  const model=createModel(),studio=await createStudio(document.querySelector('canvas'),model)
  const {scene,renderer,camera}=studio
  const hidden=new Set(),removed=new Set(),history=[]
  const systemIds=new Set(systems.map(system=>system.id))
  const state={input:solveKinematics(),explode:0,standalone:null,local:null,mode:'assembly',selection:null,preset:'hero',progress:0,playing:false,message:'',showcaseMode:'studio',kit:0,bodyworkOpacity:1}
  const bom=model.parts.map(part=>{
    const names=new Set()
    part.object.traverse(node=>{if (node.isMesh) names.add(materials[node.userData.finish]??node.userData.finish)})
    const dimensions=new THREE.Box3().setFromObject(part.object,true).getSize(new THREE.Vector3()).toArray().map(value=>Math.round(value*10)/10)
    const {instanceId,partNumber,name,subassemblyId,blockedBy,drives,path,source,datum}=part
    return {instanceId,partNumber,name,subassemblyId,blockedBy,drives,path,source,datum,kit:part.kit,material:[...names].join(' / '),dimensions,massKg:null}
  })
  let refresh=()=>{},animation=0,lastStamp=0,transition=0
  function apply() {
    model.update(state.input,{...state,removed})
    for (const id of hidden) model.registry.get(id).object.visible=false
    if(!state.bodyworkOpacity) for(const item of model.parts) if(item.subassemblyId==='bodywork_aero') item.object.visible=false
    studio.bodywork(state.bodyworkOpacity);studio.stage(state.kit,state.input.rain,state.mode==='motion'||state.playing||!!transition)
    studio.floor(state.standalone?studio.visibleBounds(true).min.y:state.input.rideHeight-535*state.explode)
    studio.shadow.visible=!state.explode&&!state.kit&&!state.standalone&&!hidden.size&&!removed.size
    studio.invalidate();refresh()
  }
  function setExplode(progress,scope='ALL') {
    if (!Number.isFinite(progress)||progress<0||progress>1) return false
    if (scope!=='ALL'&&(!scope.startsWith('SUB:')||!systemIds.has(scope.slice(4)))) return false
    if (state.kit&&progress) return false
    state.explode=progress;state.local=scope==='ALL'?null:scope.slice(4)
    apply();return progress
  }
  function setStandaloneExplode(system,progress=0) {
    if (system!==null&&!systemIds.has(system)||!Number.isFinite(progress)||progress<0||progress>1) return false
    if (system&&state.kit) setShowcaseMode('studio',0)
    if(system==='bodywork_aero') state.bodyworkOpacity=1
    const previous=state.standalone
    hidden.clear();state.standalone=system;setExplode(progress)
    if (system) studio.fitVisible()
    else if (previous) setCameraPreset('hero')
    return true
  }
  function setKinematics(params) {
    if (!params||Object.keys(params).some(key=>!['steerAngle','rideHeight','wheelSpin','drsOpen','vanityOpen','rain','bodyworkOpacity'].includes(key)||!Number.isFinite(params[key]))) return false
    if (removed.size) {state.message='零件已拆出，请先装回';refresh();return false}
    if(state.kit&&Object.keys(params).some(key=>key!=='bodyworkOpacity')) return false
    if ('bodyworkOpacity' in params&&!setBodyworkOpacity(params.bodyworkOpacity)) return false
    state.input=solveKinematics({...state.input,...params});apply();return state.input
  }
  function setCameraPreset(name) {
    if(name==='hero'&&state.kit) return kitCamera(state.kit)
    const view=studio.setCameraPreset(name,state.explode,state.mode==='motion')
    if (view) {state.preset=name;refresh()}
    return view
  }
  function setMode(mode) {
    if (!Object.hasOwn(modes,mode)) return false
    play(false);state.mode=mode;state.progress=0;state.showcaseMode='studio';state.kit=0
    if (mode!=='motion') state.input=solveKinematics()
    setExplode(mode==='explode'?.78:0)
    if (state.standalone) studio.fitVisible()
    else setCameraPreset('hero')
    return mode
  }
  function selectPart(id) {
    if (id!==null&&!model.registry.has(id)) return false
    state.selection=id;state.message='';studio.select(id);refresh();return true
  }
  function setVisible(id,visible) {
    if (!model.registry.has(id)&&!systemIds.has(id)) return false
    for (const item of bom) if (id===item.instanceId||id===item.subassemblyId) {
      if (visible) hidden.delete(item.instanceId)
      else hidden.add(item.instanceId)
    }
    if (hidden.has(state.selection)) selectPart(null)
    apply();return true
  }
  function isolatePart(id) {
    if (!model.registry.has(id)) return false
    state.standalone=null;hidden.clear()
    for (const item of bom) if (id!==item.instanceId) hidden.add(item.instanceId)
    apply();studio.fitVisible();return true
  }
  function restoreVisibility() {
    state.standalone=null;state.bodyworkOpacity=1;hidden.clear();selectPart(null);apply();setCameraPreset('hero')
  }
  function operation(id,remove) {
    const item=model.registry.get(id)
    if (!item||removed.has(id)===remove||state.explode!==0||state.standalone||state.kit) return false
    const blockers=remove?item.blockedBy.filter(other=>!removed.has(other)):bom.filter(other=>removed.has(other.instanceId)&&other.blockedBy.includes(id)).map(other=>other.instanceId)
    if (blockers.length) {
      selectPart(blockers[0]);state.message=`${remove?'先拆出':'先装回'} ${blockers[0]}`;refresh();return false
    }
    if (remove) removed.add(id);else removed.delete(id)
    state.message=remove?'已拆出':'已装回';history.push([id,remove]);apply();return true
  }
  function setBodyworkOpacity(value) {
    if(!Number.isFinite(value)||value<0||value>1) return false
    state.bodyworkOpacity=value
    if(!value&&model.registry.get(state.selection)?.subassemblyId==='bodywork_aero') selectPart(null)
    apply();return true
  }
  function kitCamera(amount) {
    const cameraRise=ease(amount,0,.75),margin=document.body.classList.contains('clean')?1:1.19
    if(amount>0&&amount<1) return studio.frameAssembly({azimuth:51+39*cameraRise,elevation:20+69.97*cameraRise,fov:25-12*amount,margin:.78})
    const fill=Math.max(5850,9330/camera.aspect)*margin
    const start=Math.max(3610,6450/camera.aspect)
    return studio.setCamera({azimuth:51+39*cameraRise,elevation:20+69.97*cameraRise,height:start+(fill-start)*cameraRise+498*Math.sin(cameraRise*Math.PI),target:[0,310+428*Math.sin(amount*Math.PI),584-833*cameraRise],fov:25-12*amount,zoom:1})
  }
  function setKitProgress(progress) {
    if(!Number.isFinite(progress)||progress<0||progress>1||removed.size) return false
    state.kit=progress;state.input=solveKinematics();state.explode=0;state.local=null
    apply();kitCamera(progress);return true
  }
  function setShowcaseMode(name,duration=1700) {
    if(!['kit','studio','drive'].includes(name)||removed.size||!Number.isFinite(duration)||duration<0) return false
    play(false);state.mode='assembly';state.showcaseMode=name;state.standalone=null;state.preset='hero';state.progress=0
    state.bodyworkOpacity=1;hidden.clear();selectPart(null);studio.setQuad(false);studio.setSection('off')
    const initial=state.kit,target=name==='kit'?1:0
    const finish=()=>{
      transition=0;setKitProgress(target)
      if(name==='drive') {state.input=solveKinematics(drivePose(0));apply();play(true)}
    }
    if (initial===target||!duration) finish()
    else {
      let beginning
      function step(stamp) {
        beginning??=stamp
        const progress=clamp((stamp-beginning)/duration,0,1)
        if(progress===1) finish()
        else {setKitProgress(initial+(target-initial)*progress);transition=requestAnimationFrame(step)}
      }
      transition=requestAnimationFrame(step)
    }
    return name
  }
  function seek(time) {
    if (!Number.isFinite(time)) return false
    state.progress=clamp(time,0,1)
    const angle=state.progress*Math.PI*2
    if(state.showcaseMode==='drive') setKinematics(drivePose(state.progress))
    else if (state.mode==='motion') setKinematics({steerAngle:20*Math.sin(angle),rideHeight:18*Math.sin(angle*2),wheelSpin:angle*3,drsOpen:19*(1-Math.cos(angle))})
    else if(state.mode==='explode') setExplode(ease(.5-.5*Math.cos(angle)))
    else {
      const shot=reel(state.progress)
      state.input=solveKinematics(shot.input);state.kit=shot.kit;state.explode=0
      apply();studio.frameAssembly({...shot,fov:23-10*shot.kit})
    }
    return state.progress
  }
  function tick(stamp) {
    if (!state.playing) return
    if (!lastStamp) lastStamp=stamp-state.progress*9000
    seek(((stamp-lastStamp)/9000)%1);animation=requestAnimationFrame(tick)
  }
  function play(enabled=true) {
    cancelAnimationFrame(transition);transition=0
    cancelAnimationFrame(animation);state.playing=Boolean(enabled)&&!removed.size;lastStamp=0
    if (state.playing) animation=requestAnimationFrame(tick)
    else {studio.stage(state.kit,state.input.rain,state.mode==='motion');studio.invalidate()}
    refresh();return state.playing
  }
  function reset() {
    play(false);hidden.clear();removed.clear();history.length=0;state.standalone=null;state.bodyworkOpacity=1
    selectPart(null);studio.setSection('off');studio.setQuad(false);studio.setRenderStyle('pbr_clean');setMode('assembly');return true
  }
  const api={model,studio,scene,renderer,camera,ready:false,setExplode,setStandaloneExplode,setKinematics,setMode,reset,seek,play,selectPart,setVisible,isolatePart,restoreVisibility,
    setCamera:studio.setCamera,setCameraPreset,setKitProgress,setBodyworkOpacity,setShowcaseMode,
    setTheme(name){const result=studio.setTheme(name);refresh();return result},
    setSection(name,offset){const result=studio.setSection(name,offset);refresh();return result},
    setRenderStyle(name){const result=studio.setRenderStyle(name);refresh();return result},
    setQuad(enabled){studio.setQuad(!!enabled);refresh();return !!enabled},
    setActuatorValue(key,value){return key==='bodyworkOpacity'?setBodyworkOpacity(value):setKinematics({[key]:value})},
    setLabView(enabled,clean=false){document.body.classList.toggle('clean',clean);ui.showCatalog(!enabled);refresh();return true},
    preview(view={},params={}){setKinematics(params);return studio.setCamera(view)},
    disassemblePart:id=>operation(id,true),reassemblePart:id=>operation(id,false),
    undo(){if (!history.length) return false;const [id,removal]=history.pop();const ok=operation(id,!removal);if (ok) history.pop();return ok},
    getState:()=>({...state,...studio.getState(),hidden:[...hidden],removed:[...removed]}),
    getBOM:()=>structuredClone(bom),getBOMSummary:()=>systems.map(item=>({...item,count:bom.filter(part=>part.subassemblyId===item.id).length})),
    runDiagnostics(){
      const matrices=model.parts.every(part=>part.object.matrixWorld.elements.every(Number.isFinite))
      const geometry=Object.values(manifold).every(item=>item.closedManifold&&item.signedVolume>0)
      return {ok:matrices&&geometry&&state.input.maxError<1e-6,matrices,geometry,rotor:manifold.rotor,closureMm:state.input.maxError,partCount:bom.length,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
    }}
  window.__CAD_APP__=window.__CAD_DEBUG__=api
  const ui=workbench(api,bom)
  refresh=ui.refresh
  refresh();await document.fonts.ready
  document.querySelector('#loading').remove();studio.render();api.ready=true
}
boot().catch(error=>{console.error(error);document.querySelector('#loading span').textContent=error.message})
