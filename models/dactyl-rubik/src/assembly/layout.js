import * as THREE from 'three'
import { smooth, stages } from './state-machine.js'
import { digits, vec } from '../spec/bom-schema.js'

const localDirection = (part,axis) => vec(axis).transformDirection(part.socket.matrixWorld)
const space = new THREE.Quaternion()
export function setShift(part,world) {
  part.socket.getWorldQuaternion(space).invert()
  part.object.position.copy(world).applyQuaternion(space)
}

function split(part,amount,local) {
  const group = part.sub, offset = new THREE.Vector3()
  const expand = smooth(amount,.17,.59), full = smooth(amount,.64,1)
  if (group==='lab_mount') offset.x = -108*expand-102*full
  if (group==='forearm_drum') {
    if (local) offset.y = 159*smooth(amount,0,.41)
    if (part.id==='drum_back') offset.x = -106*expand
    if (part.id==='drum_shell' || part.options.carry==='drum_shell') offset.x = -29*expand-43*full
    if (part.id==='drum_lock' || part.options.carry==='drum_lock') offset.x = -37*expand-23*full
    if (part.id.startsWith('bumper') || part.id==='drum_bumper') offset.x=16*expand+49*full
  }
  if (group==='wrist_gimbal') offset.x = 69*expand+59*full
  if (group==='palm_chassis') offset.x = 99*expand+168*full
  if (group==='rubiks_cube') {
    offset.set(96*expand+206*full,100*expand+75*full,-24*expand)
  }
  if(group.startsWith('finger_')) {
    const digit = digits.indexOf(group.substring(7))
    const spread = [[-22,52,60],[28,26,43],[48,2,12],[33,-36,-15],[13,-63,-51]][digit]
    offset.copy(vec(spread).multiplyScalar(expand+full*1.33))
    if (local) offset.set(71*expand+34*full,94*expand+31*full,20*expand)
    else offset.x += 130*expand+202*full
    const segment = part.options.segment ?? 0
    offset.x += segment*expand*(local ? 22:12)
    offset.y += segment*expand*(local ? 17:7)
  }
  if(local && group==='rubiks_cube') offset.set(0,50*expand,0)
  if(local && group==='wrist_gimbal') offset.set(0,62*expand,0)
  if(local && group==='palm_chassis') offset.set(0,48*expand,0)
  return offset
}

export class Layout {
  guides = new THREE.Group()
  constructor(view) {
    this.view=view
    this.model=view.model
    this.lineMat=new THREE.LineDashedMaterial({color:0x3c657d,transparent:true,opacity:.84,dashSize:3,gapSize:2,depthWrite:false})
    view.scene.add(this.guides)
  }
  apply() {
    const {scope,factor,flat}=this.view
    const {bom}=this.model
    const local = scope!=='ALL'
    bom.root.updateMatrixWorld(true)
    const guides = []
    const relative = part => {
      const {stage,distance_mm,explodeAxisLocal}=part.meta
      const amount=smooth(factor,...(part.options.window || stages[stage-1]))
      return localDirection(part,explodeAxisLocal).multiplyScalar(distance_mm*amount)
    }
    for(const part of bom.parts.values()) {
      part.object.position.set(0,0,0)
      part.object.scale.setScalar(1)
      part.object.quaternion.identity()
      part.object.visible = !part.hidden && part.installed
      if (!factor || !part.installed || flat || (local && scope!=='SUB:'+part.sub)) continue
      const carried = part.options.carry ? bom.parts.get(part.options.carry):null
      const assembly = split(part,factor,local)
      if(carried) assembly.add(relative(carried))
      const displacement = relative(part)
      const start = new THREE.Vector3().setFromMatrixPosition(part.socket.matrixWorld).add(assembly)
      if (!part.hidden && assembly.length()>3 && (part.id.endsWith('_base') || part.id==='drum_carrier' || part.id==='palm_frame' || part.id==='cube_core')) {
        guides.push(...start.clone().sub(assembly).toArray(),...start.toArray())
      }
      if(displacement.length()>3 && !part.hidden) guides.push(...start.toArray(),...start.clone().add(displacement).toArray())
      setShift(part,assembly.add(displacement))
    }
    if (factor && !flat) {
      for (const [start,end] of [[[-210,0,0],[85,0,0]],[[0,0,0],[260,0,0]]]) {
        if(local) break
        guides.push(...start,...end)
      }
    }
    if (this.guides.children.length) this.guides.children[0].geometry.dispose()
    this.guides.clear()
    if (guides.length) {
      const geom=new THREE.BufferGeometry()
      geom.setAttribute('position',new THREE.Float32BufferAttribute(guides,3))
      const trail=new THREE.LineSegments(geom,this.lineMat)
      trail.computeLineDistances()
      this.guides.add(trail)
    }
    this.guides.visible=this.view.lines
    if (flat) this.catalog()
    bom.root.updateMatrixWorld(true)
    this.view.dirty=true
  }
  catalog() {
    const {bom}=this.model
    const columns = Math.ceil(Math.sqrt(bom.parts.size*this.view.camera.aspect*1.2))
    const rows = Math.ceil(bom.parts.size / columns)
    const cell = 26
    let index=0
    bom.root.updateMatrixWorld(true)
    for (const {items} of bom.groups) for (const part of items) {
      const aim = new THREE.Vector3(((index%columns)-(columns-1)/2)*cell,((rows-1)/2-Math.floor(index/columns))*cell,0)
      const bounds = new THREE.Box3().setFromObject(part.object)
      const dims = bounds.getSize(new THREE.Vector3())
      const scale = 20/Math.max(dims.x,dims.y,dims.z,.1)
      const location = part.socket.getWorldPosition(new THREE.Vector3())
      const center = bounds.getCenter(new THREE.Vector3()).sub(location)
      setShift(part,aim.sub(location).addScaledVector(center,-scale))
      part.object.scale.setScalar(scale)
      index++
    }
    this.view.frame([0,12,0],[0,0,1],Math.max(rows+3,(columns+1)/this.view.camera.aspect)*cell,4)
  }
  fit() {
    const {view}=this
    if (view.flat) return
    if(!view.factor) {view.cameraPreset('iso');return}
    const direction = [.67,.46,.98], camera=view.camera
    view.frame([0,0,0],direction,420,12)
    const cameraRotation = camera.quaternion.clone().invert(), bounds = new THREE.Box3()
    const corner = new THREE.Vector3()
    for (const part of this.model.bom.parts.values()) {
      if(!part.object.visible) continue
      const box = new THREE.Box3().setFromObject(part.object)
      for(let index=0;index<8;index++) {
        corner.set(index&1 ? box.min.x:box.max.x,index&2 ? box.min.y:box.max.y,index&4 ? box.min.z:box.max.z)
        bounds.expandByPoint(corner.applyQuaternion(cameraRotation))
      }
    }
    if(bounds.isEmpty()) return
    const size=bounds.getSize(corner), target=bounds.getCenter(new THREE.Vector3())
    target.x+=size.x*.023
    target.applyQuaternion(camera.quaternion)
    const span=Math.max(size.y*1.34,size.x*1.106/camera.aspect)
    view.frame(target.toArray(),direction,span,12)
  }
}
