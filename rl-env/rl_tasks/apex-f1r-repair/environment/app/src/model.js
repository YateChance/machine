
import { createAssembly,group,instanceDetails } from './assembly.js'
import { solveKinematics } from './kin.js'
import { wheels } from './wheels.js'
import { suspension } from './suspension.js'
import { chassis } from './chassis.js'
import { floor } from './floor.js'
import { power } from './power.js'
import { cooling } from './cooling.js'
import { frontWing,rearWing } from './wings.js'
import { bodywork } from './bodywork.js'
import { configureKit } from './kit.js'

function __origCreateModel() {
  const assembly=createAssembly()
  const nominal=solveKinematics()
  chassis(assembly)
  floor(assembly)
  power(assembly)
  cooling(assembly)
  for (const state of nominal.corners) {
    const support=group(assembly.root,state.id,[0,360,state.axle],[0,state.side===1?0:Math.PI,0])
    const knuckle=wheels(assembly,state,support)
    suspension(assembly,state,support,knuckle)
  }
  frontWing(assembly);rearWing(assembly)
  bodywork(assembly)
  instanceDetails(assembly)
  assembly.update(nominal)
  configureKit(assembly)
  return assembly
}
function __origExportAuditScene() {
  const model=createModel()
  return {...model,pose({input={},standalone=null,explode=0,kit=input.kit??0}={}) { model.update(solveKinematics(input),{standalone,explode,kit}) }}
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
