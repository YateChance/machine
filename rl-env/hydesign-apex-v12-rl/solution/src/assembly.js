import * as THREE from 'three'
import {metric,vec,up,smooth,clamp} from './geometry.js'

export const groups={
  powertrain_v12:['V12 发动机','V12 ENGINE','V12'],
  transaxle_drivetrain:['7 速双离合变速箱','TRANSAXLE','DCT'],
  front_suspension:['前双叉臂推杆悬架','FRONT SUSPENSION','FS'],
  rear_suspension:['后双叉臂推杆悬架','REAR SUSPENSION','RS'],
  wheels_brakes:['轮毂与碳陶制动','WHEELS & BRAKES','WB'],
  aero_bodywork:['剪刀门与气动覆盖件','AERODYNAMICS','BD'],
  monocoque_chassis:['碳纤维单体壳底盘','MONOCOQUE','MC'],
  cockpit_interior:['赛车座舱','COCKPIT','CP']
}
export const groupIds=Object.keys(groups)
export const materials={white:'冰川白金属漆 / CFRP',carbon:'斜纹碳纤维',silver:'锻造铝合金',gold:'香槟金阳极氧化铝',heat:'Inconel 625',rubber:'炭黑合成橡胶',brake:'碳陶瓷 C/SiC',black:'黑色硬质阳极氧化铝',steel:'合金钢',bright:'抛光铝',smoke:'烟灰色聚碳酸酯',glass:'夹层玻璃',red:'红色 LED',lamp:'日行灯 LED',leather:'Alcantara',dark:'石墨灰金属',blue:'蓝宝石玻璃',accent:'阳极氧化橙',mesh:'穿孔铝网',screen:'仪表液晶'}
export function frame(parent,name,position=[0,0,0]){
  const node=new THREE.Group();node.name=name;node.position.set(...position);parent.add(node);return node
}
const timing=[0,.20,.42,.65,.85,1]
export class Assembly{
  constructor(palette={}){
    this.root=new THREE.Group();this.root.name='APEX-V12 GT';this.palette=palette
    this.datums=Object.fromEntries(groupIds.map(id=>[id,frame(this.root,id)]))
    this.parts=[];this.byId=new Map();this.partNumbers=new Map();this.joints=[];this.broken=[];this.tray=[]
    this.links=[];this.bindings=[];this.explosion=0;this.scope='ALL';this.standalone=null;this.flat=false;this.spinningOffsets=[]
  }
  pivot(parent,name,position,axis,range=[-Infinity,Infinity]){
    const node=frame(parent,name,position),unit=vec(axis).normalize()
    const binding={node,unit,range,origin:node.position.clone(),angle:0}
    node.turn=angle=>{binding.angle=THREE.MathUtils.clamp(angle,...range);node.quaternion.setFromAxisAngle(unit,binding.angle)}
    this.joints.push(binding);return node
  }
  factory(subassemblyId,stage,parent=this.datums[subassemblyId]){
    return (id,names,finish,geo,position,travel,options={})=>{
      if(this.byId.has(id))throw Error('Duplicate '+id)
      const [nameZh,nameEn]=names.split('|'),key=options.prototypeId||nameEn
      if(!this.partNumbers.has(key))this.partNumbers.set(key,`AX-${groups[subassemblyId][2]}-${String(this.partNumbers.size+1).padStart(3,'0')}`)
      const support=options.parent||parent
      const carrier=frame(support,id+' / mate'),node=frame(carrier,id,position)
      const axis=vec(travel),local=vec(options.local||travel)
      const info={instanceId:id,partNumber:this.partNumbers.get(key),nameZh,nameEn,subassemblyId,category:options.category||'structure',material:materials[finish],mateType:options.mate||'Fastened',parentInstanceId:options.mount||null,explodeStage:options.stage||stage,explodeDistMm:axis.length(),localExplodeDistMm:local.length(),explodeAxisLocal:axis.normalize().toArray(),localExplodeAxis:local.normalize().toArray(),blockedBy:options.blockedBy||[]}
      const part={id,info,finish,carrier,node,support,axis,local,sequence:options.sequence||[0,1],removed:false,hidden:false,transparent:false,meshes:[],offset:new THREE.Vector3()}
      part.add=(geometry,material=finish,translation=[0,0,0],rotation=[0,0,0])=>{
        if(!materials[material])throw Error('Unknown material: '+material)
        const mesh=new THREE.Mesh(metric(geometry),this.palette[material]||defaultMaterial)
        mesh.position.set(...translation);mesh.rotation.set(...rotation);mesh.name=id;mesh.userData={partId:id,finish:material,physical:true}
        mesh.castShadow=!['glass','smoke','mesh'].includes(material);mesh.receiveShadow=true
        node.add(mesh);part.meshes.push(mesh);return mesh
      }
      if(geo)part.add(geo)
      this.byId.set(id,part);this.parts.push(part);return part
    }
  }
  finish(){
    this.root.updateMatrixWorld(true)
    for(const part of this.parts){
      const {info,node,meshes}=part,envelope=new THREE.Box3()
      for(const mesh of meshes){mesh.updateMatrix();envelope.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrix))}
      const size=envelope.getSize(new THREE.Vector3())
      info.dimensions_mm=size.toArray().map(value=>Math.round(value*10)/10)
      const density={carbon:1.6,rubber:1.13,white:1.61,steel:7.85,heat:8.4,brake:2.3}[part.finish]||2.7
      const volume=size.x*size.y*size.z
      const wall=['carbon','white','smoke','glass'].includes(part.finish)?3.4:12
      info.mass_g=Math.max(.1,Math.round(Math.min(volume*.42,(size.x*size.y+size.y*size.z+size.x*size.z)*wall*.64)*density*.01)/10)
      part.center=envelope.getCenter(new THREE.Vector3());part.size=size;part.origin=node.position.clone()
      part.baseRotation=node.quaternion.clone();part.rigid=meshes.map(mesh=>mesh.matrix.clone())
      if(part.support.turn&&['powertrain_v12','transaxle_drivetrain'].includes(info.subassemblyId)){
        part.mateOffset=new THREE.Vector3();this.spinningOffsets.push(part)
      }
      part.dependents=[];part.trayIndex=-1
    }
    const processing=new Set(),seen=new Set(),order=[]
    const visit=part=>{
      if(processing.has(part.id))throw Error('Cyclic constraint '+part.id)
      if(seen.has(part.id))return
      processing.add(part.id)
      for(const id of part.info.blockedBy){
        const dependency=this.byId.get(id)
        if(!dependency)throw Error(`Missing blocker ${id} for ${part.id}`)
        dependency.dependents.push(part.id);visit(dependency)
      }
      processing.delete(part.id);seen.add(part.id);order.push(part)
    }
    this.parts.toSorted((first,last)=>first.info.explodeStage-last.info.explodeStage).forEach(visit)
    for(const part of this.parts){
      part.info.parentInstanceId??=part.dependents[0]??null
      if(part.info.parentInstanceId&&!this.byId.has(part.info.parentInstanceId))throw Error('Unknown mate '+part.id)
    }
    this.order=order;this.dagIsAcyclic=seen.size===this.parts.length
    return this
  }
  plan(id,install=false){
    const sequence=[],seen=new Set()
    const visit=key=>{
      const part=this.byId.get(key)
      if(!part)throw Error('Unknown part: '+key)
      if(seen.has(key)||part.removed!==install)return
      seen.add(key);(install?part.dependents:part.info.blockedBy).forEach(visit);sequence.push(key)
    }
    visit(id);return sequence
  }
  detach(id,install=false){
    const part=this.byId.get(id)
    if(this.plan(id,install).length!==1)return false
    part.removed=!install
    if(install)this.tray.splice(this.tray.indexOf(id),1)
    else this.tray.push(id)
    return true
  }
  active(id){return !this.byId.get(id)?.removed}
  chain(keys){
    const missing=keys.find(id=>!this.active(id))
    if(missing&&!this.broken.includes(missing))this.broken.push(missing)
    return !missing
  }
  alignOffsets(){
    const inverse=new THREE.Quaternion()
    for(const part of this.spinningOffsets){
      part.offset.copy(part.mateOffset).applyQuaternion(inverse.copy(part.support.quaternion).invert())
      part.carrier.position.copy(part.offset)
    }
  }
  setExplode(factor=0,scope='ALL',standalone=null){
    if(standalone&&!groupIds.includes(standalone))throw Error('Unknown subassembly: '+standalone)
    this.scope=scope;this.explosion=clamp(factor);this.standalone=standalone
    for(const part of this.parts){
      const {info,carrier}=part,stage=info.explodeStage,sub=info.subassemblyId
      const local=standalone===sub||scope==='SUB:'+sub
      const time=local?this.explosion:scope==='ALL'&&!standalone?(this.explosion-timing[stage-1])/(timing[stage]-timing[stage-1]):0
      const [low,high]=part.sequence,progress=smooth((time-low)/(high-low))
      part.offset.copy(local?part.local:part.axis).multiplyScalar(progress*(local?info.localExplodeDistMm:info.explodeDistMm))
      part.mateOffset?.copy(part.offset)
      carrier.position.copy(part.offset);carrier.visible=(!standalone||local)&&!part.hidden&&!part.removed
    }
    this.alignOffsets()
    this.root.updateMatrixWorld(true)
  }
  bounds(id=null){
    const bounds=new THREE.Box3(),temp=new THREE.Box3()
    for(const part of this.parts){
      if((id&&id!==part.info.subassemblyId)||!part.carrier.visible)continue
      for(const mesh of part.meshes)bounds.union(temp.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld))
    }
    return bounds
  }
}
const defaultMaterial=new THREE.MeshStandardMaterial({side:THREE.DoubleSide})
