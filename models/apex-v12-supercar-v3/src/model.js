import * as THREE from 'three'
import { metricGeometry, scale, add } from './geometry.js'
import { solveKinematics, smooth, clamp } from './kin.js'
import { powertrain } from './parts/powertrain.js'
import { driveline } from './parts/driveline.js'
import { wheels } from './parts/wheels.js'
import { suspension } from './parts/suspension.js'
import { structure, cockpit } from './parts/chassis.js'
import { bodywork } from './parts/bodywork.js'
import { cooling } from './parts/cooling.js'
import { fuel } from './parts/fuel.js'
import { hydraulics } from './parts/hydraulics.js'

export const systems = [
  ['powertrain_v12', 'V12 发动机', 'V12 Engine', 'ENG'],
  ['transaxle_drivetrain', '双离合变速箱', 'Transaxle', 'DCT'],
  ['front_suspension', '前悬架与转向', 'Front suspension', 'FS'],
  ['rear_suspension', '后悬架', 'Rear suspension', 'RS'],
  ['wheels_brakes', '轮毂与制动', 'Wheels & brakes', 'WH'],
  ['aero_bodywork', '气动覆盖件', 'Aero bodywork', 'BD'],
  ['monocoque_chassis', '单体壳底盘', 'Monocoque', 'CH'],
  ['cockpit_interior', '驾驶座舱', 'Cockpit', 'INT'],
  ['cooling_thermal', '冷却与热管理', 'Cooling & thermal', 'TH'],
  ['fuel_system', '中置燃油系统', 'Fuel system', 'FU'],
  ['hydraulics_electronics', '液压与电气', 'Hydraulics & electronics', 'EL']
].map(([id, name, english, code], index) => ({ id, name, english, code, index }))

const stages = [[.69, 1], [.76, 1], [.42, .65], [.42, .65], [.2, .42], [0, .2], [.85, 1], [.65, .85], [.66, 1], [.66, 1], [.66, 1]]
export const materialNames = { white: '冰川白陶瓷漆', carbon: '锻造碳纤维', silver: 'CNC 锻铝', gold: '阳极氧化铝', heat: 'Inconel 625',
  rubber: '橡胶 / Alcantara', dark: '黑色阳极铝', steel: '淬硬钢', ceramic: '碳陶瓷', glass: '夹层玻璃', lamp: '光学树脂', red: '红色透镜', leather: '半苯胺皮革', amber: '琥珀透镜',
  webbing: '聚酯纤维织带', cobalt: '钴蓝阳极铝', optic: '光学聚碳酸酯' }
const densities = { white: 1.58, carbon: 1.56, silver: 2.7, gold: 2.7, heat: 8.44, rubber: 1.12, dark: 2.7, steel: 7.83, ceramic: 2.35, glass: 2.45, leather: .42 }
const sumTravel = paths => amount => add(...paths.map(([vector, start, end]) => scale(vector, smooth(amount, start, end))))

function displacement(item, explode, local) {
  const { system } = item
  if (local) return item.path(clamp(explode), null)
  if (item.cage) return add([0, 780 * smooth(explode, .2, .33), 471 * smooth(explode, .44, .59)], item.path(smooth(explode, .33, .57)))
  if (item.truss) return add([item.truss.side * 380 * smooth(explode, .51, .62), 655 * smooth(explode, .28, .4), 0], item.path(smooth(explode, .62, .92)))
  if (item.arch) {
    const { side, front } = item.arch
    return [side * 488 * smooth(explode, .22, .39), 968 * smooth(explode, .16, .22), (front ? 1 : -1) * 288 * smooth(explode, .4, .54)]
  }
  const offset = item.path(smooth(explode, ...stages[item.doorTrim ? 5 : system]), explode)
  if (system === 1) offset[2] -= smooth(explode, .65, .69) * 650
  if (system === 0) {
    if (item.tailSection) {
      if (item.exhaustSide) return [item.exhaustSide * 74 * smooth(explode, .39, .43), 0, -1610 * smooth(explode, .43, .51)]
      const progress = smooth(explode, .23, .45)
      return add(item.path(progress), [0, 0, -1250 * smooth(explode, .32, .48)])
    }
    offset[1] += smooth(explode, .68, .75) * 565
  }
  if (system === 4) offset[0] += (item.corner[1] === 'L' ? 1 : -1) * smooth(explode, .38, .48) * 430
  if (system === 5 || item.doorTrim) offset[1] += smooth(explode, .05, .157) * 1520
  if (system === 6) offset[1] -= smooth(explode, .33, .42) * 1050
  if (system === 8 && item.flank) {
    const reservoir = /^(expansionTank|pressureCap)/.test(item.id)
    offset[0] += item.flank * ((reservoir ? 0 : smooth(explode, .3, .34) * 105) + smooth(explode, .4, .49) * (reservoir ? 1100 : 995))
    offset[1] += smooth(explode, .22, .29) * 274 + smooth(explode, .34, .4) * 536
  } else if (system === 8) {
    offset[1] += smooth(explode, .22, .32) * 880
    offset[2] += smooth(explode, .35, .57) * 1070
  }
  if (system === 7 && !item.doorTrim) {
    offset[1] += smooth(explode, .58, .65) * 529
    offset[2] += smooth(explode, .62, .69) * 262
  }
  if (system === 9) {
    offset[2] += smooth(explode, .65, .72) * 625
    offset[1] -= smooth(explode, .72, .79) * 652
  }
  if (system === 10) {
    if (item.brakeCircuit === 0 || item.brakeCircuit === 5) {
      offset[1] += smooth(explode, .18, .31) * 1335
      offset[2] += smooth(explode, .5, .62) * 990
    } else if (item.id === 'rearHarness') {
      offset[2] -= smooth(explode, .344, .375) * 72
      offset[1] -= Math.min(502, smooth(explode, .33, .42) * 1050)
      offset[0] -= smooth(explode, .57, .64) * 1160
    } else if (item.harness) {
      offset[1] -= smooth(explode, .43, .57) * 502
      offset[0] -= smooth(explode, .57, .64) * 964
    } else {
      offset[1] += smooth(explode, .35, .48) * 843
      offset[2] += smooth(explode, .5, .62) * 631
    }
  }
  if (system === 3) {
    offset[1] += smooth(explode, .61, .65) * 617
    offset[2] -= smooth(explode, .66, .74) * 925
  }
  return offset
}

export function createModel(materials = {}, builders = [powertrain, driveline, suspension, wheels, structure, cockpit, bodywork, cooling, fuel, hydraulics]) {
  const root = new THREE.Group(), parts = [], registry = new Map(), codes = new Map(), coaxialInsertPairs = []
  root.name = 'APEX V12 GT'
  const fallback = new THREE.MeshStandardMaterial()
  function part(system, id, name, english, material, vector, options = {}) {
    if (registry.has(id)) throw Error(`Duplicate part: ${id}`)
    const object = new THREE.Group(), frame = new THREE.Group(), assembly = systems[system]
    object.name = id
    object.userData.instanceId = id
    object.userData.subassemblyId = assembly.id
    frame.name = `${id}.datum`
    root.add(object)
    object.add(frame)
    const path = typeof vector === 'function' ? vector : Array.isArray(vector[0]) ? sumTravel(vector) : amount => scale(vector, smooth(amount))
    const item = { id, instanceId: id, name, nameZh: name, nameEn: english, system, subassemblyId: assembly.id, object, frame,
      material, materialName: materialNames[material], mate: 'Fastened', blockedBy: [], drives: [], path, massG: 0, ...options,
      solid(geometry, at = [0, 0, 0], rotation = [0, 0, 0], finish = material) {
        const shape = metricGeometry(geometry)
        const mesh = new THREE.Mesh(shape, materials[finish] ?? fallback)
        mesh.name = `${id}:${frame.children.length}`
        mesh.userData = { instanceId: id, materialId: finish, subassemblyId: assembly.id, turning: geometry.userData.turning }
        mesh.position.set(...at)
        mesh.rotation.set(...rotation)
        mesh.userData.restQuaternion = mesh.quaternion.toArray()
        mesh.castShadow = mesh.receiveShadow = finish !== 'glass'
        frame.add(mesh)
        item.massG += shape.userData.volume * (densities[finish] ?? 1.2) / 1000
        return mesh
      }
    }
    parts.push(item)
    registry.set(id, item)
    return item
  }
  function insert(host, pin, axis, depth, boreRadius, pinRadius) {
    coaxialInsertPairs.push({ host, pin, axis, insertionDepth: depth, boreRadius, pinRadius })
  }
  for (const build of builders) build({ root, part, registry, insert })
  const removed = new Set(), history = []
  function update(kin, { explode = 0, standalone = null, stripped = false, scope = 'ALL', flat = false, hidden = new Set(), offsets = null } = {}) {
    const brokenChains = []
    for (const item of parts) {
      const { object, frame, id, subassemblyId } = item
      const included = (!standalone || subassemblyId === standalone) && !(stripped && (item.system === 5 || item.doorTrim))
      object.visible = included && !hidden.has(id) && !removed.has(id)
      const broken = item.drives.find(driver => removed.has(driver))
      if (broken) brokenChains.push({ source: broken, downstream: id })
      else item.pose?.(frame, kin)
      const local = standalone || scope !== 'ALL'
      const amount = !local || standalone || scope === `SUB:${subassemblyId}` ? explode : 0
      object.position.set(...displacement(item, amount, local))
      if (item.system === 4 && amount && frame.rotation.y) {
        const yaw = frame.rotation.y, { x: across, z: along } = object.position
        object.position.x = across * Math.cos(yaw) + along * Math.sin(yaw)
        object.position.z = along * Math.cos(yaw) - across * Math.sin(yaw)
      }
      if (flat && item.catalog) object.position.copy(item.catalog)
      if (offsets?.has(id)) object.position.add(offsets.get(id))
    }
    root.updateMatrixWorld(true)
    return brokenChains
  }
  update(solveKinematics())
  for (const item of parts) {
    const box = new THREE.Box3().setFromObject(item.object, true)
    item.center = box.getCenter(new THREE.Vector3())
    item.dimensionsMm = box.getSize(new THREE.Vector3()).toArray().map(value => +value.toFixed(2))
    item.massG = +item.massG.toFixed(2)
    item.staticMount = !item.pose
    const type = `${item.system}:${item.nameEn}:${item.material}:${item.dimensionsMm.join('x')}`
    if (!codes.has(type)) codes.set(type, `AX-${systems[item.system].code}-${String(codes.size + 1).padStart(3, '0')}`)
    item.partNumber = codes.get(type)
    item.explodeVector = displacement(item, 1, false)
    item.localExplodeVector = displacement(item, 1, true)
    item.localExplodeDistMm = Math.hypot(...item.localExplodeVector)
    item.localExplodeAxis = scale(item.localExplodeVector, 1 / (item.localExplodeDistMm || 1))
  }
  function catalog(standalone) {
    const selected = parts.filter(item => !standalone || standalone === item.subassemblyId)
    const width = Math.sqrt(selected.reduce((sum, item) => sum + (item.dimensionsMm[0] + 80) * (item.dimensionsMm[2] + 80), 0)) * 1.55
    let left = 0, depth = 0, rowDepth = 0
    for (const item of selected.toSorted((first, second) => second.dimensionsMm[2] - first.dimensionsMm[2])) {
      const [across, height, along] = item.dimensionsMm
      if (left && left + across > width) { depth += rowDepth + 80; left = rowDepth = 0 }
      item.catalog = new THREE.Vector3(left + across / 2, height / 2, depth + along / 2).sub(item.center)
      rowDepth = Math.max(rowDepth, along)
      left += across + 80
    }
  }
  function blockers(id, standalone = null) {
    return registry.get(id).blockedBy.filter(other => !removed.has(other) && (!standalone || registry.get(other).subassemblyId === standalone))
  }
  function detach(id, standalone = null, cascade = false) {
    if (!registry.has(id) || removed.has(id)) return false
    const locked = blockers(id, standalone)
    if (locked.length && !cascade) return false
    for (const blocker of locked) detach(blocker, standalone, true)
    removed.add(id)
    history.push(id)
    return true
  }
  function attach(id = history.at(-1)) {
    if (!removed.has(id) || parts.some(item => removed.has(item.id) && item.blockedBy.includes(id))) return false
    history.splice(history.indexOf(id), 1)
    removed.delete(id)
    return true
  }
  const getBOM = () => parts.map(({ object, frame, path, solid, pose, center, catalog, ...metadata }) => ({ ...metadata, removed: removed.has(metadata.id) }))
  const summary = () => ({ total: parts.length, partNumbers: codes.size, massG: parts.reduce((sum, item) => sum + item.massG, 0),
    subassemblies: systems.map(system => ({ ...system, count: parts.filter(item => item.subassemblyId === system.id).length })) })
  return { root, parts, registry, update, getBOM, summary, removed, history, attach, detach, blockers, catalog, coaxialInsertPairs }
}
