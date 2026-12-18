import * as THREE from 'three'
import { factory, vec } from './solids.js'
import { solveKinematics, displacement, systems, rad, displays } from './kin.js'
import { palette } from './palette.js'
import { lamp } from './parts/lamp.js'
import { drum } from './parts/drum.js'
import { crate } from './parts/crate.js'
import { vending } from './parts/vending.js'
import { junction } from './parts/box.js'
import { manifold } from './parts/manifold.js'
import { barrel } from './parts/barrel.js'
import { chest } from './parts/chest.js'
import { tent } from './parts/tent.js'
import { tavern } from './parts/tavern.js'

export { solveKinematics, systems }
const makers = { vending_machine: vending, streetlamp: lamp, oil_drum: drum, ammo_crate: crate, junction_box: junction, pipe_manifold: manifold, oak_barrel: barrel, treasure_chest: chest, camp_tent: tent, tavern_table_set: tavern }
const origin = new THREE.Vector3()

function rotate(frame, pivot) {
  const [point, axis, angle] = pivot
  const rotation = new THREE.Matrix4().makeRotationAxis(vec(axis), angle)
  const center = vec(point)
  return frame.multiply(rotation.setPosition(center.clone().sub(center.applyMatrix4(rotation))))
}

export async function createModel(options = {}) {
  const root = new THREE.Group(), props = new Map(), registry = new Map(), parts = []
  const model = { root, registry, parts, props, routes: [], coaxialInsertPairs: [], cables: [], unitToMm: 1, palette: palette() }
  for (const system of systems) {
    if (!makers[system.id] || (options.only && options.only !== system.id)) continue
    const prop = { ...system, root: new THREE.Group(), parts: [], closeups: [system.focus], rest: [system.station, 0, system.depth ?? 0], explode: 0 }
    prop.root.name = prop.id
    prop.root.userData.propId = prop.id
    root.add(prop.root)
    props.set(system.id, prop)
    await makers[prop.id](factory(prop, model))
    prop.root.updateMatrixWorld(true)
    prop.bounds = new THREE.Box3().setFromObject(prop.root, true)
    for (const record of prop.parts) {
      const bounds = new THREE.Box3().setFromObject(record.frame, true)
      record.sizeMm = bounds.getSize(new THREE.Vector3()).toArray().map(value => +value.toFixed(2))
      record.material = [...record.materials].join(' / ')
      record.frame.matrixAutoUpdate = false
    }
  }
  const matrix = new THREE.Matrix4()
  function update(kin, { standalone = null, explode = 0 } = {}) {
    if (standalone === 'lineup') standalone = null
    const selection = standalone && Object.hasOwn(displays, standalone)
    if ((standalone && !selection && !props.has(standalone)) || !Number.isFinite(explode) || explode < 0 || explode > 1) return false
    for (const prop of props.values()) {
      const active = prop.id === standalone, visible = active || !standalone || prop.group === standalone
      prop.root.visible = visible
      prop.root.position.copy(active ? origin : vec(prop.rest))
      if (visible && selection) prop.root.position.z -= prop.group === 'fantasy' ? 2850 : -350
      prop.root.rotation.y = active ? 0 : prop.yaw * rad
      prop.explode = visible ? explode : 0
      for (const record of prop.parts) {
        record.object.visible = visible
        const shift = displacement(record.path, prop.explode, active)
        record.object.position.fromArray(shift)
        matrix.identity()
        if (visible && record.joint && !explode) {
          const joints = Array.isArray(record.joint) ? record.joint : [record.joint]
          for (const joint of joints) {
            rotate(matrix, kin.hinges[joint])
            if (joint === 'wheel') matrix.elements[13] += kin.lift
          }
        }
        record.frame.matrix.copy(matrix)
        record.frame.matrixWorldNeedsUpdate = true
      }
    }
    root.updateMatrixWorld(true)
    model.syncBatches?.()
    return true
  }
  model.update = update
  model.pose = ({ input = {}, standalone = null, explode = 0 } = {}) => update(solveKinematics(input), { standalone, explode })
  model.pose()
  return model
}

export const exportAuditScene = () => createModel()
