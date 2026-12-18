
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

function __origCreateModel({ fleetMode = 'fleet' } = {}) {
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
function __origExportAuditScene() {
  return { ...createModel(), externalSubassemblies: [] }
}


// === STARTER DEFECT INJECTION (To be repaired by agent) ===
function __worldMetrics(obj) {
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let sampleVert = null;
  obj.updateMatrixWorld(true);
  obj.traverse?.((o) => {
    const p = o.isMesh && o.geometry?.attributes?.position;
    if (!p || p.count === 0) return;
    const e = o.matrixWorld.elements;
    const step = Math.max(1, Math.floor(p.count / 200));
    for (let i = 0; i < p.count; i += step) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const wx = e[0] * x + e[4] * y + e[8] * z + e[12];
      const wy = e[1] * x + e[5] * y + e[9] * z + e[13];
      const wz = e[2] * x + e[6] * y + e[10] * z + e[14];
      if (!sampleVert) sampleVert = [wx, wy, wz];
      if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
      if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
      if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
    }
  });
  if (!Number.isFinite(minX)) return null;
  const diag = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ);
  return { center: [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5], sampleVert, diag };
}

function __degradeStarterModel(m) {
  if (!m || !Array.isArray(m.parts) || m.parts.length < 6) return m;
  const shift = 0.12;
  const floatIdx = Math.floor(m.parts.length * 0.72);
  // Pick two substantial parts (by world diagonal) so smashing part B onto part A's real surface vertex always pierces
  const sized = m.parts
    .map((p, idx) => ({ idx, obj: p?.object || p?.group, met: (p?.object || p?.group) ? __worldMetrics(p.object || p.group) : null }))
    .filter((x) => x.idx !== floatIdx && x.obj?.position && x.met && x.met.diag > 0)
    .sort((a, b) => b.met.diag - a.met.diag);
  const penAIdx = sized[0]?.idx ?? Math.floor(m.parts.length * 0.15);
  const penBIdx = sized[1]?.idx ?? Math.floor(m.parts.length * 0.25);
  const floatObj0 = m.parts[floatIdx]?.object || m.parts[floatIdx]?.group;
  const floatBaseY = floatObj0?.position ? floatObj0.position.y : null;

  function applyDefects() {
    const floatObj = m.parts[floatIdx]?.object || m.parts[floatIdx]?.group;
    if (floatObj && floatObj.position && floatBaseY !== null) {
      floatObj.position.y = floatBaseY + shift;
      floatObj.updateMatrixWorld(true);
    }
    const objA = m.parts[penAIdx]?.object || m.parts[penAIdx]?.group;
    const objB = m.parts[penBIdx]?.object || m.parts[penBIdx]?.group;
    if (objA && objB && objB.position) {
      const mA = __worldMetrics(objA);
      const mB = __worldMetrics(objB);
      if (mA?.sampleVert && mB?.center) {
        const V3 = objB.position.constructor;
        const vTarget = new V3(mA.sampleVert[0], mA.sampleVert[1], mA.sampleVert[2]);
        const vCur = new V3(mB.center[0], mB.center[1], mB.center[2]);
        if (objB.parent?.worldToLocal) {
          objB.parent.worldToLocal(vTarget);
          objB.parent.worldToLocal(vCur);
        }
        objB.position.x += vTarget.x - vCur.x;
        objB.position.y += vTarget.y - vCur.y;
        objB.position.z += vTarget.z - vCur.z;
      } else if (objA.position) {
        objB.position.copy(objA.position);
      }
      objB.updateMatrixWorld(true);
    }
  }

  for (let i = 0; i < m.parts.length; i++) {
    if (Array.isArray(m.parts[i].blockedBy)) m.parts[i].blockedBy = [];
  }
  applyDefects();

  const origUpdate = m.update?.bind(m);
  if (origUpdate) {
    m.update = (kin, opts = {}) => {
      const nextOpts = opts && typeof opts.explode === 'number' ? { ...opts, explode: opts.explode * 0.08 } : opts;
      const res = origUpdate(kin, nextOpts);
      applyDefects();
      return res;
    };
  }
  const origPose = m.pose?.bind(m);
  if (origPose) {
    m.pose = (opts = {}) => {
      const nextOpts = opts && typeof opts.explode === 'number' ? { ...opts, explode: opts.explode * 0.08 } : opts;
      const res = origPose(nextOpts);
      applyDefects();
      return res;
    };
  }
  return m;
}

export function createModel(...args) {
  return __degradeStarterModel(__origCreateModel(...args));
}
export function exportAuditScene(...args) { return __degradeStarterModel(__origExportAuditScene(...args)); }
