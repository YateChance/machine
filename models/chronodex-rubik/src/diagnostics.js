import * as THREE from 'three'
import {vec} from './geometry.js'
import {padRadius} from './fingers.js'
import {brokenChains} from './motion.js'

const origin=frame=>vec().setFromMatrixPosition(frame.matrixWorld)
const direction=frame=>vec(0,0,1).transformDirection(frame.matrixWorld)
export function swingError(pivot,rest,axis){
  const delta=rest.clone().invert().multiply(pivot.quaternion).normalize()
  const projection=axis.clone().multiplyScalar(delta.x*axis.x+delta.y*axis.y+delta.z*axis.z)
  const twist=new THREE.Quaternion(projection.x,projection.y,projection.z,delta.w)
  if(twist.lengthSq()<1e-12)return Math.PI
  const swing=twist.normalize().invert().multiply(delta).normalize()
  return 2*Math.asin(Math.min(1,Math.hypot(swing.x,swing.y,swing.z)))
}
export function diagnostics(model,update=true){
  if(update)model.root.updateMatrixWorld(true)
  const report={partCount:model.parts.size,jointCount:model.joints.length,pinCount:model.pins.length,maxOffAxisJointAngle_rad:0,maxPinAxisMisalignment_rad:0,maxPinOffset_mm:0,maxLinkagePinError_mm:0,maxCoplanarityError_mm:0,maxPadPenetration_mm:0,jointLimitViolations:0,nonFiniteMatrices:0,reachMisses:model.reachMisses,brokenChains:brokenChains(model)}
  report.maxDrivingPadGap_mm=0
  const check=(field,value)=>{report[field]=Math.max(report[field],value)}
  for(const {pivot,rest,axis,axisName,min,max} of model.joints){
    check('maxOffAxisJointAngle_rad',swingError(pivot,rest,axis))
    if(pivot.rotation[axisName]<min-1e-8||pivot.rotation[axisName]>max+1e-8)report.jointLimitViolations++
  }
  for(const {solid,bore,id} of model.pins){
    const record=model.parts.get(id)
    if(record.state!=='installed'||record.amount>0)continue
    check('maxPinAxisMisalignment_rad',Math.asin(Math.min(1,direction(solid).cross(direction(bore)).length())))
    check('maxPinOffset_mm',origin(solid).distanceTo(origin(bore)))
  }
  for(const {rocker,rodPivot,crank,length,drivePoint,coupler} of model.links){
    if(!model.has(coupler.name)||model.parts.get(coupler.name).amount)continue
    check('maxLinkagePinError_mm',vec(crank,0,0).applyMatrix4(rocker.matrixWorld).distanceTo(origin(coupler)))
    check('maxLinkagePinError_mm',vec(length,0,0).applyMatrix4(coupler.matrixWorld).distanceTo(origin(drivePoint)))
  }
  for(const slide of model.slides){
    const position=origin(slide.carriage).applyMatrix4(slide.track.matrixWorld.clone().invert())
    check('maxLinkagePinError_mm',Math.hypot(position.x+27-slide.index*4.1-slide.shaft.rotation.x/Math.PI,position.y,position.z-slide.radial))
  }
  for(const finger of model.fingers){
    const [first,second,third]=finger.pivots.map(origin)
    const tip=finger.tip.clone().applyMatrix4(finger.pivots[2].matrixWorld)
    const normal=second.sub(first).cross(third.sub(first)).normalize()
    check('maxCoplanarityError_mm',Math.abs(normal.dot(tip.clone().sub(first))))
    if(model.frame.style&&model.frame.style!=='cube')continue
    const relative=finger.hand.matrixWorld.clone().invert().multiply(finger.pad.matrixWorld)
    const driving=finger.target.active&&model.cube.progress>=.19&&model.cube.progress<=.81&&!report.brokenChains.length
    let closest=Infinity
    for(let offset=0;offset<=8;offset++){
      const point=vec(0,0,-4.5*offset/8).applyMatrix4(relative)
      check('maxPadPenetration_mm',padRadius-model.cube.distance(point))
      if(driving)closest=Math.min(closest,model.cube.distance(point,true)-padRadius)
    }
    if(driving)check('maxDrivingPadGap_mm',closest)
  }
  model.root.traverse(frame=>{if(!frame.matrixWorld.elements.every(Number.isFinite))report.nonFiniteMatrices++})
  report.ok=report.maxOffAxisJointAngle_rad<1e-6&&report.maxPinAxisMisalignment_rad<1e-6&&report.maxPinOffset_mm<.01&&report.maxLinkagePinError_mm<.01&&report.maxCoplanarityError_mm<.0001&&report.jointLimitViolations===0&&report.nonFiniteMatrices===0&&report.maxPadPenetration_mm<.15&&!report.reachMisses.length
  return report
}
