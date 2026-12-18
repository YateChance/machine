// Hard-surface normal engineering: scale-independent degenerate cleanup +
// Face-Area^p * Interior-Angle Weighted Creased Normals (Blender Weighted Normal parity)
// + flat-panel shading distortion metric for QA gating.
import * as THREE from 'three';

export const DEG = Math.PI / 180;

export function sceneUnits({ unitToMm = 1000, unitScale = 1000 / unitToMm, weld = 1e-6 * unitScale } = {}) {
  if (![unitScale, weld].every(value => Number.isFinite(value) && value > 0)) {
    throw new RangeError('Expected positive unitScale (scene units per metre) and weld (scene units)');
  }
  return { unitScale, weld };
}

/**
 * Remove zero-area / sliver degenerate triangles using scale-independent corner sine test.
 * Safe for sub-millimetre features (threads, micro-bevels).
 */
export function dropDegenerate(geometry, sinEps = 1e-6) {
  const src = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = src.attributes.position;
  const triCount = Math.floor(pos.count / 3);
  const keep = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cross = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    a.fromBufferAttribute(pos, 3 * t);
    b.fromBufferAttribute(pos, 3 * t + 1);
    c.fromBufferAttribute(pos, 3 * t + 2);
    b.sub(a);
    c.sub(a);
    const lb = b.lengthSq();
    const lc = c.lengthSq();
    if (!lb || !lc) continue;
    cross.crossVectors(b, c);
    if (cross.lengthSq() > sinEps * sinEps * lb * lc) {
      keep.push(t);
    }
  }
  if (keep.length === triCount) return src;

  const out = new THREE.BufferGeometry();
  for (const [k, attr] of Object.entries(src.attributes)) {
    const s = attr.itemSize;
    const arr = new attr.array.constructor(keep.length * 3 * s);
    for (let i = 0; i < keep.length; i++) {
      const t = keep[i];
      arr.set(attr.array.subarray(t * 3 * s, (t + 1) * 3 * s), i * 3 * s);
    }
    out.setAttribute(k, new THREE.BufferAttribute(arr, s, attr.normalized));
  }
  return out;
}

/**
 * Compute Face-Area^areaPower * Interior-Angle Weighted Creased Normals.
 *
 * Why this replaces Three.js `toCreasedNormals` AND pure angle-weighted normals:
 * 1. Three.js r187 `toCreasedNormals` welds vertices at 1 cm quantization (1e2), corrupting mm details.
 * 2. Pure angle-weighted normals treat a 90° bevel strip corner identically to a 90° wide flat panel corner,
 *    pulling flat panel vertex normals by ~22.5° and creating pillow shading on painted metal / car panels.
 * 3. Weighting by `(triangleArea^areaPower) * interiorAngle` (areaPower ~ 1.5–2.0) replicates Blender's
 *    Weighted Normal Modifier: wide flat panels stay razor-flat while narrow bevels roll highlights smoothly.
 */
export function weightedCreasedNormals(geometry, options = {}) {
  const { unitScale, weld } = sceneUnits(options);
  const { creaseDeg = 35, areaPower = 1.5, angleWeight = true } = options;
  const geo = dropDegenerate(geometry.index ? geometry.toNonIndexed() : geometry.clone());
  const posAttr = geo.attributes.position;
  const P = posAttr.array;
  const vertCount = posAttr.count;
  const faceCount = Math.floor(vertCount / 3);
  const cosThreshold = Math.cos(creaseDeg * DEG);
  const invWeld = 1 / weld;

  const faceNormals = new Float64Array(faceCount * 3);
  const faceAreas = new Float64Array(faceCount);
  const cornerAngles = new Float64Array(vertCount);

  // Spatial bucket: quantized position key -> list of corner indices (3*f + k)
  const buckets = new Map();

  for (let f = 0; f < faceCount; f++) {
    const o = 9 * f;
    const ax = P[o], ay = P[o + 1], az = P[o + 2];
    const bx = P[o + 3], by = P[o + 4], bz = P[o + 5];
    const cx = P[o + 6], cy = P[o + 7], cz = P[o + 8];

    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    const bcx = cx - bx, bcy = cy - by, bcz = cz - bz;

    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const dblArea = Math.hypot(nx, ny, nz);
    const area = 0.5 * dblArea / (unitScale * unitScale);
    faceAreas[f] = area;

    if (dblArea > 0) {
      faceNormals[3 * f] = nx / dblArea;
      faceNormals[3 * f + 1] = ny / dblArea;
      faceNormals[3 * f + 2] = nz / dblArea;
    } else {
      faceNormals[3 * f] = 0;
      faceNormals[3 * f + 1] = 1;
      faceNormals[3 * f + 2] = 0;
    }

    const lab = Math.hypot(abx, aby, abz) || 1;
    const lac = Math.hypot(acx, acy, acz) || 1;
    const lbc = Math.hypot(bcx, bcy, bcz) || 1;

    const dotA = Math.max(-1, Math.min(1, (abx * acx + aby * acy + abz * acz) / (lab * lac)));
    const dotB = Math.max(-1, Math.min(1, (-abx * bcx - aby * bcy - abz * bcz) / (lab * lbc)));
    const dotC = Math.max(-1, Math.min(1, (acx * bcx + acy * bcy + acz * bcz) / (lac * lbc)));

    cornerAngles[3 * f] = Math.acos(dotA);
    cornerAngles[3 * f + 1] = Math.acos(dotB);
    cornerAngles[3 * f + 2] = Math.acos(dotC);

    for (let k = 0; k < 3; k++) {
      const vi = 3 * f + k;
      const vo = 3 * vi;
      const key = `${Math.round(P[vo] * invWeld)},${Math.round(P[vo + 1] * invWeld)},${Math.round(P[vo + 2] * invWeld)}`;
      let list = buckets.get(key);
      if (!list) {
        list = [];
        buckets.set(key, list);
      }
      list.push(vi);
    }
  }

  // Group coplanar triangles sharing a vertex so split quads don't dilute face weight
  // (a big rectangle split into 2 triangles has total area A1 + A2).
  const normals = new Float32Array(vertCount * 3);

  for (const corners of buckets.values()) {
    // Accumulate coplanar cluster area around this vertex so triangulation splits
    // of a large flat face retain their true combined area weight.
    const m = corners.length;
    const clusterArea = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      const fi = Math.floor(corners[i] / 3);
      const nxi = faceNormals[3 * fi], nyi = faceNormals[3 * fi + 1], nzi = faceNormals[3 * fi + 2];
      let sumA = 0;
      for (let j = 0; j < m; j++) {
        const fj = Math.floor(corners[j] / 3);
        const d = nxi * faceNormals[3 * fj] + nyi * faceNormals[3 * fj + 1] + nzi * faceNormals[3 * fj + 2];
        if (d > 0.9998) {
          sumA += faceAreas[fj];
        }
      }
      clusterArea[i] = sumA;
    }

    for (let i = 0; i < m; i++) {
      const ci = corners[i];
      const fi = Math.floor(ci / 3);
      const nxi = faceNormals[3 * fi], nyi = faceNormals[3 * fi + 1], nzi = faceNormals[3 * fi + 2];

      let sx = 0, sy = 0, sz = 0;
      for (let j = 0; j < m; j++) {
        const cj = corners[j];
        const fj = Math.floor(cj / 3);
        const nxj = faceNormals[3 * fj], nyj = faceNormals[3 * fj + 1], nzj = faceNormals[3 * fj + 2];
        const dot = nxi * nxj + nyi * nyj + nzi * nzj;
        if (dot >= cosThreshold) {
          const areaW = areaPower === 0 ? 1 : Math.pow(clusterArea[j], areaPower);
          const angW = angleWeight ? Math.max(cornerAngles[cj], 1e-6) : 1;
          const w = areaW * angW;
          sx += nxj * w;
          sy += nyj * w;
          sz += nzj * w;
        }
      }

      const len = Math.hypot(sx, sy, sz);
      const vo = 3 * ci;
      if (len > 0) {
        normals[vo] = sx / len;
        normals[vo + 1] = sy / len;
        normals[vo + 2] = sz / len;
      } else {
        normals[vo] = nxi;
        normals[vo + 1] = nyi;
        normals[vo + 2] = nzi;
      }
    }
  }

  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Compute signed solid volume of a BufferGeometry (positive = outward winding).
 */
export function signedVolume(geometry) {
  const pos = geometry.attributes.position;
  const idx = geometry.index;
  const triCount = idx ? idx.count / 3 : pos.count / 3;
  let vol6 = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cross = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(3 * t) : 3 * t;
    const i1 = idx ? idx.getX(3 * t + 1) : 3 * t + 1;
    const i2 = idx ? idx.getX(3 * t + 2) : 3 * t + 2;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    cross.crossVectors(b, c);
    vol6 += a.dot(cross);
  }
  return vol6 / 6;
}

/**
 * Flip triangle winding if a closed solid has negative signed volume (e.g. mirrored 2D profile).
 */
export function ensureOutwardWinding(geometry) {
  if (signedVolume(geometry) >= 0) return geometry;
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  for (const attr of Object.values(g.attributes)) {
    const s = attr.itemSize;
    const arr = attr.array;
    const triCount = Math.floor(attr.count / 3);
    for (let t = 0; t < triCount; t++) {
      const i1 = (3 * t + 1) * s;
      const i2 = (3 * t + 2) * s;
      for (let k = 0; k < s; k++) {
        const tmp = arr[i1 + k];
        arr[i1 + k] = arr[i2 + k];
        arr[i2 + k] = tmp;
      }
    }
    attr.needsUpdate = true;
  }
  return g;
}

/**
 * Measure flat-panel normal pull distortion: for large triangles (area >= top-quartile threshold),
 * measures the angular deviation (degrees) between each corner's shading normal and the true face normal.
 * A low value (< 2°) indicates clean, pillow-free automotive / hard-surface reflections.
 */
export function measureFlatPanelDistortion(geometry, { areaFraction = 0.25, ...units } = {}) {
  const { unitScale } = sceneUnits(units);
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  if (!norm) return { maxPullDeg: NaN, meanPullDeg: NaN, checkedFaces: 0 };

  const faceCount = Math.floor(pos.count / 3);
  const areas = new Float64Array(faceCount);
  const fNorms = new Float64Array(faceCount * 3);
  let maxArea = 0;

  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), fn = new THREE.Vector3();

  for (let f = 0; f < faceCount; f++) {
    a.fromBufferAttribute(pos, 3 * f);
    b.fromBufferAttribute(pos, 3 * f + 1);
    c.fromBufferAttribute(pos, 3 * f + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    fn.crossVectors(ab, ac);
    const area = 0.5 * fn.length() / (unitScale * unitScale);
    areas[f] = area;
    if (area > maxArea) maxArea = area;
    if (area > 0) fn.normalize();
    fNorms[3 * f] = fn.x;
    fNorms[3 * f + 1] = fn.y;
    fNorms[3 * f + 2] = fn.z;
  }

  const threshold = maxArea * areaFraction;
  let maxPull = 0;
  let sumPull = 0;
  let count = 0;
  const vn = new THREE.Vector3();

  for (let f = 0; f < faceCount; f++) {
    if (!(areas[f] > 0 && areas[f] >= threshold)) continue;
    fn.set(fNorms[3 * f], fNorms[3 * f + 1], fNorms[3 * f + 2]);
    for (let k = 0; k < 3; k++) {
      vn.fromBufferAttribute(norm, 3 * f + k).normalize();
      const dot = Math.max(-1, Math.min(1, fn.dot(vn)));
      const deg = Math.acos(dot) / DEG;
      if (deg > maxPull) maxPull = deg;
      sumPull += deg;
      count++;
    }
  }

  return {
    maxPullDeg: Number(maxPull.toFixed(3)),
    meanPullDeg: count > 0 ? Number((sumPull / count).toFixed(3)) : 0,
    checkedFaces: count / 3,
  };
}
