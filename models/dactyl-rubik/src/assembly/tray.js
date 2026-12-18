import * as THREE from 'three'
import { vec } from '../spec/bom-schema.js'
import { smooth } from './state-machine.js'

export class InspectionTray {
  enabled = false
  previews = []
  ghost = new THREE.Group()
  scene = new THREE.Scene()
  camera = new THREE.OrthographicCamera(-1,1,1,-1,.1,30)
  constructor(view) {
    this.view=view
    this.scene.environment=view.scene.environment
    this.scene.add(new THREE.HemisphereLight(0xffffff,0xb4c2d4,3.15))
    this.camera.position.set(4,3,6)
    this.camera.lookAt(0,0,0)
    this.scene.background=new THREE.Color(0x152638)
    this.material=new THREE.MeshBasicMaterial({color:0x02e4fa,transparent:true,opacity:.39,depthWrite:false,depthTest:false,side:THREE.DoubleSide})
    this.edge=new THREE.LineBasicMaterial({color:0x007f95,transparent:true,opacity:.94,depthTest:false})
    view.scene.add(this.ghost)
  }
  copy(part,guide=false) {
    const object = new THREE.Group()
    const world = part.object.matrixWorld.clone().invert()
    for(const mesh of part.surfaces) {
      const duplicate=new THREE.Mesh(mesh.geometry,guide ? this.material:mesh.userData.original)
      duplicate.applyMatrix4(world.clone().multiply(mesh.matrixWorld))
      if(guide) {
        duplicate.renderOrder=30
        const outline=new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry,29),this.edge)
        outline.renderOrder=31
        duplicate.add(outline)
      }
      object.add(duplicate)
    }
    return object
  }
  refresh(id) {
    this.ghost.traverse(object=>{if(object.isLine) object.geometry.dispose()})
    this.ghost.clear()
    this.previews=[]
    this.target=null
    if(!this.enabled) return
    const {state,bom}=this.view.model
    bom.root.updateMatrixWorld(true)
    const chosen=state.get(id || state.tray.at(-1) || state.next())
    if(state.ready(chosen.id)) {
      this.target=chosen.id
      const ghost=this.copy(chosen,true)
      ghost.applyMatrix4(chosen.socket.matrixWorld)
      this.ghost.add(ghost)
      const axis=vec(chosen.meta.explodeAxisLocal).transformDirection(chosen.socket.matrixWorld)
      const bounds=new THREE.Box3().setFromObject(ghost), aim=bounds.getCenter(new THREE.Vector3())
      const length=Math.min(68,Math.max(29,bounds.getSize(new THREE.Vector3()).length()*.54))
      const arrow=new THREE.ArrowHelper(axis.clone().negate(),aim.clone().addScaledVector(axis,length),length,0x00bad1,8,4)
      arrow.traverse(body=>{
        if(body.material) {body.material.depthTest=false;body.material.transparent=true;body.renderOrder=33}
      })
      this.ghost.add(arrow)
    }
    this.loadSlots()
  }
  loadSlots() {
    this.previews=[]
    const {state}=this.view.model
    for(const slot of document.querySelectorAll('[data-slot]')) {
      const part=state.get(slot.dataset.slot)
      const duplicate=this.copy(part)
      const bounds=new THREE.Box3().setFromObject(duplicate), dims=bounds.getSize(new THREE.Vector3())
      const scale=1.48/Math.max(dims.x,dims.y,dims.z)
      duplicate.position.copy(bounds.getCenter(new THREE.Vector3())).multiplyScalar(-scale)
      duplicate.scale.setScalar(scale)
      this.previews.push({slot,duplicate})
    }
    this.view.dirty=true
  }
  draw() {
    if(!this.enabled || !this.previews.length) return
    const {renderer,width,height}=this.view
    const rect=renderer.domElement.getBoundingClientRect()
    renderer.setScissorTest(true)
    const tray=document.getElementById('tray').getBoundingClientRect()
    renderer.setScissor(tray.left-rect.left+2,rect.bottom-tray.bottom+4,tray.width-4,tray.height-8)
    renderer.setClearColor(0x152638)
    renderer.clear()
    for(const {slot,duplicate} of this.previews) {
      const bounds=slot.getBoundingClientRect()
      if(!bounds.width || bounds.left<rect.left || bounds.right>rect.right) continue
      this.scene.add(duplicate)
      const coords=[bounds.left-rect.left,rect.bottom-bounds.bottom,bounds.width,bounds.height].map(Math.round)
      renderer.setViewport(...coords)
      renderer.setScissor(...coords)
      renderer.clearDepth()
      renderer.render(this.scene,this.camera)
      this.scene.remove(duplicate)
    }
    renderer.setScissorTest(false)
    renderer.setViewport(0,0,width,height)
  }
  async animate(part,install,fast=false) {
    if(!this.enabled) return
    const {camera,scene}=this.view
    const duplicate=this.copy(part)
    duplicate.applyMatrix4(part.socket.matrixWorld)
    scene.add(duplicate)
    part.object.visible=false
    const center=new THREE.Box3().setFromObject(duplicate).getCenter(new THREE.Vector3())
    const axis=vec(part.meta.explodeAxisLocal).transformDirection(part.socket.matrixWorld)
    const start=duplicate.position.clone(), end=start.clone().addScaledVector(axis,Math.max(19,part.meta.distance_mm))
    const slot=new THREE.Vector3(-.55,-.81,center.clone().project(camera).z).unproject(camera)
    const destination=slot.sub(center.clone().sub(start).multiplyScalar(.38))
    const duration=fast ? 155:380
    await new Promise(resolve=>{
      const begin=performance.now()
      const frame=now=>{
        const progress=Math.min(1,(now-begin)/duration), step=install ? 1-progress:progress
        const flight=smooth(step,.46,1)
        duplicate.position.lerpVectors(start,end,smooth(step,0,.46)).lerp(destination,flight)
        duplicate.position.y+=Math.sin(flight*Math.PI)*25
        duplicate.scale.setScalar(1-flight*.62)
        this.view.dirty=true
        if(progress<1) requestAnimationFrame(frame)
        else resolve()
      }
      requestAnimationFrame(frame)
    })
    scene.remove(duplicate)
  }
}
