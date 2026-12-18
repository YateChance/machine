import { turn, cut, disc, spiral, tau, tube } from '../solids.js'
import { travel } from '../kin.js'

export async function drum({ part, add, cyl, box, ring }) {
  const shoe = part('lower-chime', [0, 0, 0], null, true)
  add(shoe, turn([[267, 0], [287, 0], [291, 1.8], [293, 5], [293, 11], [291, 15], [288, 17], [267, 17]], 128), 'rim')
  ring(shoe, 'polished', [0, 9, 0], 292.8, .9, 'y', 128)
  const floor = part('bottom-head', [0, 25, 0])
  add(floor, turn([[0, 22], [230, 22], [238, 17], [282, 17], [282, 23], [244, 23], [236, 28], [0, 28]], 128), 'blue')
  const shell = part('rolled-shell', [0, 69, 0])
  const profile = [[274, 23], [283, 23], [284, 26], [283, 48]]
  for (const level of [223, 594]) {
    for (const step of [-2, -1, 0, 1, 2]) {
      const middle = level + step * 35, bulge = step === 0 ? 12 : Math.abs(step) === 1 ? 5.1 : 3.2
      for (let index = -6; index <= 6; index++) profile.push([283 + bulge * (1 + Math.cos(index / 6 * Math.PI)) / 2, middle + index * (step === 0 ? 2.7 : 2.25)])
    }
  }
  profile.push([283, 839], [284, 850], [283, 853], [274, 853])
  add(shell, turn(profile, 144), 'blue')
  const seam = profile.slice(2, -2).map(([radius, height]) => [radius * .929, height, radius * .371])
  add(shell, tube(seam, 1.55, 266, 8), 'blueEdge')
  const cap = part('upper-chime', [0, 142, 0])
  add(cap, turn([[272, 853], [287, 853], [291, 855], [293, 859], [293, 866], [291, 869], [288, 871], [275, 871], [272, 869]], 128), 'rim')
  ring(cap, 'tin', [0, 867.5, 0], 291.8, 1, 'y', 128)
  const head = part('pressed-head', [0, 106, 0])
  const bungs = [[-182, 31, 23.9, 0], [205, 18, 11.4, 1]]
  const lid = turn([[0, 853], [254, 853], [259, 854], [263, 858], [271.8, 858], [271.8, 864], [263, 864], [258, 861], [254, 859], [0, 859]], 128)
  add(head, await cut(lid, bungs.map(([across, , bore]) => disc(bore, 36, 48).clone().translate(across, 858, 0))), 'blueTop')
  ring(head, 'blueEdge', [0, 859, 0], 247, 2.1, 'y', 128)
  ring(head, 'blueTop', [0, 859, 0], 106, 2.2, 'y', 112)
  for (const [across, size, bore, index] of bungs) {
    const at = height => [across, height, 0]
    const collar = part(`neck-${index}`, [0, 159, 0])
    cyl(collar, 'rim', at(862), size + 9, 6, 'y', 8, 1.4, bore + 2.6)
    cyl(collar, 'tin', at(867), size + 1, 4, 'y', 48, .6, bore + 1)
    const washer = part(`fibre-washer-${index}`, [0, 191, 0])
    cyl(washer, 'rubber', at(870.2), size, 2.4, 'y', 48, .35, bore + .3)
    const plug = part(`threaded-bung-${index}`, [travel([0, 56, 0], 0, .23), travel([0, 201, 0], .23, 1)])
    cyl(plug, 'tin', at(860.7), bore - 2.1, 21.4, 'y', 48, .55)
    add(plug, spiral(bore - 1.32, 2.95, 6, .96), 'steel', at(851.4))
    cyl(plug, 'rim', at(874.4), size, 6, 'y', 6, 1.2)
    cyl(plug, 'steel', at(878.4), size * .82, 2, 'y', 40, .3)
    for (const sign of [-1, 1]) {
      box(plug, 'polished', [across + sign * size * .58, 882.4, 0], [size * .31, 6, size * .61], 1.6, .65)
      box(plug, 'tin', [across, 880.85, sign * 3.25], [size * .87, 2.9, 3], 1.2, .55)
    }
  }
}
