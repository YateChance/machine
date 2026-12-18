import * as THREE from 'three'
import {frame,axes,modules,tau} from './rig.js'
import {ring,solid,regular,extrude,orient,half} from './geometry.js'

export const grades={ti:'Ti-6Al-4V',steel:'SUS 440C',blue:'7075-T6 / Co',brass:'H62',carbon:'CFRP 2×2',iron:'HT300',rubber:'FKM 75A',dark:'42CrMo',black:'POM-C',glass:'Al₂O₃',gold:'Au / Ni',optic:'BK7',ink:'Al₂O₃ / 印字'}
const density={ti:4.43,steel:7.8,blue:2.81,brass:8.5,carbon:1.68,iron:7.3,rubber:1.84,dark:7.78,black:1.4,glass:3.98,gold:8.8,optic:2.51}
const exempt=new Set(['pin','screw','bearing','retainer','gear','spring','shaft','fastener','rotor','link'])
const volumeCache=new WeakMap()
function volume(geometry) {
  if(volumeCache.has(geometry)) return volumeCache.get(geometry)
  const points=geometry.attributes.position
  let value=0
  const first=new THREE.Vector3(),second=first.clone(),third=first.clone()
  for(let index=0;index<points.count;index+=3) value+=first.fromBufferAttribute(points,index).dot(second.fromBufferAttribute(points,index+1).cross(third.fromBufferAttribute(points,index+2)))/6
  volumeCache.set(geometry,Math.abs(value))
  return Math.abs(value)
}
export function registry(rig,materials={}) {
  const parts=[], byId=new Map(), defaults=new Map(), prototypes=new Map()
  const fallback=new THREE.MeshStandardMaterial()
  let scope
  function part(id,parent,names,mat,category,position=[0,0,0],axis='z',stage=4,distance=45,blockedBy=[],host=null) {
    if(byId.has(id)) throw Error('Duplicate id '+id)
    const [nameZh,nameEn]=names.split('|')
    const node=frame(parent,position)
    node.name=id
    const direction=axes[axis.at(-1)].clone().multiplyScalar(axis.startsWith('-')?-1:1)
    const item={node,origin:node.position.clone(),direction,meshes:[],mat,exempt:exempt.has(category),hidden:false,
      meta:{instanceId:id,nameZh,nameEn,subassemblyId:scope,category,material:grades[mat],
        mateType:({pin:'FourBarPin',gear:'Gear',screw:'Screw',bearing:'Revolute',rotor:'Revolute',link:'FourBarPin',slider:'Prismatic',shaft:'Revolute',retainer:'Concentric'})[category]||'Fastened',
        parentInstanceId:host||defaults.get(scope)||null,blockedBy:[...blockedBy],stage,explodeAxisLocal:direction.toArray(),distance_mm:distance}}
    if(!defaults.has(scope)) defaults.set(scope,id)
    node.userData.id=id
    item.add=(geometry,offset=[0,0,0],rotation=orient.z,material=mat)=>{
      const mesh=new THREE.Mesh(geometry,materials[material]||fallback)
      mesh.position.fromArray(offset)
      mesh.rotation.set(...(typeof rotation==='string'?orient[rotation]:rotation))
      mesh.userData={id,material}
      mesh.castShadow=material!=='glass'
      mesh.receiveShadow=true
      item.meshes.push(mesh)
      node.add(mesh)
      return item
    }
    parts.push(item)
    byId.set(id,item)
    return item
  }
  function finish() {
    for(const item of parts) {
      const bounds=new THREE.Box3(),{meta}=item
      let mass=0
      for(const mesh of item.meshes) {
        mesh.updateMatrix()
        bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrix))
        mass+=volume(mesh.geometry)*(density[mesh.userData.material]||1)*.001
      }
      item.center=bounds.getCenter(new THREE.Vector3())
      meta.dimensions_mm=bounds.getSize(new THREE.Vector3()).toArray().map(value=>+value.toFixed(2))
      meta.mass_g=Math.max(.001,+mass.toFixed(3))
      const key=[meta.nameEn,meta.material,...meta.dimensions_mm].join(':')
      if(!prototypes.has(key)) prototypes.set(key,'H7-'+String(prototypes.size+1).padStart(3,'0'))
      meta.partNumber=prototypes.get(key)
      if(meta.parentInstanceId&&!byId.has(meta.parentInstanceId)) throw Error(meta.parentInstanceId)
    }
  }
  function fastener(id,parent,position,axis='y',size=3,host) {
    const body=part(id,parent,`M${size} 内六角螺钉|Socket cap M${size}`,'steel','fastener',position,axis,1,34+size*3,[],host)
    const spin=orient[axis.at(-1)], vector=body.direction
    const scale=amount=>vector.clone().multiplyScalar(amount*size).toArray()
    const hex=regular(.47*size,6)
    const head=extrude(regular(.84*size,32),size*.67,[hex],.06*size)
    body.add(head,scale(.41),spin).add(solid(.8*size,.21*size),scale(.106),spin,'dark')
      .add(solid(.485*size,size*1.75),scale(-.875),spin).add(ring(.98*size,.5*size,.13*size),scale(.065),spin,'dark')
    return id
  }
  function bearing(id,parent,point,axis,radius,bore,host) {
    const direction=axis.startsWith('-')?-1:1,spin=orient[axis.at(-1)],width=radius*.52
    const along=value=>axes[axis.at(-1)].clone().multiplyScalar(direction*width*value).toArray()
    const body=part(id,parent,'法兰滚珠轴承|Flanged ball bearing','steel','bearing',point,axis,3,24+radius,[],host)
    const inner=bore+(radius-bore)*.28,outer=radius-(radius-bore)*.25
    body.add(ring(radius,outer,width,.18),undefined,spin).add(ring(inner,bore,width+.18,.13),undefined,spin)
      .add(ring(radius*1.08,outer,width*.27,.14),along(.43),spin)
      .add(ring(outer,inner,width*.77,.12),undefined,spin,'dark')
      .add(ring(outer-.15,inner+.1,width*.09,.05),along(.41),spin,'ti')
    return body
  }
  function clip(id,parent,point,axis,radius,host) {
    return part(id,parent,'E 型开口卡簧|E-clip','dark','retainer',point,axis,3,58,[],host)
      .add(ring(radius,radius*.7,.58,.09,42,tau*.855),undefined,orient[axis.at(-1)])
  }
  function pin(id,parent,point,length,radius,host) {
    const [across,up,side]=point
    const body=part(id,parent,'定位销轴|Ground dowel pin','steel','pin',point,'z',3,42+length,[id+'_clip'],host)
    body.add(solid(radius,length,.23)).add(solid(radius*1.22,1.1,.22),[0,0,-length/2])
    clip(id+'_clip',parent,[across,up,side+length/2-.62],'z',radius*1.41,id)
    return body
  }
  function block(id,...ids) {byId.get(id).meta.blockedBy.push(...ids)}
  function sub(id) {if(!modules[id]) throw Error(id);scope=id}
  return {rig,parts,byId,sub,part,fastener,bearing,pin,clip,block,finish}
}
