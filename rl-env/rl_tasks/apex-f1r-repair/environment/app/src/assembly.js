import * as THREE from 'three'
import { finish,vec,machinedCrease } from './geometry.js'
import { travel } from './kin.js'
import solids from './baked/solids.json' with {type:'json'}

const stock = new Map()
export function machined(name) {
  if (!stock.has(name)) {
    const bytes=encoded=>Uint8Array.from(atob(encoded),symbol=>symbol.charCodeAt(0)).buffer
    const [vertices,indices]=solids[name]
    const geo=new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(bytes(vertices)),3))
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(indices)),1))
    geo.userData.machined=name
    geo.userData.crease=machinedCrease(name)
    stock.set(name,geo)
  }
  return stock.get(name)
}
export function group(parent,name,position=[0,0,0],rotation=[0,0,0]) {
  const node=new THREE.Group()
  node.name=name; node.position.set(...position); node.rotation.set(...rotation)
  parent.add(node)
  return node
}
export const step = (across,up=0,forward=0,start=.22,end=.9)=>[[start,end,across,up,forward]]
export function mount(parent,geometry,material,position=[0,0,0],rotation=[0,0,0]) {
  const mesh=new THREE.Mesh(finish(geometry,['floor','carbon','weave','wood','strap'].includes(material)),undefined)
  mesh.name=`${parent.name} · ${material}`
  mesh.position.set(...position); mesh.rotation.set(...rotation)
  mesh.userData.finish=material
  mesh.castShadow=true; mesh.receiveShadow=true
  parent.add(mesh)
  return mesh
}
export function align(node,start,end) {
  const delta=vec(end).sub(vec(start))
  node.position.copy(vec(start));node.quaternion.setFromUnitVectors(vec([1,0,0]),delta.normalize())
}
export function instanceDetails(model) {
  const fingerprint=new WeakMap()
  function key(mesh) {
    const geometry=mesh.geometry
    if (!fingerprint.has(geometry)) {
      const positions=geometry.attributes.position.array
      const bits=new Uint32Array(positions.buffer,positions.byteOffset,positions.length)
      let hash=2166136261
      for (const value of bits) hash=Math.imul(hash^value,16777619)
      fingerprint.set(geometry,`${hash}:${bits.length}`)
    }
    return `${mesh.userData.finish}:${fingerprint.get(geometry)}`
  }
  function batch(parent) {
    const groups=new Map()
    for (const node of parent.children) {
      if (!node.isMesh) {batch(node);continue}
      if (node.userData.turning||node.geometry.userData.machined||node.geometry.userData.pipeDiagnostics) continue
      const id=key(node)
      if (!groups.has(id)) groups.set(id,[])
      groups.get(id).push(node)
    }
    for (const nodes of groups.values()) {
      if (nodes.length<2) continue
      const first=nodes[0],vertices=first.geometry.attributes.position.array
      if (!nodes.every(node=>node.geometry.attributes.position.array.every((value,index)=>value===vertices[index]))) throw Error('Mismatched instance')
      const packed=new THREE.InstancedMesh(first.geometry,first.material,nodes.length)
      packed.name=first.name;packed.userData={...first.userData};packed.castShadow=packed.receiveShadow=true
      nodes.forEach((node,index)=>{node.updateMatrix();packed.setMatrixAt(index,node.matrix);parent.remove(node)})
      packed.computeBoundingBox();packed.computeBoundingSphere();parent.add(packed)
    }
  }
  for (const item of model.parts) batch(item.frame)
}
export function createAssembly() {
  const root=new THREE.Group(),parts=[],registry=new Map(),coaxialInsertPairs=[],bindings=[]
  root.name='APEX-F1R'
  function part(parent,system,id,name,steps,position=[0,0,0],rotation=[0,0,0],options={}) {
    if (registry.has(id)) throw Error(`Repeated instance ${id}`)
    const object=group(parent,id),frame=group(object,name,position,rotation)
    const record={object,frame,name,instanceId:id,subassemblyId:system,partNumber:options.code??id.replace(/^(FL|FR|RL|RR|L|R)-/,'').replace(/-\d+$/,''),
      blockedBy:options.blockedBy??[],drives:options.drives??[],path:steps,datum:position.slice(),source:options.source??'P1 / design estimate'}
    registry.set(id,record);parts.push(record)
    return frame
  }
  function update(kin,{explode=0,standalone=null,local=null,removed=null,kit=0}={}) {
    for (const fn of bindings) fn(kin)
    for (const entry of parts) {
      const phase=entry.source.startsWith('P1')?Math.max(0,(explode-.2)/.8):explode
      const progress=removed?.has(entry.instanceId)?1:local&&local!==entry.subassemblyId?0:phase
      entry.object.position.fromArray(travel(entry.path,progress))
      entry.object.quaternion.identity();entry.object.scale.setScalar(1)
      entry.object.visible=!standalone||standalone===entry.subassemblyId
    }
    if(kit>0) this.placeKit(kit)
    root.updateMatrixWorld(true)
  }
  return {root,parts,registry,coaxialInsertPairs,bindings,part,update,unitToMm:1}
}
