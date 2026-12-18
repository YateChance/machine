// L1 High-Order Procedural Hard-Surface Geometry Kernels (Pure JS, zero DCC dependency):
// 1. Coons Patch (4-boundary bicubic/bilinear Class-A double-curved automotive & armor panels)
// 2. Bishop Parallel Transport Frame + NACA 4-Digit Airfoil + Multi-Section Twist Loft (F1 wings, ship hulls)
// 3. Catmull-Clark Subdivision with Semi-Sharp Edge Creases (OpenSubdiv / Blender SubD parity)
import * as THREE from 'three';
import { weightedCreasedNormals, ensureOutwardWinding } from './normals.js';

/**
 * Bilinearly blended Coons Patch bounded by 4 curves:
 * - cU0(u): v=0 edge, u in [0,1]
 * - cU1(u): v=1 edge, u in [0,1]
 * - cV0(v): u=0 edge, v in [0,1]
 * - cV1(v): u=1 edge, v in [0,1]
 * Optional `thickness > 0` solidifies the shell along smooth surface normals into a closed panel.
 */
export function coonsPatch(
  cU0,
  cU1,
  cV0,
  cV1,
  { segU = 24, segV = 24, thickness = 0, ...normalOptions } = {}
) {
  const p00 = cU0(0).clone();
  const p10 = cU0(1).clone();
  const p01 = cU1(0).clone();
  const p11 = cU1(1).clone();

  const cols = segU + 1;
  const rows = segV + 1;
  const pts = new Array(rows * cols);

  for (let j = 0; j < rows; j++) {
    const v = j / segV;
    const pv0 = cV0(v);
    const pv1 = cV1(v);
    for (let i = 0; i < cols; i++) {
      const u = i / segU;
      const pu0 = cU0(u);
      const pu1 = cU1(u);

      // Coons formula: Lc(u,v) + Ld(u,v) - B(u,v)
      const x =
        (1 - v) * pu0.x + v * pu1.x +
        (1 - u) * pv0.x + u * pv1.x -
        ((1 - u) * (1 - v) * p00.x + u * (1 - v) * p10.x + (1 - u) * v * p01.x + u * v * p11.x);
      const y =
        (1 - v) * pu0.y + v * pu1.y +
        (1 - u) * pv0.y + u * pv1.y -
        ((1 - u) * (1 - v) * p00.y + u * (1 - v) * p10.y + (1 - u) * v * p01.y + u * v * p11.y);
      const z =
        (1 - v) * pu0.z + v * pu1.z +
        (1 - u) * pv0.z + u * pv1.z -
        ((1 - u) * (1 - v) * p00.z + u * (1 - v) * p10.z + (1 - u) * v * p01.z + u * v * p11.z);

      pts[j * cols + i] = new THREE.Vector3(x, y, z);
    }
  }

  // Analytical grid normals from central differences
  const norms = new Array(rows * cols);
  const du = new THREE.Vector3();
  const dv = new THREE.Vector3();
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(cols - 1, i + 1);
      const j0 = Math.max(0, j - 1), j1 = Math.min(rows - 1, j + 1);
      du.subVectors(pts[j * cols + i1], pts[j * cols + i0]);
      dv.subVectors(pts[j1 * cols + i], pts[j0 * cols + i]);
      norms[j * cols + i] = new THREE.Vector3().crossVectors(du, dv).normalize();
    }
  }

  const positions = [];
  const uvs = [];
  const pushTri = (a, b, c, ua, ub, uc) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };

  // Top sheet
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = pts[j * cols + i];
      const b = pts[j * cols + (i + 1)];
      const c = pts[(j + 1) * cols + (i + 1)];
      const d = pts[(j + 1) * cols + i];
      const ua = [i / segU, j / segV];
      const ub = [(i + 1) / segU, j / segV];
      const uc = [(i + 1) / segU, (j + 1) / segV];
      const ud = [i / segU, (j + 1) / segV];
      pushTri(a, b, c, ua, ub, uc);
      pushTri(a, c, d, ua, uc, ud);
    }
  }

  if (thickness > 0) {
    const back = pts.map((p, idx) => p.clone().addScaledVector(norms[idx], -thickness));
    // Bottom sheet (reversed winding)
    for (let j = 0; j < segV; j++) {
      for (let i = 0; i < segU; i++) {
        const a = back[j * cols + i];
        const b = back[j * cols + (i + 1)];
        const c = back[(j + 1) * cols + (i + 1)];
        const d = back[(j + 1) * cols + i];
        const ua = [i / segU, j / segV];
        const ub = [(i + 1) / segU, j / segV];
        const uc = [(i + 1) / segU, (j + 1) / segV];
        const ud = [i / segU, (j + 1) / segV];
        pushTri(a, c, b, ua, uc, ub);
        pushTri(a, d, c, ua, ud, uc);
      }
    }
    // 4 stitched boundary rims so panel is 100% closed watertight
    const stitch = (topLoop, botLoop) => {
      for (let k = 0; k < topLoop.length - 1; k++) {
        const t0 = topLoop[k], t1 = topLoop[k + 1];
        const b0 = botLoop[k], b1 = botLoop[k + 1];
        const s0 = k / (topLoop.length - 1), s1 = (k + 1) / (topLoop.length - 1);
        pushTri(t0, b0, b1, [s0, 1], [s0, 0], [s1, 0]);
        pushTri(t0, b1, t1, [s0, 1], [s1, 0], [s1, 1]);
      }
    };
    const topV0 = [], botV0 = [], topV1 = [], botV1 = [];
    for (let i = 0; i < cols; i++) {
      topV0.push(pts[i]); botV0.push(back[i]);
      topV1.push(pts[(rows - 1) * cols + (cols - 1 - i)]);
      botV1.push(back[(rows - 1) * cols + (cols - 1 - i)]);
    }
    const topU1 = [], botU1 = [], topU0 = [], botU0 = [];
    for (let j = 0; j < rows; j++) {
      topU1.push(pts[j * cols + (cols - 1)]); botU1.push(back[j * cols + (cols - 1)]);
      topU0.push(pts[(rows - 1 - j) * cols]); botU0.push(back[(rows - 1 - j) * cols]);
    }
    stitch(topV0, botV0);
    stitch(topU1, botU1);
    stitch(topV1, botV1);
    stitch(topU0, botU0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (thickness > 0) ensureOutwardWinding(geo);
  return weightedCreasedNormals(geo, normalOptions);
}

/**
 * Parallel Transport (Bishop) Frames along an ordered 3D polyline.
 * Unlike Frenet-Serret frames, Bishop frames NEVER flip 180° at curve inflection points.
 */
export function bishopFrames(points, initialNormal = null) {
  const n = points.length;
  if (n < 2) throw new Error('bishopFrames requires at least 2 points');

  const tangents = [];
  for (let i = 0; i < n; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    tangents.push(new THREE.Vector3().subVectors(next, prev).normalize());
  }

  const normals = new Array(n);
  const binormals = new Array(n);

  let N0;
  if (initialNormal) {
    N0 = initialNormal.clone().sub(tangents[0].clone().multiplyScalar(initialNormal.dot(tangents[0]))).normalize();
  } else {
    const up = Math.abs(tangents[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    N0 = new THREE.Vector3().crossVectors(up, tangents[0]).normalize();
  }
  normals[0] = N0;
  binormals[0] = new THREE.Vector3().crossVectors(tangents[0], N0).normalize();

  const axis = new THREE.Vector3();
  const q = new THREE.Quaternion();
  for (let i = 1; i < n; i++) {
    const tPrev = tangents[i - 1];
    const tCurr = tangents[i];
    axis.crossVectors(tPrev, tCurr);
    const sinA = axis.length();
    if (sinA > 1e-8) {
      axis.divideScalar(sinA);
      const cosA = Math.max(-1, Math.min(1, tPrev.dot(tCurr)));
      q.setFromAxisAngle(axis, Math.atan2(sinA, cosA));
      normals[i] = normals[i - 1].clone().applyQuaternion(q).normalize();
    } else {
      normals[i] = normals[i - 1].clone();
    }
    // Re-orthogonalize against floating drift
    normals[i].addScaledVector(tCurr, -normals[i].dot(tCurr)).normalize();
    binormals[i] = new THREE.Vector3().crossVectors(tCurr, normals[i]).normalize();
  }

  return { tangents, normals, binormals };
}

/**
 * Genuine NACA 4-digit aerodynamic airfoil closed loop (e.g., "2412", "4415", "0012").
 * Uses cosine spacing so the leading edge has dense curvature samples for 10 cm close-ups.
 * Returns array of [x, y] centered at quarter-chord (0.25c).
 */
export function naca4Airfoil(code = '2412', samplesPerSide = 24, chord = 1.0) {
  const m = parseInt(code[0], 10) / 100;
  const p = parseInt(code[1], 10) / 10;
  const t = parseInt(code.slice(2, 4), 10) / 100;

  const upper = [];
  const lower = [];

  for (let i = 0; i <= samplesPerSide; i++) {
    // Cosine spacing concentrates points at leading and trailing edges
    const beta = (i / samplesPerSide) * Math.PI;
    const xc = 0.5 * (1 - Math.cos(beta));

    // Closed trailing edge coefficient (-0.1036 instead of -0.1015) for watertight solid
    const yt =
      5 * t * (
        0.2969 * Math.sqrt(xc) -
        0.1260 * xc -
        0.3516 * xc * xc +
        0.2843 * xc * xc * xc -
        0.1036 * xc * xc * xc * xc
      );

    let yc = 0;
    let dyc = 0;
    if (m > 0 && p > 0) {
      if (xc < p) {
        yc = (m / (p * p)) * (2 * p * xc - xc * xc);
        dyc = ((2 * m) / (p * p)) * (p - xc);
      } else {
        yc = (m / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * xc - xc * xc);
        dyc = ((2 * m) / ((1 - p) * (1 - p))) * (p - xc);
      }
    }
    const theta = Math.atan(dyc);
    const xu = (xc - yt * Math.sin(theta) - 0.25) * chord;
    const yu = (yc + yt * Math.cos(theta)) * chord;
    const xl = (xc + yt * Math.sin(theta) - 0.25) * chord;
    const yl = (yc - yt * Math.cos(theta)) * chord;

    upper.push([xu, yu]);
    lower.push([xl, yl]);
  }

  // Loop: trailing edge -> upper -> leading edge -> lower -> back (excluding duplicate endpoints)
  const loop = [];
  for (let i = samplesPerSide; i >= 0; i--) loop.push(upper[i]);
  for (let i = 1; i < samplesPerSide; i++) loop.push(lower[i]);
  return loop;
}

/**
 * Multi-section smooth loft along a 3D rail using Bishop Frames.
 * Each section: { point: Vector3, profile2D: [[x,y], ...], scale?: [sx,sy], twist?: radians }
 * All sections must have the same number of 2D profile points.
 */
export function multiSectionLoft(
  sections,
  { capStart = true, capEnd = true, initialNormal = null, ...normalOptions } = {}
) {
  if (sections.length < 2) throw new Error('multiSectionLoft requires at least 2 sections');
  const rail = sections.map((s) => s.point);
  const { normals, binormals } = bishopFrames(rail, initialNormal);

  const ringCount = sections.length;
  const ringLen = sections[0].profile2D.length;
  const rings = [];

  for (let r = 0; r < ringCount; r++) {
    const { point, profile2D, scale = [1, 1], twist = 0 } = sections[r];
    if (profile2D.length !== ringLen) {
      throw new Error(`Section ${r} profile length (${profile2D.length}) != ${ringLen}`);
    }
    const N = normals[r];
    const B = binormals[r];
    const ct = Math.cos(twist), st = Math.sin(twist);
    const ring = [];
    for (let k = 0; k < ringLen; k++) {
      const px = profile2D[k][0] * scale[0];
      const py = profile2D[k][1] * scale[1];
      const rx = px * ct - py * st;
      const ry = px * st + py * ct;
      ring.push(
        new THREE.Vector3(
          point.x + N.x * rx + B.x * ry,
          point.y + N.y * rx + B.y * ry,
          point.z + N.z * rx + B.z * ry
        )
      );
    }
    rings.push(ring);
  }

  const positions = [];
  const uvs = [];
  const pushTri = (a, b, c, ua, ub, uc) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };

  for (let r = 0; r < ringCount - 1; r++) {
    const v0 = r / (ringCount - 1);
    const v1 = (r + 1) / (ringCount - 1);
    const R0 = rings[r];
    const R1 = rings[r + 1];
    for (let k = 0; k < ringLen; k++) {
      const kNext = (k + 1) % ringLen;
      const u0 = k / ringLen;
      const u1 = (k + 1) / ringLen;
      pushTri(R0[k], R0[kNext], R1[kNext], [u0, v0], [u1, v0], [u1, v1]);
      pushTri(R0[k], R1[kNext], R1[k], [u0, v0], [u1, v1], [u0, v1]);
    }
  }

  const addCap = (ring, reverse) => {
    const center = new THREE.Vector3();
    for (const p of ring) center.add(p);
    center.divideScalar(ring.length);
    for (let k = 0; k < ring.length; k++) {
      const kNext = (k + 1) % ring.length;
      if (reverse) {
        pushTri(center, ring[kNext], ring[k], [0.5, 0.5], [1, 0], [0, 0]);
      } else {
        pushTri(center, ring[k], ring[kNext], [0.5, 0.5], [0, 0], [1, 0]);
      }
    }
  };
  if (capStart) addCap(rings[0], true);
  if (capEnd) addCap(rings[ringCount - 1], false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (capStart && capEnd) ensureOutwardWinding(geo);
  return weightedCreasedNormals(geo, normalOptions);
}

/**
 * True Catmull-Clark Subdivision with Semi-Sharp Edge Creases (Pixar / Blender SubD parity).
 *
 * Input cage:
 * - verts: Array<[x, y, z]>
 * - faces: Array<Array<vertexIndex>> (quads, tris, or n-gons; CCW outward winding)
 * - creases?: Array<[vA, vB, sharpness]> (sharpness: 0=smooth, 1..N=semi-sharp, Infinity=infinitely sharp)
 *
 * Allows authoring complex Class-A automotive fenders, hoods, and sci-fi armor from
 * a tiny readable control cage (30-100 vertices) and subdividing to smooth G2 surfaces at runtime.
 */
export function subdivCatmullClark(
  cage,
  { iterations = 2, creaseDeg = 40, ...normalOptions } = {}
) {
  let verts = cage.verts.map((v) => [v[0], v[1], v[2]]);
  let faces = cage.faces.map((f) => f.slice());
  let edgeCrease = new Map();

  const eKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  if (cage.creases) {
    for (const [a, b, s] of cage.creases) {
      if (s > 0) edgeCrease.set(eKey(a, b), s);
    }
  }

  for (let iter = 0; iter < iterations; iter++) {
    const V = verts.length;
    const F = faces.length;

    // 1. Face points: average of face vertices
    const facePts = new Array(F);
    for (let f = 0; f < F; f++) {
      const face = faces[f];
      let x = 0, y = 0, z = 0;
      for (const vi of face) {
        x += verts[vi][0];
        y += verts[vi][1];
        z += verts[vi][2];
      }
      const inv = 1 / face.length;
      facePts[f] = [x * inv, y * inv, z * inv];
    }

    // Build edge -> adjacent faces & vertex -> adjacent edges/faces
    const edgeFaces = new Map();
    const edgeVerts = new Map();
    const vertFaces = Array.from({ length: V }, () => []);
    const vertEdges = Array.from({ length: V }, () => new Set());

    for (let f = 0; f < F; f++) {
      const face = faces[f];
      for (let k = 0; k < face.length; k++) {
        const a = face[k];
        const b = face[(k + 1) % face.length];
        vertFaces[a].push(f);
        const key = eKey(a, b);
        vertEdges[a].add(key);
        vertEdges[b].add(key);
        if (!edgeFaces.has(key)) {
          edgeFaces.set(key, []);
          edgeVerts.set(key, a < b ? [a, b] : [b, a]);
        }
        edgeFaces.get(key).push(f);
      }
    }

    // 2. Edge points (with semi-sharp crease blending)
    const edgePtIndex = new Map();
    const newVerts = [];
    // Reserve slots 0..V-1 for updated original vertices
    for (let i = 0; i < V; i++) newVerts.push([0, 0, 0]);
    // Slots V..V+F-1 for face points
    const facePtOffset = V;
    for (let f = 0; f < F; f++) newVerts.push(facePts[f]);

    for (const [key, adjF] of edgeFaces.entries()) {
      const [a, b] = edgeVerts.get(key);
      const sharp = edgeCrease.get(key) ?? 0;
      const midX = 0.5 * (verts[a][0] + verts[b][0]);
      const midY = 0.5 * (verts[a][1] + verts[b][1]);
      const midZ = 0.5 * (verts[a][2] + verts[b][2]);

      let ex, ey, ez;
      if (adjF.length < 2 || sharp >= 1) {
        // Boundary or sharp crease edge rule
        ex = midX; ey = midY; ez = midZ;
      } else {
        const f0 = facePts[adjF[0]];
        const f1 = facePts[adjF[1]];
        const smoothX = 0.25 * (verts[a][0] + verts[b][0] + f0[0] + f1[0]);
        const smoothY = 0.25 * (verts[a][1] + verts[b][1] + f0[1] + f1[1]);
        const smoothZ = 0.25 * (verts[a][2] + verts[b][2] + f0[2] + f1[2]);
        if (sharp > 0) {
          ex = smoothX * (1 - sharp) + midX * sharp;
          ey = smoothY * (1 - sharp) + midY * sharp;
          ez = smoothZ * (1 - sharp) + midZ * sharp;
        } else {
          ex = smoothX; ey = smoothY; ez = smoothZ;
        }
      }
      edgePtIndex.set(key, newVerts.length);
      newVerts.push([ex, ey, ez]);
    }

    // 3. Updated original vertices (corner / crease / boundary / smooth Catmull-Clark rule)
    for (let v = 0; v < V; v++) {
      const adjEdges = Array.from(vertEdges[v]);
      const boundaryEdges = [];
      const sharpEdges = [];

      for (const key of adjEdges) {
        if (edgeFaces.get(key).length < 2) boundaryEdges.push(key);
        if ((edgeCrease.get(key) ?? 0) > 0) sharpEdges.push(key);
      }

      const vx = verts[v][0], vy = verts[v][1], vz = verts[v][2];
      const creaseGroup = boundaryEdges.length > 0 ? boundaryEdges : sharpEdges;

      if (creaseGroup.length >= 3) {
        // Corner vertex: pinned
        newVerts[v] = [vx, vy, vz];
      } else if (creaseGroup.length === 2) {
        // Crease / boundary smooth curve rule: (6*V + P1 + P2) / 8
        const other = (key) => {
          const [a, b] = edgeVerts.get(key);
          return a === v ? verts[b] : verts[a];
        };
        const p1 = other(creaseGroup[0]);
        const p2 = other(creaseGroup[1]);
        const creasePt = [
          (6 * vx + p1[0] + p2[0]) / 8,
          (6 * vy + p1[1] + p2[1]) / 8,
          (6 * vz + p1[2] + p2[2]) / 8,
        ];
        if (boundaryEdges.length === 2) {
          newVerts[v] = creasePt;
        } else {
          const sAvg = Math.min(1, 0.5 * ((edgeCrease.get(creaseGroup[0]) ?? 0) + (edgeCrease.get(creaseGroup[1]) ?? 0)));
          // Blend with smooth Catmull-Clark when sharpness < 1
          const adjF = vertFaces[v];
          const nVal = adjEdges.length;
          let fx = 0, fy = 0, fz = 0;
          for (const fi of adjF) { fx += facePts[fi][0]; fy += facePts[fi][1]; fz += facePts[fi][2]; }
          fx /= adjF.length; fy /= adjF.length; fz /= adjF.length;
          let rx = 0, ry = 0, rz = 0;
          for (const key of adjEdges) {
            const [a, b] = edgeVerts.get(key);
            rx += 0.5 * (verts[a][0] + verts[b][0]);
            ry += 0.5 * (verts[a][1] + verts[b][1]);
            rz += 0.5 * (verts[a][2] + verts[b][2]);
          }
          rx /= nVal; ry /= nVal; rz /= nVal;
          const sm = [
            (fx + 2 * rx + (nVal - 3) * vx) / nVal,
            (fy + 2 * ry + (nVal - 3) * vy) / nVal,
            (fz + 2 * rz + (nVal - 3) * vz) / nVal,
          ];
          newVerts[v] = [
            sm[0] * (1 - sAvg) + creasePt[0] * sAvg,
            sm[1] * (1 - sAvg) + creasePt[1] * sAvg,
            sm[2] * (1 - sAvg) + creasePt[2] * sAvg,
          ];
        }
      } else {
        // Interior smooth Catmull-Clark vertex: (F + 2R + (n-3)V) / n
        const adjF = vertFaces[v];
        const nVal = adjEdges.length;
        if (nVal === 0 || adjF.length === 0) {
          newVerts[v] = [vx, vy, vz];
        } else {
          let fx = 0, fy = 0, fz = 0;
          for (const fi of adjF) { fx += facePts[fi][0]; fy += facePts[fi][1]; fz += facePts[fi][2]; }
          fx /= adjF.length; fy /= adjF.length; fz /= adjF.length;

          let rx = 0, ry = 0, rz = 0;
          for (const key of adjEdges) {
            const [a, b] = edgeVerts.get(key);
            rx += 0.5 * (verts[a][0] + verts[b][0]);
            ry += 0.5 * (verts[a][1] + verts[b][1]);
            rz += 0.5 * (verts[a][2] + verts[b][2]);
          }
          rx /= nVal; ry /= nVal; rz /= nVal;

          newVerts[v] = [
            (fx + 2 * rx + (nVal - 3) * vx) / nVal,
            (fy + 2 * ry + (nVal - 3) * vy) / nVal,
            (fz + 2 * rz + (nVal - 3) * vz) / nVal,
          ];
        }
      }
    }

    // 4. Build subdivided quad faces & propagate decremented edge creases
    const newFaces = [];
    const nextCrease = new Map();
    for (let f = 0; f < F; f++) {
      const face = faces[f];
      const fpIdx = facePtOffset + f;
      const m = face.length;
      for (let k = 0; k < m; k++) {
        const vCurr = face[k];
        const vNext = face[(k + 1) % m];
        const vPrev = face[(k - 1 + m) % m];
        const eNextKey = eKey(vCurr, vNext);
        const ePrevKey = eKey(vPrev, vCurr);
        const epNext = edgePtIndex.get(eNextKey);
        const epPrev = edgePtIndex.get(ePrevKey);

        newFaces.push([vCurr, epNext, fpIdx, epPrev]);

        const sNext = (edgeCrease.get(eNextKey) ?? 0) - 1;
        if (sNext > 0) nextCrease.set(eKey(vCurr, epNext), sNext);
        const sPrev = (edgeCrease.get(ePrevKey) ?? 0) - 1;
        if (sPrev > 0) nextCrease.set(eKey(epPrev, vCurr), sPrev);
      }
    }

    verts = newVerts;
    faces = newFaces;
    edgeCrease = nextCrease;
  }

  // Triangulate resulting quads into BufferGeometry
  const positions = [];
  for (const f of faces) {
    for (let k = 1; k < f.length - 1; k++) {
      const a = verts[f[0]], b = verts[f[k]], c = verts[f[k + 1]];
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return weightedCreasedNormals(geo, { creaseDeg, ...normalOptions });
}
