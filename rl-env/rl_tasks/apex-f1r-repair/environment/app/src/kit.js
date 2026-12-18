import { Box3, Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { ease, travel } from './kin.js'

function station(part) {
  const {instanceId:id,subassemblyId:group}=part
  const corner=id.slice(0,2)
  if (group==='front_wing') return 'front-wing'
  if (group==='rear_wing_drs') return 'rear-wing'
  if (group==='halo_assembly') return 'halo'
  if (group==='bodywork_aero') {
    const pod=id.match(/^(?:mirror|pod)-([LR])/)
    if (pod) return `pod-${pod[1]}`
    if (/^(vanity|pitot)/.test(id)) return 'vanity'
    if (id.startsWith('ogive')) return 'ogive'
    return 'engine'
  }
  if (/^[FR][LR]-/.test(id)) {
    if (group==='wheel_hubs_base'||/-(valve|trim)/.test(id)) return `${corner}-wheel`
    if (/-(rotor|bell$|bobbin|axle)/.test(id)) return `${corner}-brake`
    if (/-(caliper|brake-line)/.test(id)) return `${corner}-clamp`
    if (/-(drop-link|halfshaft)/.test(id)) return 'central'
    if (/^R[LR]-(rocker|damper|push|shock)/.test(id)) return 'central'
    return `${corner}-suspension`
  }
  return 'central'
}
const seats={
  central:[0,246,0,0,0,[]],
  'front-wing':[0,3670,0,0,0,[[0,.13,0,-145,0],[.13,.27,0,0,842]]],
  'rear-wing':[0,-3160,-.83,0,0,[[0,.24,0,0,-820]]],
  halo:[0,-4180,0,Math.PI/2,0,[[.03,.28,0,2210,0]]],
  vanity:[-2070,-614,0,0,0,[[0,.22,0,1980,0],[.26,.49,-2070,0,0]]],
  ogive:[-2070,456,0,0,0,[[0,.22,0,1980,0],[.26,.49,-2070,0,0]]],
  engine:[2070,-245,0,0,0,[[0,.24,0,1480,0],[.26,.49,2070,0,0]]]
}
for(const side of [-1,1]) {
  const label=side===1?'L':'R'
  seats[`pod-${label}`]=[side*1320,-100,0,0,0,[[0,.045,0,26,0],[.045,.23,side*720,0,0]]]
  for(const end of [-1,1]) {
    const corner=`${end===1?'F':'R'}${label}`
    seats[`${corner}-wheel`]=[side*1334,end*1650,0,0,side*Math.PI/2,[[.15,.37,side*1110,0,0],[.38,.56,0,940,0]]]
    seats[`${corner}-brake`]=[side*1334,end*2300,0,0,side*Math.PI/2,[[.39,.53,side*567,0,0],[.54,.675,0,0,end*540]]]
    seats[`${corner}-clamp`]=[side*1334,end*2680,0,0,side*Math.PI/2,[[.29,.385,0,-38,-188],[.51,.64,side*981,0,0],[.64,.7,0,0,end*1150]]]
    seats[`${corner}-suspension`]=[side*2200,end*1730,0,0,0,[[.53,.67,side*483,0,0]]]
  }
}

function measure(group,rotation) {
  const bounds=new Box3(),sample=new Vector3(),transform=new Matrix4(),instance=new Matrix4()
  const align=new Matrix4().makeRotationFromQuaternion(rotation)
  for (const part of group) part.object.traverse(mesh=>{
    if (!mesh.isMesh) return
    const positions=mesh.geometry.attributes.position
    for(let index=0;index<(mesh.isInstancedMesh?mesh.count:1);index++) {
      transform.multiplyMatrices(align,mesh.matrixWorld)
      if (mesh.isInstancedMesh) {mesh.getMatrixAt(index,instance);transform.multiply(instance)}
      for(let vertex=0;vertex<positions.count;vertex++) bounds.expandByPoint(sample.fromBufferAttribute(positions,vertex).applyMatrix4(transform))
    }
  })
  return bounds
}
export function configureKit(model) {
  const groups=new Map()
  for (const part of model.parts) {
    const id=station(part)
    if(!groups.has(id)) groups.set(id,[])
    groups.get(id).push(part)
  }
  const slots=[]
  for(const [id,parts] of groups) {
    const [across,depth,pitch,yaw,roll,path]=seats[id]
    const rotation=new Quaternion().setFromEuler(new Euler(pitch,yaw,roll))
    const box=measure(parts,rotation),center=box.getCenter(new Vector3()),size=box.getSize(new Vector3())
    const target=new Vector3(across,size.y/2+.002,depth)
    center.applyQuaternion(rotation.clone().invert())
    const slot={id,center,target,rotation,path,parts,size}
    slots.push(slot)
    for (const part of parts) {
      const parent=part.object.parent.matrixWorld.clone()
      part.kit={slot:id,center:center.toArray(),target:target.toArray(),rotation:rotation.toArray(),path,sequence:slots.length,rest:part.frame.matrixWorld.toArray()}
      part.seat={parent,inverse:parent.clone().invert()}
    }
  }
  const offset=new Vector3(),orientation=new Quaternion(),rigid=new Matrix4(),local=new Matrix4(),position=new Vector3()
  model.kitSlots=slots
  model.placeKit=progress=>{
    for(const {id,center,target,rotation,path,parts} of slots) {
      const high=id==='central'?0:id==='halo'?2360:id.endsWith('suspension')?260:id.endsWith('wheel')?1220:id.endsWith('brake')?640:id.startsWith('pod')?245:id==='ogive'||id==='vanity'?1910:1050
      const rotate=ease(progress,.69,.84),across=ease(progress,.68,.89),land=ease(progress,.89,1)
      orientation.identity().slerp(rotation,rotate)
      position.fromArray(travel(path,progress)).add(center)
      position.lerp(target,across)
      position.y+=high*across*(1-land)+170*ease(progress,0,.09)*(1-across)
      offset.copy(center).applyQuaternion(orientation)
      rigid.makeRotationFromQuaternion(orientation).setPosition(position.sub(offset))
      for(const {object,seat} of parts) {
        local.multiplyMatrices(seat.inverse,rigid).multiply(seat.parent)
        local.decompose(object.position,object.quaternion,object.scale)
      }
    }
  }
}
