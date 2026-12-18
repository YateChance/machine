import timeline from './timeline.json' with { type: 'json' }
import { smooth, clamp, turn } from './kin.js'

export function sampleFilm(time) {
  const seconds = (time === 1 ? 0 : clamp(time)) * timeline.duration
  const index = timeline.keys.findLastIndex(row => row[0] <= seconds)
  const start = timeline.keys[index], end = timeline.keys[index + 1]
  const progress = smooth(seconds, start[0], end[0])
  const [, azimuth, elevation, leftDoor, rightDoor, freezerDrawer, height] = start.map((value, axis) => value + progress * (end[axis] - value))
  const reveal = smooth(seconds, 2.25, 2.99) * (1 - smooth(seconds, 4.05, 4.83))
  return { view: { azimuth, elevation, height, target: [0, 844, 86] }, input: { leftDoor, rightDoor, freezerDrawer, crankAngle: seconds * turn, iceHarvest: seconds / timeline.duration }, reveal }
}
