export const TAU = 2 * Math.PI, DEG = Math.PI / 180
export const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value))
export function ramp(value, start = 0, end = 1) {
  const phase = clamp((value - start) / (end - start))
  return phase * phase * (3 - 2 * phase)
}
const wrap = (value, length) => ((value % length) + length) % length
export const pitch = 306, links = 52, run = 21 * pitch, radius = pitch / (2 * Math.sin(Math.PI / 10))
export const datum = Object.freeze({ rear: -run / 2, centerY: 62 + radius, trackX: 1550, roadR: 333,
  returnR: 110, driveR: pitch*10/TAU, idlerR: radius * Math.cos(Math.PI / 10) - 22.5, pivotY: 565,
  ringZ: 240, gunZ: 590, gunY: 2240, ringTeeth: 120, pinionTeeth: 12 })
export const ranges = {
  driveSpeed: [-10, 20], pivotSteer: [-1, 1], turretYaw: [-Math.PI, Math.PI], gunElev: [-9 * DEG, 20 * DEG],
  fireRecoil: [0, 1], suspensionWave: [0, 1], blastDoor: [0, 1], hatchOpen: [0, 1], citvYaw: [-Math.PI, Math.PI],
  citvPitch: [-20*DEG, 35*DEG], sightDoor: [0,1], skirtOpen: [0,1], grilleOpen: [0,1]
}
export const defaults = Object.freeze(Object.fromEntries(Object.keys(ranges).map(name => [name, 0])))
export const sides = [1, -1]
export const tag = side => side === 1 ? 'L' : 'R'
export const roadZ = (side, station) => (3 - station) * 755 + side * 78
export const rollerZ = index => (1.5 - index) * 1570
export const rollerY = 62 + 2 * radius - 22 - datum.returnR
const arc = Math.PI * radius

function trace(distance, span) {
  const half = span + arc, perimeter = 2 * half
  function at(along) {
    const phase = wrap(along, perimeter), reverse = phase >= half, local = reverse ? phase - half : phase
    const angle = Math.max(0, local - span) / radius
    const height = radius * (1 - Math.cos(angle)), forward = Math.min(span, local) + Math.sin(angle) * radius
    return { y: 62 + (reverse ? 2 * radius - height : height), z: datum.rear + (reverse ? span - forward : forward) }
  }
  const start = 6 * pitch + distance, pins = [at(start)]
  let cursor = start
  for (let index = 1; index <= links / 2; index++) {
    const previous = pins.at(-1), local = wrap(cursor, half)
    let step = pitch
    if (local + pitch > span) {
      if (local >= span && local + arc / 5 <= half) step = arc / 5
      else {
        let low = pitch, high = arc / 5
        for (let iteration = 0; iteration < 40; iteration++) {
          const mid = (low + high) / 2, next = at(cursor + mid)
          if (Math.hypot(next.z - previous.z, next.y - previous.y) < pitch) low = mid
          else high = mid
        }
        step = (low + high) / 2
      }
    }
    cursor += step
    pins.push(at(cursor))
  }
  return { pins, residual: cursor - start - half }
}

export function solveTrack(travel) {
  if (!Number.isFinite(travel)) throw TypeError('非有限履程')
  const offset = wrap(-travel, pitch), indexShift = Math.floor(-travel / pitch)
  let span = run, sample = trace(offset, span)
  for (let step = 0; step < 10 && Math.abs(sample.residual) > 1e-9; step++) {
    const slope = (trace(offset, span + .01).residual - sample.residual) / .01
    span -= sample.residual / slope
    sample = trace(offset, span)
  }
  const pins = sample.pins.slice(0, -1)
  pins.push(...pins.map(point => ({ y: 2 * datum.centerY - point.y, z: 2 * datum.rear + span - point.z })))
  let residual = 0
  const shoes = pins.map((_, index) => {
    const first = pins[wrap(index + indexShift, links)], last = pins[wrap(index + indexShift + 1, links)]
    const length = Math.hypot(last.y - first.y, last.z - first.z)
    residual = Math.max(residual, Math.abs(length - pitch))
    return { y: (first.y + last.y) / 2, z: (first.z + last.z) / 2, pitch: -Math.atan2(last.y - first.y, last.z - first.z), first, last }
  })
  return { shoes, residual, travel, span, tension: span - run, sprocket: travel / datum.driveR,
    idler: travel / datum.idlerR, road: travel / datum.roadR, roller: travel / datum.returnR }
}

export function cycleAt(phase) {
  const recoil = 300 * (ramp(phase, 0, .18) - ramp(phase, .18, .76))
  const breech = 266 * (ramp(phase, .73, .87) - ramp(phase, .89, 1))
  const pressure = .09 * recoil / 300 + .91 * Math.sin(Math.PI * clamp(phase / .36)) ** 2
  return { recoil, breech, pressure }
}

export function actuator(elevation) {
  const base = [505, -604], mount = [302, -210], reach = Math.hypot(...mount)
  const angle = elevation + Math.atan2(mount[1], mount[0]), distance = Math.hypot(...base)
  const length = Math.hypot(reach * Math.cos(angle) - base[0], reach * Math.sin(angle) - base[1])
  if (distance > length + reach || distance < Math.abs(length - reach)) throw RangeError('作动筒不可达')
  const along = (distance ** 2 + reach ** 2 - length ** 2) / (2 * distance)
  const normal = Math.sqrt(reach ** 2 - along ** 2)
  const tip = [(base[0] * along - base[1] * normal) / distance, (base[1] * along + base[0] * normal) / distance]
  return { base, tip, length, angle: Math.atan2(tip[1] - base[1], tip[0] - base[0]),
    residual: Math.hypot(tip[0] - reach * Math.cos(angle), tip[1] - reach * Math.sin(angle)) }
}

export function solveKinematics(input = {}) {
  const state = { ...defaults, ...input }, removed = new Set(input.removed ?? [])
  for (const [name, limits] of Object.entries(ranges)) {
    if (!Number.isFinite(state[name])) throw TypeError(`非有限输入 ${name}`)
    state[name] = clamp(state[name], ...limits)
  }
  const time = input.time ?? 0
  if (![time, input.sL ?? 0, input.sR ?? 0].every(Number.isFinite)) throw TypeError('非有限行程')
  const faults = [], power = !removed.has('engine-feed') && !removed.has('engine-crank')
  const locked = ['ring-pinion', 'ring-motor', 'slip-feed'].some(id => removed.has(id))
  if (locked) faults.push('方向机断链 · 回转锁定')
  if (!power) faults.push('供油或主轴断开 · 动力锁定')
  const yaw = locked ? input.hold?.yaw ?? 0 : state.turretYaw, elevation = state.gunElev
  const tracks = sides.map(side => {
    const key = tag(side), disconnected = [...removed].some(id => ['pin-', 'shoe-', 'drive-sprocket-'].some(prefix => id.startsWith(prefix + key)))
    if (disconnected) faults.push(`${key} 履带开链 · 行走锁定`)
    const speed = disconnected || !power ? 0 : (state.driveSpeed + side * state.pivotSteer * 4) * 1000
    const travel = disconnected || !power ? input.hold?.['s' + key] ?? 0 : input['s' + key] ?? speed * time
    const track = solveTrack(travel)
    const arms = Array.from({ length: 7 }, (_, index) => {
      const zero = roadZ(side, index), pivotZ = zero + 210
      const lift = state.suspensionWave * (23 + 21 * Math.sin(index * 1.13 + side * .4 - travel / 710))
      const angle = Math.asin(148 / Math.hypot(210, 148)) - Math.asin((148 - lift) / Math.hypot(210, 148))
      return { angle, twist: angle, lift, pivotZ, y: 417 + lift, z: pivotZ - 210 * Math.cos(angle) - 148 * Math.sin(angle) }
    })
    return { ...track, side, speed, arms }
  })
  const crank = power ? time * (680 + Math.max(...tracks.map(track => Math.abs(track.speed))) * .062) / 60 * TAU : input.hold?.crank ?? 0
  const stations = { hatchAngle: -state.hatchOpen*103*DEG, driverSlide: state.hatchOpen*747,
    skirtAngle: state.skirtOpen*76*DEG, grilleAngle: -state.grilleOpen*4.5*DEG,
    vaneAngle: -state.grilleOpen*42*DEG, shutterAngle: state.sightDoor*108*DEG,
    sightYaw: state.citvYaw, sightPitch: -state.citvPitch }
  return { state, time, faults, tracks, ...stations, sL: tracks[0].travel, sR: tracks[1].travel, yaw, elevation,
    pinion: -yaw * datum.ringTeeth / datum.pinionTeeth, lift: actuator(elevation), ...cycleAt(state.fireRecoil),
    crank, fans: [crank * 1.28, -crank * 1.28], door: state.blastDoor * 665 }
}
