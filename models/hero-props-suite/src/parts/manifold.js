import { cut, route, circle, turn, disc, spiral, cable, axisRotation } from '../solids.js'
import { travel } from '../kin.js'

const up = [0, 1, 0], down = [0, -1, 0], right = [1, 0, 0], left = [-1, 0, 0]
const split = (across, height = 232, depth = 0) => [travel([across, height, depth], .23, 1)]
const line = 425, column = -288

export async function manifold({ part, add, box, cyl, rod, hex, ring, model }) {
  const foot = part('floor-flange', [0, 0, 0], null, true)
  const anchors = circle(8, 83, Math.PI / 8)
  const through = (points, radius) => points.map(([across, depth]) => disc(radius, 88, 28, 0).clone().translate(across, 0, depth))
  const base = turn([[0, 0], [104, 0], [107, 3], [107, 21], [105, 24], [65, 24], [62, 26], [60, 30], [56, 32], [0, 32]], 88)
  add(foot, await cut(base, through(anchors, 7.7)), 'cast', [column, 0, 0])
  ring(foot, 'rim', [column, 7, 0], 106.6, .93, 'y', 88)
  for (const [index, [across, depth]] of anchors.entries()) {
    const anchor = part(`anchor-${index}`, split(0, 61))
    cyl(anchor, 'steel', [column + across, 12, depth], 7.45, 24, 'y', 24)
    hex(anchor, [column + across, 24, depth], 13, 14, 'y', 'tin')
    cyl(anchor, 'steel', [column + across, 39.5, depth], 7.45, 3, 'y', 24)
  }
  const riser = part('standpipe', split(0, 20))
  add(riser, route([[column, 32, 0], up], [[column, 159, 0], down], 35, [], 12, 54), 'cast')
  ring(riser, 'rim', [column, 39, 0], 53.7, 2.6)
  const elbow = part('cast-elbow', split(0))
  add(elbow, route([[column, 201, 0], up], [[-135, line, 0], left], 18, [[column, 370, 0], [-233, line, 0]], 12, 54), 'cast')
  for (const height of [207, 211]) ring(elbow, 'tin', [column, height, 0], 53.9, 1.8)
  ring(elbow, 'rim', [-142, line, 0], 54, 2.4, 'x')
  const boltCircle = circle(8, 80, Math.PI / 8)
  const flange = await cut(disc(100, 18, 88, 1.65, 35), through(boltCircle, 7.3))
  for (const [group, center] of [180, -114, 185].entries()) {
    const vertical = group === 0, axis = vertical ? 'y' : 'x'
    const at = (axial, across = 0, depth = 0) => vertical ? [column + across, center + axial, depth] : [center + axial, line - across, depth]
    const motion = axial => vertical ? split(0, axial) : split(axial)
    const offsets = [[48, 76, 103], [88, 114, 139], [207, 231, 255]][group]
    const headSide = group === 1 ? -1 : 1
    const clamp = part(`face-gasket-${group}`, motion(offsets[1]))
    cyl(clamp, 'rubber', at(0), 64, 3, axis, 64, .5, 35)
    const flanges = []
    for (const sign of [-1, 1]) {
      const body = part(`rf-flange-${group * 2 + (sign + 1) / 2}`, motion(offsets[sign + 1]))
      flanges.push(body)
      add(body, flange, 'cast', at(sign * 12), axisRotation[axis])
      cyl(body, 'polished', at(sign * 2.25), 63, 1.5, axis, 72, .25, 35)
      ring(body, 'tin', at(sign * 12), 99.8, 1.1, axis, 88)
      ring(body, 'rim', at(sign * 5.7), 99.7, .75, axis, 88)
    }
    for (const [index, [across, depth]] of boltCircle.entries()) {
      const serial = index + group * 8, place = axial => at(axial * headSide, across, depth)
      const rootOffset = offsets[headSide + 1], tailOffset = offsets[1 - headSide]
      const stud = part(`joint-bolt-${serial}`, motion(rootOffset + headSide * 91))
      const journal = cyl(stud, 'steel', place(-6), 7, 60, axis, 28, .32)
      cyl(stud, 'tin', place(29.5), 12.6, 11, axis, 6, 1.2)
      cyl(stud, 'steel', place(35.45), 7.8, .9, axis, 24, .3)
      const nut = part(`joint-nut-${serial}`, motion(tailOffset - headSide * 19))
      cyl(nut, 'tin', place(-29), 12.7, 10, axis, 6, 1.1, 8.5)
      cyl(nut, 'steel', place(-34.6), 9.5, 1.2, axis, 28, .3, 7.55)
      for (const sign of [-1, 1]) {
        const washer = part(`joint-washer-${serial * 2 + (sign + 1) / 2}`, motion(offsets[1 + headSide * sign] + headSide * sign * 9))
        cyl(washer, 'blackened', place(sign * 22.5), 14.25, 3, axis, 32, .42, 7.5)
      }
      stud.blockedBy.push(nut.instanceId)
      for (const host of flanges) {
        host.blockedBy.push(stud.instanceId)
        model.coaxialInsertPairs.push({ host: host.instanceId, pin: stud.instanceId, pinMesh: journal, axisLocal: vertical ? up : right, boreRadius: 7.3, pinRadius: 7, insertionDepth: 57, withdrawalSign: headSide })
      }
    }
  }
  const valve = part('valve-casting', split(172))
  const contour = [[35, -93], [54, -93], [55, -88], [54, -80], [52, -74], [52, -40], [54, -30], [64, -9], [72, 7], [77, 29], [77, 48], [72, 68], [62, 89], [54, 99], [52, 108], [52, 151], [55, 155], [55, 164], [35, 164]]
  add(valve, turn(contour, 72), 'cast', [0, line, 0], axisRotation.x)
  for (const across of [-84, -72, 146, 151]) ring(valve, 'rim', [across, line, 0], 53, 2, 'x')
  cyl(valve, 'cast', [40, 489, 0], 60, 36, 'y', 56, 4, 32)
  ring(valve, 'tin', [40, 499, 0], 59.7, 2.4)
  const bonnet = part('bonnet', split(172, 265))
  add(bonnet, turn([[19, 507], [71, 507], [74, 510], [74, 528], [70, 531], [52, 531], [46, 534], [40, 542], [32, 550], [28, 558], [28, 568], [19, 568]], 64), 'gunmetal', [40, 0, 0])
  ring(bonnet, 'rim', [40, 518, 0], 73.9, 1.5)
  for (const [index, [across, depth]] of circle(8, 62, Math.PI / 8).entries()) {
    const bolt = part(`bonnet-screw-${index}`, split(172, 293))
    hex(bolt, [40 + across, 531, depth], 8.2, 9)
  }
  const packing = part('packing-gland', split(172, 305))
  cyl(packing, 'brass', [40, 572, 0], 31, 8, 'y', 48, .6, 17)
  cyl(packing, 'tin', [40, 582, 0], 29, 12, 'y', 6, 1, 18)
  cyl(packing, 'blackened', [40, 590, 0], 22, 4, 'y', 64, .65, 13.65)
  const spindle = part('acme-spindle', split(172, 446), 'wheel')
  cyl(spindle, 'polished', [40, 573.5, 0], 10.5, 137, 'y', 40, 1)
  add(spindle, spiral(11.8, 4, 24, 1.62), 'tin', [40, 513, 0])
  const wheel = part('handwheel', split(172, 541), 'wheel')
  cyl(wheel, 'red', [40, 632, 0], 26, 22, 'y', 48, 3, 10.9)
  ring(wheel, 'red', [40, 641, 0], 108, 12, 'y', 96)
  ring(wheel, 'red', [40, 644, 0], 108, 10.4, 'y', 96)
  for (const [across, depth] of circle(5, 1, Math.PI / 2)) {
    rod(wheel, 'red', [40 + 21 * across, 632, 21 * depth], [40 + 109 * across, 641, 109 * depth], 7.2, 20)
    cyl(wheel, 'red', [40 + 104 * across, 636, 104 * depth], 13, 12, 'y', 24, 3)
  }
  const keeper = part('stem-cap', split(172, 574), 'wheel')
  hex(keeper, [40, 643, 0], 17, 14, 'y', 'polished')
  const spool = part('metering-spool', split(369))
  add(spool, route([[206, line, 0], right], [[361, line, 0], left], 35, [], 12, 54), 'cast')
  for (const across of [214, 354]) ring(spool, 'tin', [across, line, 0], 54, 2.8, 'x')
  const blind = part('blanking-plate', split(413))
  add(blind, turn([[0, 361], [91, 361], [95, 364], [95, 386], [91, 390], [66, 390], [64, 394], [0, 394]], 80), 'cast', [0, line, 0], axisRotation.x)
  for (const [across, depth] of circle(8, 78, Math.PI / 8)) {
    hex(blind, [390, line - across, depth], 10, 9, 'x', 'gunmetal')
    hex(blind, [361, line - across, depth], 10, 9, 'x-', 'tin')
  }
  const tap = part('gauge-nipple', split(369, 270))
  const gaugeX = 281, gaugeY = 593
  for (const [height, radius, length, count, mat] of [[484, 24, 10, 32, 'tin'], [496, 19, 14, 6, 'brass'], [516, 12, 26, 32, 'brass'], [535, 19, 12, 6, 'brass']]) cyl(tap, mat, [gaugeX, height, 0], radius, length, 'y', count)
  const housing = part('bourdon-case', split(369, 310))
  cyl(housing, 'brass', [gaugeX, gaugeY, 0], 52, 36, 'z', 80, 4)
  ring(housing, 'tin', [gaugeX, gaugeY, 12], 50.7, 1.3, 'z')
  const dial = part('graduated-dial', split(369, 310, 30))
  cyl(dial, 'enamel', [gaugeX, gaugeY, 19.5], 46, 3, 'z', 72, .4)
  for (let index = 0; index <= 50; index++) {
    const phase = (index / 50 - .5) * 1.48 * Math.PI
    const major = index % 5 === 0, radius = major ? 35 : 37.5
    box(dial, index >= 44 ? 'red' : 'ink', [gaugeX + radius * Math.sin(phase), gaugeY + radius * Math.cos(phase), 21.3], [major ? 1.6 : .79, major ? 10 : 5, .6], .24, .09, 0, [0, 0, -phase])
  }
  const indicator = part('needle', split(369, 310, 51))
  box(indicator, 'ink', [gaugeX + 6, gaugeY + 9, 22], [2.5, 49, 1.9], .8, .4, 0, [0, 0, -.59])
  cyl(indicator, 'brass', [gaugeX, gaugeY, 24], 5.6, 6, 'z', 36)
  const lens = part('gauge-crystal', split(369, 310, 72))
  cyl(lens, 'glass', [gaugeX, gaugeY, 28.6], 45.7, 3.2, 'z', 80, 1)
  const bezel = part('gauge-bezel', split(369, 310, 95))
  cyl(bezel, 'brass', [gaugeX, gaugeY, 25], 53, 14, 'z', 88, 1, 46.1)
  ring(bezel, 'polished', [gaugeX, gaugeY, 31.5], 48.7, 1.55, 'z', 80)
  for (const [index, [level, across, slack]] of [[104, 315, .127], [258, 250, .085]].entries()) {
    const inlet = part(`inlet-union-${index}`, split(25, index ? 232 : 20))
    const outlet = part(`outlet-union-${index}`, split(369, 203))
    for (const [offset, radius, length, sides, mat] of [[6, 19, 12, 32, 'tin'], [17, 15, 10, 6, 'brass'], [27, 12, 10, 28, 'polished'], [36, 14, 8, 6, 'tin']]) {
      cyl(inlet, mat, [-234 + offset, level, 0], radius, length, 'x', sides)
      cyl(outlet, mat, [across, line - 54 - offset, 0], radius, length, 'y', sides)
    }
    const hose = part(`braided-bypass-${index}`, [travel([0, 0, index ? 162 : 207], 0, .21), travel([112, 70, 0], .23, 1)])
    const mesh = add(hose, cable([[-193.8, level, 0], right], [[across, 330.8, 0], down], index ? 7.2 : 9.3, slack, 20), 'braid')
    model.cables.push({ mesh, terminals: [inlet, outlet] })
  }
}
