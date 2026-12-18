import * as THREE from 'three'
import { createFactory, follow, joinFeatures, makeMaterials, materials, spin } from './geometry.js'
import { design, rad, solveKinematics, validateDAG } from './kin.js'
import { plant } from './parts/plant.js'
import { cabinet } from './parts/cabinet.js'
import { doors } from './parts/doors.js'
import { drawer, interior } from './parts/storage.js'
import { cooling } from './parts/cooling.js'
import { electronics, iceWater } from './parts/utilities.js'
import { stepsFor, applyPath } from './path.js'

export const systems = [
  ['cabinet_shell', '箱体与隔热层', 'ENC'], ['compressor_bay', '变频压缩机舱', 'CMP'],
  ['evaporators_piping', '双蒸发器与管路', 'EVA'], ['french_doors', '法式门与翻转中梁', 'DRS'],
  ['freezer_drawer', '冷冻抽屉与滑轨', 'FRZ'], ['interior_shelving', '搁板与果蔬盒', 'INT'],
  ['ice_water_system', '制冰与净水系统', 'ICE'], ['electronics_controls', '电控与线束', 'ECU']
].map(([id, name, code], index) => ({ id, name, code, index }))

function move(part, kin) {
  const { frame, pivot, motion, side } = part
  frame.position.set(0, 0, 0); frame.quaternion.identity()
  switch (motion) {
    case 'crank': spin(frame, pivot, 'z', kin.crankAngle); break
    case 'rod': spin(frame, [113, 154, -229], 'z', kin.piston.rodAngle, [kin.piston.pinX - 10, kin.piston.pinY, 0]); break
    case 'wrist': frame.position.x = kin.piston.wrist - 56; break
    case 'condenser': case 'fresh': case 'frozen': spin(frame, pivot, 'z', kin.fan[motion]); break
    case 'shutter': spin(frame, pivot, 'x', kin.damper); break
    case 'mullion': spin(frame, [-32, 0, 322], 'y', kin.mullion * rad); break
    case 'drawer': frame.position.z = kin.drawer; break
    case 'middle': frame.position.z = kin.middle; break
    case 'upperTray': frame.position.z = kin.drawer - kin.tray; break
    case 'gear': spin(frame, pivot, 'x', kin.gear, [0, 0, kin.middle]); break
    case 'cageInner': frame.position.z = kin.drawer * .75; break
    case 'cageOuter': frame.position.z = kin.drawer * .25; break
    case 'crisper': frame.position.z = kin.crisper; break
    case 'shelf': frame.position.z = -kin.shelf; break
    case 'ice': spin(frame, pivot, 'x', kin.ice); break
  }
  if (part.followId === 'door') follow(frame, [side * design.hingeX, 0, design.hingeZ], 'y', side * (side < 0 ? kin.left : kin.right) * rad)
}

export function createModel(palette = makeMaterials()) {
  const root = new THREE.Group(), parts = [], registry = new Map(), coaxialInsertPairs = []
  const geometry = createFactory(palette)
  const numbers = new Map()
  let system
  function part(instanceId, name, mat, spread = [0, 0, 0], options = {}) {
    if (registry.has(instanceId)) throw Error(`重复 ID ${instanceId}`)
    const object = new THREE.Group(), frame = new THREE.Group()
    object.name = instanceId; frame.name = `${instanceId}:datum`; object.add(frame); root.add(object)
    const record = { instanceId, name, mat, material: materials[mat][0], object, frame, subassemblyId: system.id,
      zone: system.code, spread, motion: 'fixed', blockedBy: [], drives: [], ...options }
    parts.push(record); registry.set(instanceId, record)
    return record
  }
  function mate(host, pin, boreRadius, pinRadius, insertionDepth, axis, withdrawalSign) {
    registry.get(pin).journal = true
    const axisLocal = ['x', 'y', 'z'].map(tag => +(axis === tag))
    coaxialInsertPairs.push({ host, pin, boreRadius, pinRadius, insertionDepth, axisLocal, withdrawalSign })
  }
  function bin(record, [across, base, depth], [width, height, length], gauge = 3, rim = 'silver') {
    const { box } = geometry
    box(record, [across, base + gauge / 2, depth], [width, gauge, length], null, gauge * .33)
    for (const side of [-1, 1]) {
      box(record, [across + side * (width - gauge) / 2, base + (height + gauge) / 2, depth], [gauge, height - gauge, length], null, gauge * .3)
      box(record, [across, base + (height + gauge) / 2, depth + side * (length - gauge) / 2], [width - 2 * gauge, height - gauge, gauge], null, gauge * .3)
      box(record, [across, base + height, depth + side * (length - gauge) / 2], [width, gauge + 1, gauge + 1], rim, 1)
    }
  }
  const api = { ...geometry, part, mate, bin }
  const build = [cabinet, plant, cooling, doors, drawer, interior, iceWater, electronics]
  build.forEach((factory, index) => { system = systems[index]; factory?.(api) })
  for (const record of parts) {
    joinFeatures(record)
    const bounds = new THREE.Box3().setFromObject(record.object), size = bounds.getSize(new THREE.Vector3())
    record.center = bounds.getCenter(new THREE.Vector3()).toArray()
    record.dimensions = size.toArray().map(value => +value.toFixed(2))
    const spec = [record.name, record.mat, ...record.dimensions].join('-')
    if (!numbers.has(spec)) numbers.set(spec, numbers.size + 1)
    record.partNumber = record.pn || `CP-${systems.find(group => group.id === record.subassemblyId).code}-${String(numbers.get(spec)).padStart(3, '0')}`
    record.datum = record.pivot || record.center
    record.localPath = stepsFor(record, true); record.globalPath = stepsFor(record, false)
    let volume = 0
    const first = new THREE.Vector3(), second = new THREE.Vector3(), third = new THREE.Vector3()
    for (const mesh of record.frame.children) {
      const position = mesh.geometry.attributes.position
      let signed = 0
      for (let corner = 0; corner < position.count; corner += 3) {
        first.fromBufferAttribute(position, corner); second.fromBufferAttribute(position, corner + 1); third.fromBufferAttribute(position, corner + 2)
        signed += first.dot(second.cross(third)) / 6
      }
      volume += Math.abs(signed) * (mesh.isInstancedMesh ? mesh.count : 1)
    }
    const density = { foam: 38, liner: 1050, clear: 1180, pp: 920, abs: 1050, rubber: 650, glass: 2500, copper: 8960, brass: 8500, alu: 2700, silver: 2700, fin: 2700, pcb: 1850 }[record.mat] || 7850
    record.massG = +(volume * density / 1e6).toFixed(2)
  }
  const order = validateDAG(parts)
  function update(kin, { standalone = null, explode = 0, scope = null, removed = new Set() } = {}) {
    for (const item of parts) {
      move(item, kin)
      const factor = removed.has(item.instanceId) ? 1 : scope && item.subassemblyId !== scope ? 0 : explode
      item.object.visible = !standalone || item.subassemblyId === standalone
      applyPath(item, factor, Boolean(standalone || scope))
    }
    root.updateMatrixWorld(true)
  }
  const pose = ({ input = {}, standalone, explode }) => update(solveKinematics(input), { standalone, explode })
  function bom() {
    return parts.map(({ object, frame, ...record }) => ({ ...record, massSource: '按几何体积和名义密度估算' }))
  }
  update(solveKinematics())
  return { root, parts, registry, coaxialInsertPairs, order, palette, update, pose, bom, unitToMm: 1, externalSubassemblies: [] }
}
export function exportAuditScene() { return createModel() }
