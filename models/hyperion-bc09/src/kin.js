export const radians = Math.PI / 180
export const limits = {
  turretYaw: [-150, 150, 0], turretPitch: [-5, 55, 6], recoil: [0, 1, 0],
  hangarDoor: [0, 1, 1], radarAngle: [-180, 180, -24], radarTilt: [-20, 35, 9]
}
export const defaults = Object.fromEntries(Object.entries(limits).map(([key, range]) => [key, range[2]]))
export const dimensions = { gunHeight: 4.3, crank: 1.28, baseX: -2.35, baseY: 1.45, piston: 2.36, stroke: 0.92 }
export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value))
export function ramp(value, start, end) {
  const phase = clamp((value - start) / (end - start))
  return phase * phase * (3 - 2 * phase)
}
export function solveKinematics(input = {}) {
  const state = {}
  for (const [key, [low, high, rest]] of Object.entries(limits)) {
    const value = input[key] ?? rest
    if (!Number.isFinite(value)) throw new TypeError(`Invalid actuator ${key}`)
    state[key] = clamp(value, low, high)
  }
  const { gunHeight, crank, baseX, baseY, piston, stroke } = dimensions
  const pitch = state.turretPitch * radians
  const tipX = -crank * Math.cos(pitch), tipY = gunHeight + crank * Math.sin(pitch)
  const length = Math.hypot(tipX - baseX, tipY - baseY)
  const angle = Math.atan2(baseX - tipX, tipY - baseY)
  return { ...state, pitch, yaw: state.turretYaw * radians, rollback: stroke * state.recoil,
    doorTravel: 8 * state.hangarDoor, radarSpin: state.radarAngle * radians, tilt: state.radarTilt * radians,
    hydraulic: { tipX, tipY, length, angle, overlap: piston * 2 - length,
      residual: Math.hypot(baseX - length * Math.sin(angle) - tipX, baseY + length * Math.cos(angle) - tipY) } }
}
export const stages = [[0, .2], [.2, .38], [.38, .61], [.61, .84], [.84, 1]]
export function turntable(progress) {
  const time = progress === 1 ? 0 : progress
  const angle = time * Math.PI * 2
  const spread = .48 * ramp(time, .345, .475) * (1 - ramp(time, .525, .655))
  return { azimuth: -42 + 360 * time, elevation: 21 + 7 * Math.sin(angle), explode: spread,
    input: { ...defaults, turretYaw: 11 * Math.sin(angle * 2), turretPitch: 6 + 4 * (1 - Math.cos(angle * 2)),
      hangarDoor: .17 + .49 * Math.sin(angle) ** 2, radarAngle: -24 + 75 * Math.sin(angle) } }
}
export function phaseState(input, factor) {
  const explode = clamp(factor)
  const docked = Object.fromEntries(Object.entries(defaults).map(([key, rest]) => [key,
    rest + ((input[key] ?? rest) - rest) * (1 - ramp(explode, 0, .04))]))
  return { kin: solveKinematics(docked), steps: stages.map(([start, end]) => ramp(explode, start, end)) }
}
