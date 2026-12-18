import * as THREE from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {materials,recipes} from './materials.js'
import {metric,vec} from './geometry.js'
import {solveKinematics,clamp,smooth} from './kin.js'
import {chamber,heaters} from './parts/chamber.js'
import {convection,cooling} from './parts/drive.js'
import {door} from './parts/door.js'
import {chassis,blankets} from './parts/shell.js'
import {racks,controls} from './parts/controls.js'

export const systems=[
  ['outer_chassis','外壳与安装框架','CH'],['insulation_blanket','陶瓷纤维隔热层','IN'],
  ['enameled_cavity','搪瓷内胆与密封','CV'],['heating_elements','管状加热组件','HT'],
  ['convection_drive','对流风机与电机','FN'],['cooling_exhaust','贯流冷却与排气','EX'],
  ['oven_door_hinges','三层玻璃门与铰链','DR'],['racks_controls','烤架与电控系统','EC']
].map(([id,name,code])=>({id,name,code}))
const origin=new THREE.Vector3(),first=new THREE.Vector3(),second=new THREE.Vector3(),third=new THREE.Vector3()
function volume(geometry) {
  const position=geometry.attributes.position
  let sum=0
  for (let index=0;index<position.count;index+=3) {
    first.fromBufferAttribute(position,index);second.fromBufferAttribute(position,index+1);third.fromBufferAttribute(position,index+2)
    sum+=first.dot(second.cross(third))
  }
  return Math.abs(sum/6)
}
export function rotateAt(frame,center,axis,angle) {
  frame.rotation[axis]=angle
  frame.position.copy(center).sub(origin.copy(center).applyQuaternion(frame.quaternion))
}
export function rotation(center,axis,getAngle) {
  const pivot=vec(center)
  return (frame,kin)=>rotateAt(frame,pivot,axis,getAngle(kin))
}
export function displacement(path,factor,target=new THREE.Vector3()) {
  target.set(0,0,0)
  for (const [right,up,front,begin,end] of path) {
    const progress=smooth(factor,begin,end)
    target.x+=progress*right;target.y+=progress*up;target.z+=progress*front
  }
  return target
}
export function sortBOM(parts) {
  const registry=new Map(parts.map(part=>[part.instanceId,part]))
  if (registry.size!==parts.length) throw Error('重复实例编号')
  const pending=new Set(),visited=new Set(),order=[]
  function visit(id) {
    if (pending.has(id)) throw Error(`拆卸依赖成环 ${id}`)
    if (visited.has(id)) return
    if (!registry.has(id)) throw Error(`未知零件 ${id}`)
    pending.add(id)
    registry.get(id).blockedBy.forEach(visit)
    visited.add(id);pending.delete(id);order.push(id)
  }
  parts.slice().sort((left,right)=>(left.path?.[0][3]??0)-(right.path?.[0][3]??0)).forEach(part=>visit(part.instanceId))
  return order
}
function batchSurfaces(part) {
  const {frame,id}=part
  if(frame.children.length<2||/^(spring|cam|fulcrum|joint|main|hook|fascia|tray|ladder|encoder)/.test(id))return
  const batches=Object.groupBy(frame.children,mesh=>mesh.userData.key)
  for(const meshes of Object.values(batches)) {
    if(meshes.length<2)continue
    const [first]=meshes
    const geometry=mergeGeometries(meshes.map(mesh=>{
      mesh.updateMatrix()
      return mesh.geometry.applyMatrix4(mesh.matrix)
    }))
    frame.remove(...meshes)
    for(const mesh of meshes)mesh.geometry.dispose()
    first.geometry=geometry;first.position.set(0,0,0);first.rotation.set(0,0,0)
    delete first.userData.turning
    frame.add(first)
  }
}
function localRoutes(parts) {
  for(const system of systems) {
    const group=parts.filter(part=>part.subassemblyId===system.id)
    const earliest=Math.min(...group.flatMap(part=>part.path.map(step=>step[3])))
    const latest=Math.max(...group.flatMap(part=>part.path.map(step=>step[4])))
    const phase=time=>(time-earliest)/(latest-earliest)
    for(const part of group) {
      part.localPath=part.path.map(([right,up,front,begin,end])=>[right,up,front,phase(begin),phase(end)])
      if(system.code==='FN'&&part.id==='fan-shaft')part.localPath[0][2]=-534
      if(system.code==='HT'&&part.id==='ring-1')part.localPath[0][2]=96
      if(system.code==='CH'&&part.id==='rear-cover')part.localPath[0][2]=-549
      if(system.code==='DR'&&part.id==='door-inner')part.localPath[2][1]=262
      if(system.code==='EC'&&part.id==='grid')part.localPath[1][1]=93
      if(system.code==='CV'&&part.id==='back')part.localPath[0][2]=-148
      if(system.code==='EX'&&part.id==='blower-shaft')part.localPath[1][0]=688
      if(system.code==='IN'&&part.id==='wool-back')part.localPath[0][2]=-185
    }
  }
}
export function createModel(palette=materials()) {
  const root=new THREE.Group(),parts=[],registry=new Map(),coaxialInsertPairs=[],types=new Map()
  root.name='PYRO–600 Pro'
  function builder(systemIndex) {
    const system=systems[systemIndex]
    return (id,name,material,path,shapes,options={})=>{
      if (registry.has(id)||!path.length) throw Error(id)
      const object=new THREE.Group(), frame=new THREE.Group()
      object.name=id;frame.name=name;object.add(frame);root.add(object)
      let mass=0
      for (const spec of [shapes].flat(Infinity)) {
        const key=spec.mat??material, appearance=palette[key]
        const geometry=metric(spec.geometry,appearance.userData.tile,[0,2].includes(appearance.userData.family))
        const mesh=new THREE.Mesh(geometry,appearance)
        mesh.position.set(...spec.position)
        if (spec.rotation) mesh.rotation.set(...spec.rotation)
        mesh.castShadow=mesh.receiveShadow=!appearance.transparent
        mesh.name=`${id}.${frame.children.length}`
        mesh.userData={id,key,turning:spec.turning}
        frame.add(mesh)
        mass+=volume(geometry)*recipes[key][5]*.001
      }
      const bounds=new THREE.Box3().setFromObject(object,true)
      const dimensionsMm=bounds.getSize(new THREE.Vector3()).toArray().map(value=>+value.toFixed(2))
      const type=options.type??`${system.code}:${name}:${material}:${dimensionsMm.join('/')}`
      if (!types.has(type)) types.set(type,`${system.code}-${String(types.size+1).padStart(3,'0')}`)
      const record={id,instanceId:id,partNumber:types.get(type),name,material:recipes[material][0],materialKey:material,
        dimensionsMm,massG:+mass.toFixed(2),massSource:'三角网体积 × 估计密度',subassemblyId:system.id,object,frame,bounds,
        datum:bounds.getCenter(new THREE.Vector3()).toArray().map(value=>+value.toFixed(2)),
        path:Array.isArray(path[0])?path:[path],blockedBy:[],drives:[],mate:'固定配合',...options}
      parts.push(record);registry.set(id,record)
      return record
    }
  }
  function mate(host,pin,boreRadius,pinRadius,insertionDepth,axisLocal,withdrawalSign) {
    coaxialInsertPairs.push({host,pin,boreRadius,pinRadius,insertionDepth,axisLocal,withdrawalSign})
  }
  chamber(builder(2));heaters(builder(3));convection(builder(4),mate);cooling(builder(5),mate)
  door(builder(6),mate);racks(builder(7));controls(builder(7));blankets(builder(1));chassis(builder(0))
  for (const part of parts) batchSurfaces(part)
  localRoutes(parts)
  const order=sortBOM(parts)
  function update(kin,{standalone=null,explode=0,scope=null,removed=[],hidden=[],isolated=null}={}) {
    const factor=clamp(explode)
    const work=factor>0?solveKinematics({...kin,doorOpen:0,rackSlide:0,timeSec:0,targetTempC:200}):kin
    for (const part of parts) {
      const {object,frame,subassemblyId,id}=part
      const local=standalone===subassemblyId
      const progress=scope && subassemblyId!==scope?0:factor
      const path=local?part.localPath??part.path:part.path
      displacement(path,local?1-(1-progress)**1.25:progress,object.position)
      object.visible=(!standalone||local)&&!removed.includes(id)&&!hidden.includes(id)&&(!isolated||isolated===id||isolated===subassemblyId)
      frame.position.set(0,0,0);frame.quaternion.identity()
      if (part.motion) part.motion(frame,work)
    }
    ;['broil','bake','ring'].forEach((name,index)=>palette[name].emissiveIntensity=kin.glow[index])
    root.updateMatrixWorld(true)
  }
  const pose=({input={},...options}={})=>update(solveKinematics(input),options)
  pose()
  return {root,parts,registry,order,update,pose,palette,coaxialInsertPairs,unitToMm:1,externalSubassemblies:[]}
}
export const exportAuditScene=()=>createModel()
export const bom=model=>model.parts.map(({object,frame,motion,bounds,...item})=>item)
