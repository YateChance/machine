import { Quaternion, Vector3 } from 'three'
import { abductionLimits, flexLimits } from './solver.js'

const lateral = new Vector3(0,1,0), hinge = new Vector3(0,0,1)

export function measureOffAxisRotationRad(jointObject,restQuaternion,pinAxisLocal) {
  const delta = restQuaternion.clone().invert().multiply(jointObject.quaternion).normalize()
  const axis = pinAxisLocal.clone().normalize()
  const projection = axis.x*delta.x+axis.y*delta.y+axis.z*delta.z
  const twist = new Quaternion(axis.x*projection,axis.y*projection,axis.z*projection,delta.w)
  if (twist.lengthSq()<1e-12) return Math.PI
  const swing = twist.normalize().invert().multiply(delta).normalize()
  return 2*Math.asin(Math.min(1,Math.hypot(swing.x,swing.y,swing.z)))
}

export function mechanicalAudit(wrist,fingers) {
  const revolutes = [], mates = []
  const register = (joint,axis,limits) => {
    revolutes.push({joint,axis,limits,rest:joint.quaternion.clone()})
  }
  const align = (parent,...children) => {
    for (const child of children) mates.push([parent,child])
  }
  const wristStop = Math.PI*8/180
  register(wrist.pitch,hinge,[-wristStop,wristStop])
  register(wrist.hand,lateral,[-wristStop,wristStop])
  for (const {ear,shaft,bearingRing} of wrist.trunnions) align(ear,shaft,bearingRing)
  for (const [index,finger] of fingers.entries()) {
    const {saddle,yoke,pivots,joints,bars} = finger
    register(saddle.socket,lateral,abductionLimits(index))
    align(yoke.journal,yoke.shaft,yoke.socketRing,yoke.bearingRing)
    for (const [number,pivot] of pivots.entries()) {
      const {pulley,shaft,races,groove} = joints[number]
      const parent = number ? joints[number-1] : yoke
      register(pivot,hinge,flexLimits[number])
      register(pulley.socket,hinge,flexLimits[number].map(angle=>angle*.5))
      for (const ear of parent.ears) align(ear,shaft,...races,groove)
    }
    for (const [number,{rod,rockers,bearings,coupler}] of bars.entries()) {
      register(rod.socket,hinge,[-Math.PI/2,Math.PI/2])
      for (const [end,rocker] of rockers.entries()) {
        register(rocker.socket,hinge,[0,Math.PI])
        const {ear,shaft} = bearings[end]
        align(ear,joints[number+end].shaft,shaft,coupler)
      }
    }
  }
  const parentAxis = new Vector3(), childAxis = new Vector3(), cross = new Vector3()
  return () => {
    let maxOffAxisJointAngle_rad = 0, maxPinAxisMisalignment_rad = 0, jointLimitViolations = 0
    for (const {joint,rest,axis,limits:[lower,upper]} of revolutes) {
      maxOffAxisJointAngle_rad = Math.max(maxOffAxisJointAngle_rad,measureOffAxisRotationRad(joint,rest,axis))
      const angle = axis===hinge ? joint.rotation.z : joint.rotation.y
      if (!Number.isFinite(angle) || angle<lower-1e-12 || angle>upper+1e-12) jointLimitViolations++
    }
    for (const [parent,child] of mates) {
      parentAxis.setFromMatrixColumn(parent.matrixWorld,2).normalize()
      childAxis.setFromMatrixColumn(child.matrixWorld,2).normalize()
      maxPinAxisMisalignment_rad = Math.max(maxPinAxisMisalignment_rad,cross.crossVectors(parentAxis,childAxis).length())
    }
    return {maxOffAxisJointAngle_rad,maxPinAxisMisalignment_rad,jointLimitViolations,revoluteCount:revolutes.length}
  }
}
