/**
 * 机械装配体核心单测模板（Node built-in test runner: `node --test`）
 *
 * 覆盖五大硬门禁：
 * 1. BOM 实例唯一性 + DAG 无环可逆拓扑
 * 2. 1-DOF 销轴 Twist-Swing 纯度 (< 1e-6 rad) + 销轴世界共线 + 机械硬止挡
 * 3. 四连杆/滑块曲柄全行程孔心闭合误差 (< 0.05 mm)
 * 4. 反向故障注入（Fault Injection）：人为注入非法 Swing、旋转网格、平移销轴、断连杆必须报红
 * 5. 拆装断链物理因果：拆掉上游传动件后，下游关节必须真实冻结
 *
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const ADAPTER_CONFIG = {
  offAxisTolRad: 1e-6,
  pinAlignTolRad: 1e-6,
  linkagePinTolMm: 0.05,
  sampleFrames: 360,
};

/**
 * Twist-Swing 分解：测量单轴转动副偏离声明物理销轴 `pinAxisLocal` 的非法越权摆动角（弧度）
 * 理想 1-DOF 铰链恒为 0；门禁阈值 < 1e-6 rad。
 */
export function measureOffAxisRotationRad(jointObj, restQuaternion, pinAxisLocal) {
  assert.ok(pinAxisLocal.lengthSq() > 0, 'Missing revolute axis');
  const qDelta = restQuaternion.clone().invert().multiply(jointObj.quaternion).normalize();
  const axis = pinAxisLocal.clone().normalize();
  const dot = qDelta.x * axis.x + qDelta.y * axis.y + qDelta.z * axis.z;
  const twist = new THREE.Quaternion(axis.x * dot, axis.y * dot, axis.z * dot, qDelta.w);
  if (twist.lengthSq() < 1e-12) return Math.PI;
  twist.normalize();
  const swing = twist.clone().invert().multiply(qDelta).normalize();
  const swingSin = Math.min(1, Math.hypot(swing.x, swing.y, swing.z));
  return 2 * Math.asin(swingSin);
}

/**
 * 测量父级耳孔轴线与子级销轴世界方向之间的夹角偏差（弧度）
 */
export function measurePinAxisMisalignmentRad(parentObj, parentAxisLocal, childObj, childAxisLocal) {
  assert.ok(parentAxisLocal.lengthSq() > 0 && childAxisLocal.lengthSq() > 0, 'Missing pin axis');
  parentObj.updateWorldMatrix(true, false);
  childObj.updateWorldMatrix(true, false);
  const pWorld = parentAxisLocal.clone().transformDirection(parentObj.matrixWorld).normalize();
  const cWorld = childAxisLocal.clone().transformDirection(childObj.matrixWorld).normalize();
  const crossLen = pWorld.clone().cross(cWorld).length();
  return Math.asin(Math.min(1, crossLen));
}

function worldAnchor(anchor, offset = new THREE.Vector3()) {
  if (anchor.isObject3D) return anchor.localToWorld(offset.clone());
  return anchor.isVector3 ? anchor.clone() : new THREE.Vector3().fromArray(anchor);
}

export function measureSphericalJointErrorMm(ball, socket, ballLocal, socketLocal, unitToMm = 1) {
  return worldAnchor(ball, ballLocal).distanceTo(worldAnchor(socket, socketLocal)) * unitToMm;
}

export function measurePrismaticTravel(current, rest, axisWorld, unitToMm = 1) {
  const delta = worldAnchor(current).sub(worldAnchor(rest)).multiplyScalar(unitToMm);
  const axis = worldAnchor(axisWorld).normalize();
  assert.ok(axis.lengthSq() > 0, 'Missing guide axis');
  const travelMm = delta.dot(axis);
  const lateralMm = delta.addScaledVector(axis, -travelMm).length();
  return { travelMm, lateralMm };
}

export function measureContinuousRatioError(driver, follower, expectedRatio, { wrapped = false } = {}) {
  assert.ok(driver.length >= 2 && driver.length === follower.length && Number.isFinite(expectedRatio));
  const increment = value => wrapped ? Math.atan2(Math.sin(value), Math.cos(value)) : value;
  let input = 0, output = 0, maximum = 0, excitation = 0;
  for (let index = 1; index < driver.length; index++) {
    input += increment(driver[index] - driver[index - 1]);
    output += increment(follower[index] - follower[index - 1]);
    excitation = Math.max(excitation, Math.abs(input));
    maximum = Math.max(maximum, Math.abs(output - input * expectedRatio));
  }
  assert.ok(excitation > 1e-9 && Number.isFinite(maximum), 'Invalid or stationary ratio sample');
  return maximum;
}

export function verifyFaultInjectionClearsBore({ travelMm, insertionDepthMm, contactToleranceMm, measuredGapMm }) {
  assert.ok([travelMm, insertionDepthMm, contactToleranceMm, measuredGapMm].every(Number.isFinite));
  assert.ok(insertionDepthMm > 0 && contactToleranceMm >= 0);
  assert.ok(travelMm > insertionDepthMm + contactToleranceMm, 'Fault still inside deep bore or contact band');
  assert.ok(measuredGapMm > contactToleranceMm, 'Fault still contacts host');
  return true;
}

/**
 * 校验前置依赖 DAG 无环且可 100% 拆完并严格逆序复原
 */
export function verifyReversibleDAG(parts) {
  const byId = new Map(parts.map((p) => [p.instanceId, p]));
  assert.equal(byId.size, parts.length, 'BOM instanceId 必须全局唯一');

  const inDegree = new Map();
  const dependents = new Map();
  for (const p of parts) {
    inDegree.set(p.instanceId, (p.blockedBy || []).length);
    dependents.set(p.instanceId, []);
  }
  for (const p of parts) {
    for (const blocker of p.blockedBy || []) {
      assert.ok(byId.has(blocker), `未知前置阻挡件: ${blocker} (in ${p.instanceId})`);
      dependents.get(blocker).push(p.instanceId);
    }
  }

  const queue = [];
  for (const [id, deg] of inDegree) if (deg === 0) queue.push(id);
  const order = [];
  while (queue.length) {
    const cur = queue.shift();
    order.push(cur);
    for (const nxt of dependents.get(cur)) {
      const d = inDegree.get(nxt) - 1;
      inDegree.set(nxt, d);
      if (d === 0) queue.push(nxt);
    }
  }
  assert.equal(order.length, parts.length, 'blockedBy 依赖图存在环，无法 100% 拆装！');
  return order;
}

/**
 * 核心单轴关节与四连杆巡检（接入项目 model 后直接调用）
 */
export function auditJointsAndLinkages({ joints, linkages }) {
  let maxOffAxisJointAngle_rad = 0;
  let maxPinAxisMisalignment_rad = 0;
  let maxPinAxisOffset_mm = 0;
  let maxLinkagePinError_mm = 0;
  let jointLimitViolations = 0;

  for (const joint of joints) {
    const offAxis = measureOffAxisRotationRad(joint.object, joint.restQuaternion, joint.pinAxisLocal);
    maxOffAxisJointAngle_rad = Math.max(maxOffAxisJointAngle_rad, offAxis);

    if (joint.parentObject) {
      const parentAxis = joint.parentAxisLocal ?? joint.pinAxisLocal;
      const misalign = measurePinAxisMisalignmentRad(
        joint.parentObject,
        parentAxis,
        joint.object,
        joint.pinAxisLocal,
      );
      maxPinAxisMisalignment_rad = Math.max(maxPinAxisMisalignment_rad, misalign);
      const axis = parentAxis.clone().transformDirection(joint.parentObject.matrixWorld);
      const pin = worldAnchor(joint.object, joint.pinCenterLocal);
      const bore = worldAnchor(joint.parentObject, joint.boreCenterLocal);
      const offset = measurePrismaticTravel(pin, bore, axis, joint.unitToMm ?? 1).lateralMm;
      maxPinAxisOffset_mm = Math.max(maxPinAxisOffset_mm, offset);
    }

    if (joint.currentAngleRad < joint.minRad - 1e-6 || joint.currentAngleRad > joint.maxRad + 1e-6) {
      jointLimitViolations += 1;
    }
  }

  for (const link of linkages) {
    const pA = link.getPinAWorld();
    const pB = link.getPinBWorld();
    const err = Math.abs(pA.distanceTo(pB) - link.nominalLengthMm);
    maxLinkagePinError_mm = Math.max(maxLinkagePinError_mm, err);
  }

  return {
    maxOffAxisJointAngle_rad,
    maxPinAxisMisalignment_rad,
    maxPinAxisOffset_mm,
    maxLinkagePinError_mm,
    jointLimitViolations,
  };
}

// ── 模板自检用例（不依赖外部项目即可验证工具函数本身正确） ────────────────────
test('Template self-check: 1-DOF purity & fault injection', () => {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const pinAxis = new THREE.Vector3(0, 0, 1);
  const restQ = pivot.quaternion.clone();

  // 1) 正向合法旋转（仅绕 Z 轴）
  pivot.rotation.set(0, 0, 0.72);
  let diag = auditJointsAndLinkages({
    joints: [{
      object: pivot,
      parentObject: root,
      restQuaternion: restQ,
      pinAxisLocal: pinAxis,
      currentAngleRad: 0.72,
      minRad: 0,
      maxRad: Math.PI / 2,
    }],
    linkages: [],
  });
  assert.ok(diag.maxOffAxisJointAngle_rad < ADAPTER_CONFIG.offAxisTolRad);
  assert.ok(diag.maxPinAxisMisalignment_rad < ADAPTER_CONFIG.pinAlignTolRad);
  assert.equal(diag.jointLimitViolations, 0);

  // 2) 反向故障注入：向 1-DOF 关节注入 0.03 rad 非法 Y 轴 Swing 必须被捕获
  pivot.rotation.set(0, 0.03, 0.72);
  diag = auditJointsAndLinkages({
    joints: [{
      object: pivot,
      parentObject: root,
      restQuaternion: restQ,
      pinAxisLocal: pinAxis,
      currentAngleRad: 0.72,
      minRad: 0,
      maxRad: Math.PI / 2,
    }],
    linkages: [],
  });
  assert.ok(
    diag.maxOffAxisJointAngle_rad > 0.02,
    '故障注入失败：诊断器未拦截非法非轴向摆动 (Swing)！',
  );
  assert.ok(
    diag.maxPinAxisMisalignment_rad > 0.02,
    '故障注入失败：诊断器未拦截父子销轴错位！',
  );
});

test('Template self-check: reversible DAG detects cycles', () => {
  const okOrder = verifyReversibleDAG([
    { instanceId: 'screw_1', blockedBy: [] },
    { instanceId: 'cover_1', blockedBy: ['screw_1'] },
    { instanceId: 'motor_1', blockedBy: ['cover_1'] },
  ]);
  assert.deepEqual(okOrder, ['screw_1', 'cover_1', 'motor_1']);

  assert.throws(
    () => verifyReversibleDAG([
      { instanceId: 'a', blockedBy: ['b'] },
      { instanceId: 'b', blockedBy: ['a'] },
    ]),
    /存在环/,
  );
});

test('Parallel displaced pins fail collinearity; a spherical bearing may turn but not separate', () => {
  const ball = new THREE.Object3D(), socket = new THREE.Object3D();
  const axis = new THREE.Vector3(0, 1, 0);
  ball.rotation.set(.3, .2, -.4);
  assert.equal(measureSphericalJointErrorMm(ball, socket), 0);
  ball.rotation.set(0, .2, 0);
  ball.position.set(.4, 3, 0);
  assert.equal(measurePinAxisMisalignmentRad(socket, axis, ball, axis), 0);
  assert.equal(measurePrismaticTravel(ball, socket, axis).lateralMm, .4);
  const joint = { object: ball, parentObject: socket, restQuaternion: new THREE.Quaternion(), pinAxisLocal: axis,
    currentAngleRad: .2, minRad: 0, maxRad: 1 };
  const offset = () => auditJointsAndLinkages({ joints: [joint], linkages: [] }).maxPinAxisOffset_mm;
  assert.equal(offset(), .4);
  joint.boreCenterLocal = new THREE.Vector3(.4, 0, 0);
  assert.equal(offset(), 0);
  assert.ok(measureSphericalJointErrorMm(ball, socket) > 3);
});

test('Prismatic and screw: signed travel, lead, transverse drift and hard stops', () => {
  const axis = new THREE.Vector3(2, 1, 3).normalize();
  const rest = new THREE.Vector3(3, -4, 1);
  for (let step = -12; step <= 12; step++) {
    const angle = step * Math.PI / 2, travel = 2 * angle / (2 * Math.PI);
    const sample = measurePrismaticTravel(rest.clone().addScaledVector(axis, travel), rest, axis);
    assert.ok(Math.abs(sample.travelMm - travel) < 1e-9 && sample.lateralMm < 1e-9);
  }
  const object = new THREE.Object3D();
  const joint = { object, pinAxisLocal: axis, restQuaternion: object.quaternion.clone(), currentAngleRad: 2, minRad: 0, maxRad: 1 };
  assert.equal(auditJointsAndLinkages({ joints: [joint], linkages: [] }).jointLimitViolations, 1);
});

test('Four-bar linkage: two-circle closure throughout a revolution, then a shifted hole', () => {
  const fixed = new THREE.Vector3(6, 0, 0);
  for (let step = 0; step <= ADAPTER_CONFIG.sampleFrames; step++) {
    const angle = step * 2 * Math.PI / ADAPTER_CONFIG.sampleFrames;
    const crank = new THREE.Vector3(2 * Math.cos(angle), 2 * Math.sin(angle), 0);
    const baseline = fixed.clone().sub(crank), length = baseline.length();
    const along = (36 - 25 + length ** 2) / (2 * length);
    const normal = new THREE.Vector3(-baseline.y, baseline.x, 0).normalize();
    const knee = crank.clone().addScaledVector(baseline.normalize(), along).addScaledVector(normal, Math.sqrt(36 - along ** 2));
    const linkages = [[crank, 6], [fixed, 5]].map(([origin, nominalLengthMm]) => ({
      nominalLengthMm, getPinAWorld: () => origin, getPinBWorld: () => knee,
    }));
    const residual = () => auditJointsAndLinkages({ joints: [], linkages }).maxLinkagePinError_mm;
    assert.ok(residual() < ADAPTER_CONFIG.linkagePinTolMm);
    knee.addScaledVector(normal, 1);
    assert.ok(residual() > ADAPTER_CONFIG.linkagePinTolMm);
  }
});

test('Continuous signed ratio across wraps, dropped turn and broken drive freeze', () => {
  const input = Array.from({ length: 101 }, (_, index) => index * .4);
  const output = input.map(angle => 1 - angle / 2);
  const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
  assert.ok(measureContinuousRatioError(input.map(wrap), output.map(wrap), -.5, { wrapped: true }) < 1e-10);
  const lostTurn = output.map((angle, index) => index >= 50 ? angle + 2 * Math.PI : angle);
  assert.ok(measureContinuousRatioError(input, lostTurn, -.5) > 6);
  const removed = new Set(), follower = new THREE.Object3D();
  function update(angle) {
    if (removed.has('driver')) return 'broken-link';
    follower.rotation.y = -angle / 2;
  }
  update(2);
  const frozen = follower.quaternion.clone();
  removed.add('driver');
  assert.equal(update(4), 'broken-link');
  assert.ok(frozen.equals(follower.quaternion));
  removed.clear();
  update(4);
  assert.ok(frozen.angleTo(follower.quaternion) > .9);
});

test('Deep bore controlled negative requires measured separation, not an arbitrary 8 mm', () => {
  const fixture = { insertionDepthMm: 18, contactToleranceMm: .5 };
  assert.throws(() => verifyFaultInjectionClearsBore({ ...fixture, travelMm: 8, measuredGapMm: .2 }), /deep bore/);
  assert.throws(() => verifyFaultInjectionClearsBore({ ...fixture, travelMm: 21, measuredGapMm: .4 }), /contacts/);
  assert.ok(verifyFaultInjectionClearsBore({ ...fixture, travelMm: 21, measuredGapMm: 3 }));
});
