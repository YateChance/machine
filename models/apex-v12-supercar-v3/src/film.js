import timeline from './timeline.json' with { type: 'json' }
import { smooth } from './kin.js'

function pulse(time, [begin, full, leave, end]) {
  return smooth(time, begin, full) - smooth(time, leave, end)
}

export function render(normalized) {
  const time = (normalized % 1 + 1) % 1 * timeline.duration
  const door = pulse(time, timeline.doors), selection = pulse(time, timeline.engine)
  const standalone = selection > .5 ? 'powertrain_v12' : null
  const explode = pulse(time, standalone ? timeline.engineExplode : timeline.explode)
  const spin = smooth(time, 0, 1.54) * (1 - smooth(time, 2.9, 3.84))
  const crank = !standalone && time > timeline.engine[2] ? 0 :
    Math.PI * (4 * smooth(time, 0, 1.54) + 8 * smooth(time, 4, 5.8))
  return { time, standalone, explode, azimuth: 53 + 61 * spin + 12 * explode + 5 * selection,
    elevation: 16 + 11 * door + 10 * explode + 9 * selection, zoom: 1 - .07 * door,
    fade: Math.abs(selection - .5) * 2, input: { door, wing: door, steer: -.74 * door, crank, bump: 0, gear: 3, rpm: 1200 + Math.round(3800 * door + 2100 * selection) } }
}

export { timeline }
