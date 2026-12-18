import {Quaternion, Vector3} from 'three'
import {dims} from './rig.js'

export function diagnose(rig) {
  let maxOffAxisJointAngle_rad=0, maxPinAxisMisalignment_rad=0, maxLinkagePinError_mm=0
  let jointLimitViolations=0,hasNaNMatrix=false,maxSliderError_mm=0
  const axisError=(parent,child,axis)=>{
    const left=axis.clone().transformDirection(parent.matrixWorld)
    const right=axis.clone().transformDirection(child.matrixWorld)
    const error=Math.atan2(left.clone().cross(right).length(),left.dot(right))
    maxPinAxisMisalignment_rad=Math.max(maxPinAxisMisalignment_rad,error)
  }
  rig.root.updateMatrixWorld(true)
  rig.root.traverse(item=>{if(!item.matrixWorld.elements.every(Number.isFinite)) hasNaNMatrix=true})
  for(const {node,axis,origin,rest,range,type,value} of rig.joints) {
    const delta=rest.clone().invert().multiply(node.quaternion).normalize()
    const projected=axis.clone().multiplyScalar(delta.x*axis.x+delta.y*axis.y+delta.z*axis.z)
    const twist=new Quaternion(projected.x,projected.y,projected.z,delta.w)
    const swing=twist.lengthSq()<1e-12?delta:twist.normalize().invert().multiply(delta)
    const swingAngle=2*Math.asin(Math.min(1,Math.hypot(swing.x,swing.y,swing.z)))
    maxOffAxisJointAngle_rad=Math.max(maxOffAxisJointAngle_rad,swingAngle)
    axisError(node.parent,node,axis)
    if(!Number.isFinite(value)||value<range[0]-1e-9||value>range[1]+1e-9) jointLimitViolations++
    if(type==='Prismatic') maxSliderError_mm=Math.max(maxSliderError_mm,node.position.distanceTo(origin.clone().addScaledVector(axis,value)))
  }
  for(const {parent,seat,child,stud,axis} of rig.sockets) {
    axisError(parent,child,axis)
    const error=seat.clone().applyMatrix4(parent.matrixWorld).distanceTo(stud.clone().applyMatrix4(child.matrixWorld))
    maxLinkagePinError_mm=Math.max(maxLinkagePinError_mm,error)
  }
  let physicalPinCount=0
  for(const {part,seat,offset,mesh} of rig.physicalPins||[]) {
    if(!part.node.visible||part.node.scale.x!==1||part.node.position.distanceTo(part.origin)>.00001)continue
    const direction=new Vector3(0,0,1)
    axisError(seat,mesh,direction)
    direction.transformDirection(seat.matrixWorld)
    const delta=mesh.getWorldPosition(new Vector3()).sub(offset.clone().applyMatrix4(seat.matrixWorld))
    maxLinkagePinError_mm=Math.max(maxLinkagePinError_mm,delta.cross(direction).length())
    physicalPinCount++
  }
  const center=rig.lock.getWorldPosition(new Vector3())
  const tool=new Vector3(dims.tool,0,0).applyMatrix4(rig.roll.matrixWorld)
  const radialError=Math.hypot(center.y-dims.height,center.z)
  const axis=new Vector3(1,0,0).transformDirection(rig.lock.matrixWorld)
  const toolAxis=new Vector3(1,0,0).transformDirection(rig.roll.matrixWorld)
  return {hasNaNMatrix,maxLinkagePinError_mm,maxOffAxisJointAngle_rad,maxPinAxisMisalignment_rad,jointLimitViolations,
    maxSliderError_mm,physicalPinCount,jointCount:rig.joints.length,closureCount:rig.sockets.length,brokenChains:rig.brokenChains,
    toolCenterError_mm:center.distanceTo(tool),cartridgeOffset_mm:radialError,cartridgeTilt_rad:Math.atan2(Math.hypot(axis.y,axis.z),axis.x),
    toolAxisError_rad:axis.cross(toolAxis).length(),stroke_mm:center.x-dims.core,forces_N:rig.digits.map(digit=>digit.force)}
}
