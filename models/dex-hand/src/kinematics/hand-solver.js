import { Matrix4, Vector3 } from 'three'
import { RAD, FINGERS, GEAR, LEAD, JOINTS, LINK_KEYS, SEGMENTS, PINS, TRACKS, mechanism, add, distance, heading, polar } from '../spec/dimensions.js'

export const clamp01 = value => Math.max(0, Math.min(1, Number(value) || 0))
export const PRESETS = {
  open_rest: [0, 0, 0, 0, 0, 0],
  power_grasp: [1, 0.79, 0.96, 1, 0.99, 1],
  precision_pinch: [47.5 / 85, 0.56, 0.83, 0.24, 0.29, 0.34],
  tripod_grip: [47.5 / 85, 0.69, 0.88, 0.88, 0.36, 0.44],
  finger_wave: [0.2, 0.15, 0.35, 0.65, 0.92, 0.55],
  thumb_opposition: [1, 0.36, 0, 0, 0, 0]
}

export function solveCircleIntersection2D(first, firstRadius, second, secondRadius, branch = 1) {
  const dist = distance(first, second)
  const lower = Math.abs(firstRadius - secondRadius) + 1e-7
  const upper = firstRadius + secondRadius - 1e-7
  const separation = Math.max(lower, Math.min(upper, dist))
  const along = (firstRadius ** 2 - secondRadius ** 2 + separation ** 2) / (2 * separation)
  const height = branch * Math.sqrt(Math.max(0, firstRadius ** 2 - along ** 2))
  const uy = dist ? (second.y - first.y) / dist : 1
  const uz = dist ? (second.z - first.z) / dist : 0
  return {
    y: first.y + along * uy - height * uz,
    z: first.z + along * uz + height * uy,
    clamped: separation !== dist, dist, margin: Math.min(dist - lower, upper - dist)
  }
}

export function fingerFrame(finger, opposition) {
  const frame = new Matrix4().makeTranslation(...finger.origin)
  if (finger.key === 'th') frame.multiply(new Matrix4().makeRotationAxis(new Vector3(...GEAR.axis).normalize(), -opposition))
  frame.multiply(new Matrix4().makeRotationZ(finger.spread))
  if (finger.key === 'th') frame.multiply(new Matrix4().makeRotationY(-18 * RAD))
  return frame
}

export function chainState(finger, installed) {
  const intact = suffix => installed(`${finger.key}_${suffix}`)
  const rotor = intact('act_motor') && intact('act_gear') && intact('act_screw')
  const motor = rotor && intact('act_nut')
  let active = motor && intact('base') && (finger.key !== 'th' || installed('th_cmc_shaft'))
  const chain = JOINTS.map((joint, index) => {
    active = active && [LINK_KEYS[index], ...PINS[index], `${joint}_pin`, `${SEGMENTS[index]}_body`].every(intact)
    return active
  })
  return { rotor, motor, chain }
}

const origin = { y: 0, z: 0 }
const designs = new Map(FINGERS.map(finger => [finger.key, mechanism(finger)]))

export function solveFinger(finger, command, opposition = 0, installed = () => true, previous) {
  const design = designs.get(finger.key)
  const { rotor, motor, chain } = chainState(finger, installed)
  const frame = fingerFrame(finger, opposition)
  const requested = clamp01(command) * design.stroke
  const travel = motor ? requested : previous?.travel ?? 0
  const spin = rotor ? 2 * Math.PI * requested / LEAD : previous?.spin ?? 0
  const nut = { y: design.start + travel, z: 0 }
  const joints = [origin]
  const angles = []
  const relative = []
  const links = []
  const world = (point, lateral = 0) => new Vector3(lateral, point.y, point.z).applyMatrix4(frame)
  function close(stage, anchor, span, radius, phase, branch) {
    const pivot = joints[stage]
    const upstream = angles[stage - 1] || 0
    const intersection = solveCircleIntersection2D(anchor, span, pivot, radius, branch)
    const delta = heading(pivot, intersection) - phase - upstream
    const angle = chain[stage] ? Math.atan2(Math.sin(delta), Math.cos(delta)) : previous?.relative[stage] ?? 0
    relative.push(angle)
    angles.push(upstream + angle)
    const end = add(pivot, polar(radius, phase + angles[stage]))
    const startWorld = world(anchor, TRACKS[stage])
    const endWorld = world(end, TRACKS[stage])
    links.push({
      start: anchor, end, span, startWorld, endWorld, rotation: heading(anchor, end),
      engaged: chain[stage], clamped: intersection.clamped, margin: intersection.margin,
      error: Math.abs(startWorld.distanceTo(endWorld) - span)
    })
    joints.push(add(pivot, polar(finger.lengths[stage], angles[stage])))
  }
  close(0, nut, design.span, design.crankRadius, design.crank, -1)
  for (const [index, bar] of [design.primary, design.secondary].entries()) {
    const anchor = add(joints[index], polar(bar.anchorRadius, bar.anchor + (angles[index - 1] ?? 0)))
    close(index + 1, anchor, bar.span, bar.rockerRadius, bar.rocker, 1)
  }
  if (finger.key === 'th') {
    const input = links[0]
    input.start = polar(-nut.y, angles[0])
    input.end = polar(design.crankRadius, -Math.PI - design.crank)
    input.startWorld = world(input.start, TRACKS[0])
    input.endWorld = world(input.end, TRACKS[0])
    input.rotation = heading(input.start, input.end)
    input.error = Math.abs(input.startWorld.distanceTo(input.endWorld) - input.span)
  }
  return { finger, frame, world, joints, links, angles, relative, chain, rotor, motor, travel, spin, nut, pressure: 0 }
}

export function tendonRoute(solution) {
  const { joints, angles } = solution
  const radius = 3.55
  const stations = [0, 1, 2].map(index => ({ center: joints[index], radius }))
  const points = [{ y: -14, z: -radius }]
  for (const [index, pulley] of stations.entries()) {
    const start = (angles[index - 1] || 0) - Math.PI / 2
    const stop = angles[index] - Math.PI / 2
    for (let sample = 0; sample <= 9; sample++) {
      const point = add(pulley.center, polar(pulley.radius, start + (stop - start) * sample / 9))
      if (distance(point, points.at(-1)) > 1e-6) points.push(point)
    }
  }
  points.push(add(add(joints[2], polar(solution.finger.lengths[2] - 4, angles[2])), polar(radius, angles[2] - Math.PI / 2)))
  return points.map(point => new Vector3(0, point.y, point.z))
}

export const TARGETS = {
  cylinder: { type: 'cylinder', center: [0, 77, 34], radius: 17, length: 119 },
  sphere: { type: 'sphere', center: [32, 82, 63], radius: 17 }
}

export function phalanxGap(solution, target) {
  const center = new Vector3(...target.center)
  const points = solution.joints.map(point => solution.world(point).sub(center))
  if (target.type === 'cylinder') for (const point of points) point.x = 0
  let gap = Infinity
  for (const [index, radius] of [7.8, 7.3, 5.6].entries()) {
    const start = points[index], direction = points[index + 1].clone().sub(start)
    const ratio = clamp01(-start.dot(direction) / Math.max(1e-12, direction.lengthSq()))
    gap = Math.min(gap, start.clone().addScaledVector(direction, ratio).length() - radius - target.radius)
  }
  return gap
}

export function padGap(solution, target) {
  const [centerX, centerY, centerZ] = target.center
  const length = solution.finger.lengths[2]
  const motion = new Matrix4().makeRotationX(solution.angles[2])
  motion.setPosition(0, solution.joints[2].y, solution.joints[2].z).premultiply(solution.frame)
  const point = new Vector3()
  let gap = Infinity
  for (let sample = 0; sample <= 12; sample++) {
    const station = 5.2 + (length - 6) * sample / 12
    point.set(0, station, 4.8).applyMatrix4(motion)
    const offsetX = target.type === 'sphere' ? point.x - centerX : Math.max(0, Math.abs(point.x - centerX) - target.length / 2)
    const radius = 3.3 + 0.6 * Math.sin(sample * Math.PI / 12)
    gap = Math.min(gap, Math.hypot(offsetX, point.y - centerY, point.z - centerZ) - radius - target.radius)
  }
  return gap
}

function contactStop(solve, command, requested, target) {
  const clearance = pose => Math.min(padGap(pose, target), phalanxGap(pose, target))
  let low = 0
  let high = 0
  for (let step = 1; step <= 24; step++) {
    high = command * step / 24
    if (clearance(step === 24 ? requested : solve(high)) <= 0) break
    low = high
  }
  if (low === high) return requested
  for (let iteration = 0; iteration < 18; iteration++) {
    const midpoint = (low + high) / 2
    if (clearance(solve(midpoint)) > 0) low = midpoint
    else high = midpoint
  }
  const stopped = solve(low)
  if (padGap(stopped, target) < 0.001) stopped.pressure = Math.min(20, (requested.travel - stopped.travel) * 2.8)
  return stopped
}

export function solveHand(values = PRESETS.open_rest, { installed = () => true, previous, target } = {}) {
  const cmcDrive = ['cmc_act_motor', 'cmc_act_gear', 'cmc_act_screw', 'cmc_act_nut', 'th_pinion'].every(installed)
  const cmc = cmcDrive && installed('th_sector') && installed('th_cmc_shaft') && installed('th_cmc_base')
  const driveAngle = clamp01(values[0]) * 85 * RAD
  const opposition = cmc ? driveAngle : previous?.opposition ?? 0
  const pinion = cmcDrive ? -driveAngle * GEAR.sector / GEAR.pinion : previous?.pinion ?? 0
  const brokenChains = cmc ? [] : ['thumb_cmc']
  const fingers = {}
  for (const finger of FINGERS) {
    const command = clamp01(values[finger.channel - 1])
    const solve = value => solveFinger(finger, value, opposition, installed, previous?.fingers[finger.key])
    let solution = solve(command)
    if (!solution.chain[2]) brokenChains.push(finger.id)
    if (target && solution.chain[2] && installed(`${finger.key}_pad`)) {
      solution = contactStop(solve, command, solution, target)
    }
    fingers[finger.key] = solution
  }
  const links = Object.values(fingers).flatMap(solution => solution.links.filter(link => link.engaged))
  return { fingers, opposition, pinion, brokenChains, maxError: Math.max(0, ...links.map(link => link.error)), clamped: links.some(link => link.clamped) }
}
