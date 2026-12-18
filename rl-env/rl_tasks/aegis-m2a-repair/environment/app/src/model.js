
import * as THREE from 'three'
import { datum, ramp, solveKinematics } from './kin.js'
import { materials, sculpt } from './geometry.js'
import { families } from './finish.js'
import { hull, suspension, tracks } from './parts/chassis.js'
import { ring, gun, bustle } from './parts/turret.js'
import { powerpack } from './parts/engine.js'
import { shell } from './parts/armor.js'
import { optics } from './parts/optics.js'

export const systems = [
  ['hull_tub','车体承力盆','Hull tub',hull], ['torsion_suspension','扭杆悬架','Suspension',suspension],
  ['tracks_drives','履带与终传','Track drive',tracks], ['turret_ring','回转座圈','Slewing ring',ring],
  ['main_gun_recoil','主炮与驻退机','Recoil group',gun], ['powerpack_v12','V12 动力包','Powerpack',powerpack],
  ['turret_bustle_ammo','尾舱弹药架','Bustle rack',bustle],
  ['armor_turret_shell','复合装甲与侧裙','Wedge armor',shell],
  ['optics_crew_hatches','观瞄与乘员工位','Crew stations',optics]
].map(([id,name,english,construct], index) => ({ id, name, english, construct, index }))
const vertical = new THREE.Vector3(0,1,0), lateral = new THREE.Vector3(1,0,0)
const yawOrigin = new THREE.Vector3(0,0,datum.ringZ), gunOrigin = new THREE.Vector3(0,datum.gunY,datum.gunZ)
const tilt = new THREE.Quaternion(), yaw = new THREE.Quaternion()
function modulePath(index, factor, standalone) {
  if (standalone) return [factor,0,0,0]
  if (index>=7) return [ramp(factor,0,.39),0,0,0]
  factor=ramp(factor,.36,1)
  const lift = ramp(factor,0,.27), liftGun = ramp(factor,.24,.53), extend = ramp(factor,.25,.52)
  switch (index) {
    case 0: return [ramp(factor,.49,1),0,0,0]
    case 1: return [ramp(factor,.38,.94),0,0,0]
    case 2: return [ramp(factor,0,.54),0,0,0]
    case 3: return [ramp(factor,.49,1),0,990*lift,0]
    case 4: return [ramp(factor,.49,1),0,990*lift+1520*liftGun,600*extend]
    case 5: return [ramp(factor,.53,1),0,980*ramp(factor,.14,.38),-2720*ramp(factor,.38,.53)]
    case 6: return [ramp(factor,.54,1),0,990*lift+1490*liftGun,-960*extend]
  }
}

export function removalOrder(parts) {
  const ids = new Map(parts.map(part => [part.instanceId,part]))
  if (ids.size !== parts.length) throw Error('重复的零件编号')
  const visited = new Set(), pending = new Set(), order = []
  function visit(id) {
    if (pending.has(id) || !ids.has(id)) throw Error(`装配依赖错误: ${id}`)
    if (visited.has(id)) return
    pending.add(id)
    ids.get(id).blockedBy.forEach(visit)
    visited.add(id)
    pending.delete(id)
    order.push(id)
  }
  ids.forEach((_,id) => visit(id))
  return order
}

function __origCreateModel() {
  const root = new THREE.Group(), surfaces = materials(), parts = [], registry = new Map(), coaxialInsertPairs = []
  root.name = 'AEGIS–M2A / P2'
  for (const system of systems) {
    let last
    const make = (id, number, name, family, pose, path = [], options = {}) => {
      last?.finish()
      if (registry.has(id)) throw Error('重复编号 ' + id)
      const object = new THREE.Group(), frame = new THREE.Group()
      object.name = id
      frame.name = name
      root.add(object)
      object.add(frame)
      const part = { id, instanceId:id, partNumber:`M2-${system.index+1}${number}`, name, family, material:families[family],
        subassemblyId:system.id, system:system.index, object, frame, pose, path, blockedBy:[], drives:[],
        joint:'固定配合', datum:'车体基准', massSource:'几何体积估算', ...options }
      registry.set(id,part)
      parts.push(part)
      last = sculpt(part, surfaces)
      return last
    }
    function mate(host,pin,axisLocal,pinRadius,insertionDepth,gap=.35) {
      coaxialInsertPairs.push({host,pin,axisLocal,pinRadius,insertionDepth,boreRadius:pinRadius+gap,withdrawalSign:1})
    }
    system.construct({ make, mate, registry })
    last?.finish()
  }
  const order = removalOrder(parts)
  const followers=parts.filter(part=>part.followId)
  for(const part of followers) {
    const host=registry.get(part.followId)
    if(!host||host.followId)throw Error('无效随动基准 '+part.followId)
    part.host=host
  }
  const model = { root, surfaces, parts, registry, coaxialInsertPairs, systems, order, unitToMm:1, externalSubassemblies:[],
    update(snapshot, options = {}) {
      const { standalone = null, explode = 0, local = null, removed = new Set(), hidden = new Set() } = options
      const scope=standalone || local
      const stages = systems.map(system => modulePath(system.index, scope && system.id !== scope ? 0 : explode, scope))
      tilt.setFromAxisAngle(lateral, -snapshot.elevation)
      yaw.setFromAxisAngle(vertical, snapshot.yaw)
      for (const part of parts) {
        const { frame, object, pose, path, instanceId, subassemblyId } = part
        const [across,height,forward,roll=0,heading=0,spin=0] = typeof pose === 'function' ? pose(snapshot) : pose
        frame.position.set(across,height,forward)
        frame.rotation.set(roll,heading,spin,'YXZ')
        if (part.elevates) {
          frame.position.sub(gunOrigin).applyQuaternion(tilt).add(gunOrigin)
          frame.quaternion.premultiply(tilt)
        }
        if (part.rotates || part.elevates) {
          frame.position.sub(yawOrigin).applyQuaternion(yaw).add(yawOrigin)
          frame.quaternion.premultiply(yaw)
        }
        object.visible = (!standalone || standalone === subassemblyId) && !hidden.has(instanceId) && !hidden.has(subassemblyId) &&
          !(options.stripShell && !standalone && part.strip)
        const [phase,dx,dy,dz] = stages[part.system]
        object.position.set(0,0,0)
        const progress = removed.has(instanceId) ? 1 : part.early && !local && !standalone ? ramp(explode,.36,1) : phase
        const route = !standalone && !local && part.globalPath ? part.globalPath : path
        const steps = typeof route === 'function' ? route(snapshot) : route
        for (const [start,end,moveX,moveY,moveZ] of steps) {
          const weight = ramp(progress,start,end)
          object.position.x += moveX * weight
          object.position.y += moveY * weight
          object.position.z += moveZ * weight
        }
        if (part.elevates) object.position.applyQuaternion(tilt)
        if (part.rotates || part.elevates) object.position.applyQuaternion(yaw)
        object.position.x += dx
        object.position.y += dy
        object.position.z += dz
      }
      for(const part of followers) {
        const host=part.host
        part.frame.position.applyQuaternion(host.frame.quaternion).add(host.frame.position)
        part.frame.quaternion.premultiply(host.frame.quaternion)
        part.object.position.applyQuaternion(host.frame.quaternion)
        if(host.subassemblyId===part.subassemblyId || !standalone && (!local || local===host.subassemblyId))part.object.position.add(host.object.position)
      }
      root.updateMatrixWorld(true)
      model.kin = snapshot
    },
    pose({input = {}, ...settings} = {}) { model.update(solveKinematics(input), settings) }
  }
  model.pose()
  return model
}

function __origExportAuditScene() {
  return createModel()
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
  const shift = 120;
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
