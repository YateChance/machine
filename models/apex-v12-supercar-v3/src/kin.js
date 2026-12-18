export const radians = Math.PI / 180
export const bankAngle = 32.5 * radians
export const crankRadius = 42, rodLength = 143, bore = 90, crankHeight = 305
export const stroke = crankRadius * 2, displacement = Math.PI * bore ** 2 * stroke * 3 / 1e6
export const wheelbase = 2700, kingpin = 714, rackHalf = 261, armInset = 39, armBack = 129
export const gearPairs = [18, 23, 28, 33, 38, 43, 48].map(teeth => [teeth, 80 - teeth])
export const auxiliaries = [
  ['waterPump', '离心水泵', 'Centrifugal water pump', -85, 366, 31],
  ['alternator', '发电机', 'Finned alternator', 99, 360, 24],
  ['scavenge', '干式回油泵', 'Dry sump scavenge pump', 90, 246, 27],
  ['idler', '惰轮', 'Idler', -95, 264, 18],
  ['tensioner', '自动张紧轮', 'Automatic tensioner', -6, 234, 18],
  ['balancer', '曲轴减振轮', 'Harmonic balancer', 0, 305, 34]
]
export const cylinderCenters = Array.from({ length: 6 }, (_, index) => -565 - index * 110)
export const crankPhases = [0, 120, 240, 240, 120, 0].map(degrees => degrees * radians)
export const corners = ['FL', 'FR', 'RL', 'RR']
export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value))
export const smooth = (value, from = 0, to = 1) => {
  const unit = clamp((value - from) / (to - from))
  return unit * unit * (3 - 2 * unit)
}
export const sideOf = corner => corner[1] === 'L' ? 1 : -1
export const axleOf = corner => corner[0] === 'F' ? 1350 : -1350
export const tireRadius = corner => corner[0] === 'F' ? 342 : 350
export const trackHalf = corner => corner[0] === 'F' ? 830 : 820
export const tireHalf = corner => corner[0] === 'F' ? 130 : 154
export const brakePort = corner => [sideOf(corner) * 540, 539, axleOf(corner) - (corner[0] === 'F' ? 99 : -99)]
export function brakeFlex(corner, wheel, upright) {
  const side = sideOf(corner), across = trackHalf(corner) - kingpin - 75, depth = corner[0] === 'F' ? -99 : 99
  const outboard = [side * (upright + across * Math.cos(wheel.yaw)) + depth * Math.sin(wheel.yaw), wheel.height + 143,
    axleOf(corner) + depth * Math.cos(wheel.yaw) - side * across * Math.sin(wheel.yaw)]
  const inboard = brakePort(corner), delta = outboard.map((value, axis) => value - inboard[axis])
  const length = Math.hypot(...delta), freeSpan = length - 10.8
  return { inboard, outboard, delta, length, freeSpan }
}
export const bankRotation = side => -side * bankAngle
export const bankVector = (side, across, height, along = 0) => [
  side * (across * Math.cos(bankAngle) + height * Math.sin(bankAngle)),
  height * Math.cos(bankAngle) - across * Math.sin(bankAngle), along
]

export function circles(first, radius, second, length, sign) {
  const dx = second[0] - first[0], dy = second[1] - first[1]
  const distance = Math.hypot(dx, dy)
  if (distance <= Math.abs(radius - length) || distance >= radius + length) throw RangeError('Linkage outside travel')
  const projected = (radius ** 2 + distance ** 2 - length ** 2) / (2 * distance)
  const offset = sign * Math.sqrt(radius ** 2 - projected ** 2)
  return [first[0] + (dx * projected - dy * offset) / distance, first[1] + (dy * projected + dx * offset) / distance]
}

export function slider(angle) {
  const pinX = -crankRadius * Math.sin(angle), pinY = crankRadius * Math.cos(angle)
  const height = Math.sqrt(rodLength ** 2 - pinX ** 2)
  const wrist = pinY + height
  return { pinX, pinY, wrist, angle, beta: Math.atan2(pinX, height), travel: rodLength + crankRadius - wrist }
}

export function cylinderPose(crank, index) {
  const side = index % 2 === 0 ? 1 : -1, journal = index >> 1
  const angle = crank + crankPhases[journal] - bankRotation(side)
  const cycle = ((angle + ([1, 3, 5].includes(journal) ? 2 * Math.PI : 0)) / radians % 720 + 720) % 720
  const piston = slider(angle)
  const volume = Math.PI * (bore / 2) ** 2 * (piston.travel + stroke / 11.5) / 1000
  const pressure = cycle < 180 ? 76 * (1 + piston.travel / (stroke / 11.5)) ** -1.28 :
    cycle < 360 ? 1.09 : cycle < 540 ? .94 : .94 * (12.5 / (1 + piston.travel / (stroke / 11.5))) ** 1.31
  return { ...piston, cycle, volume, pressure, side, journal, z: cylinderCenters[journal] + side * 11,
    intake: 10 * Math.max(0, Math.sin((cycle - 360) * radians)) ** 2 * Number(cycle >= 360),
    exhaust: 9 * Math.max(0, Math.sin((cycle - 180) * radians)) ** 2 * Number(cycle < 360) }
}

export const tieLength = kingpin - armInset - rackHalf
export const pushLength = Math.hypot(552 - 358, 312)
export const controlLength = kingpin - 300

function linkage(bump) {
  const lower = [300 + Math.sqrt(controlLength ** 2 - bump ** 2), bump - 98]
  const upper = circles([300, 98], controlLength, lower, 196, 1)
  const pickup = [300 + (lower[0] - 300) * 252 / controlLength, -98 + bump * 252 / controlLength]
  const rocker = circles([314, 214], 44, pickup, pushLength, 1)
  const rockerAngle = Math.atan2(rocker[1] - 214, rocker[0] - 314)
  const springEnd = [314 - 53 * Math.sin(rockerAngle), 214 + 53 * Math.cos(rockerAngle)]
  return { lower, upper, pickup, rocker, rockerAngle, springEnd, armAngle: Math.asin(bump / controlLength),
    springLength: Math.hypot(springEnd[0] - 60, springEnd[1] - 267) }
}

function tiePoint(side, angle, upright) {
  return [side * (upright - armInset * Math.cos(angle)) - armBack * Math.sin(angle),
    side * armInset * Math.sin(angle) - armBack * Math.cos(angle)]
}

export function solveSteering(steer, bump = 0) {
  const suspension = linkage(bump), upright = suspension.lower[0]
  const innerSide = steer < 0 ? -1 : 1
  const target = clamp(steer, -1, 1) * 24 * radians
  const inner = tiePoint(innerSide, target, upright)
  const rack = inner[0] - innerSide * (rackHalf + Math.sqrt(tieLength ** 2 - (inner[1] + armBack) ** 2 - bump ** 2))
  const sides = [1, -1].map(side => {
    const rackPoint = [side * rackHalf + rack, -armBack]
    let low = -.65, high = .65
    for (let iteration = 0; iteration < 46; iteration++) {
      const middle = (low + high) / 2, point = tiePoint(side, middle, upright)
      const error = Math.hypot(rackPoint[0] - point[0], rackPoint[1] - point[1], bump) - tieLength
      if (side * error > 0) low = middle
      else high = middle
    }
    const yaw = Math.abs(low + high) < 1e-12 ? 0 : (low + high) / 2
    return { side, yaw, rackPoint, tie: tiePoint(side, yaw, upright) }
  })
  return { rack, sides, suspension }
}

export function solveKinematics(input = {}) {
  const { crank = 0, rpm = 1200, gear = 3, steer = 0, bump = 0, door = 0, wing = 0 } = input
  const wheels = solveSteering(steer, clamp(bump, -28, 28))
  const gears = gearPairs.map(([drive, driven]) => ({ drive, driven, input: crank, output: -crank * drive / driven, phase: Math.PI + Math.PI / driven }))
  const selected = gears[clamp(Math.round(gear), 1, 7) - 1], ratio = selected.driven / selected.drive * 3.58
  const wheelAngle = crank / ratio
  const cylinders = Array.from({ length: 12 }, (_, index) => cylinderPose(crank, index))
  const wheelStates = Object.fromEntries(corners.map(corner => {
    const front = corner[0] === 'F', side = sideOf(corner)
    const steering = wheels.sides[side === 1 ? 0 : 1]
    const roll = wheelAngle * tireRadius('RL') / tireRadius(corner)
    return [corner, { ...steering, yaw: front ? steering.yaw : 0, roll, caliperRoll: 0, side,
      height: tireRadius(corner) + wheels.suspension.lower[1] + 98 }]
  }))
  const pulleyAngles = Object.fromEntries(auxiliaries.map(([id, , , , , radius]) => [id, crank * 34 / radius]))
  for (const corner of corners) wheelStates[corner].brakeFlex = brakeFlex(corner, wheelStates[corner], wheels.suspension.lower[0])
  return { crank, rpm, gear, steer, bump, door, wing, cylinders, cams: Array(4).fill(crank / 2), gears, ratio, pulleyAngles,
    speed: rpm * 2 * Math.PI * tireRadius('RL') * 60 / ratio / 1e6, wheelAngle, wheelStates,
    steeringAngle: steer * 1.45 * Math.PI, shiftLights: Math.round(11 * clamp((rpm - 3000) / 5800)), doorAngle: clamp(door) * 66 * radians,
    wingAngle: clamp(wing) * 17 * radians, wingLift: clamp(wing) * 84, ...wheels }
}

export const chartAngle = cycle => (cycle + 360) % 720
export const cycleCurve = Array.from({ length: 181 }, (_, index) => cylinderPose((index * 4 - 360) * radians - bankAngle, 0))
export const slowMotion = 58
