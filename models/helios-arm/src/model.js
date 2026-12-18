import {createRig,modules} from './rig.js'
import {registry} from './parts.js'
import {bench,turret} from './bench.js'
import {boom} from './boom.js'
import {wrist,hand} from './wrist.js'
import {core} from './core.js'
import {Vector3} from 'three'

export function createModel(materials) {
  const rig=createRig(), model=registry(rig,materials)
  for(const populate of [bench,turret,boom,wrist,hand,core]) populate(model)
  model.finish()
  rig.root.updateMatrixWorld(true)
  const {byId,parts}=model
  const removed=new Set(),order=[],visiting=new Set(),finished=new Set(),hosts=new Map()
  rig.physicalPins=[]
  function bore(id,seat,point=[0,0,0]) {
    const part=byId.get(id)
    rig.physicalPins.push({part,seat,offset:new Vector3(...point),mesh:part.meshes[0]})
  }
  for(const stage of rig.stages) {
    const {id,index,top,bottom,length,tail,travel}=stage
    bore(index?'fore_root_pin':'j2_pin',top)
    bore(index?'fore_low_pin':'lower_pin',bottom)
    bore(index?'wrist_shaft1':'main_top_pin',top,[length,0,0])
    bore(index?'wrist_shaft-1':'main_bottom_pin',bottom,[length,0,0])
    bore(id+'_tail_pin',tail)
    bore(id+'_screw_pin',travel)
  }
  bore('pitch_pin',rig.pitch)
  for(const digit of rig.digits) {
    bore(digit.id+'_pin0',digit.crank)
    bore(digit.id+'_pin1',digit.guide)
    bore(digit.id+'_pin2',digit.crank,[digit.length,0,0])
    bore(digit.id+'_pin3',digit.guide,[digit.length,0,0])
    bore(digit.id+'_tip_pin',digit.carrier,[digit.offset+22*Math.cos(.035),-5+22*Math.sin(.035),0])
  }
  for(const {meta} of parts) hosts.set(meta.instanceId,[])
  for(const {meta} of parts)for(const prerequisite of meta.blockedBy) {
    if(!byId.has(prerequisite)) throw Error('Bad mate '+prerequisite)
    hosts.get(prerequisite).push(meta.instanceId)
  }
  function visit(id) {
    if(finished.has(id))return
    if(visiting.has(id)) throw Error('Cyclic mate '+id)
    visiting.add(id)
    byId.get(id).meta.blockedBy.forEach(visit)
    visiting.delete(id)
    order.push(id)
    finished.add(id)
  }
  for(const id of byId.keys())visit(id)
  const blocked=id=>byId.get(id).meta.blockedBy.filter(key=>!removed.has(key))
  const required=id=>hosts.get(id).filter(key=>removed.has(key))
  function plan(id,install=false) {
    const sequence=new Set()
    function step(key) {
      if(sequence.has(key)||removed.has(key)!==install)return
      const deps=install?required(key):blocked(key)
      deps.forEach(step)
      sequence.add(key)
    }
    step(id)
    return [...sequence]
  }
  function move(id,install=false) {
    if(!byId.has(id)||removed.has(id)!==install) return false
    if(install&&required(id).length||!install&&blocked(id).length)return false
    if(install)removed.delete(id)
    else removed.add(id)
    return true
  }
  function summary() {
    const count=key=>parts.reduce((totals,{meta})=>{totals[meta[key]]=(totals[meta[key]]||0)+1;return totals},{})
    const totals=count('subassemblyId')
    return {totalInstances:parts.length,uniquePartNumbers:Object.keys(count('partNumber')).length,subassemblies:Object.entries(modules).map(([id,name])=>({id,name,count:totals[id]})),installedCount:parts.length-removed.size,removedCount:removed.size,categories:count('category')}
  }
  return Object.assign(model,{order,removed,blocked,required,plan,move,summary})
}
export function auditUV(parts) {
  let faces=0,degenerate=0,meshes=0
  const examples=[]
  for(const part of parts)for(const mesh of part.meshes) {
    meshes++
    const {position,normal,uv}=mesh.geometry.attributes
    if(!uv||uv.count!==position.count||!normal.array.every(Number.isFinite)) throw Error('Invalid UV or normals: '+mesh.userData.id)
    for(let index=0;index<uv.count;index+=3) {
      faces++
      const area=(uv.getX(index+1)-uv.getX(index))*(uv.getY(index+2)-uv.getY(index))-(uv.getY(index+1)-uv.getY(index))*(uv.getX(index+2)-uv.getX(index))
      if(!(Math.abs(area)>1e-10)) {
        degenerate++
        if(!examples.includes(mesh.userData.id))examples.push(mesh.userData.id)
      }
    }
  }
  return {meshes,faces,degenerate,examples}
}
