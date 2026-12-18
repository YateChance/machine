import * as THREE from 'three'
import {vec,node} from './geometry.js'
import {smooth} from './assembly.js'

const frameQuaternion=new THREE.Quaternion()
const worldPoint=(record,point)=>point.clone().applyMatrix4(record.base.matrixWorld)
function alignWorld(record,point,scale=1){
  const {item,base,localCenter}=record
  item.scale.setScalar(scale);item.quaternion.copy(base.getWorldQuaternion(frameQuaternion)).invert()
  item.position.copy(base.worldToLocal(point.clone().addScaledVector(localCenter,-scale)))
}
export class Layout{
  constructor(model,studio){
    this.model=model;this.studio=studio;this.mount=node(studio.scene);this.animations=new Map()
    this.dashes=new THREE.LineDashedMaterial({color:0x267f89,dashSize:2.5,gapSize:1.7,transparent:true,opacity:.66,depthWrite:false})
    this.ghostMaterial=new THREE.MeshBasicMaterial({color:0x05ebde,transparent:true,opacity:.48,depthWrite:false,side:THREE.DoubleSide})
  }
  clear(){
    for(const child of this.mount.children)if(child.isLine)child.geometry.dispose()
    this.mount.clear()
  }
  line(points){
    const guide=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),this.dashes)
    guide.computeLineDistances();this.mount.add(guide)
  }
  arrange(state){
    const {model}=this
    this.clear();model.root.updateMatrixWorld(true)
    model.setExplosion(state.explode,state.scope)
    let cell=0
    for(const record of model.parts.values()){
      const {item,base,meta,localCenter}=record
      if(this.animations.has(record.id))continue
      item.quaternion.identity();item.scale.setScalar(1);item.position.copy(record.offset)
      if(state.flat){
        const scale=Math.min(2,18/Math.max(...meta.dimensions_mm))
        const col=cell%32,row=Math.floor(cell/32)
        alignWorld(record,vec((col-15.5)*24,(8.5-row)*24,0),scale);cell++
        continue
      }
      if(record.state==='tray'){
        const position=this.trayPoint(record)
        alignWorld(record,position,Math.min(3,31/Math.max(...meta.dimensions_mm)))
        continue
      }
      const origin=worldPoint(record,localCenter),knots=[origin.clone()]
      if(meta.subassemblyId==='rubiks_speedcube'){
        const fraction=smooth((state.explode-.2)/.22)
        const bias=state.scope?vec():vec(22,89,-27).multiplyScalar(smooth(state.explode/.42))
        if(!state.scope||state.scope==='rubiks_speedcube'){
          knots[0]=origin.clone().add(bias)
          const basis=base.parent.getWorldQuaternion(new THREE.Quaternion())
          for(const component of record.cubeDirection?['x','y','z']:[]){
            const delta=vec();delta[component]=record.cubeDirection[component]*fraction*21
            if(!delta.lengthSq())continue
            bias.add(delta.applyQuaternion(basis));knots.push(origin.clone().add(bias))
          }
          item.position.copy(base.worldToLocal(origin.clone().add(bias))).sub(localCenter)
          if(record.face||!record.cubeDirection||record.id.startsWith('cap_'))item.position.z+=record.offset.z
        }
      }else if(meta.subassemblyId.startsWith('finger_')&&state.explode&&(!state.scope||state.scope===meta.subassemblyId)){
        const row=model.fingers.findIndex(finger=>'finger_'+finger.key===meta.subassemblyId)
        const separation=smooth((state.explode-.19)/.23),dist=smooth((state.explode-.42)/.47)
        const lift=vec(21*separation,[3,2,-20,-44,-67][row]*separation,(2-row)*13*dist)
        const segment=record.id.includes('_dip')?3:record.id.includes('_pip')?2:record.id.includes('_mcp')?1:0
        lift.x+=segment*dist*15
        const target=origin.clone().add(lift)
        item.position.copy(base.worldToLocal(target.clone())).sub(localCenter).add(record.offset)
        knots[0]=target
      }
      if(state.explode&&state.guides&&record.amount>.001&&meta.category!=='inlay'){
        knots.push(worldPoint(record,localCenter.clone().add(item.position)))
        if(knots.at(-1).distanceTo(knots[0])>.5)this.line(knots)
      }
    }
    model.root.updateMatrixWorld(true)
    if(!state.flat&&state.mode==='disassembly'&&model.tray.length){
      const target=model.parts.get(model.tray.includes(state.selected)&&!model.blockers(state.selected,true).length?state.selected:model.tray.at(-1))
      const ghost=new THREE.Group();ghost.matrixAutoUpdate=false;ghost.matrix.copy(target.base.matrixWorld)
      for(const solid of target.meshes){
        const clone=new THREE.Mesh(solid.geometry,this.ghostMaterial);clone.matrixAutoUpdate=false
        clone.matrix.copy(target.item.matrixWorld).invert().multiply(solid.matrixWorld);ghost.add(clone)
      }
      this.mount.add(ghost)
      const hole=worldPoint(target,target.localCenter),socket=worldPoint(target,target.localCenter.clone().addScaledVector(vec(...target.meta.explodeAxisLocal),24))
      this.line([hole,socket,this.trayPoint(target)])
    }
  }
  trayPoint(record){
    const index=this.model.tray.indexOf(record.id),col=index%9,row=Math.floor(index/9)
    return vec((col-4)*39,-96-row*28,42)
  }
  animate(ids,install,now){
    for(const [index,id] of ids.entries()){
      const record=this.model.parts.get(id),item=record.item
      this.animations.set(id,{record,install,start:now+index*85,from:item.position.clone(),rotation:item.quaternion.clone(),scale:item.scale.x})
    }
  }
  tick(now,state){
    if(!this.animations.size)return false
    for(const [id,animation] of this.animations){
      const {record,install,start,from,rotation,scale}=animation,{item,meta,localCenter,base}=record
      const time=Math.min(1,Math.max(0,(now-start)/670)),outside=vec(...meta.explodeAxisLocal).multiplyScalar(Math.max(meta.distance_mm,22))
      if(install){
        const weight=smooth(time/.72)
        item.position.copy(from).lerp(outside,weight).multiplyScalar(1-smooth((time-.72)/.28))
        item.quaternion.copy(rotation).slerp(new THREE.Quaternion(),weight);item.scale.setScalar(scale+(1-scale)*weight)
      }else{
        const weight=smooth((time-.32)/.68),endScale=Math.min(3,31/Math.max(...meta.dimensions_mm))
        const target=base.worldToLocal(this.trayPoint(record).addScaledVector(localCenter,-endScale))
        item.position.copy(outside).multiplyScalar(smooth(time/.32)).lerp(target,weight)
        item.scale.setScalar(1+(endScale-1)*weight);item.quaternion.identity().slerp(base.getWorldQuaternion(frameQuaternion).invert(),weight)
      }
      if(time===1)this.animations.delete(id)
    }
    if(!this.animations.size)this.arrange(state)
    return true
  }
}
