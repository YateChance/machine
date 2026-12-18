import * as THREE from 'three'
import {vec,up,forward,rad} from './geometry.js'
import {bankAngle,rodLength,throwRadius,crankPhases} from './engine.js'

const world=(node,coords=[0,0,0])=>vec(coords).applyMatrix4(node.matrixWorld)
const direction=(node,coords)=>vec(coords).transformDirection(node.matrixWorld)
function angleError(first,last){return 2*Math.asin(Math.min(1,first.distanceTo(last)*.5))}
export function inspectUV(model){
  let triangleCount=0,nonFinite=0,degenerate=0,smallestArea=Infinity
  for(const part of model.parts)for(const mesh of part.meshes){
    const {position,uv,normal}=mesh.geometry.attributes
    if(!uv||!normal||uv.count!==position.count){nonFinite+=position.count;continue}
    const data=uv.array
    for(let offset=0;offset<data.length;offset+=6){
      const area=.5*Math.abs((data[offset+2]-data[offset])*(data[offset+5]-data[offset+1])-(data[offset+3]-data[offset+1])*(data[offset+4]-data[offset]))
      if(!Number.isFinite(area))nonFinite++
      else if(area<=1e-10)degenerate++
      smallestArea=Math.min(smallestArea,area);triangleCount++
    }
    for(let index=0;index<position.array.length;index++)if(!Number.isFinite(position.array[index]+normal.array[index]))nonFinite++
  }
  return {triangleCount,nonFinite,degenerate,smallestArea,valid:nonFinite+degenerate===0,coverage:1-(degenerate+nonFinite)/triangleCount}
}
export function diagnose(model,full=false){
  const errors=new Set(),gap=(first,second)=>first.distanceTo(second)
  let hasNaNMatrix=false,maxOffAxisJointAngle_rad=0,maxPinAxisMisalignment_rad=0,maxLinkagePinError_mm=0,jointLimitViolations=0
  let maxPistonError_mm=0,maxCamError_rad=0,maxRigidError=0,maxCaliperError_rad=0,maxSteeringError_rad=0
  model.root.updateMatrixWorld(true)
  model.root.traverse(node=>{if(!node.matrixWorld.elements.every(Number.isFinite))hasNaNMatrix=true})
  const checkGap=(first,second,label)=>{
    const error=gap(first,second);maxLinkagePinError_mm=Math.max(maxLinkagePinError_mm,error)
    if(error>.049)errors.add(label)
  }
  for(const joint of model.joints){
    const {node,unit,range,angle}=joint
    const off=angleError(unit,unit.clone().applyQuaternion(node.quaternion))
    const misaligned=angleError(direction(node,unit.toArray()),direction(node.parent,unit.toArray()))
    maxOffAxisJointAngle_rad=Math.max(maxOffAxisJointAngle_rad,off);maxPinAxisMisalignment_rad=Math.max(maxPinAxisMisalignment_rad,misaligned)
    if(off>1e-6||misaligned>1e-6)errors.add('axis:'+node.name)
    if(angle<range[0]||angle>range[1]||!Number.isFinite(angle)){jointLimitViolations++;errors.add('limit:'+node.name)}
    if(!node.name.includes('rod-axis')&&!node.name.includes('camber'))checkGap(node.position,joint.origin,'datum:'+node.name)
  }
  for(const part of model.parts){
    for(let index=0;index<part.meshes.length;index++){
      const current=part.meshes[index].matrix.elements,nominal=part.rigid[index].elements
      for(let entry=0;entry<16;entry++){
        const drift=Math.abs(current[entry]-nominal[entry]);maxRigidError=Math.max(maxRigidError,drift)
        if(drift>1e-6)errors.add('rigid:'+part.id)
      }
    }
    if(part.info.category==='pin')checkGap(part.node.position,part.origin,'pin:'+part.id)
  }
  const crankAngle=model.current.angle
  if(!model.broken.length&&angleError(direction(model.engine.pivot,up),direction(model.engine.datum,[-Math.sin(crankAngle),Math.cos(crankAngle),0]))>1e-6)errors.add('crank-angle')
  if(!model.explosion&&!model.broken.length){
    for(const item of model.engine.cylinders){
      const {index,side,serial,rodPart,piston,wrist,bank}=item
      const angle=crankAngle+crankPhases[index]+side*bankAngle
      const ideal=throwRadius*Math.cos(angle)+Math.sqrt(rodLength**2-throwRadius**2*Math.sin(angle)**2)
      const distance=gap(world(piston.node),world(bank,[0,ideal,item.station]))
      maxPistonError_mm=Math.max(maxPistonError_mm,distance)
      if(distance>.05||angleError(direction(piston.node,up),direction(bank,up))>1e-6)errors.add('slider:'+serial)
      checkGap(world(rodPart.node),world(model.engine.pins[index].node,[0,0,side*11]),'big-end:'+serial)
      checkGap(world(rodPart.node,[0,rodLength,0]),world(wrist.node),'small-end:'+serial)
      checkGap(world(wrist.node),world(piston.node),'wrist:'+serial)
    }
    for(const cam of model.engine.cams){
      const twice=cam.axis.rotation.z*2-crankAngle,error=Math.abs(Math.atan2(Math.sin(twice),Math.cos(twice)))
      maxCamError_rad=Math.max(maxCamError_rad,error)
      if(error>1e-6)errors.add('timing:'+cam.cam.id)
    }
    for(const {shaft,primary,secondary,gearB} of model.drive.pairs){
      const error=shaft.rotation.z+(crankAngle*primary-Math.PI)/secondary
      if(Math.abs(Math.atan2(Math.sin(error),Math.cos(error)))>1e-5)errors.add('mesh:'+gearB.id)
    }
    for(const unit of Object.values(model.suspension)){
      const {key,lower,upper,uprightAxis,knucklePivot,rocker,rockerTip,rodEnd,push,tie,armTip,side}=unit
      checkGap(world(lower.pivot,lower.tip),world(uprightAxis),'lower:'+key)
      checkGap(world(upper.pivot,upper.tip),world(uprightAxis,[0,233,0]),'upper:'+key)
      checkGap(world(rocker,rockerTip),world(rodEnd.node),'rocker:'+key)
      checkGap(world(push.node,[0,.5,0]),world(rodEnd.node),'pushrod:'+key)
      checkGap(world(push.node,[0,-.5,0]),world(uprightAxis),'pushrod:'+key)
      if(tie){
        checkGap(world(tie.node,[0,.5,0]),world(knucklePivot,armTip),'outer-tie:'+key)
        checkGap(world(tie.node,[0,-.5,0]),world(unit.socket.node),'inner-tie:'+key)
        if(Math.abs(tie.node.scale.y-unit.tieLength)>.01||Math.abs(unit.seatDeflection)>2.5)errors.add('rack-seat:'+key)
      }
    }
  }
  for(const [key,wheel] of Object.entries(model.wheels)){
    const error=angleError(direction(wheel.steer,up),direction(wheel.caliper.node,up))
    maxCaliperError_rad=Math.max(maxCaliperError_rad,error)
    if(error>1e-6)errors.add('caliper:'+key)
    const input=model.current.steer,turning=Math.atan2(2700*Math.sin(input),2700*Math.cos(input)-wheel.side*830*Math.sin(input))
    const steeringError=Math.abs(wheel.steer.rotation.y-(wheel.front?turning:0))
    maxSteeringError_rad=Math.max(maxSteeringError_rad,steeringError)
    if(steeringError>1e-6&&!model.broken.length)errors.add('steering:'+key)
  }
  if(hasNaNMatrix)errors.add('matrix');if(!model.dagIsAcyclic)errors.add('DAG')
  const result={hasNaNMatrix,maxOffAxisJointAngle_rad,maxPinAxisMisalignment_rad,maxLinkagePinError_mm,maxPistonError_mm,maxCamError_rad,maxCaliperError_rad,maxSteeringError_rad,maxRigidError,jointLimitViolations,dagIsAcyclic:model.dagIsAcyclic,brokenChains:[...model.broken]}
  if(full){result.uv=inspectUV(model);result.triangleCount=result.uv.triangleCount;if(!result.uv.valid)errors.add('uv')}
  return {...result,errors:[...errors],pass:!errors.size&&!model.broken.length}
}
