import * as THREE from 'three'
import {node,vec,mesh,axis,unit,cyl,sleeve,clip,bearing,socket,PI} from './geometry.js'

export const subassemblies={
  lab_pedestal:['光学台与立柱','Optical fixture'],octa_forearm_bay:['八角丝杠驱动舱','Linear actuator bay'],
  wrist_gimbal:['差动万向腕','Wrist gimbal'],palm_arch_chassis:['桁架掌弓','Palm chassis'],
  finger_thumb:['拇指 · 对掌','Thumb'],finger_index:['食指 · 拨层','Index'],finger_middle:['中指 · 支撑','Middle'],
  finger_ring:['无名指 · 托举','Ring'],finger_pinky:['小指 · 掌弓','Little finger'],rubiks_speedcube:['三阶竞速魔方','3×3 speedcube']
}
export const finishes={
  ceramic:['ZrO₂ · Arctic',0xeceff2,.31,.08,5.7],titanium:['Ti-6Al-4V',0x757981,.36,.91,4.43],teal:['7075-T6 · Teal',0x0e8a7d,.3,.82,2.81],bronze:['C52100 · CuSn8',0xd4a46a,.26,.94,8.8],
  carbon:['ABS · Carbon',0x1a1c21,.42,.04,1.05],rubber:['FKM · 70A',0x353841,.76,.01,1.82],steel:['SUS 440C',0xc7cbd0,.25,.93,7.8],alloy:['Al 6061-T6',0xb0b4b8,.37,.86,2.7],
  graphite:['SUS 304 · DLC',0x353942,.32,.74,7.9],dark:['PA66-GF30',0x12151c,.57,.15,1.4],rope:['Kevlar 49',0xdcb166,.48,.35,1.44],pcb:['FR-4',0x174743,.45,.2,1.85],
  white:['ABS · W',0xf5f6fa,.26,.03,1.06],red:['ABS · R',0xeb202c,.28,.02,1.06],blue:['ABS · B',0x0065db,.28,.02,1.06],green:['ABS · G',0x04b660,.28,.02,1.06],yellow:['ABS · Y',0xffdd10,.28,.02,1.06],orange:['ABS · O',0xff620f,.28,.02,1.06]
}
export function materials(){
  return Object.fromEntries(Object.entries(finishes).map(([key,[name,color,roughness,metalness]])=>[key,new THREE.MeshStandardMaterial({name,color,roughness,metalness,side:THREE.DoubleSide})]))
}
export const exclusions=new Set(['fastener','pin','bearing','screw','gear','spring','retainer','pulley','rod','cable','guide'])
export const stageWindows=[[0,.2],[.2,.42],[.42,.65],[.65,.85],[.85,1]]
export function smooth(value){const bounded=THREE.MathUtils.clamp(value,0,1);return bounded*bounded*(3-2*bounded)}
const volumes=new WeakMap()
function volume(geometry){
  if(volumes.has(geometry))return volumes.get(geometry)
  const vertices=geometry.attributes.position,first=vec(),second=vec(),third=vec()
  let sum=0
  for(let index=0;index<vertices.count;index+=3){
    first.fromBufferAttribute(vertices,index);second.fromBufferAttribute(vertices,index+1);third.fromBufferAttribute(vertices,index+2)
    sum+=first.dot(second.cross(third))/6
  }
  volumes.set(geometry,Math.abs(sum));return Math.abs(sum)
}
export class Assembly {
  constructor(){
    this.root=node();this.root.name='CHRONO-DEX V5'
    this.materials=materials();this.parts=new Map();this.joints=[];this.pins=[];this.links=[];this.slides=[];this.fingers=[];this.tray=[];this.meshes=[];this.lines=[]
    this.registry=Object.keys(subassemblies).map(subassemblyId=>this.factory(subassemblyId))
  }
  factory(subassemblyId){
    return (parent,id,code,names,kind,finish,point,orientation='z',stage=5,travel=35,locks=[],host=null,mate='Fastened')=>{
      if(this.parts.has(id))throw Error('Duplicate: '+id)
      const base=node(parent,point,typeof orientation==='string'?axis[orientation]:orientation)
      const item=node(base)
      const [nameZh,nameEn]=names.split('|')
      const meta={instanceId:id,partNumber:'CD5-'+code,nameZh,nameEn,subassemblyId,category:kind,material:finishes[finish][0],mateType:mate,parentInstanceId:host,blockedBy:locks,stage,explodeAxisLocal:[0,0,Math.sign(travel)],distance_mm:Math.abs(travel)}
      const record={id,base,item,meta,finish,meshes:[],state:'installed',hidden:false,ghost:false,amount:0,offset:vec(),localCenter:vec()}
      item.name=id;item.userData.id=id;this.parts.set(id,record)
      return item
    }
  }
  joint(parent,point,axisName,name,min=-Infinity,max=Infinity){
    const pivot=node(parent,point)
    pivot.name=name;this.joints.push({pivot,axis:vec(...unit[axisName]),axisName,min,max,rest:pivot.quaternion.clone()})
    return pivot
  }
  bolt(make,parent,id,point,orientation,host,radius=1.6,length=4,travel=36,torx=false){
    const part=make(parent,id,`${torx?'TX':'SH'}-${Math.round(radius*10)}-${length}`,torx?'梅花沉头螺钉|Torx screw':'内六角锁紧螺钉|Socket cap screw','fastener','steel',point,orientation,1,travel,[],host,'Concentric+Coincident')
    socket(part,this.materials,radius,length,torx)
    return part
  }
  pin(make,parent,id,point,orientation,radius,length,host,locks=[],travel=38){
    const body=make(parent,id,`AX-${radius*2}-${length}`,'精磨铰接销轴|Ground clevis pin','pin','steel',point,orientation,3,travel,[id+'_clip',...locks],host,'Revolute')
    const solid=mesh(body,cyl(radius,length,36),this.materials.steel)
    mesh(body,cyl(radius*1.25,.49,36,radius*1.15),this.materials.steel,[0,0,-length/2-.18])
    const bore=node(parent,point,axis[orientation])
    this.pins.push({id,solid,bore})
    const retainer=make(bore,id+'_clip',`EC-${radius*2}`,'轴端弹性挡圈|E-clip retainer','retainer','graphite',[0,0,length/2-.52],'z',3,travel+10,[],id,'Concentric+Coincident')
    clip(retainer,this.materials,radius)
    return body
  }
  bearing(make,parent,id,point,orientation,radius,bore,depth,host,travel=32){
    const part=make(parent,id,`MR-${bore*2}-${radius*2}-${depth}`,'密封法兰微型轴承|Flanged bearing','bearing','steel',point,orientation,3,travel,[host],host,'Concentric+Coincident')
    bearing(part,this.materials,radius,bore,depth)
    return part
  }
  finish(){
    this.root.updateMatrixWorld(true)
    for(const record of this.parts.values()){
      const {item,meta,finish}=record,box=new THREE.Box3(),inverse=item.matrixWorld.clone().invert()
      let mass=0
      item.traverse(solid=>{
        if(!solid.isMesh)return
        solid.userData.id=record.id;solid.userData.original=solid.material
        if(solid.userData.decor)return
        record.meshes.push(solid);this.meshes.push(solid)
        const relative=inverse.clone().multiply(solid.matrixWorld)
        solid.geometry.computeBoundingBox()
        box.union(solid.geometry.boundingBox.clone().applyMatrix4(relative))
        mass+=volume(solid.geometry)*Math.abs(relative.determinant())*finishes[finish][4]/1000
      })
      if(box.isEmpty())throw Error(`Empty ${record.id}`)
      box.getCenter(record.localCenter);record.box=box
      meta.dimensions_mm=box.getSize(vec()).toArray().map(value=>+value.toFixed(2))
      meta.mass_g=Math.max(.001,+mass.toFixed(3))
      meta.tolerance_mm=meta.category==='pin'?.005:exclusions.has(meta.category)?.02:.1
      if(meta.parentInstanceId&&!this.parts.has(meta.parentInstanceId))throw Error('Missing mate '+meta.parentInstanceId)
    }
    this.order=this.plan([...this.parts.keys()]);this.order.forEach((id,index)=>this.parts.get(id).order=index)
    return this
  }
  get bom(){return [...this.parts.values()].map(record=>({...record.meta,state:record.state}))}
  plan(ids){
    const seen=new Set(),open=new Set(),order=[]
    const visit=id=>{
      if(open.has(id))throw Error(`Circular lock ${id}`)
      if(seen.has(id))return
      const record=this.parts.get(id)
      if(!record)throw Error(`Unknown ${id}`)
      open.add(id);record.meta.blockedBy.forEach(visit);open.delete(id);seen.add(id)
      if(record.state==='installed')order.push(id)
    }
    ids.forEach(visit);return order
  }
  blockers(id,install=false){
    return install?[...this.parts.values()].filter(record=>record.state==='tray'&&record.meta.blockedBy.includes(id)).map(record=>record.id):this.parts.get(id).meta.blockedBy.filter(lock=>this.has(lock))
  }
  has(id){return this.parts.get(id)?.state==='installed'}
  change(id,install=false,auto=false){
    const record=this.parts.get(id)
    if(!record)return {ok:false,reason:'unknown',id}
    if(this.has(id)===install)return {ok:true,changed:[]}
    const blockedBy=this.blockers(id,install)
    if(blockedBy.length&&!auto)return {ok:false,blockedBy,id}
    const changed=blockedBy.flatMap(lock=>this.change(lock,install,true).changed)
    record.state=install?'installed':'tray'
    if(install)this.tray.splice(this.tray.indexOf(id),1)
    else this.tray.push(id)
    changed.push(id);return {ok:true,changed}
  }
  setExplosion(amount,scope=null){
    for(const record of this.parts.values()){
      const {meta}=record,[start,end]=stageWindows[meta.stage-1]
      const local=(amount-start)/(end-start)
      const early=['fastener','retainer'].includes(meta.category)
      const fade=early?smooth(local*1.5):smooth((local-.13)/.87)
      record.amount=(!scope||scope==='all'||scope===meta.subassemblyId)?fade:0
      record.offset.fromArray(meta.explodeAxisLocal).multiplyScalar(record.amount*meta.distance_mm)
      if(record.state==='installed')record.item.position.copy(record.offset)
    }
  }
}
