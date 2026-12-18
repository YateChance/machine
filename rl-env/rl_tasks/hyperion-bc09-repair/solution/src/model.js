import * as THREE from 'three'
import { group, vec } from './geometry.js'
import { makeMaterials } from './materials.js'
import { phaseState, solveKinematics } from './kin.js'
import { skeleton } from './parts/structure.js'
import { machinery } from './parts/machinery.js'
import { drives } from './parts/drives.js'
import { topsides } from './parts/topsides.js'
import { guns } from './parts/guns.js'
import { armor } from './parts/armor.js'
import { escorts } from './parts/escorts.js'

export const systems = [
  ['keel_spine', 'Keel & frames'], ['hull_core', 'Hull structure'], ['trench_greeble', 'Machinery trench'],
  ['reactor_core', 'Fusion reactor'], ['thruster_cluster', 'Main propulsion'], ['railgun_turrets', 'Railgun turrets'],
  ['bridge_mast', 'Bridge & sensors'], ['hangar_bay', 'Hangar bay'], ['quiet_armor_plates', 'Quiet armor'],
  ['superstructure_finish', 'Outfit & point defense'], ['escort_fleet', 'Vanguard & Darts']
].map(([id, name]) => ({ id, name }))

export function createModel({ fleetMode = 'fleet' } = {}) {
  const root = new THREE.Group(), parts = [], registry = new Map(), motions = [], actuators = [], sites = [], sockets = []
  const materials = makeMaterials(), coaxialInsertPairs = []
  const definitions = new Map(), shapeIds = new Map()
  root.name = 'HYPERION-BC09'
  function move(object, ...path) {
    const rest = object.position.clone()
    object.userData.path = path
    const vectors = path.map(([stage, ...offset]) => [stage, vec(...offset)])
    motions.push(steps => {
      object.position.copy(rest)
      for (const [stage, offset] of vectors) object.position.addScaledVector(offset, steps[stage])
    })
    return object
  }
  function mount(parent, position, ...path) {
    return move(group(parent, position), ...path)
  }
  function part(parent, system, key, name, material, position = [0, 0, 0], ...path) {
    const object = mount(parent, position, ...path)
    const instanceId = system === 10 ? key : `BC09.${key}`
    if (registry.has(instanceId)) throw Error(`Duplicate key: ${instanceId}`)
    object.name = instanceId
    const subassemblyId = systems[system].id
    Object.assign(object.userData, { instanceId, subassemblyId })
    const record = { instanceId, name, material: material.name,
      object, frame: object, subassemblyId, tags: [], blockedBy: [], drives: [], path }
    registry.set(instanceId, record)
    parts.push(record)
    return object
  }
  function update(kin, { explode = 0, standalone = null, fleetMode: mode = fleetMode, armorOpacity = 1 } = {}) {
    const state = phaseState(kin, explode)
    for (const motion of motions) motion(state.steps)
    for (const actuator of actuators) actuator(state.kin, state.steps)
    for (const item of parts) item.object.visible = standalone ? item.subassemblyId === standalone :
      (mode === 'fleet' || item.subassemblyId !== 'escort_fleet') && (armorOpacity > 0 || item.subassemblyId !== 'quiet_armor_plates')
    root.updateMatrixWorld(true)
    return state.kin
  }
  const context = { root, part, mount, move, mat: materials, actuators, registry, sites, sockets, coaxialInsertPairs }
  skeleton(context)
  machinery(context)
  drives(context)
  topsides(context)
  guns(context)
  armor(context)
  escorts(context)
  update(solveKinematics())
  let meshes = 0, triangles = 0, maxFlatPanelDistortionDeg = 0, flatFaces = 0
  const pipes = []
  for (const item of parts) {
    const configuration = [item.name, item.material]
    const lineage = []
    for (let node = item.object; node && node !== root; node = node.parent) {
      if (node.userData.path?.length) lineage.unshift({ localPath: node.userData.path, rotation: node.getWorldQuaternion(new THREE.Quaternion()).toArray() })
    }
    item.explodeFrames = lineage
    item.massSource = 'Equivalent solid volume × nominal material density; excludes propellant and payload'
    item.massKg = 0
    const bounds = new THREE.Box3().setFromObject(item.object, true)
    item.sizeM = bounds.getSize(vec()).toArray()
    item.datum = item.object.getWorldPosition(vec()).toArray()
    item.volumeM3 = 0
    item.object.traverse(mesh => {
      if (!mesh.isMesh) return
      const data = mesh.geometry.userData, count = mesh.isInstancedMesh ? mesh.count : 1
      if (!shapeIds.has(mesh.geometry)) shapeIds.set(mesh.geometry, shapeIds.size + 1)
      configuration.push(shapeIds.get(mesh.geometry), mesh.material.name, count, ...mesh.position.toArray(), ...mesh.quaternion.toArray())
      const density = { titanium: 4500, steel: 7850, copper: 8960, ceramic: 3190, graphite: 1910, glass: 2450,
        void: 2740, alloy: 4430, basalt: 2900, gunmetal: 4540, anodized: 2710, orange: 2710 }[mesh.material.name] ?? 2400
      item.massKg += data.volume * count * density
      mesh.userData.instanceId = item.instanceId
      item.volumeM3 += data.volume * count
      triangles += count * mesh.geometry.attributes.position.count / 3
      meshes++
      if (data.pipeDiagnostics) pipes.push({ id: item.instanceId, ...data.pipeDiagnostics })
      if (data.distortion) {
        maxFlatPanelDistortionDeg = Math.max(maxFlatPanelDistortionDeg, data.distortion.maxPullDeg)
        flatFaces += data.distortion.checkedFaces * count
      }
    })
    const signature = configuration.join(':')
    if (!definitions.has(signature)) definitions.set(signature, `${item.instanceId.split('.')[0]}-${String(definitions.size + 1).padStart(3, '0')}`)
    item.partNumber = definitions.get(signature)
  }
  const stats = { partCount: parts.length, meshes, triangles, flatFaces, maxFlatPanelDistortionDeg, pipes }
  return { root, parts, registry, systems, materials, unitToMm: 1000, update, stats, sites, sockets, coaxialInsertPairs,
    pose({ input = {}, ...options } = {}) { return update(solveKinematics(input), options) } }
}
export function exportAuditScene() {
  return { ...createModel(), externalSubassemblies: [] }
}
