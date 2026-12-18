// Structure-Aware Procedural Surface Baking (Build-Time, Zero External Textures):
// Precomputes per-vertex `aCurvature` (edge convexity in [-1, 1]) and `aCavityAO` (ambient occlusion in [0, 1])
// using three-mesh-bvh, so PBR shaders apply Edge Wear on real machined ridges and Grime/Oil inside real crevices.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { sceneUnits } from './normals.js';

/**
 * Bake `aCurvature` and `aCavityAO` vertex attributes onto a BufferGeometry.
 * - `aCurvature`: > 0 on convex ridges (edge wear / bare metal), < 0 in concave crevices (grime / weld heat).
 * - `aCavityAO`: 0 = deeply occluded crevice, 1 = fully exposed surface.
 */
export function bakeCurvatureAndCavity(geometry, options = {}) {
  const { unitScale, weld } = sceneUnits(options);
  const { cavityRays = 16, cavityRadius = 0.08 * unitScale, curvatureScale = 1.5 } = options;
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  if (!geo.attributes.normal) geo.computeVertexNormals();

  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const vertCount = pos.count;
  const triCount = Math.floor(vertCount / 3);
  const invWeld = 1 / weld;

  // 1. Compute per-face normals & map welded positions to unique vertex IDs
  const vertId = new Int32Array(vertCount);
  const posMap = new Map();
  const uniquePositions = [];

  for (let i = 0; i < vertCount; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = `${Math.round(x * invWeld)},${Math.round(y * invWeld)},${Math.round(z * invWeld)}`;
    let id = posMap.get(key);
    if (id === undefined) {
      id = uniquePositions.length;
      uniquePositions.push(new THREE.Vector3(x, y, z));
      posMap.set(key, id);
    }
    vertId[i] = id;
  }

  const faceNormals = new Array(triCount);
  const edgeFaces = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    a.fromBufferAttribute(pos, 3 * t);
    b.fromBufferAttribute(pos, 3 * t + 1);
    c.fromBufferAttribute(pos, 3 * t + 2);
    const fn = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    faceNormals[t] = fn;

    const ids = [vertId[3 * t], vertId[3 * t + 1], vertId[3 * t + 2]];
    for (let e = 0; e < 3; e++) {
      const u = ids[e], v = ids[(e + 1) % 3];
      if (u === v) continue;
      const key = u < v ? `${u}|${v}` : `${v}|${u}`;
      let list = edgeFaces.get(key);
      if (!list) { list = []; edgeFaces.set(key, list); }
      list.push({ tri: t, u, v });
    }
  }

  // 2. Signed dihedral curvature accumulated on welded vertices
  const uniqueCurv = new Float32Array(uniquePositions.length);
  const uniqueEdgeCount = new Uint16Array(uniquePositions.length);
  const edgeDir = new THREE.Vector3();
  const crossN = new THREE.Vector3();

  for (const list of edgeFaces.values()) {
    if (list.length !== 2) continue;
    const f0 = list[0], f1 = list[1];
    const n0 = faceNormals[f0.tri];
    const n1 = faceNormals[f1.tri];
    const dot = Math.max(-1, Math.min(1, n0.dot(n1)));
    const angle = Math.acos(dot); // [0, pi]
    if (angle < 1e-4) continue;

    // Sign check: edge direction from f0's CCW winding (u -> v)
    edgeDir.subVectors(uniquePositions[f0.v], uniquePositions[f0.u]).normalize();
    crossN.crossVectors(n0, n1);
    // Positive when n0 x n1 aligns with directed edge (convex ridge), negative when concave groove
    const sign = crossN.dot(edgeDir) >= 0 ? 1 : -1;
    const signedAngle = (sign * angle) / (Math.PI * 0.5);

    uniqueCurv[f0.u] += signedAngle;
    uniqueCurv[f0.v] += signedAngle;
    uniqueEdgeCount[f0.u]++;
    uniqueEdgeCount[f0.v]++;
  }

  const aCurvature = new Float32Array(vertCount);
  for (let i = 0; i < vertCount; i++) {
    const id = vertId[i];
    const cnt = uniqueEdgeCount[id];
    const raw = cnt > 0 ? (uniqueCurv[id] / cnt) * curvatureScale : 0;
    aCurvature[i] = Math.max(-1, Math.min(1, raw));
  }

  // 3. Deterministic Fibonacci-hemisphere BVH short-ray Cavity AO per welded vertex
  const bvh = new MeshBVH(geo);
  // Precompute Fibonacci hemisphere directions in local +Z tangent frame
  const hemiDirs = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let r = 0; r < cavityRays; r++) {
    const z = (r + 0.5) / cavityRays; // cosine-spread in (0, 1)
    const rad = Math.sqrt(Math.max(0, 1 - z * z));
    const phi = r * goldenAngle;
    hemiDirs.push(new THREE.Vector3(Math.cos(phi) * rad, Math.sin(phi) * rad, z));
  }

  // Average normal per unique vertex for stable hemisphere orientation
  const uniqueNorm = Array.from({ length: uniquePositions.length }, () => new THREE.Vector3());
  for (let i = 0; i < vertCount; i++) {
    uniqueNorm[vertId[i]].add(new THREE.Vector3(norm.getX(i), norm.getY(i), norm.getZ(i)));
  }
  for (const vn of uniqueNorm) vn.normalize();

  const uniqueAO = new Float32Array(uniquePositions.length);
  const ray = new THREE.Ray();
  const worldDir = new THREE.Vector3();
  const T = new THREE.Vector3();
  const B = new THREE.Vector3();
  const bias = options.rayBias ?? Math.max(1e-4 * unitScale, cavityRadius * 0.005);

  for (let id = 0; id < uniquePositions.length; id++) {
    const p = uniquePositions[id];
    const N = uniqueNorm[id];
    const ref = Math.abs(N.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    T.crossVectors(ref, N).normalize();
    B.crossVectors(N, T).normalize();

    ray.origin.copy(p).addScaledVector(N, bias);
    let occ = 0;
    for (let r = 0; r < cavityRays; r++) {
      const h = hemiDirs[r];
      worldDir
        .set(0, 0, 0)
        .addScaledVector(T, h.x)
        .addScaledVector(B, h.y)
        .addScaledVector(N, h.z)
        .normalize();
      ray.direction.copy(worldDir);
      const hit = bvh.raycastFirst(ray, THREE.DoubleSide, 0, cavityRadius);
      if (hit && hit.distance < cavityRadius) {
        // Closer hits occlude more strongly
        occ += 1 - hit.distance / cavityRadius;
      }
    }
    uniqueAO[id] = Math.max(0, Math.min(1, 1 - occ / cavityRays));
  }

  const aCavityAO = new Float32Array(vertCount);
  for (let i = 0; i < vertCount; i++) {
    aCavityAO[i] = uniqueAO[vertId[i]];
  }

  geo.setAttribute('aCurvature', new THREE.BufferAttribute(aCurvature, 1));
  geo.setAttribute('aCavityAO', new THREE.BufferAttribute(aCavityAO, 1));
  return geo;
}
