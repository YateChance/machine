import * as THREE from 'three'
import {Assembly} from './assembly.js'
import {buildBody} from './body.js'
import {buildWheels} from './wheels.js'
import {buildEngine} from './engine.js'
import {buildTransaxle} from './transaxle.js'
import {buildSuspension} from './suspension.js'
import {buildChassis,buildCockpit} from './chassis.js'
import {vec,up,rad,tau,clamp} from './geometry.js'

export function vehicle(palette){
  const model=new Assembly(palette)
  for(const build of [buildBody,buildWheels,buildEngine,buildTransaxle,buildSuspension,buildChassis,buildCockpit])build(model)
  model.pose=({angle=0,steer=0,jump=0,door=0,leftDoor=door,rightDoor=door,wing=0}={})=>{
    model.broken=[]
    model.engine.update(angle);model.drive.update(angle)
    model.updateSuspension(jump,steer)
    if(model.chain(['column','steering-wheel']))model.steeringWheel.turn(-steer*12)
    model.doors.L.update(clamp(leftDoor)*1.21);model.doors.R.update(clamp(rightDoor)*1.21)
    if(model.chain(['wing-actuator-L','wing-actuator-R','wing']))model.wing.turn(clamp(wing)*26*rad)
    for(const {ram,base,tip} of model.wingRams){
      const position=tip.clone().applyQuaternion(model.wing.quaternion).add(model.wing.position)
      const normal=position.clone().sub(base)
      ram.node.position.copy(base).lerp(position,.5);ram.node.scale.y=normal.length();ram.node.quaternion.setFromUnitVectors(vec(up),normal.normalize())
    }
    model.current={angle,steer,jump,leftDoor,rightDoor,wing}
    if(model.explosion)model.alignOffsets()
    model.root.updateMatrixWorld(true)
  }
  model.pose();model.finish()
  for(const part of model.parts){
    const matrix=new THREE.Matrix4().makeScale(...part.node.scale.toArray())
    const bounds=new THREE.Box3()
    for(const mesh of part.meshes)bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrix))
    const real=bounds.applyMatrix4(matrix).getSize(new THREE.Vector3())
    part.info.dimensions_mm=real.toArray().map(value=>Math.round(value*10)/10)
    part.info.mass_g=Math.round(part.info.mass_g*part.node.scale.x*part.node.scale.y*part.node.scale.z*10)/10
  }
  return model
}
