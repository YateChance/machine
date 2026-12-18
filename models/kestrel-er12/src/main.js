import * as THREE from 'three'
import { unzlibSync } from 'fflate'
import { assemble, systems } from './assembly.js'
import { finishes, lighting } from './materials.js'
import { clamp, limits, ramp, restInput, solveKinematics, timeline } from './kin.js'
import { instancePass } from './instances.js'
import { compositor } from './composite.js'
import { mount } from './ui.js'

function unpack() {
  const {metadata,archive} = JSON.parse(document.querySelector('#asset').textContent)
  const decoded=unzlibSync(Uint8Array.from(atob(archive),char=>char.charCodeAt(0)))
  let offset=0
  const geometries=metadata.counts.map(count=>{
    const geometry=new THREE.BufferGeometry()
    for(const [attribute,dimension,Type] of [['position',3,Float32Array],['uv',2,Float32Array],['normal',3,Int16Array],
      ['aCurvature',1,Int8Array],['aCavityAO',1,Uint8Array]]) {
      const buffer=new Type(decoded.buffer,decoded.byteOffset+offset,count*dimension)
      geometry.setAttribute(attribute,new THREE.BufferAttribute(buffer,dimension,Type!==Float32Array))
      offset+=buffer.byteLength
    }
    geometry.computeBoundingBox(); geometry.computeBoundingSphere()
    return geometry
  })
  if(offset!==decoded.byteLength) throw Error('Invalid geometry payload')
  return {...metadata,geometries}
}

const data=unpack(), {materials,styles}=await finishes(data.textures)
const model=assemble(data,materials)
const renderer=new THREE.WebGLRenderer({alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:true})
renderer.info.autoReset=false
renderer.setClearColor(0,0)
renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
renderer.setSize(innerWidth,innerHeight)
renderer.toneMapping=THREE.ACESFilmicToneMapping
renderer.toneMappingExposure=1.02
renderer.shadowMap.enabled=true
renderer.shadowMap.type=THREE.PCFShadowMap
renderer.shadowMap.autoUpdate=false
renderer.shadowMap.needsUpdate=true
document.querySelector('main').prepend(renderer.domElement)
const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(14,innerWidth/innerHeight,1,1e4)
scene.add(model.root)
const key=lighting(scene,renderer,materials), composite=compositor(renderer), batch=instancePass(scene,model)
const view={target:new THREE.Vector3(),azimuth:23,elevation:12,height:500,zoom:1}
const state={style:'pbr_clean',theme:'dark_lab',explode:0,standalone:null,local:null,preset:'hero',clean:false,
  input:{...restInput},playing:false}
let kin=solveKinematics(), refresh=()=>{}, lastFrame=0, playStart=0
const ground={visible:true}
const presets={
  hero: {target:[456,171,0],azimuth:24,elevation:12,fov:13,width:895,minHeight:463},
  side: {target:[430,172,0],azimuth:0,elevation:1.35,fov:9,width:952,minHeight:404},
  reverse: {target:[398,173,0],azimuth:201,elevation:14,fov:15,width:934,minHeight:475},
  scope_rail: {target:[357,301,14],azimuth:23,elevation:29,distance:127,fov:49},
  lens: {target:[505.5,308,0],azimuth:65,elevation:9,distance:110,fov:39},
  stock: {target:[103,218,15],azimuth:-20,elevation:14,distance:128,fov:52},
  grip: {target:[220,130,16],azimuth:26,elevation:8,distance:122,fov:53},
  coils: {target:[509.55,226,12.1],azimuth:12,elevation:7,distance:100,fov:40},
  picatinny: {target:[462,262,4],azimuth:55,elevation:19,distance:100,fov:37},
  receiver: {target:[307,202,19.1],azimuth:18,elevation:10,distance:122,fov:54},
  muzzle: {target:[769,199,13],azimuth:25,elevation:12,distance:129,fov:64},
  bipod: {target:[660,161,25.5],azimuth:24,elevation:6,distance:100,fov:44},
  exploded: {target:[626,381,0],azimuth:24,elevation:17,fov:15,width:1615,minHeight:974}
}
const radians=THREE.MathUtils.degToRad
function positionEye() {
  const yaw=radians(view.azimuth), pitch=radians(view.elevation)
  const distance=view.height/(2*view.zoom*Math.tan(radians(camera.fov/2)))
  camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(distance).add(view.target)
  camera.near=Math.max(.3,distance*.018)
  camera.far=distance+2900
  camera.updateProjectionMatrix()
  camera.lookAt(view.target)
  camera.updateMatrixWorld(true)
}
function draw() {
  positionEye()
  const contact=ground.visible && !state.standalone ? 1-ramp(state.explode,0,.19) : 0
  if(state.style==='zebra' || state.style==='matcap') composite(scene,camera,{...state,contact})
  else batch(()=>composite(scene,camera,{...state,contact}))
  lastFrame=performance.now()
}
function cameraView(options={}) {
  if(Array.isArray(options)) options={position:options}
  const {target,center,azimuth,elevation,fov,distance,distanceMm,height,span,position,width,minHeight=0}=options
  if(target||center) view.target.fromArray(target??center)
  if(fov) camera.fov=fov
  if(azimuth!=null) view.azimuth=azimuth
  if(elevation!=null) view.elevation=elevation
  let range=distance??distanceMm
  if(position) {
    const relative=new THREE.Vector3().fromArray(position).sub(view.target)
    range=relative.length()
    view.azimuth=THREE.MathUtils.radToDeg(Math.atan2(relative.x,relative.z))
    view.elevation=THREE.MathUtils.radToDeg(Math.asin(relative.y/range))
  }
  view.height=range ? 2*range*Math.tan(radians(camera.fov/2)) : width ? Math.max(minHeight,width/camera.aspect) : (height??span??view.height)
  view.width=view.height*camera.aspect
  view.zoom=1
}
function frame() {
  const box=new THREE.Box3()
  for(const part of model.parts) if(part.object.visible) box.expandByObject(part.object)
  if(box.isEmpty()) return false
  const size=box.getSize(new THREE.Vector3())
  const target=box.getCenter(new THREE.Vector3()).toArray()
  const angle=Math.abs(Math.cos(radians(view.azimuth)))
  cameraView({target,width:1.19*(size.x*angle+size.z*Math.sqrt(1-angle*angle)),
    minHeight:1.22*(size.y+Math.abs(Math.sin(radians(view.elevation)))*(size.z+size.x*Math.sqrt(1-angle*angle))),fov:19})
  return true
}
function update() {
  kin=model.pose(state)
  for (const light of scene.children.filter(child=>child.name==='coil-spill')) {
    light.visible=state.style==='pbr_clean' && (!state.standalone || state.standalone==='accelerator_core') && !state.explode
  }
  key.castShadow=!state.explode && state.style!=='zebra' && state.style!=='matcap'
  renderer.shadowMap.needsUpdate=true
  refresh()
}
function setCamera(options,target,fov) {
  state.preset=null
  cameraView(Array.isArray(options)?{position:options,target,fov}:options)
  draw()
  return true
}
function setCameraPreset(name) {
  if(typeof name!=='string') return false
  name=({front:'side',back:'reverse',macro_10cm_muzzle_bipod:'muzzle',scope:'scope_rail'})[name]??name.replace(/^macro_10cm_/,'')
  if(!Object.hasOwn(presets,name)) return false
  state.preset=name
  state.standalone=state.local=null
  state.explode=name==='exploded'?1:0
  ground.visible=true
  update(); cameraView(presets[name]); draw()
  return true
}
function setRenderStyle(name) {
  if(name!=='pbr_clean' && !Object.hasOwn(styles,name)) return false
  state.style=name
  for(const part of model.parts) part.mesh.material=styles[name]??materials[part.material]
  update(); draw()
  return true
}
function setTheme(theme) {
  if(!['dark_lab','light_study'].includes(theme)) return false
  state.theme=theme
  document.body.classList.toggle('light',theme==='light_study')
  scene.environmentIntensity=theme==='light_study'?1.28:1.02
  refresh(); draw(); return true
}
function setKinematics(input) {
  if(!input || Object.keys(input).some(key=>!(key in limits))) return false
  const next={...state.input,...input}
  try { solveKinematics(next) } catch { return false }
  if(state.explode) return false
  state.input=next
  update(); draw()
  return true
}
function setExplode(value,scope='ALL') {
  if(!Number.isFinite(value) || value<0 || value>1 || typeof scope!=='string') return false
  const local=scope==='ALL'?null:scope.startsWith('SUB:')?scope.slice(4):false
  if(local!==null && !systems.some(system=>system.id===local)) return false
  state.explode=value; state.local=local; state.standalone=null
  update()
  if(!local && ['hero','exploded','side','reverse'].includes(state.preset)) {
    const from=presets.hero, to=presets.exploded
    const rise=ramp(value,0,.24), slide=ramp(value,.19,.59)
    cameraView({target:[from.target[0]+(to.target[0]-from.target[0])*slide,from.target[1]+(to.target[1]-from.target[1])*rise,0],
      width:from.width+(to.width-from.width)*slide,minHeight:from.minHeight+(to.minHeight-from.minHeight)*rise,elevation:12+5*slide,azimuth:24,fov:13+2*slide})
    state.preset=value?'exploded':'hero'
  }
  draw(); return true
}
function setStandaloneExplode(id,value=0) {
  if(id!==null && !systems.some(system=>system.id===id)) return false
  if(!Number.isFinite(value)||value<0||value>1) return false
  state.standalone=id; state.local=null; state.explode=value; state.preset=id?null:'hero'
  update()
  if(id) { view.azimuth=26; view.elevation=17; frame() }
  else cameraView(presets.hero)
  draw(); return true
}
function reset() {
  state.playing=false
  state.input={...restInput}
  return setCameraPreset('hero')
}
function seek(value) {
  if(!Number.isFinite(value) || value<0 || value>1) return false
  const {input,explode,azimuth,elevation}=timeline(value)
  Object.assign(state,{input,explode,standalone:null,local:null,preset:null})
  ground.visible=true
  update()
  const heading=radians(azimuth),yaw=Math.sin(heading),side=Math.abs(Math.cos(heading))
  const rise=ramp(explode,0,.22),open=ramp(explode,.17,.58)
  const rear=Math.max(0,-yaw)
  cameraView({target:[430+59*yaw*side+179*open,171-33*rear+112*rise+47*open,0],azimuth,elevation,fov:13,
    width:725+257*side**2+672*open,minHeight:502+86*yaw**2+289*rise+204*open})
  draw()
  return true
}
function play(enabled=true) {
  if(!enabled) {state.playing=false;refresh();return true}
  if(state.explode) reset()
  if(state.playing) return true
  playStart=performance.now(); state.playing=true
  function advance(now) {
    if(!state.playing) return
    const ratio=clamp((now-playStart)/6000)
    seek(ratio)
    if(ratio<1) requestAnimationFrame(advance)
    else {state.playing=false; refresh()}
  }
  requestAnimationFrame(advance)
  return true
}
function setLabView(enabled=true,clean=false) {
  state.clean=Boolean(clean)
  document.body.classList.toggle('clean',state.clean)
  return true
}
function getState(){
  return {...state,input:{...state.input},kinematics:kin,azimuth:view.azimuth,elevation:view.elevation,
    target:view.target.toArray(),position:camera.position.toArray(),distanceMm:camera.position.distanceTo(view.target),fov:camera.fov}
}
function diagnostics(){
  const {calls,triangles}=renderer.info.render
  const visible=model.parts.filter(part=>part.object.visible)
  return {...data.diagnostics,ok:data.diagnostics.ok && visible.length>0,drawCalls:calls,triangles,meshes:model.parts.length,
    visible:visible.length,partCount:model.parts.length,sourceHash:data.sourceHash,lastFrame}
}
const studio={view,draw,ground,frame,renderer,scene,camera}
const api={ready:false,model,scene,camera,renderer,studio,systems,setExplode,setKinematics,setCamera,setCameraPreset,setTheme,
  setRenderStyle,setStandaloneExplode,play,seek,reset,setLabView,getState,runDiagnostics:diagnostics,
  preview:(viewOptions,input)=>{if(input&&!setKinematics(input)) return false;return setCamera(viewOptions)},
  setActuatorValue:(name,value)=>setKinematics({[name]:value}),getBOM:()=>data.records,
  getBOMSummary:()=>systems.map(system=>({...system,count:data.records.filter(part=>part.subassemblyId===system.id).length}))}
window.__CAD_APP__=window.__CAD_DEBUG__=api
refresh=mount(api,state)
window.addEventListener('resize',()=>{
  renderer.setSize(innerWidth,innerHeight)
  camera.aspect=innerWidth/innerHeight
  if(state.preset) cameraView(presets[state.preset])
  else if(state.standalone) frame()
  draw()
})
async function start() {
  cameraView(presets.hero); positionEye(); update()
  await Promise.all([batch(()=>renderer.compileAsync(scene,camera)),document.fonts.ready])
  draw(); api.ready=true
  document.body.classList.add('ready')
}
await start()
