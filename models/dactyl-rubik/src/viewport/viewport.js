import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { studio } from '../cad/materials.js'
import { labBackground, draftingSheet } from './background.js'
import { vec } from '../spec/bom-schema.js'
import { Section } from './section.js'
import { Finish } from './finish.js'
import { Layout } from '../assembly/layout.js'

export class Viewport {
  clean = false
  quad = false
  flat = false
  factor = 0
  scope = 'ALL'
  style = 'pbr_clean'
  lines = true
  preset = 'iso'
  dirty = true
  scene = new THREE.Scene()
  ortho = {top:new THREE.OrthographicCamera(),front:new THREE.OrthographicCamera(),right:new THREE.OrthographicCamera()}
  orthoZoom = 1
  camera = new THREE.PerspectiveCamera(19,1,2,26000)
  constructor(canvas,model) {
    this.model = model
    const renderer = this.renderer = new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:true,stencil:true})
    const anisotropy = renderer.capabilities.getMaxAnisotropy()
    for(const material of Object.values(model.mat).flat()) {
      for(const texture of [material.map,material.normalMap,material.aoMap]) {
        if(texture) texture.anisotropy=anisotropy
      }
    }
    renderer.setPixelRatio(Math.min(2,devicePixelRatio))
    this.background = labBackground(renderer)
    this.sheet = draftingSheet()
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.04
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=THREE.PCFShadowMap
    renderer.localClippingEnabled=true
    renderer.autoClear=false
    renderer.info.autoReset=false
    this.scene.add(model.bom.root)
    studio(renderer,this.scene)
    this.controls=new OrbitControls(this.camera,canvas)
    this.controls.minDistance=55
    this.controls.maxDistance=19000
    this.controls.rotateSpeed=.68
    this.controls.zoomSpeed=1.2
    this.controls.addEventListener('change',()=>{ this.dirty=true })
    this.layout=new Layout(this)
    this.section=new Section(this)
    this.finish=new Finish(this)
    canvas.addEventListener('wheel',event=>{
      if(!this.quad || (event.offsetX>this.width/2 && event.offsetY<this.height/2)) return
      event.stopImmediatePropagation(); event.preventDefault()
      this.orthoZoom=THREE.MathUtils.clamp(this.orthoZoom*Math.exp(-event.deltaY*.001),.4,6)
      this.dirty=true
    },{capture:true,passive:false})
    this.resize()
  }
  resize() {
    const canvas=this.renderer.domElement
    this.width=Math.max(1,canvas.clientWidth)
    this.height=Math.max(1,canvas.clientHeight)
    this.renderer.setSize(this.width,this.height,false)
    this.camera.aspect=this.width/this.height
    this.camera.updateProjectionMatrix()
    this.dirty=true
  }
  cameraPreset(name) {
    this.preset=name
    const shots = {
      lab:[[42,5,0],[.49,.13,.90],236,16],
      pbr_macro:[[55,1,18],[.90,.268,.83],121,17],
      iso:[[0,-17,0],[.55,.34,.91],303,19],
      front:[[0,-15,0],[0,0,1],274,10],back:[[0,-15,0],[0,0,-1],274,10],
      right:[[0,-20,0],[1,0,0],258,10],left:[[0,-20,0],[-1,0,0],258,10],
      top:[[0,0,0],[0,1,.0001],255,10],dorsal:[[85,-14,0],[.45,-.9,.6],191,22],
      palmar:[[85,0,0],[.31,.95,.3],183,22],knuckle_macro:[[121,1,0],[.48,.35,.97],141,25]
    }
    const [target,direction,span,fov] = shots[name] || shots.iso
    const minWidth = {lab:390,knuckle_macro:195,pbr_macro:192}[name] || 430
    this.frame(target,direction,Math.max(span,minWidth/this.camera.aspect),fov)
  }
  frame(target,direction,span,fov=19) {
    this.camera.fov=fov
    this.camera.zoom=1
    this.controls.target.set(...target)
    this.camera.position.copy(vec(direction).setLength(span*.5/Math.tan(fov*Math.PI/360))).add(this.controls.target)
    this.camera.updateProjectionMatrix()
    this.controls.update()
    this.dirty=true
  }
  view(camera,left,bottom,width,height) {
    const {renderer,scene,sheet}=this
    renderer.setViewport(left,bottom,width,height)
    renderer.setScissor(left,bottom,width,height)
    renderer.clear()
    scene.background=this.clean?this.background:null
    if(!this.clean) {
      sheet.uniforms.size.value.set(width,height)
      sheet.uniforms.grid.value=camera.isOrthographicCamera?height*10/(camera.top*2):24
      sheet.uniforms.strong.value=this.quad?1:0
      sheet.uniforms.dark.value=Number(this.flat)
      renderer.render(sheet.scene,sheet.camera)
    }
    renderer.render(scene,camera)
  }
  draw() {
    this.renderer.info.reset()
    const halfW=this.width/2, halfH=this.height/2
    this.renderer.setScissorTest(this.quad)
    if (this.quad) {
      const drawOrthographic=(camera,dir,left,bottom,span)=>{
        const top = span/this.orthoZoom/2, right=top*halfW/halfH
        Object.assign(camera,{left:-right,right,top,bottom:-top,near:1,far:2700})
        camera.position.copy(vec(dir).multiplyScalar(950)).add(vec([0,-23,0]))
        camera.lookAt(0,-23,0)
        camera.updateProjectionMatrix()
        this.view(camera,left,bottom,halfW,halfH)
      }
      const span=Math.max(273,457*halfH/halfW)
      drawOrthographic(this.ortho.top,[0,1,.00001],0,halfH,span)
      drawOrthographic(this.ortho.front,[0,0,1],0,0,span)
      drawOrthographic(this.ortho.right,[1,0,0],halfW,0,Math.max(323,208*halfH/halfW))
      this.view(this.camera,halfW,halfH,halfW,halfH)
    } else this.view(this.camera,0,0,this.width,this.height)
    this.renderer.setScissorTest(false)
    this.renderer.setViewport(0,0,this.width,this.height)
    this.tray?.draw()
    this.dirty=false
  }
  project(world,camera=this.camera) {
    const projected=world.clone().project(camera)
    return [(projected.x*.5+.5)*this.width,(.5-projected.y*.5)*this.height,projected.z]
  }
}
