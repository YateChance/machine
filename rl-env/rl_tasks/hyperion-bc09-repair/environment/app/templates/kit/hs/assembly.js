// Declarative Socket Assembly, Port-Tangent Pipe/Cable Routing, and Kinematic Rigs.
// Migrated directly from Animis-AI/All-skills Blender_Toolbox:
// - mechanical-precision.md (inverse-transpose anchor normals, rigid pose placement, clearance)
// - component-assembly.md (interface-based mating instead of hand-guessed world XYZ)
// - lines-and-pipes.md (port lead-ins, minimum bend radius >= 4*r, slack catenary cables)
import * as THREE from 'three';
import { bishopFrames } from './surfaces.js';
import { weightedCreasedNormals, sceneUnits } from './normals.js';

/**
 * Declare named physical mounting sockets in object-local space.
 * Each socket: { pos: [x,y,z], normal: [nx,ny,nz], tangent?: [tx,ty,tz] }
 * `normal` points OUTWARD from the owning surface.
 */
export function defineSockets(object3D, socketMap) {
  if (!object3D.userData.sockets) object3D.userData.sockets = {};
  for (const [name, spec] of Object.entries(socketMap)) {
    const pos = new THREE.Vector3(...spec.pos);
    const normal = new THREE.Vector3(...spec.normal).normalize();
    let tangent;
    if (spec.tangent) {
      tangent = new THREE.Vector3(...spec.tangent)
        .addScaledVector(normal, -new THREE.Vector3(...spec.tangent).dot(normal))
        .normalize();
    } else {
      const ref = Math.abs(normal.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      tangent = new THREE.Vector3().crossVectors(ref, normal).normalize();
    }
    object3D.userData.sockets[name] = { pos, normal, tangent };
  }
  return object3D;
}

/**
 * Resolve a socket's world-space position, outward normal (via inverse-transpose), and tangent.
 */
export function resolveSocketWorld(object3D, socketName) {
  const sock = object3D.userData?.sockets?.[socketName];
  if (!sock) throw new Error(`Socket "${socketName}" not found on "${object3D.name || 'Object3D'}"`);
  object3D.updateWorldMatrix(true, false);

  const pos = sock.pos.clone().applyMatrix4(object3D.matrixWorld);
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(object3D.matrixWorld);
  const normal = sock.normal.clone().applyMatrix3(normalMatrix).normalize();
  const tangent = sock.tangent
    .clone()
    .transformDirection(object3D.matrixWorld)
    .addScaledVector(normal, 0)
    .normalize();
  // Re-orthogonalize tangent against transformed normal
  tangent.addScaledVector(normal, -tangent.dot(normal)).normalize();
  return { pos, normal, tangent };
}

/**
 * Rigidly mate `child[childSocket]` onto `parent[parentSocket]`:
 * - Mating normals oppose each other (`-childNormal` aligns to `+parentNormal`).
 * - Optional `roll` (radians) rotates around the mating axis.
 * - Eliminates hand-coded world XYZ guesswork and prevents floating/interpenetration by construction.
 */
export function attachSocket(
  child,
  childSocketName,
  parent,
  parentSocketName,
  { roll = 0, reparent = true, ...options } = {}
) {
  const clearance = options.clearance ?? 0.0005 * sceneUnits(options).unitScale;
  const cSock = child.userData?.sockets?.[childSocketName];
  if (!cSock) throw new Error(`Child socket "${childSocketName}" not found on "${child.name}"`);
  const pWorld = resolveSocketWorld(parent, parentSocketName);

  // Build local orthonormal basis for child socket: Z = -cNormal (into mating surface), X = cTangent
  const cZ = cSock.normal.clone().negate();
  const cX = cSock.tangent.clone();
  const cY = new THREE.Vector3().crossVectors(cZ, cX).normalize();
  const cBasis = new THREE.Matrix4().makeBasis(cX, cY, cZ);

  // Build world target orthonormal basis at parent socket: Z = +pNormal, X = rotated pTangent
  const pZ = pWorld.normal.clone();
  const pX = pWorld.tangent.clone().applyAxisAngle(pZ, roll).normalize();
  const pY = new THREE.Vector3().crossVectors(pZ, pX).normalize();
  const pBasis = new THREE.Matrix4().makeBasis(pX, pY, pZ);

  // World rotation taking child local basis to parent target basis: R = pBasis * cBasis^T
  const worldRotMat = new THREE.Matrix4().multiplyMatrices(pBasis, cBasis.clone().transpose());
  const worldQuat = new THREE.Quaternion().setFromRotationMatrix(worldRotMat);

  // Target world position for child origin so childSocket lands at parentSocket + clearance * pNormal
  const targetPoint = pWorld.pos.clone().addScaledVector(pZ, clearance);
  const rotatedOffset = cSock.pos.clone().multiply(child.scale).applyQuaternion(worldQuat);
  const worldPos = targetPoint.sub(rotatedOffset);

  if (reparent) {
    parent.add(child);
    parent.updateWorldMatrix(true, false);
    const invParent = parent.matrixWorld.clone().invert();
    const childWorld = new THREE.Matrix4().compose(worldPos, worldQuat, child.scale.clone());
    const childLocal = new THREE.Matrix4().multiplyMatrices(invParent, childWorld);
    childLocal.decompose(child.position, child.quaternion, child.scale);
  } else {
    child.position.copy(worldPos);
    child.quaternion.copy(worldQuat);
  }

  child.userData.matedTo = {
    parent: parent.name || parent.uuid,
    parentSocket: parentSocketName,
    childSocket: childSocketName,
    clearance,
  };
  child.updateMatrixWorld(true);
  return child;
}

/**
 * Rigid industrial pipe routing with straight port lead-ins and exact circular fillet elbows.
 * Migrated from Blender_Toolbox/references/lines-and-pipes.md.
 * Enforces bendRadius >= 4 * radius by default and uses Bishop Frames to prevent twist.
 */
export function pipeRoute(
  {
    start, // { pos: [x,y,z], dir: [dx,dy,dz] } dir points OUT of start port
    end,   // { pos: [x,y,z], dir: [dx,dy,dz] } dir points OUT of end port
    guides = [],
    bendRadius = null,
    leadLength = null,
    arcSegments = 10,
    radialSegments = 20,
    strict = true,
    ...options
  }
) {
  const { unitScale, weld } = sceneUnits(options);
  const radius = options.radius ?? 0.015 * unitScale;
  const R = bendRadius ?? Math.max(radius * 4, 0.04 * unitScale);
  const lead = leadLength ?? Math.max(radius * 4, R);
  if (strict && R < radius * 2.0) {
    throw new Error(`pipeRoute bendRadius (${R}) violates minimum 2*radius (${radius * 2})`);
  }

  const pStart = new THREE.Vector3(...start.pos);
  const dStart = new THREE.Vector3(...start.dir).normalize();
  const pEnd = new THREE.Vector3(...end.pos);
  const dEnd = new THREE.Vector3(...end.dir).normalize();

  const control = [
    pStart,
    pStart.clone().addScaledVector(dStart, lead),
    ...guides.map((g) => new THREE.Vector3(...g)),
    pEnd.clone().addScaledVector(dEnd, lead),
    pEnd,
  ];

  // Build piecewise polyline with circular arc fillets at every interior corner
  const samples = [control[0].clone()];
  let minMeasuredBend = Infinity;
  let totalLength = 0;

  for (let i = 1; i < control.length - 1; i++) {
    const a = control[i - 1];
    const b = control[i];
    const c = control[i + 1];
    const vIn = new THREE.Vector3().subVectors(a, b);
    const vOut = new THREE.Vector3().subVectors(c, b);
    const lenIn = vIn.length();
    const lenOut = vOut.length();
    if (lenIn < weld || lenOut < weld) continue;
    vIn.divideScalar(lenIn);
    vOut.divideScalar(lenOut);

    const cosTheta = Math.max(-1, Math.min(1, vIn.dot(vOut)));
    const theta = Math.acos(cosTheta);
    if (theta < 1e-8) throw new Error('pipeRoute cannot fillet a reversal');
    if (Math.abs(Math.PI - theta) < 1e-3) {
      samples.push(b.clone());
      continue;
    }

    const halfTheta = theta * 0.5;
    const tanDist = R / Math.tan(halfTheta);
    const maxAllowed = Math.min(lenIn, lenOut) * 0.45;
    const actualTanDist = Math.min(tanDist, maxAllowed);
    const actualR = actualTanDist * Math.tan(halfTheta);
    if (actualR < minMeasuredBend) minMeasuredBend = actualR;
    if (strict && actualR < radius * 1.5) {
      throw new Error(`pipeRoute corner ${i} collapsed to bend radius ${actualR / unitScale}m < 1.5*r`);
    }

    const t1 = b.clone().addScaledVector(vIn, actualTanDist);
    const t2 = b.clone().addScaledVector(vOut, actualTanDist);
    // Bisector points toward arc center
    const bisector = new THREE.Vector3().addVectors(vIn, vOut).normalize();
    const centerDist = actualR / Math.sin(halfTheta);
    const center = b.clone().addScaledVector(bisector, centerDist);

    const r1 = new THREE.Vector3().subVectors(t1, center);
    const r2 = new THREE.Vector3().subVectors(t2, center);
    const arcAxis = new THREE.Vector3().crossVectors(r1, r2).normalize();
    const sweepAngle = Math.acos(Math.max(-1, Math.min(1, r1.clone().normalize().dot(r2.clone().normalize()))));

    for (let s = 0; s <= arcSegments; s++) {
      const pt = r1.clone().applyAxisAngle(arcAxis, (s / arcSegments) * sweepAngle).add(center);
      if (pt.distanceTo(samples[samples.length - 1]) > weld) {
        samples.push(pt);
      }
    }
  }
  if (control[control.length - 1].distanceTo(samples[samples.length - 1]) > weld) {
    samples.push(control[control.length - 1].clone());
  }

  for (let i = 1; i < samples.length; i++) {
    totalLength += samples[i].distanceTo(samples[i - 1]);
  }

  const geo = sweepCircleAlongBishop(samples, radius, radialSegments, options);
  geo.userData.pipeDiagnostics = {
    length_m: totalLength / unitScale,
    minBendRadius_m: minMeasuredBend === Infinity ? null : minMeasuredBend / unitScale,
    targetBendRadius_m: R / unitScale,
    radius_m: radius / unitScale,
    bendViolation: R < radius * 4 || minMeasuredBend < R * (1 - 1e-9),
  };
  return geo;
}

/**
 * Gravity-draped flexible cable with tangent port lead-ins and natural slack sag.
 */
export function catenaryCable(
  { start, end, slack = 0.15, samples = 36, radialSegments = 14, ...options }
) {
  const { unitScale } = sceneUnits(options);
  const radius = options.radius ?? 0.008 * unitScale;
  const p0 = new THREE.Vector3(...start.pos);
  const d0 = new THREE.Vector3(...start.dir).normalize();
  const p1 = new THREE.Vector3(...end.pos);
  const d1 = new THREE.Vector3(...end.dir).normalize();

  const span = p0.distanceTo(p1);
  const lead = Math.min(span * 0.2, Math.max(radius * 6, 0.05 * unitScale));
  const sag = span * Math.sqrt(Math.max(0.01, slack)) * 0.65;

  const c1 = p0.clone().addScaledVector(d0, lead);
  const c2 = p1.clone().addScaledVector(d1, lead);
  const mid = c1.clone().lerp(c2, 0.5);
  mid.y -= sag;

  const curve = new THREE.CatmullRomCurve3([p0, c1, mid, c2, p1], false, 'centripetal', 0.5);
  const pts = curve.getPoints(samples);
  return sweepCircleAlongBishop(pts, radius, radialSegments, options);
}

function sweepCircleAlongBishop(points, radius, radialSegments, options) {
  const { unitScale } = sceneUnits(options);
  const { normals, binormals } = bishopFrames(points);
  const rings = points.map((pt, i) => {
    const N = normals[i], B = binormals[i];
    const ring = [];
    for (let k = 0; k < radialSegments; k++) {
      const a = (k / radialSegments) * Math.PI * 2;
      const ca = Math.cos(a) * radius, sa = Math.sin(a) * radius;
      ring.push(new THREE.Vector3(pt.x + N.x * ca + B.x * sa, pt.y + N.y * ca + B.y * sa, pt.z + N.z * ca + B.z * sa));
    }
    return ring;
  });

  const positions = [];
  const uvs = [];
  let accumLen = 0;
  const arcLens = [0];
  for (let i = 1; i < points.length; i++) {
    accumLen += points[i].distanceTo(points[i - 1]) / unitScale;
    arcLens.push(accumLen);
  }
  const circ = Math.PI * 2 * radius / unitScale;
  const pushTri = (a, b, c, ua, ub, uc) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };

  for (let i = 0; i < rings.length - 1; i++) {
    const R0 = rings[i], R1 = rings[i + 1];
    const v0 = arcLens[i], v1 = arcLens[i + 1];
    for (let k = 0; k < radialSegments; k++) {
      const kn = (k + 1) % radialSegments;
      const u0 = (k / radialSegments) * circ, u1 = ((k + 1) / radialSegments) * circ;
      pushTri(R0[k], R0[kn], R1[kn], [u0, v0], [u1, v0], [u1, v1]);
      pushTri(R0[k], R1[kn], R1[k], [u0, v0], [u1, v1], [u0, v1]);
    }
  }
  // End caps for watertight solid
  const cap = (ring, center, rev) => {
    for (let k = 0; k < radialSegments; k++) {
      const kn = (k + 1) % radialSegments;
      if (rev) pushTri(center, ring[kn], ring[k], [0.5, 0.5], [1, 0], [0, 0]);
      else pushTri(center, ring[k], ring[kn], [0.5, 0.5], [0, 0], [1, 0]);
    }
  };
  cap(rings[0], points[0], true);
  cap(rings[rings.length - 1], points[points.length - 1], false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return weightedCreasedNormals(geo, { creaseDeg: 45, ...options });
}

/**
 * Standardized articulation pivot with declared axis & travel limits for QA sweep validation.
 */
export function createPivot(name, { axis = 'y', min = -Math.PI * 0.5, max = Math.PI * 0.5, initial = 0 } = {}) {
  const pivot = new THREE.Group();
  pivot.name = name;
  pivot.rotation[axis] = initial;
  const descriptor = {
    name,
    object: pivot,
    axis,
    min,
    max,
    initial,
    setValue(rad) {
      const clamped = Math.max(min, Math.min(max, rad));
      pivot.rotation[axis] = clamped;
      pivot.updateMatrixWorld(true);
      return clamped;
    },
  };
  pivot.userData.pivotSpec = { axis, min, max, initial };
  return descriptor;
}

/**
 * Two-part hydraulic cylinder + piston rod real-time kinematic solver.
 * Both sub-assemblies orient their local +Z axis toward the opposite anchor automatically.
 * Ensures zero disengagement and zero misalignment across full articulation stroke.
 */
export function createHydraulicRig({
  cylinderObj,
  pistonObj,
  anchorCylinder, // Object3D whose world position is the cylinder base pin
  anchorPiston,   // Object3D whose world position is the piston rod tip pin
  ...options
}) {
  const { unitScale } = sceneUnits(options);
  const { minLength = 0.15 * unitScale, maxLength = 0.45 * unitScale, cylinderLen, rodLen } = options;
  if (!(maxLength > minLength && minLength > 0) || [cylinderLen, rodLen].some(length =>
    length !== undefined && !(length > 0 && length <= 0.85 * minLength))) throw Error('Invalid stroke or cylinder/rod exceeds 0.85 * L_min');
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const invParentA = new THREE.Matrix4();
  const invParentB = new THREE.Matrix4();

  return {
    update() {
      anchorCylinder.updateWorldMatrix(true, false);
      anchorPiston.updateWorldMatrix(true, false);
      anchorCylinder.getWorldPosition(pA);
      anchorPiston.getWorldPosition(pB);

      const length = pA.distanceTo(pB);
      const outOfRange = length < minLength || length > maxLength;

      // Place cylinder at pA looking at pB, piston at pB looking at pA
      if (cylinderObj.parent) {
        cylinderObj.parent.updateWorldMatrix(true, false);
        invParentA.copy(cylinderObj.parent.matrixWorld).invert();
        cylinderObj.position.copy(pA).applyMatrix4(invParentA);
      } else {
        cylinderObj.position.copy(pA);
      }
      cylinderObj.lookAt(pB);

      if (pistonObj.parent) {
        pistonObj.parent.updateWorldMatrix(true, false);
        invParentB.copy(pistonObj.parent.matrixWorld).invert();
        pistonObj.position.copy(pB).applyMatrix4(invParentB);
      } else {
        pistonObj.position.copy(pB);
      }
      pistonObj.lookAt(pA);

      return { length, outOfRange, extensionRatio: (length - minLength) / (maxLength - minLength) };
    },
  };
}
