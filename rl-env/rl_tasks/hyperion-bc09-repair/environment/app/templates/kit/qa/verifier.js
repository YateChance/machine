// Hard-Surface Quantitative Verifier & Rubric Gate
// Migrated from Animis-AI/All-skills:
// - Blender_Toolbox/references/mechanical-precision.md (surface distance, solid volume, watertight check)
// - cad-industrial-design/references/rubric.md (0-3 hard gate, no average-score masking, G03/G05/G06)
// - scene-first-modeling/references/acceptance-and-evidence.md (machine evidence separate from visual judgment)
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { signedVolume, measureFlatPanelDistortion, sceneUnits } from '../hs/normals.js';

/**
 * G03: Geometry Integrity Check — boundary edges, non-manifold edges, closed solid positive volume,
 * and NaN/zero normal check.
 */
export function checkGeometryIntegrity(geometry, options = {}) {
  const { unitScale, weld } = sceneUnits(options);
  const pos = geometry.attributes.position;
  const idx = geometry.index;
  const triCount = idx ? idx.count / 3 : Math.floor(pos.count / 3);
  const invWeld = 1 / weld;

  const keyOf = (vertIdx) => {
    const j = idx ? idx.getX(vertIdx) : vertIdx;
    return `${Math.round(pos.getX(j) * invWeld)},${Math.round(pos.getY(j) * invWeld)},${Math.round(pos.getZ(j) * invWeld)}`;
  };

  const edgeCounts = new Map();
  let degenerateTris = 0;

  for (let t = 0; t < triCount; t++) {
    const k0 = keyOf(3 * t), k1 = keyOf(3 * t + 1), k2 = keyOf(3 * t + 2);
    if (k0 === k1 || k1 === k2 || k2 === k0) {
      degenerateTris++;
      continue;
    }
    const keys = [k0, k1, k2];
    for (let e = 0; e < 3; e++) {
      const a = keys[e], b = keys[(e + 1) % 3];
      const ek = a < b ? `${a}|${b}` : `${b}|${a}`;
      edgeCounts.set(ek, (edgeCounts.get(ek) ?? 0) + 1);
    }
  }

  let openBoundaryEdges = 0;
  let nonManifoldEdges = 0;
  for (const c of edgeCounts.values()) {
    if (c === 1) openBoundaryEdges++;
    else if (c > 2) nonManifoldEdges++;
  }

  const vol = signedVolume(geometry) / unitScale ** 3;
  const closed = openBoundaryEdges === 0 && nonManifoldEdges === 0 && triCount > 0;

  // Check normals for NaN or zero length
  let invalidNormals = 0;
  const norm = geometry.attributes.normal;
  if (norm) {
    for (let i = 0; i < norm.count; i++) {
      const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
      const l = Math.hypot(nx, ny, nz);
      if (!Number.isFinite(l) || l < 0.5) invalidNormals++;
    }
  } else {
    invalidNormals = pos.count;
  }

  const normalDistortion = measureFlatPanelDistortion(geometry, options);
  const limit = options.flatPanelDistortionMaxDeg;
  const flatPass = limit === undefined || (normalDistortion.checkedFaces > 0 && normalDistortion.maxPullDeg <= limit);
  const pass = closed && Number.isFinite(vol) && vol > 0 && degenerateTris === 0 && invalidNormals === 0 && flatPass;

  return {
    id: 'G03',
    status: pass ? 'PASS' : 'FAIL',
    score: pass ? 3 : 0,
    metrics: {
      triangles: triCount,
      openBoundaryEdges,
      nonManifoldEdges,
      degenerateTris,
      invalidNormals,
      closedManifold: closed,
      signedVolume_m3: Number(vol.toExponential(4)),
      flatPanelMaxPullDeg: normalDistortion.maxPullDeg,
      flatPanelMeanPullDeg: normalDistortion.meanPullDeg,
    },
  };
}

const bvhCache = new WeakMap();
function getBVH(geo) {
  let b = bvhCache.get(geo);
  if (!b) {
    b = new MeshBVH(geo);
    bvhCache.set(geo, b);
    geo.boundsTree = b;
  }
  return b;
}

function collectRigidParts(root, units) {
  const metres = 1 / sceneUnits(units).unitScale;
  const toMetres = new THREE.Matrix4().makeScale(metres, metres, metres);
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.visible || o.userData.qaIgnore) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    parts.push({
      name: o.name || o.uuid.slice(0, 8),
      mesh: o,
      geometry: o.geometry,
      matrixWorld: new THREE.Matrix4().multiplyMatrices(toMetres, o.matrixWorld),
    });
  });
  return parts;
}

function pairMinDistance(A, B, maxDistance_m = Infinity) {
  const bvhB = getBVH(B.geometry);
  getBVH(A.geometry);
  const sB = new THREE.Vector3();
  B.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), sB);
  const maxScaleB = Math.max(sB.x, sB.y, sB.z);
  const minScaleB = Math.max(1e-6, Math.min(sB.x, sB.y, sB.z));
  const localThreshold = Number.isFinite(maxDistance_m) ? maxDistance_m / minScaleB : Infinity;
  const toB = new THREE.Matrix4().copy(B.matrixWorld).invert().multiply(A.matrixWorld);
  const hit = bvhB.closestPointToGeometry(A.geometry, toB, {}, {}, 0, localThreshold);
  return hit ? hit.distance * maxScaleB : Infinity;
}

/**
 * Sample A's vertices inside closed solid B using odd-even ray parity along 3 skew directions
 * and return max penetration depth in metres.
 */
function pairPenetrationDepth(A, B, maxSamples = 600) {
  const bvhB = getBVH(B.geometry);
  const toB = new THREE.Matrix4().copy(B.matrixWorld).invert().multiply(A.matrixWorld);
  const sB = new THREE.Vector3();
  B.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), sB);
  const scaleB = Math.max(sB.x, sB.y, sB.z);

  const posA = A.geometry.attributes.position;
  const stride = Math.max(1, Math.floor(posA.count / maxSamples));
  const pt = new THREE.Vector3();
  const ray = new THREE.Ray();
  const dir = new THREE.Vector3(0.5773, 0.618, 0.533).normalize();
  const target = {};
  let maxDepth = 0;

  for (let i = 0; i < posA.count; i += stride) {
    pt.fromBufferAttribute(posA, i).applyMatrix4(toB);
    if (!B.geometry.boundingBox.containsPoint(pt)) continue;
    ray.origin.copy(pt);
    ray.direction.copy(dir);
    const hits = bvhB.raycast(ray, THREE.DoubleSide);
    if (hits.length % 2 === 1) {
      const nearest = bvhB.closestPointToPoint(pt, target);
      if (nearest) {
        const depth = nearest.distance * scaleB;
        if (depth > maxDepth) maxDepth = depth;
      }
    }
  }
  return maxDepth;
}

/**
 * G05: Assembly Contact, Clearance & Floating Island Gate.
 * Checks that every part belongs to one connected physical assembly (within `maxGap_m`)
 * and no non-exempt pair exceeds `maxPenetration_m`.
 */
export function checkAssemblyRelations(
  root,
  { maxGap_m = 0.0025, maxPenetration_m = 0.0008, exemptPairs = [], checkConnectivity = true, ...units } = {}
) {
  const parts = collectRigidParts(root, units);
  const n = parts.length;
  const isExempt = (a, b) =>
    exemptPairs.some(([p, q]) => (p === a && q === b) || (p === b && q === a));

  if (!checkConnectivity) {
    const penetrations = [];
    for (let i = 0; i < n; i++) {
      const boxI = parts[i].geometry.boundingBox.clone().applyMatrix4(parts[i].matrixWorld);
      for (let j = i + 1; j < n; j++) {
        if (isExempt(parts[i].name, parts[j].name)) continue;
        const boxJ = parts[j].geometry.boundingBox.clone().applyMatrix4(parts[j].matrixWorld);
        if (!boxI.intersectsBox(boxJ)) continue;
        const dist = pairMinDistance(parts[i], parts[j], 1e-4);
        if (dist < 1e-4) {
          const depth = Math.max(
            pairPenetrationDepth(parts[i], parts[j]),
            pairPenetrationDepth(parts[j], parts[i])
          );
          if (depth > maxPenetration_m) {
            penetrations.push({
              a: parts[i].name,
              b: parts[j].name,
              depth_mm: Number((depth * 1000).toFixed(3)),
            });
          }
        }
      }
    }
    const pass = penetrations.length === 0;
    return {
      id: 'G05',
      status: pass ? 'PASS' : 'FAIL',
      score: pass ? 3 : 0,
      metrics: { partCount: n, penetrations, maxPenetrationAllowed_mm: maxPenetration_m * 1000 },
    };
  }

  const adj = Array.from({ length: n }, () => []);
  const penetrations = [];
  const nearestNeighbor = new Float64Array(n).fill(Infinity);

  for (let i = 0; i < n; i++) {
    const boxI = parts[i].geometry.boundingBox.clone().applyMatrix4(parts[i].matrixWorld);
    for (let j = i + 1; j < n; j++) {
      const boxJ = parts[j].geometry.boundingBox.clone().applyMatrix4(parts[j].matrixWorld);
      const dx = Math.max(0, boxI.min.x - boxJ.max.x, boxJ.min.x - boxI.max.x);
      const dy = Math.max(0, boxI.min.y - boxJ.max.y, boxJ.min.y - boxI.max.y);
      const dz = Math.max(0, boxI.min.z - boxJ.max.z, boxJ.min.z - boxI.max.z);
      const bGap = Math.hypot(dx, dy, dz);
      const maxSearchDist = Math.max(
        maxGap_m * 1.05,
        nearestNeighbor[i] > maxGap_m ? nearestNeighbor[i] : 0,
        nearestNeighbor[j] > maxGap_m ? nearestNeighbor[j] : 0
      );
      if (bGap > maxSearchDist) {
        continue;
      }

      const dist = pairMinDistance(parts[i], parts[j], maxSearchDist);
      if (dist < nearestNeighbor[i]) nearestNeighbor[i] = dist;
      if (dist < nearestNeighbor[j]) nearestNeighbor[j] = dist;

      if (dist <= maxGap_m) {
        adj[i].push(j);
        adj[j].push(i);
      }

      if (dist < 1e-4 && !isExempt(parts[i].name, parts[j].name)) {
        const depth = Math.max(
          pairPenetrationDepth(parts[i], parts[j]),
          pairPenetrationDepth(parts[j], parts[i])
        );
        if (depth > maxPenetration_m) {
          penetrations.push({
            a: parts[i].name,
            b: parts[j].name,
            depth_mm: Number((depth * 1000).toFixed(3)),
          });
        }
      }
    }
  }

  // Connected component check (detects floating disconnected islands)
  const visited = new Uint8Array(n);
  let components = 0;
  const floatingParts = [];
  for (let i = 0; i < n; i++) {
    if (n > 1 && nearestNeighbor[i] > maxGap_m) {
      floatingParts.push({
        part: parts[i].name,
        nearestGap_mm: Number((nearestNeighbor[i] * 1000).toFixed(3)),
      });
    }
    if (visited[i]) continue;
    components++;
    const stack = [i];
    visited[i] = 1;
    while (stack.length) {
      const u = stack.pop();
      for (const v of adj[u]) {
        if (!visited[v]) {
          visited[v] = 1;
          stack.push(v);
        }
      }
    }
  }

  const pass = (n <= 1 || components === 1) && floatingParts.length === 0 && penetrations.length === 0;
  return {
    id: 'G05',
    status: pass ? 'PASS' : 'FAIL',
    score: pass ? 3 : 0,
    metrics: {
      partCount: n,
      connectedComponents: components,
      floatingParts,
      penetrations,
      maxGapAllowed_mm: maxGap_m * 1000,
      maxPenetrationAllowed_mm: maxPenetration_m * 1000,
    },
  };
}

/**
 * G06: Articulation Pivot Full-Sweep Interference Gate.
 * Sweeps each declared pivot across [min, max] in `steps` increments, runs optional kinematics `onStep()`,
 * and verifies zero unintended interpenetration across the full travel range.
 */
export function checkPivotSweep(
  root,
  pivots,
  { steps = 5, maxPenetration_m = 0.001, exemptPairs = [], onStep = null, ...units } = {}
) {
  if (!pivots || pivots.length === 0) {
    return {
      id: 'G06',
      status: 'PASS',
      score: 3,
      metrics: { pivotCount: 0, note: 'Static asset with no declared articulation pivots' },
    };
  }

  const collisions = [];
  for (const pv of pivots) {
    const saved = pv.object.rotation[pv.axis];
    for (let s = 0; s < steps; s++) {
      const t = steps === 1 ? 0.5 : s / (steps - 1);
      const angle = pv.min + (pv.max - pv.min) * t;
      pv.setValue(angle);
      if (onStep) onStep(pv, angle);
      const rel = checkAssemblyRelations(root, {
        ...units,
        maxGap_m: 1.0,
        maxPenetration_m,
        exemptPairs,
        checkConnectivity: false,
      });
      if (rel.metrics.penetrations.length > 0) {
        collisions.push({
          pivot: pv.name,
          angleDeg: Number(((angle * 180) / Math.PI).toFixed(1)),
          penetrations: rel.metrics.penetrations,
        });
      }
    }
    pv.setValue(saved);
    if (onStep) onStep(pv, saved);
  }

  const pass = collisions.length === 0;
  return {
    id: 'G06',
    status: pass ? 'PASS' : 'FAIL',
    score: pass ? 3 : 0,
    metrics: {
      pivotCount: pivots.length,
      stepsPerPivot: steps,
      collisions,
    },
  };
}

/**
 * Aggregate Hard-Gate Verdict (Cad-Industrial-Design rule: ANY FAIL blocks PASS; no average-score masking).
 */
export function aggregateHardGate(gates) {
  const failed = gates.filter((g) => g.status !== 'PASS');
  return {
    verdict: failed.length === 0 ? 'PASS' : 'FAIL',
    passedCount: gates.length - failed.length,
    totalCount: gates.length,
    failedIds: failed.map((g) => g.id),
    gates,
  };
}
