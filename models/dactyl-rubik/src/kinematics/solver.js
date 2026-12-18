import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'

const {clamp} = MathUtils
export const flexLimits = [[-.18,1.52],[.02,1.68],[.02,1.38]]
export const abductionLimits = index => index===0 ? [-.85,.95] : [-.30,.30]
export const padRadius = index => 7.15*fingerData[index].size
const mount = (roll,yaw,pitch) => new Quaternion().setFromEuler(new Euler(roll,yaw,pitch,'ZYX'))

export const fingerData = [
  {base:[50,-13,35],lengths:[30,24,19],mountQuat:mount(-2.63,-.22,1.90),rest:[-36,13,14],size:1.12},
  {base:[111,-30,34],lengths:[35,24,18],mountQuat:mount(-.055,-.19,-.16),rest:[18,4,36],size:1},
  {base:[117,-31,10],lengths:[39,25,18],mountQuat:mount(.035,-.012,-.14),rest:[36,-4,11],size:1},
  {base:[115,-32,-10],lengths:[36,23,17],mountQuat:mount(-.035,.012,-.14),rest:[36,-10,-12],size:.97},
  {base:[108,-31,-37],lengths:[31,20,15],mountQuat:mount(.19,.16,-.16),rest:[24,-15,-36],size:.88}
]

export function circleIntersection(distance, first, second) {
  const span = Math.min(first+second-1e-7, Math.max(Math.abs(first-second)+1e-7,distance))
  const axial = (first*first-second*second+span*span)/(2*span)
  return {axial, span, rise:Math.sqrt(Math.max(0,first*first-axial*axial)), clamped:Math.abs(span-distance)>1e-6}
}

function planarChain(lengths,theta) {
  const points = [new Vector3()]
  let angle = 0
  for (const [number,length] of lengths.entries()) {
    angle += theta[number]
    points.push(new Vector3(length*Math.cos(angle),length*Math.sin(angle),0).add(points[number]))
  }
  return points
}

export function flexDigit(index,baseMount,amount) {
  const {lengths} = fingerData[index]
  const stroke = clamp(amount,0,1)
  const theta = [.12+1.04*stroke,.08+1.48*stroke,.06+1.04*stroke]
  const psi = (index-2)*.04
  baseMount.updateWorldMatrix(true,false)
  const plane = new Matrix4().makeRotationY(psi).premultiply(baseMount.matrixWorld)
  const planar = planarChain(lengths,theta)
  const points = planar.map(point=>point.clone().applyMatrix4(plane))
  return {theta,psi,points,planar,tension:stroke}
}

export function solveDigit(index,baseMount,tipWorld,normalWorld,avoid,previous) {
  const {lengths,size} = fingerData[index], [first,second,last] = lengths
  baseMount.updateWorldMatrix(true,false)
  const inverse = baseMount.matrixWorld.clone().invert()
  const target = tipWorld.clone().applyMatrix4(inverse)
  const psi = clamp(Math.atan2(-target.z,target.x),...abductionLimits(index))
  const plane = new Matrix4().makeRotationY(psi).premultiply(baseMount.matrixWorld)
  const project = new Matrix4().makeRotationY(-psi)
  const normal = normalWorld.clone().transformDirection(inverse).transformDirection(project)
  target.applyMatrix4(project)
  const span = Math.hypot(target.x,target.y), heading = Math.atan2(target.y,target.x)
  const probe = new Vector3(), edge = new Vector3(), axis = new Vector3().setFromMatrixColumn(plane,2)
  const transverse = new Vector3()
  let best
  const sample = (dip,backoff=0) => {
    const along = second+last*Math.cos(dip), height = last*Math.sin(dip)
    const distal = Math.hypot(along,height), bias = Math.atan2(height,along)
    const {axial,rise,span:chord} = circleIntersection(span,first,distal)
    const bend = Math.atan2(rise,axial)+Math.atan2(rise,chord-axial)
    const pip = clamp(bend-bias,.03,1.65)
    const offset = Math.atan2(distal*Math.sin(pip+bias),first+distal*Math.cos(pip+bias))
    const mcp = clamp(heading-offset-backoff,...flexLimits[0])
    const theta = [mcp,pip,dip], angle = mcp+pip+dip
    const planar = planarChain(lengths,theta)
    const points = planar.map(point=>point.clone().applyMatrix4(plane))
    const deviation = planar[3].distanceToSquared(target)
    const approach = Math.cos(angle)*normal.x+Math.sin(angle)*normal.y
    let penalty = deviation+22*(dip-.68*pip)**2+1.5*(1+approach)**2
    if (previous) penalty += 18*theta.reduce((sum,value,number)=>sum+(value-previous.theta[number])**2,0)
    if (best && penalty>=best.penalty) return
    let clearance = Infinity
    if (avoid) {
      clearance = avoid(points[3])-padRadius(index)-.012
      for (let segment=0;segment<3;segment++) {
        const radius = (7.8-.7*segment)*size
        transverse.subVectors(points[segment+1],points[segment]).cross(axis).normalize()
        for (let step=1;step<=12;step++) {
          probe.lerpVectors(points[segment],points[segment+1],step/12)
          clearance = Math.min(clearance,avoid(probe)-radius-.18)
          if (step%3 || step===12) continue
          for (const side of [-1,1]) for (const face of [-1,1]) {
            edge.copy(probe).addScaledVector(axis,side*6.75*size).addScaledVector(transverse,face*(radius*(1-step/48)+.48))
            clearance = Math.min(clearance,avoid(edge)-.32)
          }
        }
      }
      penalty += 1e6*Math.min(0,clearance)**2
    }
    if (!best || penalty<best.penalty) best = {theta,psi,points,planar,penalty,clearance,backoff,error:Math.sqrt(deviation)}
  }
  for (let step=0;step<=14;step++) sample(Math.min(1.36,.03+step*.095))
  if (best.clearance<0) {
    for (let step=1;step<=12 && best.clearance<0;step++) {
      for (let slot=0;slot<=7;slot++) sample(Math.min(1.36,.03+slot*.19),step*.045)
    }
  }
  for (let step=.0475;step>.0001;step*=.5) {
    const {theta,backoff} = best
    for (const sign of [-1,1]) {
      sample(clamp(theta[2]+sign*step,.03,1.36),backoff)
      if (backoff || best.clearance<0) sample(theta[2],backoff+sign*step)
    }
  }
  const reach = first+second+last
  best.tension = clamp((reach-best.planar[3].length())/(reach*.57),0,1)
  return best
}

export function cubeDistance(cube) {
  cube.root.updateWorldMatrix(true,false)
  const inverse = cube.root.matrixWorld.clone().invert()
  const slice = cube.active, reverse = new Quaternion().copy(cube.pivot.quaternion).invert()
  const point = new Vector3(), rotated = new Vector3()
  const distance = (local,axis,side,spin) => {
    let dx = Math.abs(local.x)-28.55, dy = Math.abs(local.y)-28.55, dz = Math.abs(local.z)-28.55
    if (side) {
      const value = Math.abs(local.getComponent(axis)*side-(spin ? 18.8:-9.4))-(spin?9.75:19.15)
      if (axis===0) dx=value
      if (axis===1) dy=value
      if (axis===2) dz=value
    }
    return Math.hypot(Math.max(0,dx),Math.max(0,dy),Math.max(0,dz))+Math.min(0,Math.max(dx,dy,dz))
  }
  return world => {
    point.copy(world).applyMatrix4(inverse)
    if (!slice) return distance(point)
    rotated.copy(point).applyQuaternion(reverse)
    if (slice.roll) return distance(rotated)
    return Math.min(distance(point,slice.index,slice.side,false),distance(rotated,slice.index,slice.side,true))
  }
}
