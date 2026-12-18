import * as THREE from 'three'
import {smooth,axes} from './rig.js'

export const stages=[[0,.2],[.2,.42],[.42,.65],[.65,.85],[.85,1]]
const worldPoint=(item,origin=item.origin)=>origin.clone().applyMatrix4(item.node.parent.matrixWorld)
const ghostMaterial=new THREE.MeshBasicMaterial({color:0x00dbef,transparent:true,opacity:.42,depthTest:false,depthWrite:false,side:THREE.DoubleSide})
const ghostWire=new THREE.LineBasicMaterial({color:0x00cfea,transparent:true,opacity:.93,depthTest:false,depthWrite:false})
const edgeCache=new WeakMap()
export function edges(geometry) {
  if(!edgeCache.has(geometry))edgeCache.set(geometry,new THREE.EdgesGeometry(geometry,28))
  return edgeCache.get(geometry)
}

export function assembly(model,view,state) {
  const {parts,rig,byId,removed}=model
  const helpers=new THREE.Group(),ghost=new THREE.Group()
  const trace=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineDashedMaterial({color:0x377ab7,dashSize:3,gapSize:2,transparent:true,opacity:.63}))
  trace.frustumCulled=false
  view.scene.add(helpers)
  helpers.add(trace,ghost)
  function ghostFor(item) {
    ghost.clear()
    if(!item)return
    ghost.position.copy(worldPoint(item))
    item.node.parent.getWorldQuaternion(ghost.quaternion)
    for(const source of item.meshes) {
      const copy=new THREE.Mesh(source.geometry,ghostMaterial)
      copy.position.copy(source.position);copy.quaternion.copy(source.quaternion)
      copy.add(new THREE.LineSegments(edges(copy.geometry),ghostWire))
      copy.renderOrder=5
      ghost.add(copy)
    }
  }
  function reset(item) {
    item.node.position.copy(item.origin)
    item.node.scale.setScalar(1)
    item.node.visible=!item.hidden&&(!state.isolate||state.isolate===item.meta.instanceId)
  }
  function refresh() {
    const paths=[]
    const lines=(from,to)=>paths.push(...from.toArray(),...to.toArray())
    const tray=[...removed],ready=tray.toReversed().filter(id=>!model.required(id).length)
    const next=ready.includes(state.selected)?state.selected:ready[0]
    state.ready=next
    const service=state.mode==='disassemble'
    ghostFor(service&&next?byId.get(next):null)
    rig.root.updateMatrixWorld(true)
    for(const [index,item] of parts.entries()) {
      const {meta,node,direction,origin,center}=item
      reset(item)
      const key=meta.instanceId
      if(state.flat) {
        const slot=new THREE.Vector3((index%23-11)*35,Math.floor(index/23)*-35+245,0)
        const fit=26/Math.max(...meta.dimensions_mm)
        node.scale.setScalar(fit)
        node.position.copy(node.parent.worldToLocal(slot)).addScaledVector(center,-fit)
        continue
      }
      if(removed.has(key)) {
        node.visible=service&&!item.hidden&&key===next
        if(node.visible) {
          const socket=worldPoint(item)
          node.position.addScaledVector(direction,meta.distance_mm+26)
          lines(socket,worldPoint(item,node.position))
        }
        continue
      }
      if(state.mode!=='exploded')continue
      const scope=meta.subassemblyId
      if(state.scope!=='ALL'&&state.scope!=='SUB:'+scope&&!(state.scope==='TOOL'&&(scope==='bevel_wrist'||scope.startsWith('finger_'))))continue
      const factor=state.explode,progress=smooth(factor,...stages[meta.stage-1])
      const from=worldPoint(item)
      const base=from.clone()
      if(scope.startsWith('finger_')) {
        const digit=rig.digits.find(entry=>entry.id===scope)
        base.addScaledVector(axes.y.clone().transformDirection(digit.spread.matrixWorld),87*smooth(factor,.2,.6))
        base.addScaledVector(axes.x.clone().transformDirection(digit.spread.matrixWorld),67*smooth(factor,.64,1))
      }
      if(scope==='gyro_core') base.y+=67*smooth(factor,.22,.62)
      if(scope==='bevel_wrist')base.x+=39*smooth(factor,.65,.96)
      if(scope==='forearm_boom')base.y+=43*smooth(factor,.57,1)
      if(scope==='slew_turret'&&key!=='base_flange')base.y+=24*smooth(factor,.7,1)
      node.position.copy(node.parent.worldToLocal(base.clone())).addScaledVector(direction,progress*meta.distance_mm)
      if(state.guides) {
        if(base.distanceTo(from)>1&&['housing','mount','link','slider'].includes(meta.category))lines(from,base)
        if(progress>0) lines(base,worldPoint(item,node.position))
      }
    }
    trace.geometry.dispose()
    trace.geometry=new THREE.BufferGeometry()
    trace.geometry.setAttribute('position',new THREE.Float32BufferAttribute(paths,3))
    trace.visible=paths.length>0
    if(trace.visible)trace.computeLineDistances()
    rig.root.updateMatrixWorld(true)
  }
  function animate(id,install,ms) {
    const item=byId.get(id),{node,origin,direction,meta}=item
    node.visible=true
    const camera=view.active
    const tray=new THREE.Vector3(.84,-.64,0).unproject(camera)
    const target=worldPoint(item)
    const point=camera.position.clone().lerp(tray,camera.position.distanceTo(target)/camera.position.distanceTo(tray))
    const end=node.parent.worldToLocal(point)
    const clearance=origin.clone().addScaledVector(direction,meta.distance_mm)
    const start=performance.now()
    return new Promise(resolve=>{
      function update(now) {
        const time=Math.min(1,(now-start)/ms),phase=install?1-time:time
        const transfer=smooth(phase,.42,1)
        node.position.copy(origin).lerp(clearance,smooth(phase,0,.42)).lerp(end,transfer)
        node.position.y+=Math.sin(Math.PI*transfer)*45
        node.scale.setScalar(1-.82*transfer)
        view.render()
        if(time<1)requestAnimationFrame(update)
        else {reset(item);resolve()}
      }
      requestAnimationFrame(update)
    })
  }
  return {refresh,animate,helpers}
}
