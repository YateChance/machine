import { panel, cut, cable, route, disc, tube } from '../solids.js'
import { travel } from '../kin.js'

const flat = [Math.PI / 2, 0, 0]
const across = [0, Math.PI / 2, 0]
const up = [0, 1, 0], down = [0, -1, 0], out = [0, 0, 1]
const cabinet = (depth, lateral = 0) => [travel([0, 160, 0]), travel([lateral, 0, depth], .44, 1)]

export async function junction({ part, box, cyl, hex, add, rod, rivet, model }) {
  const foot = part('plinth', [0, 0, 0], null, true)
  const anchors = [[-187, 137], [187, 137], [-187, -137], [187, -137]]
  const feet = await cut(panel(440, 340, 24, 13, 2.8), anchors.map(([across, depth]) => disc(9.3, 60, 28).clone().rotateX(Math.PI / 2).translate(across, depth, 0)))
  add(foot, feet, 'zincDark', [0, 12, 0], flat)
  for (const [index, [across, depth]] of anchors.entries()) {
    const bolt = part(`foundation-bolt-${index}`, [0, 69, 0])
    cyl(bolt, 'gunmetal', [across, 12, depth], 9, 24, 'y', 24)
    hex(bolt, [across, 24, depth], 16, 16)
    cyl(bolt, 'tin', [across, 42, depth], 9, 4, 'y', 24)
  }
  const upright = part('rolled-channel', [0, 51, -112])
  box(upright, 'zincDark', [0, 752, -51], [169, 1456, 16], 6, 1.8)
  for (const sign of [-1, 1]) {
    box(upright, 'gunmetal', [sign * 77, 752, -101], [14, 1456, 84], 3, 1)
    box(upright, 'zincDark', [sign * 61, 752, -144], [49, 1456, 13], 4, 2)
    box(upright, 'zincDark', [sign * 111, 88, -99], [13, 138, 108], 5, 1.4, 0, [0, 0, -sign * .52])
    hex(upright, [sign * 53, 1455, -43], 9, 9, 'z')
  }
  box(upright, 'zincDark', [0, 1474, -101], [150, 14, 76], 4, 1)
  for (const [index, center] of [-60, 60].entries()) {
    const shoe = part(`floor-entry-${index}`, [0, 34, 0])
    cyl(shoe, 'zincDark', [center, 31, 35], 38, 14)
    cyl(shoe, 'tin', [center, 45, 35], 28, 14, 'y', 6, 1.4)
    cyl(shoe, 'steel', [center, 58, 35], 22, 12)
    const pipe = part(`vertical-conduit-${index}`, [0, 78, 0])
    add(pipe, route([[center, 64, 35], up], [[center, 852, 35], down], 17), 'zinc')
    const gland = part(`compression-gland-${index}`, [0, 118, 0])
    for (const [height, radius, length, sides, finish] of [[856, 20, 8, 32, 'blackened'], [866, 24, 12, 6, 'tin'], [878, 20, 12, 32, 'steel'], [892, 28, 16, 6, 'steel'], [905, 27, 10, 32, 'rubber']]) cyl(gland, finish, [center, height, 35], radius, length, 'y', sides)
    for (const [level, height] of [271, 678].entries()) {
      const bracket = part(`clamp-saddle-${index * 2 + level}`, [0, 60, -49])
      box(bracket, 'zincDark', [center, height, -13], [88, 37, 60], 4, 2)
      box(bracket, 'blackened', [center, height, 16], [75, 27, 4], 3, 1)
      const buckle = part(`u-strap-${index * 2 + level}`, [0, 60, 80])
      const path = [[-33, 17], [-24, 17], [-22, 20], [-22, 35], [-18, 48], [-9, 55], [0, 57], [9, 55], [18, 48], [22, 35], [22, 20], [24, 17], [33, 17]]
      for (const offset of [-4.1, 4.1]) add(buckle, tube(path.map(([lateral, depth]) => [center + lateral, height + offset, depth + 5.2]), 4.1, 40, 10), 'steel')
      for (const sign of [-1, 1]) {
        const offset = center + sign * 36
        box(buckle, 'steel', [offset, height, 24], [16, 21, 12], 2.7, 1)
        const screw = part(`clamp-screw-${index * 4 + level * 2 + (sign + 1) / 2}`, [0, 60, 121])
        hex(screw, [offset, height, 30], 7, 7, 'z', 'tin')
      }
    }
  }
  const back = part('backplate', cabinet(-51))
  box(back, 'zincDark', [0, 1170, -34], [384, 520, 18], 21, 4)
  const shell = part('nema-housing', cabinet(0))
  const enclosure = await cut(panel(384, 520, 167, 21, 4, 14), [-60, 60].map(center => disc(12, 66, 32).clone().translate(center, -257, -23.5)))
  add(shell, enclosure, 'zinc', [0, 1170, 58.5])
  const seal = part('perimeter-seal', cabinet(140))
  box(seal, 'rubber', [0, 1170, 145], [380, 516, 6], 19, 2, 10)
  const door = part('service-door', cabinet(192), 'door')
  const face = await cut(panel(384, 520, 18, 21, 5), [disc(12.3, 40, 32).clone().rotateX(Math.PI / 2).translate(159, 38, 0)])
  add(door, face, 'zinc', [0, 1170, 157])
  box(door, 'zincDark', [0, 1170, 166.3], [359, 495, 2], 16, .83, 3.4)
  for (const center of [-153, 153]) for (const height of [946, 1395]) rivet(door, [center, height, 166], 'z', 1.4, 'rim')
  const badge = part('satin-id-plate', cabinet(231), 'door')
  box(badge, 'tin', [4, 1320, 167.62], [193, 88, 3], 4, 1)
  box(badge, 'polished', [4, 1320, 170.12], [189, 84, 2], 3, .8)
  for (const [index, [center,height]] of [[-78,1290],[-78,1350],[86,1290],[86,1350]].entries()) {
    const stud = part(`plate-rivet-${index}`, cabinet(254), 'door')
    rivet(stud, [center, height, 171.26], 'z', .71, 'rim')
  }
  const lock = part('quarter-turn-cam', cabinet(273), ['door', 'cam'])
  cyl(lock, 'blackened', [159, 1208, 157], 12, 18, 'z', 32)
  cyl(lock, 'tin', [159, 1208, 170], 17, 8, 'z', 32, 1.3)
  box(lock, 'gunmetal', [175, 1208, 179], [63, 26, 10], 7, 2.4)
  hex(lock, [159, 1208, 184], 10, 7, 'z', 'brass')
  box(lock, 'blackened', [159, 1208, 191], [11, 2.7, 1], 1, .4)
  for (const [index, height] of [1020, 1310].entries()) {
    const moving = part(`door-hinge-${index}`, [travel([-110, 0, 0], .27, .44), ...cabinet(192)], 'door')
    const fixed = part(`box-hinge-${index}`, [travel([-59, 0, 0], .27, .44), ...cabinet(0)])
    box(fixed, 'gunmetal', [-197, height, 115], [10, 89, 49], 4, 1)
    for (const side of [-1, 1]) {
      cyl(fixed, 'tin', [-207, height + side * 30, 162], 10.5, 26, 'y', 36, .8, 5.25)
      box(fixed, 'gunmetal', [-206, height + side * 30, 143], [13, 24, 23], 3, 1)
      rivet(fixed, [-202, height + side * 27, 110], 'x-', .9)
    }
    cyl(moving, 'steel', [-207, height, 162], 10.5, 32, 'y', 36, .8, 5.25)
    box(moving, 'gunmetal', [-196.8, height, 162], [9.6, 26, 12], 2, .9)
    box(moving, 'steel', [-198, height, 171], [12, 27, 6], 1.6, .7)
    const sign = index ? 1 : -1
    const pin = part(`door-pintle-${index}`, [travel([0, sign * 132, 0], 0, .26), travel([-143, 0, 0], .27, .44), ...cabinet(112)])
    const pinMesh = cyl(pin, 'steel', [-207, height, 162], 5, 86, 'y', 32, .45)
    cyl(pin, 'blackened', [-207, height + sign * 46, 162], 8, 6, 'y', 32)
    for (const host of [moving, fixed]) {
      host.blockedBy.push(pin.instanceId)
      model.coaxialInsertPairs.push({ host: host.instanceId, pin: pin.instanceId, boreRadius: 5.25, pinRadius: 5, insertionDepth: 86, axisLocal: up, withdrawalSign: sign, pinMesh })
    }
  }
  const board = part('insulated-panel', cabinet(25))
  box(board, 'breaker', [0, 1170, -19], [330, 451, 12], 9, 2.7)
  const rail = part('din-rail', cabinet(53))
  box(rail, 'steel', [0, 1170, -7], [298, 42, 12], 3, 1)
  for (const sign of [-1, 1]) {
    box(rail, 'polished', [0, 1170 + 20 * sign, 2], [298, 8, 6], 2, .8)
    hex(rail, [sign * 136, 1170, -1], 6, 5, 'z')
  }
  const strips = []
  for (const [index, height] of [1000, 1340].entries()) {
    const strip = part(`busbar-${index}`, cabinet(62))
    strips.push(strip)
    for (const side of [-1, 1]) box(strip, 'blackened', [side * 107, height, 1], [31, 41, 28], 4, 1)
    box(strip, 'copper', [0, height, 19], [266, 25, 8], 3, 1)
    for (const side of [-1, 1]) hex(strip, [side * 107, height, 23], 7, 5, 'z', 'brass')
  }
  for (let index = 0; index < 4; index++) {
    const center = (index - 1.5) * 54
    const breaker = part(`miniature-breaker-${index}`, cabinet(86))
    box(breaker, 'abs', [center, 1170, 25], [51, 147, 40], 5, 2.8)
    box(breaker, 'ceramic', [center, 1170, 59], [51, 82, 28], 4, 2)
    box(breaker, 'breaker', [center, 1170, 74], [35, 52, 8], 2.5, 1)
    box(breaker, 'blackened', [center, 1177, 86], [31, 19, 17], 3, 1.6, 0, [.2, 0, 0])
    box(breaker, 'red', [center, 1140, 74], [11, 4, 2], 1, .5)
    for (const [side, sign] of [-1, 1].entries()) {
      const terminal = 1170 + sign * 60, collector = 1170 + sign * 170
      cyl(breaker, 'blackened', [center, terminal, 47], 10, 4, 'z', 20)
      cyl(breaker, 'tin', [center, terminal, 51], 7, 4, 'z', 12)
      cyl(strips[side], 'brass', [center, collector, 29], 7, 12, 'z', 6)
      const routing = part(`jumper-${index * 2 + side}`, cabinet(123))
      const cableShape = cable([[center, collector, 35], out], [[center, terminal, 53], out], 3.6, .06)
      const mesh = add(routing, cableShape, ['cableRed', 'cableGold', 'cableBlue', 'hose'][index])
      model.cables.push({ mesh, terminals: [strips[side], breaker] })
    }
  }
}
