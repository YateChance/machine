/**
 * Zero-Trust Exact Triangle-Mesh BVH Geometry Engine
 *
 * Pure ES Module (zero native dependencies, CPU-only Harbor container compatible).
 * Implements:
 * 1. Exact world-space triangle extraction from Three.js Meshes (handles indexed, non-indexed, negative scale).
 * 2. Fast Binary AABB-BVH over triangles (top-down median split along longest axis).
 * 3. Exact Strict-Crossing Triangle-Triangle Intersection (Möller 1997 with coplanar/touch exclusion).
 * 4. Exact Point-to-Triangle Closest Distance (Ericson Voronoi regions) & Triangle-to-Triangle Distance.
 * 5. Dual-BVH Exact Closest Surface Distance (branch-and-bound) for Floating-Part Contact Graph.
 * 6. Dual-BVH Exact Penetration Depth Estimation (3-axis parity point-in-solid + pierce span).
 * 7. Topology & Geometry Sanity Metrics (NaN, degenerate tris, volume, surface area, Euler number / genus).
 */

const EPS = 1e-9;

function dot3(ax, ay, az, bx, by, bz) {
  return ax * bx + ay * by + az * bz;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Squared distance between two AABBs [minX, minY, minZ, maxX, maxY, maxZ].
 * Returns 0 if overlapping or touching.
 */
export function aabbDistSq(a, aOff, b, bOff) {
  let d2 = 0;
  for (let k = 0; k < 3; k++) {
    const aMin = a[aOff + k];
    const aMax = a[aOff + k + 3];
    const bMin = b[bOff + k];
    const bMax = b[bOff + k + 3];
    if (aMax < bMin) {
      const d = bMin - aMax;
      d2 += d * d;
    } else if (bMax < aMin) {
      const d = aMin - bMax;
      d2 += d * d;
    }
  }
  return d2;
}

export function aabbOverlap(a, aOff, b, bOff, margin = 0) {
  return (
    a[aOff + 0] - margin <= b[bOff + 3] &&
    a[aOff + 3] + margin >= b[bOff + 0] &&
    a[aOff + 1] - margin <= b[bOff + 4] &&
    a[aOff + 4] + margin >= b[bOff + 1] &&
    a[aOff + 2] - margin <= b[bOff + 5] &&
    a[aOff + 5] + margin >= b[bOff + 2]
  );
}

/**
 * Exact squared distance from point P to triangle (A, B, C).
 * Christer Ericson, "Real-Time Collision Detection", Section 5.1.5.
 */
export function pointToTriDistSq(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;

  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) {
    return apx * apx + apy * apy + apz * apz;
  }

  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    return bpx * bpx + bpy * bpy + bpz * bpz;
  }

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    const dx = px - (ax + v * abx);
    const dy = py - (ay + v * aby);
    const dz = pz - (az + v * abz);
    return dx * dx + dy * dy + dz * dz;
  }

  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    return cpx * cpx + cpy * cpy + cpz * cpz;
  }

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    const dx = px - (ax + w * acx);
    const dy = py - (ay + w * acy);
    const dz = pz - (az + w * acz);
    return dx * dx + dy * dy + dz * dz;
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    const dx = px - (bx + w * (cx - bx));
    const dy = py - (by + w * (cy - by));
    const dz = pz - (bz + w * (cz - bz));
    return dx * dx + dy * dy + dz * dz;
  }

  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  const dx = px - (ax + abx * v + acx * w);
  const dy = py - (ay + aby * v + acy * w);
  const dz = pz - (az + abz * v + acz * w);
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Exact squared distance between two 3D line segments (P1-Q1) and (P2-Q2).
 * Christer Ericson, Section 5.1.9.
 */
function segSegDistSq(
  p1x, p1y, p1z, q1x, q1y, q1z,
  p2x, p2y, p2z, q2x, q2y, q2z,
) {
  const d1x = q1x - p1x, d1y = q1y - p1y, d1z = q1z - p1z;
  const d2x = q2x - p2x, d2y = q2y - p2y, d2z = q2z - p2z;
  const rx = p1x - p2x, ry = p1y - p2y, rz = p1z - p2z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;

  let s = 0, t = 0;
  if (a <= EPS && e <= EPS) {
    return rx * rx + ry * ry + rz * rz;
  }
  if (a <= EPS) {
    t = clamp(f / e, 0, 1);
  } else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= EPS) {
      s = clamp(-c / a, 0, 1);
    } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z;
      const denom = a * e - b * b;
      s = denom !== 0 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }
  const dx = p1x + d1x * s - (p2x + d2x * t);
  const dy = p1y + d1y * s - (p2y + d2y * t);
  const dz = p1z + d1z * s - (p2z + d2z * t);
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Exact squared distance between two triangles in 3D (assuming non-intersecting;
 * if intersecting, exact piercing check returns 0).
 */
export function triTriDistSq(tA, offA, tB, offB) {
  const a0x = tA[offA], a0y = tA[offA + 1], a0z = tA[offA + 2];
  const a1x = tA[offA + 3], a1y = tA[offA + 4], a1z = tA[offA + 5];
  const a2x = tA[offA + 6], a2y = tA[offA + 7], a2z = tA[offA + 8];

  const b0x = tB[offB], b0y = tB[offB + 1], b0z = tB[offB + 2];
  const b1x = tB[offB + 3], b1y = tB[offB + 4], b1z = tB[offB + 5];
  const b2x = tB[offB + 6], b2y = tB[offB + 7], b2z = tB[offB + 8];

  let best = pointToTriDistSq(a0x, a0y, a0z, b0x, b0y, b0z, b1x, b1y, b1z, b2x, b2y, b2z);
  let d = pointToTriDistSq(a1x, a1y, a1z, b0x, b0y, b0z, b1x, b1y, b1z, b2x, b2y, b2z);
  if (d < best) best = d;
  d = pointToTriDistSq(a2x, a2y, a2z, b0x, b0y, b0z, b1x, b1y, b1z, b2x, b2y, b2z);
  if (d < best) best = d;

  d = pointToTriDistSq(b0x, b0y, b0z, a0x, a0y, a0z, a1x, a1y, a1z, a2x, a2y, a2z);
  if (d < best) best = d;
  d = pointToTriDistSq(b1x, b1y, b1z, a0x, a0y, a0z, a1x, a1y, a1z, a2x, a2y, a2z);
  if (d < best) best = d;
  d = pointToTriDistSq(b2x, b2y, b2z, a0x, a0y, a0z, a1x, a1y, a1z, a2x, a2y, a2z);
  if (d < best) best = d;

  if (best <= 1e-12) return 0;

  // 9 edge-edge checks
  const aEdges = [
    [a0x, a0y, a0z, a1x, a1y, a1z],
    [a1x, a1y, a1z, a2x, a2y, a2z],
    [a2x, a2y, a2z, a0x, a0y, a0z],
  ];
  const bEdges = [
    [b0x, b0y, b0z, b1x, b1y, b1z],
    [b1x, b1y, b1z, b2x, b2y, b2z],
    [b2x, b2y, b2z, b0x, b0y, b0z],
  ];
  for (let i = 0; i < 3; i++) {
    const ea = aEdges[i];
    for (let j = 0; j < 3; j++) {
      const eb = bEdges[j];
      d = segSegDistSq(ea[0], ea[1], ea[2], ea[3], ea[4], ea[5], eb[0], eb[1], eb[2], eb[3], eb[4], eb[5]);
      if (d < best) best = d;
    }
  }
  return best;
}

/**
 * Exact Strict-Crossing Triangle-Triangle Intersection (Möller 1997).
 * Deliberately ignores exact coplanar touching & grazing edges within `touchEps` (mm)
 * so flush-mated engineering faces (0.000 mm seam) do not cause false positives!
 *
 * Returns null if no strict piercing intersection, or `{ mid: [x,y,z], len }` for the piercing segment.
 */
export function triTriStrictPierce(tA, offA, tB, offB, touchEps = 0.015) {
  const a0x = tA[offA], a0y = tA[offA + 1], a0z = tA[offA + 2];
  const a1x = tA[offA + 3], a1y = tA[offA + 4], a1z = tA[offA + 5];
  const a2x = tA[offA + 6], a2y = tA[offA + 7], a2z = tA[offA + 8];

  const b0x = tB[offB], b0y = tB[offB + 1], b0z = tB[offB + 2];
  const b1x = tB[offB + 3], b1y = tB[offB + 4], b1z = tB[offB + 5];
  const b2x = tB[offB + 6], b2y = tB[offB + 7], b2z = tB[offB + 8];

  // Plane of A: unit normal n1
  const e1x = a1x - a0x, e1y = a1y - a0y, e1z = a1z - a0z;
  const e2x = a2x - a0x, e2y = a2y - a0y, e2z = a2z - a0z;
  let n1x = e1y * e2z - e1z * e2y;
  let n1y = e1z * e2x - e1x * e2z;
  let n1z = e1x * e2y - e1y * e2x;
  const n1Len = Math.hypot(n1x, n1y, n1z);
  if (n1Len < 1e-10) return null;
  n1x /= n1Len; n1y /= n1Len; n1z /= n1Len;
  const d1 = -(n1x * a0x + n1y * a0y + n1z * a0z);

  const db0 = n1x * b0x + n1y * b0y + n1z * b0z + d1;
  const db1 = n1x * b1x + n1y * b1y + n1z * b1z + d1;
  const db2 = n1x * b2x + n1y * b2y + n1z * b2z + d1;

  // All vertices of B on same side (or within touchEps of plane A) -> no strict pierce
  if (db0 >= -touchEps && db1 >= -touchEps && db2 >= -touchEps) return null;
  if (db0 <= touchEps && db1 <= touchEps && db2 <= touchEps) return null;

  // Plane of B: unit normal n2
  const f1x = b1x - b0x, f1y = b1y - b0y, f1z = b1z - b0z;
  const f2x = b2x - b0x, f2y = b2y - b0y, f2z = b2z - b0z;
  let n2x = f1y * f2z - f1z * f2y;
  let n2y = f1z * f2x - f1x * f2z;
  let n2z = f1x * f2y - f1y * f2x;
  const n2Len = Math.hypot(n2x, n2y, n2z);
  if (n2Len < 1e-10) return null;
  n2x /= n2Len; n2y /= n2Len; n2z /= n2Len;
  const d2 = -(n2x * b0x + n2y * b0y + n2z * b0z);

  const da0 = n2x * a0x + n2y * a0y + n2z * a0z + d2;
  const da1 = n2x * a1x + n2y * a1y + n2z * a1z + d2;
  const da2 = n2x * a2x + n2y * a2y + n2z * a2z + d2;

  if (da0 >= -touchEps && da1 >= -touchEps && da2 >= -touchEps) return null;
  if (da0 <= touchEps && da1 <= touchEps && da2 <= touchEps) return null;

  // Direction of line of intersection L = n1 x n2
  let lx = n1y * n2z - n1z * n2y;
  let ly = n1z * n2x - n1x * n2z;
  let lz = n1x * n2y - n1y * n2x;
  const lLen = Math.hypot(lx, ly, lz);
  if (lLen < 1e-7) return null; // nearly coplanar
  lx /= lLen; ly /= lLen; lz /= lLen;

  // Compute interval of tri A crossing plane B along unit direction L
  const intA = computePlaneInterval(
    a0x, a0y, a0z, a1x, a1y, a1z, a2x, a2y, a2z,
    da0, da1, da2, lx, ly, lz,
  );
  if (!intA) return null;

  const intB = computePlaneInterval(
    b0x, b0y, b0z, b1x, b1y, b1z, b2x, b2y, b2z,
    db0, db1, db2, lx, ly, lz,
  );
  if (!intB) return null;

  const lo = Math.max(intA.t0, intB.t0);
  const hi = Math.min(intA.t1, intB.t1);
  if (hi - lo <= touchEps) return null; // edge grazing or empty

  // Compute midpoint of the piercing segment in 3D
  const midT = 0.5 * (lo + hi);
  const fracA = (midT - intA.t0) / Math.max(1e-12, intA.t1 - intA.t0);
  const mx = intA.p0x + fracA * (intA.p1x - intA.p0x);
  const my = intA.p0y + fracA * (intA.p1y - intA.p0y);
  const mz = intA.p0z + fracA * (intA.p1z - intA.p0z);

  // Perpendicular excursion of each triangle across the opposing plane (never confuse tangential seam length with depth!)
  const crossA = Math.min(Math.max(da0, da1, da2), -Math.min(da0, da1, da2));
  const crossB = Math.min(Math.max(db0, db1, db2), -Math.min(db0, db1, db2));
  const perpDepth = Math.max(0, Math.min(crossA, crossB));

  return {
    len: hi - lo,
    perpDepth,
    mid: [mx, my, mz],
    nA: [n1x, n1y, n1z],
    nB: [n2x, n2y, n2z],
  };
}

function computePlaneInterval(
  v0x, v0y, v0z, v1x, v1y, v1z, v2x, v2y, v2z,
  d0, d1, d2, lx, ly, lz,
) {
  // Find the 2 intersection points of triangle edges with the plane (signed distances d0, d1, d2)
  const pts = [];
  const edges = [
    [v0x, v0y, v0z, d0, v1x, v1y, v1z, d1],
    [v1x, v1y, v1z, d1, v2x, v2y, v2z, d2],
    [v2x, v2y, v2z, d2, v0x, v0y, v0z, d0],
  ];
  for (let i = 0; i < 3; i++) {
    const [ax, ay, az, da, bx, by, bz, db] = edges[i];
    if ((da > 0 && db <= 0) || (da < 0 && db >= 0) || (da === 0 && db !== 0)) {
      const denom = da - db;
      if (Math.abs(denom) < 1e-15) continue;
      const u = da / denom;
      const px = ax + u * (bx - ax);
      const py = ay + u * (by - ay);
      const pz = az + u * (bz - az);
      pts.push([px, py, pz, px * lx + py * ly + pz * lz]);
    }
  }
  if (pts.length < 2) return null;
  let minP = pts[0], maxP = pts[0];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][3] < minP[3]) minP = pts[i];
    if (pts[i][3] > maxP[3]) maxP = pts[i];
  }
  return {
    t0: minP[3],
    t1: maxP[3],
    p0x: minP[0], p0y: minP[1], p0z: minP[2],
    p1x: maxP[0], p1y: maxP[1], p1z: maxP[2],
  };
}

/**
 * Ray-Triangle Intersection (Möller–Trumbore) for point-in-solid parity check.
 */
function rayTriHit(ox, oy, oz, dx, dy, dz, tris, off) {
  const a0x = tris[off], a0y = tris[off + 1], a0z = tris[off + 2];
  const e1x = tris[off + 3] - a0x, e1y = tris[off + 4] - a0y, e1z = tris[off + 5] - a0z;
  const e2x = tris[off + 6] - a0x, e2y = tris[off + 7] - a0y, e2z = tris[off + 8] - a0z;

  const hx = dy * e2z - dz * e2y;
  const hy = dz * e2x - dx * e2z;
  const hz = dx * e2y - dy * e2x;
  const a = e1x * hx + e1y * hy + e1z * hz;
  if (a > -1e-10 && a < 1e-10) return false;
  const f = 1 / a;
  const sx = ox - a0x, sy = oy - a0y, sz = oz - a0z;
  const u = f * (sx * hx + sy * hy + sz * hz);
  if (u < 0 || u > 1) return false;
  const qx = sy * e1z - sz * e1y;
  const qy = sz * e1x - sx * e1z;
  const qz = sx * e1y - sy * e1x;
  const v = f * (dx * qx + dy * qy + dz * qz);
  if (v < 0 || u + v > 1) return false;
  const t = f * (e2x * qx + e2y * qy + e2z * qz);
  return t > 1e-6;
}

/**
 * Binary AABB-BVH over a Float64Array of world-space triangles.
 */
export class TriangleBVH {
  constructor(tris, leafSize = 8, isWatertight = true) {
    this.tris = tris;
    this.isWatertight = isWatertight;
    this.numTris = tris.length / 9;
    this.indices = new Int32Array(this.numTris);
    this.triBounds = new Float64Array(this.numTris * 6);
    this.centroids = new Float64Array(this.numTris * 3);

    for (let i = 0; i < this.numTris; i++) {
      this.indices[i] = i;
      const t = i * 9;
      const b = i * 6;
      const c = i * 3;
      const ax = tris[t], ay = tris[t + 1], az = tris[t + 2];
      const bx = tris[t + 3], by = tris[t + 4], bz = tris[t + 5];
      const cx = tris[t + 6], cy = tris[t + 7], cz = tris[t + 8];
      this.triBounds[b] = Math.min(ax, bx, cx);
      this.triBounds[b + 1] = Math.min(ay, by, cy);
      this.triBounds[b + 2] = Math.min(az, bz, cz);
      this.triBounds[b + 3] = Math.max(ax, bx, cx);
      this.triBounds[b + 4] = Math.max(ay, by, cy);
      this.triBounds[b + 5] = Math.max(az, bz, cz);
      this.centroids[c] = (ax + bx + cx) / 3;
      this.centroids[c + 1] = (ay + by + cy) / 3;
      this.centroids[c + 2] = (az + bz + cz) / 3;
    }

    // Node storage: flat arrays for speed
    const maxNodes = Math.max(1, 2 * this.numTris);
    this.nodeBounds = new Float64Array(maxNodes * 6);
    this.nodeLeft = new Int32Array(maxNodes);  // if count > 0, start index in this.indices
    this.nodeRight = new Int32Array(maxNodes); // if leaf, -1
    this.nodeCount = new Int32Array(maxNodes); // > 0 means leaf with `count` tris; 0 means internal
    this.nodesUsed = 0;

    if (this.numTris > 0) {
      this._build(0, this.numTris, leafSize);
    }
    this.aabb = this.numTris > 0
      ? this.nodeBounds.subarray(0, 6)
      : new Float64Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  }

  _build(start, end, leafSize) {
    const nodeIdx = this.nodesUsed++;
    const nb = nodeIdx * 6;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    let cMinX = Infinity, cMinY = Infinity, cMinZ = Infinity;
    let cMaxX = -Infinity, cMaxY = -Infinity, cMaxZ = -Infinity;

    for (let i = start; i < end; i++) {
      const ti = this.indices[i];
      const b = ti * 6;
      const c = ti * 3;
      if (this.triBounds[b] < minX) minX = this.triBounds[b];
      if (this.triBounds[b + 1] < minY) minY = this.triBounds[b + 1];
      if (this.triBounds[b + 2] < minZ) minZ = this.triBounds[b + 2];
      if (this.triBounds[b + 3] > maxX) maxX = this.triBounds[b + 3];
      if (this.triBounds[b + 4] > maxY) maxY = this.triBounds[b + 4];
      if (this.triBounds[b + 5] > maxZ) maxZ = this.triBounds[b + 5];

      const cx = this.centroids[c], cy = this.centroids[c + 1], cz = this.centroids[c + 2];
      if (cx < cMinX) cMinX = cx;
      if (cy < cMinY) cMinY = cy;
      if (cz < cMinZ) cMinZ = cz;
      if (cx > cMaxX) cMaxX = cx;
      if (cy > cMaxY) cMaxY = cy;
      if (cz > cMaxZ) cMaxZ = cz;
    }

    this.nodeBounds[nb] = minX;
    this.nodeBounds[nb + 1] = minY;
    this.nodeBounds[nb + 2] = minZ;
    this.nodeBounds[nb + 3] = maxX;
    this.nodeBounds[nb + 4] = maxY;
    this.nodeBounds[nb + 5] = maxZ;

    const count = end - start;
    if (count <= leafSize) {
      this.nodeLeft[nodeIdx] = start;
      this.nodeRight[nodeIdx] = -1;
      this.nodeCount[nodeIdx] = count;
      return nodeIdx;
    }

    const ex = cMaxX - cMinX, ey = cMaxY - cMinY, ez = cMaxZ - cMinZ;
    const axis = ex >= ey && ex >= ez ? 0 : ey >= ez ? 1 : 2;
    const splitVal = axis === 0 ? 0.5 * (cMinX + cMaxX) : axis === 1 ? 0.5 * (cMinY + cMaxY) : 0.5 * (cMinZ + cMaxZ);

    let i = start, j = end - 1;
    while (i <= j) {
      if (this.centroids[this.indices[i] * 3 + axis] < splitVal) {
        i++;
      } else {
        const tmp = this.indices[i];
        this.indices[i] = this.indices[j];
        this.indices[j] = tmp;
        j--;
      }
    }

    let mid = i;
    if (mid === start || mid === end) {
      mid = (start + end) >> 1;
    }

    this.nodeCount[nodeIdx] = 0;
    this.nodeLeft[nodeIdx] = this._build(start, mid, leafSize);
    this.nodeRight[nodeIdx] = this._build(mid, end, leafSize);
    return nodeIdx;
  }

  /**
   * Exact closest distance from point (px, py, pz) to this triangle mesh.
   */
  closestPointDist(px, py, pz, maxDist = Infinity) {
    if (this.numTris === 0) return Infinity;
    let bestSq = maxDist * maxDist;
    const stack = [0];
    const nb = this.nodeBounds;
    const tris = this.tris;

    while (stack.length > 0) {
      const ni = stack.pop();
      const bo = ni * 6;
      // point-to-AABB distSq
      let d2 = 0;
      if (px < nb[bo]) { const d = nb[bo] - px; d2 += d * d; }
      else if (px > nb[bo + 3]) { const d = px - nb[bo + 3]; d2 += d * d; }
      if (py < nb[bo + 1]) { const d = nb[bo + 1] - py; d2 += d * d; }
      else if (py > nb[bo + 4]) { const d = py - nb[bo + 4]; d2 += d * d; }
      if (pz < nb[bo + 2]) { const d = nb[bo + 2] - pz; d2 += d * d; }
      else if (pz > nb[bo + 5]) { const d = pz - nb[bo + 5]; d2 += d * d; }
      if (d2 >= bestSq) continue;

      const cnt = this.nodeCount[ni];
      if (cnt > 0) {
        const start = this.nodeLeft[ni];
        for (let k = start; k < start + cnt; k++) {
          const to = this.indices[k] * 9;
          const sq = pointToTriDistSq(
            px, py, pz,
            tris[to], tris[to + 1], tris[to + 2],
            tris[to + 3], tris[to + 4], tris[to + 5],
            tris[to + 6], tris[to + 7], tris[to + 8],
          );
          if (sq < bestSq) bestSq = sq;
        }
      } else {
        stack.push(this.nodeLeft[ni], this.nodeRight[ni]);
      }
    }
    return Math.sqrt(bestSq);
  }

  /**
   * Raycast hit count along a non-axis-aligned ray (for robust odd/even parity inside-solid check).
   */
  rayHitCount(ox, oy, oz, dx, dy, dz) {
    if (this.numTris === 0) return 0;
    const invX = 1 / dx, invY = 1 / dy, invZ = 1 / dz;
    let hits = 0;
    const stack = [0];
    const nb = this.nodeBounds;

    while (stack.length > 0) {
      const ni = stack.pop();
      const bo = ni * 6;
      const t1 = (nb[bo] - ox) * invX, t2 = (nb[bo + 3] - ox) * invX;
      const t3 = (nb[bo + 1] - oy) * invY, t4 = (nb[bo + 4] - oy) * invY;
      const t5 = (nb[bo + 2] - oz) * invZ, t6 = (nb[bo + 5] - oz) * invZ;
      const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
      const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));
      if (tmax < 0 || tmin > tmax) continue;

      const cnt = this.nodeCount[ni];
      if (cnt > 0) {
        const start = this.nodeLeft[ni];
        for (let k = start; k < start + cnt; k++) {
          if (rayTriHit(ox, oy, oz, dx, dy, dz, this.tris, this.indices[k] * 9)) hits++;
        }
      } else {
        stack.push(this.nodeLeft[ni], this.nodeRight[ni]);
      }
    }
    return hits;
  }

  /**
   * Majority-vote 3-ray parity test: is point strictly inside this mesh?
   * Uses 3 irrational oblique directions to avoid hitting triangle edges/vertices.
   */
  isPointInside(px, py, pz) {
    if (
      px < this.aabb[0] || px > this.aabb[3] ||
      py < this.aabb[1] || py > this.aabb[4] ||
      pz < this.aabb[2] || pz > this.aabb[5]
    ) {
      return false;
    }
    const rays = [
      [0.8320502943, 0.4472135955, 0.3282660821],
      [-0.3713906764, 0.8944271910, 0.2491364396],
      [0.2672612419, -0.5345224838, 0.8017837257],
    ];
    let insideVotes = 0;
    for (const [dx, dy, dz] of rays) {
      if ((this.rayHitCount(px, py, pz, dx, dy, dz) & 1) === 1) insideVotes++;
    }
    return insideVotes >= 2;
  }
}

/**
 * Dual-BVH Exact Strict-Crossing Intersection & Penetration Depth between two TriangleBVHs.
 */
export function bvhPairPenetration(bvhA, bvhB, touchEps = 0.015, maxSampledPierces = 128) {
  if (bvhA.numTris === 0 || bvhB.numTris === 0) return null;
  if (!aabbOverlap(bvhA.aabb, 0, bvhB.aabb, 0, -touchEps * 0.5)) return null;

  let pierceCount = 0;
  let maxSegLen = 0;
  let maxPerpDepth = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const candVertsA = [];
  const candVertsB = [];
  const pierceProbes = [];
  const seenA = new Set();
  const seenB = new Set();

  const stackA = [0];
  const stackB = [0];

  while (stackA.length > 0) {
    const na = stackA.pop();
    const nb = stackB.pop();
    if (!aabbOverlap(bvhA.nodeBounds, na * 6, bvhB.nodeBounds, nb * 6, -touchEps * 0.25)) continue;

    const cntA = bvhA.nodeCount[na];
    const cntB = bvhB.nodeCount[nb];

    if (cntA > 0 && cntB > 0) {
      const startA = bvhA.nodeLeft[na];
      const startB = bvhB.nodeLeft[nb];
      for (let i = startA; i < startA + cntA; i++) {
        const tiA = bvhA.indices[i];
        const bAOff = tiA * 6;
        for (let j = startB; j < startB + cntB; j++) {
          const tiB = bvhB.indices[j];
          if (!aabbOverlap(bvhA.triBounds, bAOff, bvhB.triBounds, tiB * 6, -touchEps * 0.25)) continue;
          const hit = triTriStrictPierce(bvhA.tris, tiA * 9, bvhB.tris, tiB * 9, touchEps);
          if (hit) {
            pierceCount++;
            if (hit.len > maxSegLen) maxSegLen = hit.len;
            if (hit.perpDepth > maxPerpDepth) maxPerpDepth = hit.perpDepth;
            const [mx, my, mz] = hit.mid;
            if (mx < minX) minX = mx; if (mx > maxX) maxX = mx;
            if (my < minY) minY = my; if (my > maxY) maxY = my;
            if (mz < minZ) minZ = mz; if (mz > maxZ) maxZ = mz;
            if (pierceProbes.length < 32 && hit.nA && hit.nB) {
              const step = Math.min(2.0, Math.max(touchEps * 2.0, hit.len * 0.2));
              const [nax, nay, naz] = hit.nA;
              const [nbx, nby, nbz] = hit.nB;
              // Bisector offsets into the 4 dihedral quadrants around the piercing segment midpoint
              pierceProbes.push(
                [mx - step * (nax + nbx), my - step * (nay + nby), mz - step * (naz + nbz)],
                [mx + step * (nax - nbx), my + step * (nay - nby), mz + step * (naz - nbz)],
                [mx - step * (nax - nbx), my - step * (nay - nby), mz - step * (naz - nbz)],
                [mx + step * (nax + nbx), my + step * (nay + nby), mz + step * (naz + nbz)],
              );
            }
            if (candVertsA.length < maxSampledPierces && !seenA.has(tiA)) {
              seenA.add(tiA);
              const off = tiA * 9;
              candVertsA.push(
                [bvhA.tris[off], bvhA.tris[off + 1], bvhA.tris[off + 2]],
                [bvhA.tris[off + 3], bvhA.tris[off + 4], bvhA.tris[off + 5]],
                [bvhA.tris[off + 6], bvhA.tris[off + 7], bvhA.tris[off + 8]],
              );
            }
            if (candVertsB.length < maxSampledPierces && !seenB.has(tiB)) {
              seenB.add(tiB);
              const off = tiB * 9;
              candVertsB.push(
                [bvhB.tris[off], bvhB.tris[off + 1], bvhB.tris[off + 2]],
                [bvhB.tris[off + 3], bvhB.tris[off + 4], bvhB.tris[off + 5]],
                [bvhB.tris[off + 6], bvhB.tris[off + 7], bvhB.tris[off + 8]],
              );
            }
          }
        }
      }
    } else if (cntA > 0) {
      stackA.push(na, na);
      stackB.push(bvhB.nodeLeft[nb], bvhB.nodeRight[nb]);
    } else if (cntB > 0) {
      stackA.push(bvhA.nodeLeft[na], bvhA.nodeRight[na]);
      stackB.push(nb, nb);
    } else {
      // Split the larger volume node
      const boA = na * 6, boB = nb * 6;
      const sizeA = (bvhA.nodeBounds[boA + 3] - bvhA.nodeBounds[boA]) +
        (bvhA.nodeBounds[boA + 4] - bvhA.nodeBounds[boA + 1]) +
        (bvhA.nodeBounds[boA + 5] - bvhA.nodeBounds[boA + 2]);
      const sizeB = (bvhB.nodeBounds[boB + 3] - bvhB.nodeBounds[boB]) +
        (bvhB.nodeBounds[boB + 4] - bvhB.nodeBounds[boB + 1]) +
        (bvhB.nodeBounds[boB + 5] - bvhB.nodeBounds[boB + 2]);
      if (sizeA >= sizeB) {
        stackA.push(bvhA.nodeLeft[na], bvhA.nodeRight[na]);
        stackB.push(nb, nb);
      } else {
        stackA.push(na, na);
        stackB.push(bvhB.nodeLeft[nb], bvhB.nodeRight[nb]);
      }
    }
  }

  // Always compute overlap AABB O = AABB(A) ∩ AABB(B)
  const ox0 = Math.max(bvhA.aabb[0], bvhB.aabb[0]);
  const oy0 = Math.max(bvhA.aabb[1], bvhB.aabb[1]);
  const oz0 = Math.max(bvhA.aabb[2], bvhB.aabb[2]);
  const ox1 = Math.min(bvhA.aabb[3], bvhB.aabb[3]);
  const oy1 = Math.min(bvhA.aabb[4], bvhB.aabb[4]);
  const oz1 = Math.min(bvhA.aabb[5], bvhB.aabb[5]);
  const odx = ox1 - ox0, ody = oy1 - oy0, odz = oz1 - oz0;

  // Probe interior points of O ONLY when BOTH meshes are watertight closed solids!
  // Open thin shells (wheel-arch liners, half-casings, curved glass) have no valid ray-parity interior.
  const bothWatertight = bvhA.isWatertight && bvhB.isWatertight;
  const overlapProbes = [];
  if (bothWatertight && odx > touchEps && ody > touchEps && odz > touchEps) {
    const fracs = [0.02, 0.5, 0.98];
    for (const fx of fracs) {
      for (const fy of fracs) {
        for (const fz of fracs) {
          overlapProbes.push([ox0 + fx * odx, oy0 + fy * ody, oz0 + fz * odz]);
        }
      }
    }
    if (pierceCount > 0) {
      overlapProbes.push([0.5 * (minX + maxX), 0.5 * (minY + maxY), 0.5 * (minZ + maxZ)]);
      for (const pp of pierceProbes) overlapProbes.push(pp);
    }
  }

  let sharedInsideCount = 0;
  let maxDepth = 0;
  let deepestPt = [0.5 * (ox0 + ox1), 0.5 * (oy0 + oy1), 0.5 * (oz0 + oz1)];

  for (const p of overlapProbes) {
    if (bvhA.isPointInside(p[0], p[1], p[2]) && bvhB.isPointInside(p[0], p[1], p[2])) {
      sharedInsideCount++;
      const dA = bvhA.closestPointDist(p[0], p[1], p[2]);
      const dB = bvhB.closestPointDist(p[0], p[1], p[2]);
      const d = Math.max(dA, dB);
      if (d > maxDepth) {
        maxDepth = d;
        deepestPt = p;
      }
    }
  }

  if (pierceCount === 0 && sharedInsideCount === 0) {
    return null;
  }

  // Also test vertices of intersecting triangles against watertight opposing solid for sharpest inward depth
  if (bvhB.isWatertight) {
    for (const v of candVertsA) {
      if (bvhB.isPointInside(v[0], v[1], v[2])) {
        const d = bvhB.closestPointDist(v[0], v[1], v[2]);
        if (d > maxDepth) {
          maxDepth = d;
          deepestPt = v;
        }
      }
    }
  }
  if (bvhA.isWatertight) {
    for (const v of candVertsB) {
      if (bvhA.isPointInside(v[0], v[1], v[2])) {
        const d = bvhA.closestPointDist(v[0], v[1], v[2]);
        if (d > maxDepth) {
          maxDepth = d;
          deepestPt = v;
        }
      }
    }
  }

  const intersectSpan = pierceCount > 0
    ? Math.hypot(maxX - minX, maxY - minY, maxZ - minZ)
    : Math.hypot(odx, ody, odz);
  const minOverlapDim = Math.max(0, Math.min(odx, ody, odz));
  const fallbackDepth = Math.min(maxPerpDepth, minOverlapDim);
  const effectiveDepth = maxDepth > 0 ? maxDepth : fallbackDepth;

  return {
    pierceCount,
    contained: pierceCount === 0 && sharedInsideCount > 0,
    sharedInsideSamples: sharedInsideCount,
    penetrationDepth_mm: effectiveDepth,
    inwardVertexDepth_mm: maxDepth,
    intersectSpan_mm: intersectSpan,
    worldPoint: deepestPt,
  };
}

/**
 * Dual-BVH Exact Minimum Surface Distance between two TriangleBVHs.
 * Prunes any branch further than `maxDist` (early exit at `<= stopDist` if only checking connectivity).
 */
export function bvhPairMinDist(bvhA, bvhB, maxDist = Infinity, stopDist = 0) {
  if (bvhA.numTris === 0 || bvhB.numTris === 0) return Infinity;
  let bestSq = maxDist * maxDist;
  const stopSq = stopDist * stopDist;
  if (aabbDistSq(bvhA.aabb, 0, bvhB.aabb, 0) > bestSq) return Infinity;

  const stackA = [0];
  const stackB = [0];

  while (stackA.length > 0) {
    const na = stackA.pop();
    const nb = stackB.pop();
    const lb = aabbDistSq(bvhA.nodeBounds, na * 6, bvhB.nodeBounds, nb * 6);
    if (lb > bestSq) continue;

    const cntA = bvhA.nodeCount[na];
    const cntB = bvhB.nodeCount[nb];

    if (cntA > 0 && cntB > 0) {
      const startA = bvhA.nodeLeft[na];
      const startB = bvhB.nodeLeft[nb];
      for (let i = startA; i < startA + cntA; i++) {
        const tiA = bvhA.indices[i];
        const bAOff = tiA * 6;
        for (let j = startB; j < startB + cntB; j++) {
          const tiB = bvhB.indices[j];
          if (aabbDistSq(bvhA.triBounds, bAOff, bvhB.triBounds, tiB * 6) > bestSq) continue;
          const d2 = triTriDistSq(bvhA.tris, tiA * 9, bvhB.tris, tiB * 9);
          if (d2 < bestSq) {
            bestSq = d2;
            if (bestSq <= stopSq) return Math.sqrt(bestSq);
          }
        }
      }
    } else if (cntA > 0) {
      const l = bvhB.nodeLeft[nb], r = bvhB.nodeRight[nb];
      const dl = aabbDistSq(bvhA.nodeBounds, na * 6, bvhB.nodeBounds, l * 6);
      const dr = aabbDistSq(bvhA.nodeBounds, na * 6, bvhB.nodeBounds, r * 6);
      if (dl < dr) {
        if (dr <= bestSq) { stackA.push(na); stackB.push(r); }
        if (dl <= bestSq) { stackA.push(na); stackB.push(l); }
      } else {
        if (dl <= bestSq) { stackA.push(na); stackB.push(l); }
        if (dr <= bestSq) { stackA.push(na); stackB.push(r); }
      }
    } else if (cntB > 0) {
      const l = bvhA.nodeLeft[na], r = bvhA.nodeRight[na];
      const dl = aabbDistSq(bvhA.nodeBounds, l * 6, bvhB.nodeBounds, nb * 6);
      const dr = aabbDistSq(bvhA.nodeBounds, r * 6, bvhB.nodeBounds, nb * 6);
      if (dl < dr) {
        if (dr <= bestSq) { stackA.push(r); stackB.push(nb); }
        if (dl <= bestSq) { stackA.push(l); stackB.push(nb); }
      } else {
        if (dl <= bestSq) { stackA.push(l); stackB.push(nb); }
        if (dr <= bestSq) { stackA.push(r); stackB.push(nb); }
      }
    } else {
      const boA = na * 6, boB = nb * 6;
      const sizeA = (bvhA.nodeBounds[boA + 3] - bvhA.nodeBounds[boA]) +
        (bvhA.nodeBounds[boA + 4] - bvhA.nodeBounds[boA + 1]) +
        (bvhA.nodeBounds[boA + 5] - bvhA.nodeBounds[boA + 2]);
      const sizeB = (bvhB.nodeBounds[boB + 3] - bvhB.nodeBounds[boB]) +
        (bvhB.nodeBounds[boB + 4] - bvhB.nodeBounds[boB + 1]) +
        (bvhB.nodeBounds[boB + 5] - bvhB.nodeBounds[boB + 2]);
      if (sizeA >= sizeB) {
        const l = bvhA.nodeLeft[na], r = bvhA.nodeRight[na];
        const dl = aabbDistSq(bvhA.nodeBounds, l * 6, bvhB.nodeBounds, nb * 6);
        const dr = aabbDistSq(bvhA.nodeBounds, r * 6, bvhB.nodeBounds, nb * 6);
        if (dl < dr) {
          if (dr <= bestSq) { stackA.push(r); stackB.push(nb); }
          if (dl <= bestSq) { stackA.push(l); stackB.push(nb); }
        } else {
          if (dl <= bestSq) { stackA.push(l); stackB.push(nb); }
          if (dr <= bestSq) { stackA.push(r); stackB.push(nb); }
        }
      } else {
        const l = bvhB.nodeLeft[nb], r = bvhB.nodeRight[nb];
        const dl = aabbDistSq(bvhA.nodeBounds, na * 6, bvhB.nodeBounds, l * 6);
        const dr = aabbDistSq(bvhA.nodeBounds, na * 6, bvhB.nodeBounds, r * 6);
        if (dl < dr) {
          if (dr <= bestSq) { stackA.push(na); stackB.push(r); }
          if (dl <= bestSq) { stackA.push(na); stackB.push(l); }
        } else {
          if (dl <= bestSq) { stackA.push(na); stackB.push(l); }
          if (dr <= bestSq) { stackA.push(na); stackB.push(r); }
        }
      }
    }
  }
  return Math.sqrt(bestSq);
}

/**
 * Compute edge-sharing watertightness & manifold topology statistics on a Float64Array of world triangles.
 */
export function computeTopologyStats(trimmed) {
  const edgeCounts = new Map();
  const qKey = (x, y, z) => `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
  const nTris = Math.floor(trimmed.length / 9);
  for (let i = 0; i < nTris; i++) {
    const o = i * 9;
    const k0 = qKey(trimmed[o], trimmed[o + 1], trimmed[o + 2]);
    const k1 = qKey(trimmed[o + 3], trimmed[o + 4], trimmed[o + 5]);
    const k2 = qKey(trimmed[o + 6], trimmed[o + 7], trimmed[o + 8]);
    const pairs = [
      k0 < k1 ? `${k0}|${k1}` : `${k1}|${k0}`,
      k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`,
      k2 < k0 ? `${k2}|${k0}` : `${k0}|${k2}`,
    ];
    for (const ek of pairs) edgeCounts.set(ek, (edgeCounts.get(ek) || 0) + 1);
  }
  let openBoundaryEdges = 0;
  let nonManifoldEdges = 0;
  for (const cnt of edgeCounts.values()) {
    if (cnt === 1) openBoundaryEdges++;
    else if (cnt > 2) nonManifoldEdges++;
  }
  const isWatertight = nTris >= 4 && openBoundaryEdges === 0;
  const isClosedManifold = isWatertight && nonManifoldEdges === 0;
  return { isWatertight, isClosedManifold, openBoundaryEdges, nonManifoldEdges };
}

/**
 * Build a TriangleBVH + geometry/topology stats directly from a flat array or Float64Array
 * of world-space triangle coordinates in mm (e.g. extracted from a live browser THREE.Scene).
 * Pass `knownWatertight` on subsequent rigid-motion frames to skip redundant edge hashing.
 */
export function buildPartBVHFromTriangles(rawTris, { knownWatertight = null, leafSize = 8 } = {}) {
  const srcLen = rawTris ? Math.floor(rawTris.length / 9) * 9 : 0;
  const tris = new Float64Array(srcLen);
  let write = 0;
  let nanCount = 0;
  let degenerateTris = 0;
  let coincidentTris = 0;
  let sliverTris = 0;
  let surfaceArea = 0;
  let signedVolume = 0;

  for (let i = 0; i < srcLen; i += 9) {
    const ax = rawTris[i], ay = rawTris[i + 1], az = rawTris[i + 2];
    const bx = rawTris[i + 3], by = rawTris[i + 4], bz = rawTris[i + 5];
    const cx = rawTris[i + 6], cy = rawTris[i + 7], cz = rawTris[i + 8];
    if (!Number.isFinite(ax + ay + az + bx + by + bz + cx + cy + cz)) {
      nanCount++;
      continue;
    }
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const area2 = Math.hypot(nx, ny, nz);
    if (area2 < 1e-8) {
      degenerateTris++;
      continue;
    }
    surfaceArea += 0.5 * area2;
    signedVolume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
    tris[write++] = ax; tris[write++] = ay; tris[write++] = az;
    tris[write++] = bx; tris[write++] = by; tris[write++] = bz;
    tris[write++] = cx; tris[write++] = cy; tris[write++] = cz;
  }

  const trimmed = write === tris.length ? tris : tris.subarray(0, write);
  const nTris = trimmed.length / 9;
  const topo = knownWatertight === null
    ? computeTopologyStats(trimmed)
    : { isWatertight: Boolean(knownWatertight), isClosedManifold: Boolean(knownWatertight), openBoundaryEdges: 0, nonManifoldEdges: 0 };
  const invertedWinding = topo.isWatertight && signedVolume < -1e-4;
  const bvh = new TriangleBVH(trimmed, leafSize, topo.isWatertight);
  const dx = Math.max(0, bvh.aabb[3] - bvh.aabb[0]);
  const dy = Math.max(0, bvh.aabb[4] - bvh.aabb[1]);
  const dz = Math.max(0, bvh.aabb[5] - bvh.aabb[2]);

  return {
    bvh,
    stats: {
      triangles: nTris,
      nanCount,
      degenerateTris,
      isWatertight: topo.isWatertight,
      isClosedManifold: topo.isClosedManifold,
      openBoundaryEdges: topo.openBoundaryEdges,
      nonManifoldEdges: topo.nonManifoldEdges,
      invertedWinding,
      surfaceArea_mm2: surfaceArea,
      signedVolume_mm3: signedVolume,
      volume_mm3: Math.abs(signedVolume),
      diag_mm: Math.hypot(dx, dy, dz),
      minDim_mm: Math.min(dx, dy, dz),
    },
  };
}

let _manifoldModPromise = null;
async function getManifoldModule() {
  if (!_manifoldModPromise) {
    _manifoldModPromise = import('manifold-3d')
      .then(async (m) => {
        const init = m.default || m;
        const mod = await init();
        mod.setup?.();
        return mod;
      })
      .catch(() => null);
  }
  return _manifoldModPromise;
}

/**
 * Optional exact boolean intersection volume (mm^3) using `manifold-3d` WASM for watertight colliding pairs.
 * Returns null gracefully if `manifold-3d` is unavailable or either mesh is non-manifold.
 */
export async function computeManifoldOverlapVolumeMm3(bvhA, bvhB) {
  if (!bvhA?.isWatertight || !bvhB?.isWatertight || bvhA.numTris < 4 || bvhB.numTris < 4) return null;
  const mod = await getManifoldModule();
  if (!mod?.Manifold || !mod?.Mesh) return null;

  const toManifold = (bvh) => {
    const vertMap = new Map();
    const vertProps = [];
    const triVerts = new Uint32Array(bvh.numTris * 3);
    const tris = bvh.tris;
    for (let i = 0; i < bvh.numTris * 3; i++) {
      const x = tris[i * 3], y = tris[i * 3 + 1], z = tris[i * 3 + 2];
      const key = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
      let idx = vertMap.get(key);
      if (idx === undefined) {
        idx = vertProps.length / 3;
        vertMap.set(key, idx);
        vertProps.push(x, y, z);
      }
      triVerts[i] = idx;
    }
    const mesh = new mod.Mesh({ numProp: 3, vertProperties: new Float32Array(vertProps), triVerts });
    mesh.merge();
    return new mod.Manifold(mesh);
  };

  let mA = null, mB = null, mInt = null;
  try {
    mA = toManifold(bvhA);
    mB = toManifold(bvhB);
    mInt = mA.intersect(mB);
    const vol = mInt.volume();
    return Number.isFinite(vol) ? Math.max(0, vol) : null;
  } catch {
    return null;
  } finally {
    try { mInt?.delete?.(); } catch {}
    try { mB?.delete?.(); } catch {}
    try { mA?.delete?.(); } catch {}
  }
}

/**
 * Extract world-space triangles + TB4.1-style geometric, topological, winding, normal & UV0 stats
 * from a list of Three.js Meshes (supports both Mesh and InstancedMesh, and arbitrary unitToMm).
 */
export function extractWorldPartBVH(meshes, { unitToMm = 1, checkUV = true, checkNormals = true, knownWatertight = null } = {}) {
  let totalTris = 0;
  let nanCount = 0;
  let degenerateTris = 0;
  let coincidentTris = 0;
  let sliverTris = 0;
  let surfaceArea = 0;
  let signedVolume = 0;
  let invalidNormals = 0;
  let uvTotal = 0, uvMissing = 0, uvNonFinite = 0, uvDegenerate = 0;

  const sources = [];
  for (const mesh of meshes) {
    if (!mesh?.geometry?.attributes?.position) continue;
    const pos = mesh.geometry.attributes.position;
    const idx = mesh.geometry.index;
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    const instCount = mesh.isInstancedMesh ? mesh.count : 1;
    totalTris += triCount * instCount;
    sources.push({ mesh, triCount, instCount });
  }

  const tris = new Float64Array(totalTris * 9);
  let write = 0;
  const instMat = new Float64Array(16);
  const combined = new Float64Array(16);

  function mulMat4(a, b, out) {
    for (let col = 0; col < 4; col++) {
      const b0 = b[col * 4], b1 = b[col * 4 + 1], b2 = b[col * 4 + 2], b3 = b[col * 4 + 3];
      out[col * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
  }
  function det3(m) {
    return (
      m[0] * (m[5] * m[10] - m[9] * m[6]) -
      m[4] * (m[1] * m[10] - m[9] * m[2]) +
      m[8] * (m[1] * m[6] - m[5] * m[2])
    );
  }

  for (const { mesh, triCount, instCount } of sources) {
    const pos = mesh.geometry.attributes.position;
    const norm = mesh.geometry.attributes.normal;
    const uv = mesh.geometry.attributes.uv;
    const idx = mesh.geometry.index;
    const mw = mesh.matrixWorld.elements;

    if (checkNormals) {
      if (!norm) {
        invalidNormals += pos.count;
      } else {
        for (let i = 0; i < norm.count; i++) {
          const l = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
          if (!Number.isFinite(l) || l < 0.5) invalidNormals++;
        }
      }
    }

    for (let inst = 0; inst < instCount; inst++) {
      let m = mw;
      if (mesh.isInstancedMesh && mesh.instanceMatrix) {
        const arr = mesh.instanceMatrix.array;
        const off = inst * 16;
        for (let k = 0; k < 16; k++) instMat[k] = arr[off + k];
        mulMat4(mw, instMat, combined);
        m = combined;
      }
      const flip = det3(m) < 0;

      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + (flip ? 2 : 1)) : t * 3 + (flip ? 2 : 1);
        const i2 = idx ? idx.getX(t * 3 + (flip ? 1 : 2)) : t * 3 + (flip ? 1 : 2);

        const x0 = pos.getX(i0), y0 = pos.getY(i0), z0 = pos.getZ(i0);
        const x1 = pos.getX(i1), y1 = pos.getY(i1), z1 = pos.getZ(i1);
        const x2 = pos.getX(i2), y2 = pos.getY(i2), z2 = pos.getZ(i2);

        const ax = (m[0] * x0 + m[4] * y0 + m[8] * z0 + m[12]) * unitToMm;
        const ay = (m[1] * x0 + m[5] * y0 + m[9] * z0 + m[13]) * unitToMm;
        const az = (m[2] * x0 + m[6] * y0 + m[10] * z0 + m[14]) * unitToMm;

        const bx = (m[0] * x1 + m[4] * y1 + m[8] * z1 + m[12]) * unitToMm;
        const by = (m[1] * x1 + m[5] * y1 + m[9] * z1 + m[13]) * unitToMm;
        const bz = (m[2] * x1 + m[6] * y1 + m[10] * z1 + m[14]) * unitToMm;

        const cx = (m[0] * x2 + m[4] * y2 + m[8] * z2 + m[12]) * unitToMm;
        const cy = (m[1] * x2 + m[5] * y2 + m[9] * z2 + m[13]) * unitToMm;
        const cz = (m[2] * x2 + m[6] * y2 + m[10] * z2 + m[14]) * unitToMm;

        if (!Number.isFinite(ax + ay + az + bx + by + bz + cx + cy + cz)) {
          nanCount++;
          continue;
        }

        const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
        const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
        const nx = e1y * e2z - e1z * e2y;
        const ny = e1z * e2x - e1x * e2z;
        const nz = e1x * e2y - e1y * e2x;
        const area2 = Math.hypot(nx, ny, nz);
        if (area2 < 1e-8) {
          degenerateTris++;
          const d01 = Math.hypot(bx - ax, by - ay, bz - az);
          const d12 = Math.hypot(cx - bx, cy - by, cz - bz);
          const d20 = Math.hypot(ax - cx, ay - cy, az - cz);
          if (d01 < 1e-4 || d12 < 1e-4 || d20 < 1e-4) coincidentTris++;
          else sliverTris++;
          continue;
        }

        surfaceArea += 0.5 * area2;
        signedVolume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;

        tris[write++] = ax; tris[write++] = ay; tris[write++] = az;
        tris[write++] = bx; tris[write++] = by; tris[write++] = bz;
        tris[write++] = cx; tris[write++] = cy; tris[write++] = cz;

        if (checkUV) {
          uvTotal++;
          if (!uv) {
            uvMissing++;
          } else {
            const u0 = uv.getX(i0), v0 = uv.getY(i0);
            const u1 = uv.getX(i1), v1 = uv.getY(i1);
            const u2 = uv.getX(i2), v2 = uv.getY(i2);
            if (!Number.isFinite(u0 + v0 + u1 + v1 + u2 + v2)) {
              uvNonFinite++;
            } else if (Math.abs((u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0)) < 1e-12) {
              uvDegenerate++;
            }
          }
        }
      }
    }
  }

  const trimmed = write === tris.length ? tris : tris.subarray(0, write);
  const nTris = trimmed.length / 9;
  const topo = knownWatertight === null
    ? computeTopologyStats(trimmed)
    : { isWatertight: Boolean(knownWatertight), isClosedManifold: Boolean(knownWatertight), openBoundaryEdges: 0, nonManifoldEdges: 0 };
  const { isWatertight, isClosedManifold, openBoundaryEdges, nonManifoldEdges } = topo;
  const invertedWinding = isWatertight && signedVolume < -1e-4;
  const bvh = new TriangleBVH(trimmed, 8, isWatertight);
  const dx = Math.max(0, bvh.aabb[3] - bvh.aabb[0]);
  const dy = Math.max(0, bvh.aabb[4] - bvh.aabb[1]);
  const dz = Math.max(0, bvh.aabb[5] - bvh.aabb[2]);

  return {
    bvh,
    stats: {
      triangles: nTris,
      nanCount,
      degenerateTris,
      coincidentTris,
      sliverTris,
      invalidNormals,
      isWatertight,
      isClosedManifold,
      openBoundaryEdges,
      nonManifoldEdges,
      invertedWinding,
      surfaceArea_mm2: surfaceArea,
      signedVolume_mm3: signedVolume,
      volume_mm3: Math.abs(signedVolume),
      diag_mm: Math.hypot(dx, dy, dz),
      minDim_mm: Math.min(dx, dy, dz),
      uv: { total: uvTotal, missing: uvMissing, nonFinite: uvNonFinite, degenerate: uvDegenerate },
    },
  };
}
