export const RAD = Math.PI / 180
export const LEAD = 2
export const GEAR = { pinion: 12, sector: 36, module: 0.7, center: [38, 40, 11], axis: [-15, 57, 24] }
export const FINGERS = [
  ['th', 'thumb', '拇指', [38, 40, 11], -52, [34, 28, 21], 2],
  ['idx', 'index', '食指', [27, 92, 0], -4, [38, 23, 17], 3],
  ['mid', 'middle', '中指', [9, 96, 0], 0, [42, 26, 18], 4],
  ['rng', 'ring', '无名指', [-9, 93, 0], 4, [39, 24, 17], 5],
  ['pky', 'pinky', '小指', [-26, 87, 0], 8, [31, 19, 15], 6]
].map(([key, id, name, origin, spread, lengths, channel]) => ({
  key, id, name, origin, spread: spread * RAD, lengths, channel, sub: `finger_${id}`
}))

export const polar = (length, angle) => ({ y: length * Math.cos(angle), z: length * Math.sin(angle) })
export const add = (first, second) => ({ y: first.y + second.y, z: first.z + second.z })
export const distance = (first, second) => Math.hypot(first.y - second.y, first.z - second.z)
export const heading = (first, second) => Math.atan2(second.z - first.z, second.y - first.y)

function fourBar(length, anchorRadius, rockerRadius, angle) {
  const anchor = -72 * RAD
  const rocker = angle * RAD
  const span = distance(polar(anchorRadius, anchor), add({ y: length, z: 0 }, polar(rockerRadius, rocker)))
  return { length, span, anchorRadius, rockerRadius, anchor, rocker }
}

export function mechanism(finger) {
  const [proximal, middle] = finger.lengths
  const crankRadius = 9.5
  const crank = -134 * RAD
  const start = -25
  const span = distance({ y: start, z: 0 }, polar(crankRadius, crank))
  const limit = polar(crankRadius, crank + 85 * RAD)
  const stroke = limit.y - Math.sqrt(span ** 2 - limit.z ** 2) - start
  const primary = fourBar(proximal, proximal >= 38 ? 7.25 : 7.6, 6.5, proximal >= 38 ? 78 : 82)
  const secondary = fourBar(middle, 4.5, 5, 94)
  return { crankRadius, crank, start, span, stroke, primary, secondary }
}

export const LINK_KEYS = ['push_rod', 'coupler1_rod', 'coupler2_rod']
export const JOINTS = ['mcp', 'pip', 'dip']
export const SEGMENTS = ['pp', 'mp', 'dp']
export const PINS = [['nut_pin', 'crank_pin'], ['coupler1_base_pin', 'coupler1_pin'], ['coupler2_base_pin', 'coupler2_pin']]
export const TRACKS = [-3.35, 3.35, -3.35]
export const COVER_HOLES = [[-32, 75], [32, 75], [-25, 27], [25, 27]]
export const PCB_HOLES = [[-30, 70], [30, 70], [-23, 31], [23, 31]]
export const FLANGE_HOLES = Array.from({ length: 6 }, (_, index) => {
  const angle = index * Math.PI / 3
  return [21 * Math.cos(angle), 21 * Math.sin(angle)]
})
