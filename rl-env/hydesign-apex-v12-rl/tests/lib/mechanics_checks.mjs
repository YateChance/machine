import {Quaternion, Vector3} from 'three'
import {corners, direction, finiteWorld, point, wheelWell} from './geometry_checks.mjs'

const radians = Math.PI / 180
const right = [1, 0, 0], up = [0, 1, 0], forward = [0, 0, 1]
const phases = [0, 120, 240, 240, 120, 0]
const gears = [[16, 56], [21, 51], [25, 47], [30, 42], [35, 37], [40, 32], [44, 28]]
const wrap = value => Math.atan2(Math.sin(value), Math.cos(value))
const zAngle = matrix => Math.atan2(matrix.elements[1], matrix.elements[0])
export const roll = matrix => Math.atan2(matrix.elements[6], matrix.elements[5])
const orientation = matrix => new Quaternion().setFromRotationMatrix(matrix)

export function twistSwing(quaternion, axis) {
  const unit = new Vector3(...axis).normalize()
  const vector = new Vector3(quaternion.x, quaternion.y, quaternion.z)
  const projected = vector.dot(unit)
  const transverse = vector.addScaledVector(unit, -projected).length()
  return {twist: wrap(2 * Math.atan2(projected, quaternion.w)), swing: 2 * Math.atan2(transverse, Math.hypot(projected, quaternion.w))}
}

export function pistonHeight(angle, radius = 42, length = 149) {
  return radius * Math.cos(angle) + Math.sqrt(length ** 2 - (radius * Math.sin(angle)) ** 2)
}

export function steeringAngle(input, side) {
  return Math.atan2(2700 * Math.sin(input), 2700 * Math.cos(input) - side * 830 * Math.sin(input))
}

export function gearSelection({command, matrix, app}) {
  command('play', false)
  command('setMotionPreset', 'still')
  const errors = []
  for (const number of [1, 2, 3, 5, 6, 7, 4]) {
    const menu = document.querySelector('select[data-field="gear"]')
    if (!menu || ![...menu.options].some(option => option.value === String(number))) return null
    menu.value = String(number)
    menu.dispatchEvent(new Event('change', {bubbles: true}))
    const [primary, secondary] = gears[number - 1]
    const start = .035, end = .174, expected = -4 * Math.PI * (end - start) * primary / secondary
    command('setActuatorValue', 'crank', start)
    finiteWorld(app.root)
    const first = zAngle(matrix('output-shaft')), wheel = roll(matrix('RR-tire'))
    command('setActuatorValue', 'crank', end)
    finiteWorld(app.root)
    errors[number - 1] = Math.max(Math.abs(wrap(zAngle(matrix('output-shaft')) - first - expected)), Math.abs(wrap(roll(matrix('RR-tire')) - wheel + expected / 3.5)))
  }
  command('setMotionPreset', 'still')
  return errors
}

export function motionChecks({app, parts, matrix, command}) {
  command('setMotionPreset', 'still')
  const turn = (input, ratio) => {
    command('setActuatorValue', input, ratio)
    finiteWorld(app.root)
  }
  const rest = new Map([...parts].map(([id, meshes]) => [id, meshes[0].matrixWorld.clone()]))
  const phase = id => wrap(zAngle(matrix(id)) - zAngle(rest.get(id)))
  let maxSwing = 0, worstPin = ''
  function checkAxis(id, axis) {
    const relative = orientation(matrix(id)).multiply(orientation(rest.get(id)).invert())
    const error = twistSwing(relative, axis).swing
    if (error > maxSwing) { maxSwing = error; worstPin = id }
  }
  const shafts = ['crankshaft', 'input-shaft', 'output-shaft', 'flywheel', 'timing-drive']
  const cams = ['L-1', 'L-2', 'R-1', 'R-2'].map(tag => 'cam-' + tag)
  const cylinders = ['L', 'R'].flatMap((bank, index) => phases.map((degrees, bay) => {
    const side = index ? -1 : 1, bankAngle = 32.5 * radians * side
    return {tag: bank + (bay + 1), side, bay, bankAngle, phase: degrees * radians, axis: new Vector3(Math.sin(bankAngle), Math.cos(bankAngle), 0)}
  }))
  let slider = 0, smallEnd = 0, bigEnd = 0, upright = 0, pinPath = 0, worstCylinder = ''
  let camError = 0, gearError = 0, driveError = 0, caliperError = 0, wheelError = 0, crankError = 0
  const sampleCount = 360
  for (let sample = 0; sample <= sampleCount; sample++) {
    const ratio = sample / sampleCount, angle = 4 * Math.PI * ratio
    turn('crank', ratio)
    for (const id of shafts) checkAxis(id, forward)
    crankError = Math.max(crankError, Math.abs(wrap(phase('crankshaft') - angle)))
    for (const {tag, side, bay, bankAngle, phase: offset, axis} of cylinders) {
      const expected = new Vector3(0, 315, -715.5 - 103 * bay + side * 11).addScaledVector(axis, pistonHeight(angle + offset + bankAngle))
      const piston = matrix('piston-' + tag), wrist = point(matrix('wrist-' + tag)), rod = matrix('rod-' + tag)
      const crankPin = point(matrix('crank-pin-' + bay), 0, 0, side * 11)
      const error = point(piston).distanceTo(expected)
      if (error > slider) { slider = error; worstCylinder = tag }
      upright = Math.max(upright, direction(piston, up).angleTo(axis))
      pinPath = Math.max(pinPath, crankPin.distanceTo(new Vector3(-42 * Math.sin(angle + offset), 315 + 42 * Math.cos(angle + offset), expected.z)))
      smallEnd = Math.max(smallEnd, point(rod, 0, 149).distanceTo(wrist), wrist.distanceTo(point(piston)))
      bigEnd = Math.max(bigEnd, point(rod).distanceTo(crankPin))
      checkAxis('rod-' + tag, forward)
    }
    for (const id of cams) {
      checkAxis(id, forward)
      camError = Math.max(camError, Math.abs(wrap(phase(id) - angle / 2)))
    }
    for (const [index, [primary, secondary]] of gears.entries()) {
      const driver = 'primary-' + (index + 1), driven = 'secondary-' + (index + 1)
      checkAxis(driver, forward); checkAxis(driven, forward)
      gearError = Math.max(gearError, Math.abs(wrap(phase(driver) - angle)), Math.abs(wrap(phase(driven) + angle * primary / secondary)))
    }
    const output = -angle * 30 / 42, axle = -output / 3.5
    driveError = Math.max(driveError, Math.abs(wrap(phase('output-shaft') - output)), Math.abs(wrap(roll(matrix('differential')) - axle)))
    for (const key of corners) {
      const speed = key[0] === 'F' ? 357 / 346 : 1
      for (const label of ['tire', 'rim', 'disc']) {
        const id = key + '-' + label
        checkAxis(id, right)
        wheelError = Math.max(wheelError, Math.abs(wrap(roll(matrix(id)) - axle * speed)))
      }
      const id = key + '-caliper'
      caliperError = Math.max(caliperError, orientation(matrix(id)).angleTo(orientation(rest.get(id))))
    }
  }
  turn('crank', 0)
  const clearances = ['FL', 'FR'].map(key => wheelWell(parts, key))
  let steering = 0, seating = 0, lengthChange = 0, rackTravel = 0, clearance = Infinity, carrier = 0
  const lengths = {}
  for (let degree = -24; degree <= 24; degree++) {
    turn('steering', (degree + 24) / 48)
    const rack = point(matrix('rack'))
    rackTravel = Math.max(rackTravel, Math.abs(rack.x))
    for (const [index, key] of corners.entries()) {
      const side = key[1] === 'L' ? 1 : -1, id = key + '-tire'
      const axle = direction(matrix(id), right).multiplyScalar(side)
      const angle = Math.atan2(-axle.z, axle.x)
      steering = Math.max(steering, Math.abs(angle - (index < 2 ? steeringAngle(degree * radians, side) : 0)))
      checkAxis(id, up)
      carrier = Math.max(carrier, direction(matrix(key + '-caliper'), right).multiplyScalar(side).angleTo(axle))
      if (index >= 2) continue
      const tie = matrix(key + '-tie'), socket = point(matrix(key + '-rack-ball'))
      const inner = point(tie, 0, -.5), outer = point(tie, 0, .5)
      const end = point(matrix(key + '-steer-arm'), -side * 70.25, -15, -158.15)
      lengths[key] ??= inner.distanceTo(outer)
      lengthChange = Math.max(lengthChange, Math.abs(inner.distanceTo(outer) - lengths[key]))
      seating = Math.max(seating, inner.distanceTo(socket), outer.distanceTo(end), socket.distanceTo(rack.clone().add(new Vector3(side * 328.38, 0, 0))))
      clearance = Math.min(clearance, clearances[index]())
    }
  }
  turn('steering', .5)
  let closure = 0, bumpError = 0, compression = Infinity, camber = Infinity, extension = Infinity
  const coils = Object.fromEntries(corners.map(key => [key, []]))
  for (let jump = -28; jump <= 28; jump += 2) {
    turn('suspension', (jump + 28) / 56)
    for (const key of corners) {
      const side = key[1] === 'L' ? 1 : -1, span = key[0] === 'F' ? 676 : 655
      const lower = matrix(key + '-lower'), upper = matrix(key + '-upper'), post = matrix(key + '-upright')
      const rod = matrix(key + '-pushrod'), rocker = matrix(key + '-rocker')
      const end = point(rocker, side * 73, 15), spring = matrix(key + '-spring')
      const hub = matrix(key + '-tire')
      for (const label of ['lower', 'upper', 'upright', 'rocker']) checkAxis(key + '-' + label, forward)
      closure = Math.max(closure,
        point(lower, side * (span - 293), -19).distanceTo(point(post)),
        point(upper, side * (span - 359), -8).distanceTo(point(post, 0, 233)),
        point(rod, 0, -.5).distanceTo(point(post)), point(rod, 0, .5).distanceTo(end),
        point(matrix(key + '-rod-end')).distanceTo(end), point(matrix(key + '-damper-shaft'), 0, 83).distanceTo(point(rocker, -side * 12, 65)))
      bumpError = Math.max(bumpError, ...[key + '-tire', key + '-upright'].map(id => Math.abs(point(matrix(id)).y - point(rest.get(id)).y - jump)))
      if (jump === -28) camber = Math.min(camber, Math.abs(zAngle(post)), Math.abs(Math.asin(direction(hub, right).y)))
      const height = point(spring, 0, 108.9).distanceTo(point(spring, 0, -108.9))
      coils[key].push(height)
    }
  }
  for (const lengths of Object.values(coils)) {
    compression = Math.min(compression, lengths[14] - lengths.at(-1))
    extension = Math.min(extension, lengths[0] - lengths[14])
  }
  command('setMotionPreset', 'still')
  return {
    'T.v12_analytic_slider_crank': {checks: {crank: crankError < .002, slider: slider < 1, pinPath: pinPath < 1.5, smallEnd: smallEnd < 1.5, bigEnd: bigEnd < 1.5, upright: upright < .002}, values: {sampleCount, slider, smallEnd, bigEnd, pinPath, upright, worstCylinder, crankError}},
    'T.cam_timing_and_gear_ratios': {checks: {cams: camError < .002, gearPairs: gearError < .002, finalDrive: driveError < .002}, values: {camError, gearError, driveError}},
    'T.stationary_brake_calipers': {checks: {fixed: caliperError < .002, followCarrier: carrier < .002, rolling: wheelError < .002}, values: {caliperError, carrier, wheelError}},
    'T.ackermann_steering_and_clearance': {checks: {ackermann: steering < .003, seats: seating < 2.5, fixedLength: lengthChange < .1, rack: rackTravel > 20, clearance: Number.isFinite(clearance) && clearance > 0}, values: {steering, seating, lengthChange, rackTravel, clearance, samples: 49}},
    'T.wishbones_and_springs': {checks: {closure: closure < 2.5, travel: bumpError < 2.5, camber: camber > .0001, compression: compression > 5, extension: extension > 5, monotone: Object.values(coils).every(series => series.slice(1).every((value, index) => value < series[index]))}, values: {closure, bumpError, camber, compression, extension}},
    'T.1dof_pin_purity': {checks: {swing: maxSwing < .002}, values: {maxSwing, worstPin}}
  }
}
