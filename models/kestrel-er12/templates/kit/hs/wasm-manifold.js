// L2 WASM Watertight Manifold Boolean Kernel powered by manifold-3d.
// Replaces brittle polygon-soup CSG for hard-surface slots, Picatinny rails, vents, and flanges.
// Strict WASM memory hygiene: every intermediate Manifold object is deleted in try/finally.
import * as THREE from 'three';
import Module from 'manifold-3d';
import { weightedCreasedNormals, signedVolume, sceneUnits, ensureOutwardWinding } from './normals.js';

let _wasmPromise = null;

/**
 * Initialize manifold-3d WASM singleton.
 * Optional `wasmConfig` allows passing `{ locateFile }` or `{ wasmBinary }` for single-HTML builds.
 */
export async function initManifold(wasmConfig = {}) {
  if (!_wasmPromise) {
    _wasmPromise = Module(wasmConfig).then((m) => {
      m.setup();
      return m;
    });
  }
  return _wasmPromise;
}

/**
 * Convert a Three.js BufferGeometry into a strictly welded, outward-oriented Manifold solid.
 */
export function geometryToManifold(wasm, geometry, options = {}) {
  const { weld } = sceneUnits(options);
  const src = ensureOutwardWinding(geometry.index ? geometry.toNonIndexed() : geometry.clone());
  const pos = src.attributes.position;
  const invWeld = 1 / weld;

  const vertMap = new Map();
  const verts = [];
  const tris = [];

  const getIndex = (x, y, z) => {
    const key = `${Math.round(x * invWeld)},${Math.round(y * invWeld)},${Math.round(z * invWeld)}`;
    let idx = vertMap.get(key);
    if (idx === undefined) {
      idx = verts.length / 3;
      verts.push(x, y, z);
      vertMap.set(key, idx);
    }
    return idx;
  };

  const triCount = Math.floor(pos.count / 3);
  if (!(signedVolume(src) > 0)) throw Error('Expected a closed input solid with positive volume');

  for (let t = 0; t < triCount; t++) {
    const i0 = getIndex(pos.getX(3 * t), pos.getY(3 * t), pos.getZ(3 * t));
    const i1 = getIndex(pos.getX(3 * t + 1), pos.getY(3 * t + 1), pos.getZ(3 * t + 1));
    const i2 = getIndex(pos.getX(3 * t + 2), pos.getY(3 * t + 2), pos.getZ(3 * t + 2));
    if (i0 === i1 || i1 === i2 || i2 === i0) continue;
    tris.push(i0, i1, i2);
  }

  const mesh = new wasm.Mesh({
    numProp: 3,
    vertProperties: new Float32Array(verts),
    triVerts: new Uint32Array(tris),
  });
  mesh.merge();

  const manifold = new wasm.Manifold(mesh);
  const status = manifold.status();
  if (status !== 0 && String(status) !== 'NoError') {
    const statusStr = String(status);
    manifold.delete();
    throw new Error(`geometryToManifold failed: input mesh is non-manifold (status=${statusStr})`);
  }
  return manifold;
}

/**
 * Convert a Manifold solid back to a Three.js BufferGeometry with Weighted Creased Normals
 * and automatic cubic-projection fallback UVs so PBR materials work immediately.
 */
export function manifoldToGeometry(manifold, options = {}) {
  const { unitScale } = sceneUnits(options);
  const uvScale = options.uvScale ?? 1 / unitScale;
  const status = manifold.status();
  if (status !== 0 && String(status) !== 'NoError') throw Error(`Invalid boolean result: ${status}`);
  const mesh = manifold.getMesh();
  const { numProp, vertProperties, triVerts } = mesh;
  const vertCount = vertProperties.length / numProp;
  const positions = new Float32Array(vertCount * 3);

  for (let i = 0; i < vertCount; i++) {
    positions[3 * i] = vertProperties[i * numProp];
    positions[3 * i + 1] = vertProperties[i * numProp + 1];
    positions[3 * i + 2] = vertProperties[i * numProp + 2];
  }

  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  indexed.setIndex(new THREE.BufferAttribute(new Uint32Array(triVerts), 1));

  const out = weightedCreasedNormals(ensureOutwardWinding(indexed), options);
  indexed.dispose();
  if (!(signedVolume(out) > 0)) throw Error('Empty or invalid boolean solid');

  // Generate scale-accurate box-projected UVs (triplanar-consistent)
  const p = out.attributes.position;
  const n = out.attributes.normal;
  const uvs = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ax >= ay && ax >= az) {
      uvs[2 * i] = z * uvScale;
      uvs[2 * i + 1] = y * uvScale;
    } else if (ay >= ax && ay >= az) {
      uvs[2 * i] = x * uvScale;
      uvs[2 * i + 1] = z * uvScale;
    } else {
      uvs[2 * i] = x * uvScale;
      uvs[2 * i + 1] = y * uvScale;
    }
  }
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

  out.userData.manifoldStats = {
    volume: manifold.volume(),
    surfaceArea: manifold.surfaceArea(),
    genus: manifold.genus(),
    numVert: manifold.numVert(),
    numTri: manifold.numTri(),
    status: String(manifold.status()),
  };
  return out;
}

/**
 * Boolean Subtract: base - union(cutters), guaranteeing watertight manifold output.
 */
export async function manifoldSubtract(baseGeo, cutterGeos, opts = {}) {
  const wasm = opts.wasm ?? (await initManifold());
  const owned = [];
  try {
    const acc = geometryToManifold(wasm, baseGeo, opts);
    owned.push(acc);

    const cutters = Array.isArray(cutterGeos) ? cutterGeos : [cutterGeos];
    if (cutters.length > 0) {
      const cutterManifolds = cutters.map((g) => {
        const m = geometryToManifold(wasm, g, opts);
        owned.push(m);
        return m;
      });
      const combinedCutters =
        cutterManifolds.length === 1
          ? cutterManifolds[0]
          : wasm.Manifold.union(cutterManifolds);
      if (cutterManifolds.length > 1) owned.push(combinedCutters);

      const res = acc.subtract(combinedCutters);
      owned.push(res);
      return manifoldToGeometry(res, opts);
    }
    return manifoldToGeometry(acc, opts);
  } finally {
    for (const m of owned) m.delete();
  }
}

/**
 * Boolean Union of multiple closed BufferGeometries.
 */
export async function manifoldUnion(geometries, opts = {}) {
  const wasm = opts.wasm ?? (await initManifold());
  const owned = [];
  try {
    const ms = geometries.map((g) => {
      const m = geometryToManifold(wasm, g, opts);
      owned.push(m);
      return m;
    });
    const res = wasm.Manifold.union(ms);
    owned.push(res);
    return manifoldToGeometry(res, opts);
  } finally {
    for (const m of owned) m.delete();
  }
}

/**
 * Exact 2D polygon extrusion via Manifold (optional twist & top scale for machined / aerospace parts).
 * Note: Manifold extrudes along +Z; we rotate -90° around X optionally to align with Three.js +Y up.
 */
export async function manifoldExtrude(
  polygon2D,
  height,
  { nDivisions = 1, twistDegrees = 0, scaleTop = [1, 1], alignY = false, ...normOpts } = {}
) {
  const wasm = normOpts.wasm ?? (await initManifold());
  const owned = [];
  try {
    const m = wasm.Manifold.extrude([polygon2D], height, nDivisions, twistDegrees, scaleTop);
    owned.push(m);
    const geo = manifoldToGeometry(m, normOpts);
    if (alignY) {
      geo.rotateX(-Math.PI / 2);
      return weightedCreasedNormals(geo, normOpts);
    }
    return geo;
  } finally {
    for (const o of owned) o.delete();
  }
}
