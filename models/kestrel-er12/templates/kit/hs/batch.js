// Performance & Han Shuo 50m x 50m Scene Assembly Contract (<= 150 Draw Calls, 60 FPS):
// Packs heterogeneous mechanical geometries sharing one material into a single THREE.BatchedMesh (1 Draw Call)
// while preserving per-part movable Matrix4 handles!
import * as THREE from 'three';

/**
 * Pack an array of `{ name, geometry, matrix? }` sharing `material` into 1 THREE.BatchedMesh.
 * Returns `{ mesh: THREE.BatchedMesh, handles: Map<string, number>, updatePartMatrix(name, matrix) }`.
 */
export function packBatchedMesh(parts, material, { castShadow = true, receiveShadow = true } = {}) {
  // Collect union of attribute schemas across all input parts (BatchedMesh requires identical attributes)
  const schema = new Map();
  for (const p of parts) {
    for (const [name, attr] of Object.entries(p.geometry.attributes)) {
      if (!schema.has(name)) schema.set(name, attr.itemSize);
    }
  }
  if (!schema.has('uv')) schema.set('uv', 2);

  let maxVerts = 0;
  let maxIndices = 0;

  const normalized = parts.map((p) => {
    const g = normalizeAttributes(p.geometry.index ? p.geometry.clone() : toIndexedSimple(p.geometry), schema);
    maxVerts += g.attributes.position.count;
    maxIndices += g.index.count;
    return { ...p, geo: g };
  });

  const batched = new THREE.BatchedMesh(normalized.length, maxVerts, maxIndices, material);
  batched.castShadow = castShadow;
  batched.receiveShadow = receiveShadow;

  const handles = new Map();
  const identity = new THREE.Matrix4();

  for (const item of normalized) {
    const geoId = batched.addGeometry(item.geo);
    const instId = batched.addInstance(geoId);
    batched.setMatrixAt(instId, item.matrix ?? identity);
    handles.set(item.name, { geoId, instId });
  }

  batched.computeBoundingBox();
  batched.computeBoundingSphere();

  return {
    mesh: batched,
    handles,
    stats: {
      drawCalls: 1,
      partCount: normalized.length,
      totalVertices: maxVerts,
      totalTriangles: Math.floor(maxIndices / 3),
    },
    updatePartMatrix(name, matrix4) {
      const h = handles.get(name);
      if (!h) throw new Error(`Unknown batched part "${name}"`);
      batched.setMatrixAt(h.instId, matrix4);
    },
  };
}

function normalizeAttributes(geo, schema) {
  const count = geo.attributes.position.count;
  for (const [name, itemSize] of schema.entries()) {
    if (!geo.attributes[name]) {
      const arr = new Float32Array(count * itemSize);
      if (name === 'aCavityAO') arr.fill(1.0);
      geo.setAttribute(name, new THREE.BufferAttribute(arr, itemSize));
    }
  }
  // Remove any stray attributes not in schema (already union, kept for safety)
  return geo;
}

function toIndexedSimple(geo) {
  const g = geo.clone();
  const count = g.attributes.position.count;
  const idx = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
  for (let i = 0; i < count; i++) idx[i] = i;
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
