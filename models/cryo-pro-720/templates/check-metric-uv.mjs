/**
 * 全机物理三角形 Metric UV0 硬门禁 & 部件最小间隙检测工具模板
 *
 * 门禁标准：
 * 1. 每个可见物理 Mesh 必须存在 `uv` 属性，且所有顶点 UV 为有限实数（无 NaN / Infinity）。
 * 2. 每个非零面积物理三角形的 UV 三角形面积必须 > 1e-10（无退化贴图拉伸或黑斑）。
 * 3. 可选：检查两网格顶点对目标平面/包围盒的最小间隙，防止斜面安装件（如滑轮/支架）穿模。
 */
import * as THREE from 'three';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _ab = new THREE.Vector3();
const _ac = new THREE.Vector3();
const _cross = new THREE.Vector3();

/**
 * 扫描场景或部件树中的所有物理 Mesh，校验每一个三角形的 Metric UV0 合法性。
 * @param {THREE.Object3D} root
 * @param {{ minGeoAreaMm2?: number, minUvArea?: number, skipPredicate?: (mesh: THREE.Mesh) => boolean }} [opts]
 */
export function auditSceneMetricUV0(root, opts = {}) {
  const minGeoAreaMm2 = opts.minGeoAreaMm2 ?? 1e-6;
  const minUvArea = opts.minUvArea ?? 1e-10;
  const skipPredicate = opts.skipPredicate ?? ((m) => m.userData?.isHelper || m.userData?.isGhost);

  let meshCount = 0;
  let triangleCount = 0;
  let missingUvMeshes = [];
  let nonFiniteUvCount = 0;
  let degenerateUvTriCount = 0;
  const badSamples = [];

  root.traverse((obj) => {
    if (!obj.isMesh || skipPredicate(obj)) return;
    meshCount += 1;
    const geom = obj.geometry;
    const pos = geom?.attributes?.position;
    const uv = geom?.attributes?.uv;
    if (!pos) return;
    if (!uv) {
      missingUvMeshes.push(obj.name || obj.userData?.id || `mesh_${meshCount}`);
      return;
    }

    const index = geom.index;
    const triTotal = index ? index.count / 3 : pos.count / 3;
    triangleCount += triTotal;

    for (let t = 0; t < triTotal; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      const u0 = uv.getX(i0), v0 = uv.getY(i0);
      const u1 = uv.getX(i1), v1 = uv.getY(i1);
      const u2 = uv.getX(i2), v2 = uv.getY(i2);

      if (
        !Number.isFinite(u0) || !Number.isFinite(v0) ||
        !Number.isFinite(u1) || !Number.isFinite(v1) ||
        !Number.isFinite(u2) || !Number.isFinite(v2)
      ) {
        nonFiniteUvCount += 1;
        if (badSamples.length < 10) {
          badSamples.push({ mesh: obj.name || obj.userData?.id, tri: t, reason: 'non-finite-uv' });
        }
        continue;
      }

      _a.fromBufferAttribute(pos, i0);
      _b.fromBufferAttribute(pos, i1);
      _c.fromBufferAttribute(pos, i2);
      _ab.subVectors(_b, _a);
      _ac.subVectors(_c, _a);
      const geoArea = 0.5 * _cross.crossVectors(_ab, _ac).length();
      if (geoArea < minGeoAreaMm2) continue;

      const uvArea = 0.5 * Math.abs((u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0));
      if (uvArea < minUvArea) {
        degenerateUvTriCount += 1;
        if (badSamples.length < 10) {
          badSamples.push({
            mesh: obj.name || obj.userData?.id,
            tri: t,
            geoArea,
            uvArea,
            reason: 'degenerate-uv',
          });
        }
      }
    }
  });

  const ok = missingUvMeshes.length === 0 && nonFiniteUvCount === 0 && degenerateUvTriCount === 0;
  return {
    ok,
    meshCount,
    triangleCount,
    missingUvMeshes,
    nonFiniteUvCount,
    degenerateUvTriCount,
    badSamples,
  };
}

/**
 * 斜面/安装面顶点探针：在局部窗口内沿面外法向 `normal` 搜索母体网格的真实表面投影极值，
 * 避免因 ExtrudeGeometry 倒角或厚度偏差导致安装件陷入母体。
 *
 * @param {THREE.BufferGeometry} hostGeometry
 * @param {THREE.Vector3} outwardNormal 单位外法向
 * @param {(x: number, y: number, z: number) => boolean} windowFilter 安装区域过滤函数
 * @returns {number} 沿 outwardNormal 的最大表面投影距离 (mm)
 */
export function probeHostSurfaceOffset(hostGeometry, outwardNormal, windowFilter) {
  const n = outwardNormal.clone().normalize();
  const pos = hostGeometry.attributes.position;
  let maxDist = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (!windowFilter(x, y, z)) continue;
    const d = x * n.x + y * n.y + z * n.z;
    if (d > maxDist) maxDist = d;
  }
  if (!Number.isFinite(maxDist)) {
    throw new Error('probeHostSurfaceOffset: 指定安装窗口内未命中任何母体顶点');
  }
  return maxDist;
}

/**
 * 为任意几何体生成统一公制三平面投影 UV0（默认 1 UV unit = tileMm 毫米），
 * 保证拉伸件、车削件、管线件共用同一 6 通道 PBR 贴图时纹理密度严格一致且无退化。
 *
 * @param {THREE.BufferGeometry} geometry
 * @param {number} [tileMm=40]
 */
export function applyMetricBoxUV0(geometry, tileMm = 40) {
  if (!Number.isFinite(tileMm) || tileMm <= 0) throw Error('Invalid tileMm');
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.computeVertexNormals();
  const pos = g.attributes.position;
  const nrm = g.attributes.normal;
  const uvArr = new Float32Array(pos.count * 2);
  const inv = 1 / tileMm;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    if (ax >= ay && ax >= az) {
      uvArr[i * 2] = z * inv;
      uvArr[i * 2 + 1] = y * inv;
    } else if (ay >= ax && ay >= az) {
      uvArr[i * 2] = x * inv;
      uvArr[i * 2 + 1] = z * inv;
    } else {
      uvArr[i * 2] = x * inv;
      uvArr[i * 2 + 1] = y * inv;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  return g;
}

function principalAxis(position) {
  const mean = new THREE.Vector3(), point = new THREE.Vector3();
  for (let vertex = 0; vertex < position.count; vertex++) mean.add(point.fromBufferAttribute(position, vertex));
  mean.divideScalar(position.count);
  const matrix = new THREE.Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0);
  for (let vertex = 0; vertex < position.count; vertex++) {
    point.fromBufferAttribute(position, vertex).sub(mean);
    for (let col = 0; col < 3; col++) for (let row = 0; row < 3; row++) {
      matrix.elements[col * 3 + row] += point.getComponent(col) * point.getComponent(row);
    }
  }
  const basis = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  const strength = axis => point.copy(axis).applyMatrix3(matrix).lengthSq();
  for (const axis of basis) {
    for (let step = 0; step < 32; step++) axis.applyMatrix3(matrix).normalize();
  }
  const axis = basis.sort((left, right) => strength(right) - strength(left))[0];
  const dominant = [0, 1, 2].sort((left, right) => Math.abs(axis.getComponent(right)) - Math.abs(axis.getComponent(left)))[0];
  return axis.getComponent(dominant) < 0 ? axis.negate() : axis;
}

export function applyPrincipalAxisUV0(geometry, { tileMm = 100, grainAxis = null } = {}) {
  const axis = grainAxis == null ? principalAxis(geometry.attributes.position) :
    grainAxis.isVector3 ? grainAxis.clone() : new THREE.Vector3().fromArray(grainAxis);
  if (!(axis.lengthSq() > 0 && Number.isFinite(axis.lengthSq()) && tileMm > 0 && Number.isFinite(tileMm))) throw Error('Invalid grain axis or tileMm');
  axis.normalize();
  const result = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = result.attributes.position, uv = new THREE.BufferAttribute(new Float32Array(position.count * 2), 2);
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const normal = new THREE.Vector3(), tangent = new THREE.Vector3(), bitangent = new THREE.Vector3();
  const endGrain = new THREE.Vector3(Math.abs(axis.x) < .8 ? 1 : 0, Math.abs(axis.x) < .8 ? 0 : 1, 0).projectOnPlane(axis).normalize();
  for (let start = 0; start < position.count; start += 3) {
    for (let corner = 0; corner < 3; corner++) corners[corner].fromBufferAttribute(position, start + corner);
    THREE.Triangle.getNormal(...corners, normal);
    tangent.copy(axis).projectOnPlane(normal);
    if (tangent.lengthSq() < 1e-10) tangent.copy(endGrain).projectOnPlane(normal);
    tangent.normalize();
    bitangent.crossVectors(normal, tangent).normalize();
    for (let corner = 0; corner < 3; corner++) {
      const point = corners[corner];
      uv.setXY(start + corner, point.dot(tangent) / tileMm, point.dot(bitangent) / tileMm);
    }
  }
  result.setAttribute('uv', uv);
  result.userData.grainAxis = axis.toArray();
  return result;
}
