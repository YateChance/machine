import * as THREE from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {studio} from './materials.js'
import {rad} from './rig.js'
import {contactPass} from './occlusion.js'

export function stage(model,background) {
  const canvas=document.querySelector('#cad-canvas'),host=canvas.parentElement
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:true,preserveDrawingBuffer:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
  renderer.toneMapping=THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure=.88
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=THREE.PCFShadowMap
  renderer.localClippingEnabled=true
  const scene=new THREE.Scene(),contact=contactPass(renderer)
  scene.add(model.rig.root)
  scene.background=background
  const mainLight=studio(renderer,scene)
  const camera=new THREE.PerspectiveCamera(24,1,1,5200)
  const ortho=new THREE.OrthographicCamera(-400,400,300,-300,1,5200)
  const controls=new OrbitControls(camera,canvas)
  controls.enableDamping=false;controls.minDistance=60;controls.maxDistance=3500
  controls.minZoom=.15;controls.maxZoom=12;controls.zoomToCursor=true
  const presets={hero:[[5,152,0],[617,186,810],26.8],iso:[[0,99,0],[594,380,935],31],
    knuckle_macro:[[161,100,0],[211,86,339],24],unlock:[[177,99,0],[350,108,320],26],
    inspect:[[211,185,0],[356,169,299],32.5],core:[[247,98,0],[280,108,260],27],
    section:[[144,113,0],[170,114,457],26],service:[[198,114,0],[239,129,589],28],
    exploded:[[25,152,0],[528,336,1164],30],local:[[302,100,0],[375,184,636],26]}
  const orthoDirections={front:[0,0,1],back:[0,0,-1],top:[0,1,.00001],right:[1,0,0],left:[-1,0,0]}
  const view={renderer,scene,mainLight,background,camera,ortho,controls,canvas,host,active:camera,quad:false,preset:'hero',width:0,height:0}
  const drawings=['top','front','right'].map(name=>{
    const projection=ortho.clone()
    const center=name==='top'?[0,0,0]:[0,144,0]
    projection.position.fromArray(orthoDirections[name]).multiplyScalar(1300).add(new THREE.Vector3(...center))
    projection.lookAt(...center)
    return projection
  })
  view.drawings=drawings
  function resize() {
    const width=host.clientWidth,height=host.clientHeight
    if(!width||!height)return
    Object.assign(view,{width,height})
    renderer.setSize(width,height,false)
    const aspect=width/height
    const ratio=aspect/(16/9)
    background.repeat.set(Math.min(1,ratio),Math.min(1,1/ratio))
    background.offset.set(.5-.5*background.repeat.x,.5-.5*background.repeat.y)
    camera.aspect=aspect
    camera.fov=2*Math.atan(Math.tan(view.baseFov*rad/2)*Math.max(1,view.desired/aspect))/rad
    camera.updateProjectionMatrix()
    const span=Math.max(420,895/aspect)
    Object.assign(ortho,{left:-span*aspect/2,right:span*aspect/2,top:span/2,bottom:-span/2})
    ortho.updateProjectionMatrix()
    drawings.forEach((projection,index)=>{
      const visible=Math.max(index===0?602:522,(index===2?668:956)/aspect)
      Object.assign(projection,{left:-visible*aspect/2,right:visible*aspect/2,top:visible/2,bottom:-visible/2})
      projection.updateProjectionMatrix()
    })
  }
  function preset(name) {
    const direction=orthoDirections[name]
    view.preset=name
    controls.object=view.active=direction?ortho:camera
    const [center,offset,fov]=presets[name]||presets.iso
    view.baseFov=fov;view.desired=name==='hero'?(innerWidth<680?1.49:1.72):1.6
    controls.target.fromArray(direction?[0,130,0]:center)
    if(direction) {
      ortho.position.fromArray(direction).multiplyScalar(1400).add(controls.target)
      ortho.zoom=1
    } else camera.position.fromArray(offset).add(controls.target)
    resize();controls.update()
  }
  function render() {
    controls.update()
    renderer.info.autoReset=false
    renderer.info.reset()
    if(view.quad) {
      const wide=Math.floor(view.width/2),high=Math.floor(view.height/2)
      renderer.setScissorTest(true)
      for(const [index,projection] of [drawings[0],camera,drawings[1],drawings[2]].entries()) {
        const left=index%2*wide, bottom=index<2?high:0
        renderer.setViewport(left,bottom,wide,high)
        renderer.setScissor(left,bottom,wide,high)
        renderer.render(scene,projection)
      }
      renderer.setScissorTest(false)
      renderer.setViewport(0,0,view.width,view.height)
    } else if(scene.background===background&&view.active.isPerspectiveCamera)contact(scene,view.active)
    else renderer.render(scene,view.active)
  }
  preset('hero')
  return Object.assign(view,{resize,presetCamera:preset,render})
}
