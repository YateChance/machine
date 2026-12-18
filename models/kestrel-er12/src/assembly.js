import * as THREE from 'three'
import { axes, displacement, limits, ramp, solveKinematics, scope } from './kin.js'

export const systems = [
  ['receivers','Chassis'],['bolt_controls','Controls'],['picatinny_rails','Accessory rails'],
  ['handguard','Heat shield'],['accelerator_core','Coil bank'],['barrel_muzzle','Front shroud'],
  ['energy_magazine','Power pack'],['bipod','Folding support'],['display_stand','Display stand'],
  ['optical_scope','Optic'],['scope_mount','Cantilever mount'],['pistol_grip','Grip'],['buttstock','Stock'],['micro_hardware','Hardware']
].map(([id,name])=>({id,name}))

export function assemble({ records, geometries }, materials = {}) {
  const root = new THREE.Group(), registry = new Map(), coaxialInsertPairs = []
  const proxy = new THREE.MeshStandardMaterial()
  const parts = records.map(record => {
    const object = new THREE.Group(), mesh = new THREE.Mesh(geometries[record.geometry],materials[record.material] ?? proxy)
    object.name = mesh.name = record.instanceId
    object.userData = { supportRoot: record.supportRoot, subassemblyId: record.subassemblyId }
    mesh.userData = { id: record.instanceId, turning: record.turning }
    if (record.flip) mesh.rotation.x = Math.PI
    mesh.castShadow = mesh.receiveShadow = true
    object.add(mesh); root.add(object)
    const part = { ...record, object, frame: object, mesh }
    registry.set(record.instanceId,part)
    return part
  })
  const point = new THREE.Vector3(), pivot = new THREE.Vector3(), axis = new THREE.Vector3(0,0,1)
  const opticalAxis = new THREE.Vector3(1,0,0)
  function pose({ input = {}, standalone = null, explode = 0, local = null } = {}) {
    if (!(explode>=0 && explode<=1)) throw RangeError('explode: 0..1')
    const neutral = 1-ramp(explode,0,.18)
    const requested = solveKinematics(input)
    const kin = solveKinematics(Object.fromEntries(Object.keys(limits).map(key=>[key,requested[key]*neutral])))
    for (const part of parts) {
      const { object, subassemblyId, motion } = part
      const owner=part.followId && registry.get(part.followId).subassemblyId
      const progress = local && local !== subassemblyId && local !== owner ? 0 : explode
      const offset = displacement((standalone || local===subassemblyId) && part.isolatedPath ? part.isolatedPath : part.path,progress)
      if (!standalone && !local && subassemblyId !== 'display_stand') offset[1] += 199*ramp(explode,0,.22)
      if (!standalone && !local) offset[1] += 10*ramp(explode,0,.2)
      point.fromArray(part.position)
      const moving = motion === 'leg' || motion === 'trigger'
      let rotation = 0
      if (motion === 'bolt') point.x -= kin.boltCycle
      if (motion === 'mag') point.y -= kin.magDrop
      if (motion === 'riser') point.y += kin.cheekRiser
      if (motion === 'cap') {
        rotation=kin.capAngle*part.sign
        pivot.fromArray(part.hinge)
        point.sub(pivot).applyAxisAngle(axis,rotation).add(pivot)
      }
      object.rotation.x = motion==='zoom' ? kin.zoomAngle : 0
      if (motion==='zoom') {
        pivot.set(0,scope.height,0)
        point.sub(pivot).applyAxisAngle(opticalAxis,kin.zoomAngle).add(pivot)
      }
      if (moving) {
        const center = motion === 'leg' ? axes.pivot : axes.trigger
        rotation = motion === 'leg' ? kin.leg : kin.trigger
        pivot.set(...center,0)
        point.sub(pivot).applyAxisAngle(axis,rotation).add(pivot)
      }
      if (motion === 'spring') {
        rotation = kin.spring.angle
        point.x = axes.anchor[0] + 3.15*Math.cos(rotation)
        point.y = axes.anchor[1] + 3.15*Math.sin(rotation)
        object.scale.x = (kin.spring.length-6.3) / part.springSpan
      }
      object.rotation.z = rotation
      object.position.fromArray(offset).add(point)
      object.visible = !standalone || subassemblyId === standalone
    }
    root.updateMatrixWorld(true)
    return kin
  }
  pose()
  for(const part of parts.filter(part=>part.mate)) {
    const { host, ...fit } = part.mate
    const delta = part.object.position.clone().sub(registry.get(host).object.position).toArray()
    coaxialInsertPairs.push({ host, pin:part.instanceId, axisLocal:[0,0,1], pinRadius:part.turning.outer,
      restDeltaWorld:delta, withdrawalSign:1, ...fit })
  }
  return { root, registry, parts, unitToMm:1, coaxialInsertPairs, pose, update:(input,options)=>pose({input,...options}) }
}
