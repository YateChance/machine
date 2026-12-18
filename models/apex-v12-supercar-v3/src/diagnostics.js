import { crankRadius, rodLength, gearPairs, radians, tieLength, controlLength, pushLength, corners } from './kin.js'

export function diagnose(kin, parts = []) {
  const errors = []
  function check(valid, code) { if (!valid && !errors.includes(code)) errors.push(code) }
  const close = (first, second, limit = 1e-6) => Math.abs(first - second) < limit
  let maxLinkagePinError_mm = 0, maxOffAxisJointAngle_rad = 0
  const linkage = (distance, length, name) => {
    const error = Math.abs(distance - length)
    check(error < .05, name)
    maxLinkagePinError_mm = Math.max(maxLinkagePinError_mm, error)
  }
  for (const cylinder of kin.cylinders) {
    linkage(Math.hypot(cylinder.pinX, cylinder.wrist - cylinder.pinY), rodLength, 'rod-closure')
    check(close(cylinder.wrist, crankRadius * Math.cos(cylinder.angle) + Math.sqrt(rodLength ** 2 - (crankRadius * Math.sin(cylinder.angle)) ** 2)), 'slider-law')
    check(close(cylinder.pinX, -crankRadius * Math.sin(cylinder.angle)) && close(cylinder.pinY, crankRadius * Math.cos(cylinder.angle)), 'crank-pin')
    check(close(cylinder.pinX - rodLength * Math.sin(cylinder.beta), 0), 'wrist-closure')
    check([cylinder.beta, cylinder.pressure, cylinder.wrist, cylinder.angle].every(Number.isFinite), 'finite')
  }
  check(kin.cams.every(angle => close(angle * 2, kin.crank)), 'cam-ratio')
  for (const [index, gear] of kin.gears.entries()) {
    const [drive, driven] = gearPairs[index]
    check(close(gear.output * driven + gear.input * drive, 0), 'gear-ratio')
  }
  for (const corner of corners) {
    const wheel = kin.wheelStates[corner]
    check(close(wheel.caliperRoll, 0), 'fixed-caliper')
    check(Math.abs(wheel.yaw) < 24 * radians + 1e-8, 'steering-limit')
    if (corner[0] === 'F') linkage(Math.hypot(wheel.tie[0] - wheel.rackPoint[0], wheel.tie[1] - wheel.rackPoint[1], kin.bump), tieLength, 'tie-length')
  }
  if (Math.abs(kin.steer) > 1e-6) {
    const [inner, outer] = kin.steer > 0 ? kin.sides : kin.sides.toReversed()
    check(Math.abs(inner.yaw) > Math.abs(outer.yaw), 'ackermann')
  }
  const { upper, lower, rocker, pickup } = kin.suspension
  linkage(Math.hypot(upper[0] - 300, upper[1] - 98), controlLength, 'upper-arm')
  linkage(Math.hypot(lower[0] - 300, lower[1] + 98), controlLength, 'lower-arm')
  linkage(Math.hypot(lower[0] - upper[0], lower[1] - upper[1]), 196, 'upright')
  linkage(Math.hypot(pickup[0] - rocker[0], pickup[1] - rocker[1]), pushLength, 'pushrod')
  check(kin.doorAngle >= 0 && kin.doorAngle <= 66 * radians, 'door-limit')
  for (const item of parts) {
    const frame = item.frame, matrix = frame.matrixWorld.elements
    check(matrix.every(Number.isFinite), 'finite-matrix')
    if (item.mate === 'Revolute' && item.axis && (!item.corner || /^(upper|lower|rocker)_/.test(item.id))) {
      const axis = item.axis, rotation = frame.quaternion
      const swing = 2 * Math.asin(Math.min(1, Math.hypot(rotation.y * axis[2] - rotation.z * axis[1], rotation.z * axis[0] - rotation.x * axis[2], rotation.x * axis[1] - rotation.y * axis[0])))
      maxOffAxisJointAngle_rad = Math.max(maxOffAxisJointAngle_rad, swing)
      check(swing < 1e-5, 'illegal-swing')
    }
    if (item.id.startsWith('caliper_')) {
      check(close(frame.rotation.x, 0) && close(frame.rotation.z, 0) && close(frame.rotation.y, kin.wheelStates[item.corner].yaw), 'fixed-caliper')
      for (const mesh of frame.children) {
        const nominal = mesh.userData.restQuaternion
        if (nominal) check(Math.abs(mesh.quaternion.toArray().reduce((sum, value, index) => sum + value * nominal[index], 0)) > 1 - 1e-12, 'caliper-mesh')
      }
    }
    if (item.fastener && item.staticMount) check(frame.position.lengthSq() < 1e-10, 'translated-pin')
    if (item.doorDatum) {
      const anchor = item.doorDatum
      for (let index = 0; index < 3; index++) check(close(anchor[index], frame.matrix.elements[index + 12] + anchor.reduce((sum, value, column) => sum + frame.matrix.elements[column * 4 + index] * value, 0)), 'door-datum')
    }
  }
  return { ok: !errors.length, errors, maxLinkagePinError_mm, maxOffAxisJointAngle_rad }
}
