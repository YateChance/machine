import { defineSockets } from '../../templates/kit/hs/assembly.js'
import { baked, block, box, cyl, disc, fasteners, group, loft, orient, polygon, put, repeat, seq, sides } from '../geometry.js'
import assets from '../baked.json' with { type: 'json' }

export const stations = [[-60, 12.7], [-47, 15.4], [-26, 15.4], [-9, 13.9], [10, 13.9], [27, 14.3], [45, 14.3], [68, 14.3]]
export const chineRise = (index, up) => [1.1, 1.42, 1.18, .84, 1.63, 1.24, 1.56][index] * (up < 0 ? .76 : 1)
const ribs = [-56.3, -49.5, -42, -32, -23, -13, -6, 5, 13, 23, 30, 41, 50, 63]
export const sideId = side => side < 0 ? 'P' : 'S'

export function louvers(parent, mat, center, length, width, count, axis = 0) {
  const pad = group(parent, center, [axis, 0, 0])
  box(pad, mat.void, [0, .058, 0], [length, .116, width], .04)
  const pitch = (length - .24) / count
  repeat(pad, block(pitch * .59, .15, width - .19, .03), mat.gunmetal,
    seq(count).map(index => [[pitch * (index - (count - 1) / 2), .191, 0]]))
}

function accessLine(parent, material, center, length, count, radius = .075) {
  repeat(parent, disc(radius, radius, 0, 6, .012), material,
    seq(count).map(index => [[center[0] + length * (index / (count - 1) - .5), center[1] + radius / 2, center[2]]]))
}

function spineTrench(ctx) {
  const { root, mat, part, mount } = ctx
  const run = mount(root, [0, 5.2, 0], [1, 0, 13, 0])
  const trays = [[-59.7, -43.18], [-30.9, -22.2], [-22, -10.07], [-9.92, -.39], [-.13, 9.85], [44.2, 48.79], [61.18, 67.74]]
  for (const [index, [from, to]] of trays.entries()) {
    const center = (from + to) / 2, length = to - from
    const tray = part(run, 2, `dorsal.${index}`, 'Dorsal inspection trough', mat.basalt, [center, 0, 0], [3, 0, .65 * (index % 3), 0])
    box(tray, mat.void, [0, .096, 0], [length, .192, 10.55], .044)
    for (const side of sides) {
      const lane = group(tray, [0, .192, side * 3.48])
      box(lane, mat.gunmetal, [0, .261, 0], [length - .23, .522, 3.08], .127)
      for (const offset of sides) {
        const positions = seq(3).map(serial => [[0, .703, (serial - 1) * .43 + .78 * offset], orient.x])
        repeat(lane, disc(.181, length - .45, 0, 16), offset === side ? mat.steel : mat.copper, positions)
      }
      const brackets = Math.ceil(length / 3.14)
      repeat(lane, block(.41, .31, 3.33, .053), mat.titanium, seq(brackets).map(serial =>
        [[length * ((serial + .5) / brackets - .5), 1.039, 0]]))
      const led = side === 1 ? mat.blue : mat.alloy
      box(lane, led, [0, .45, side * 1.611], [length - 1.21, .11, .142], .023)
    }
    box(tray, mat.graphite, [0, .483, 0], [length - .12, .582, 3.46], .126)
    const serviceCount = Math.max(1, Math.round(length / 4.13))
    for (const serial of seq(serviceCount)) {
      const span = (length - .45) / serviceCount, offset = span * (serial - (serviceCount - 1) / 2)
      if ((serial + index) % 3 === 1) {
        cyl(tray, mat.steel, [offset, .92, 0], 1.38, .292, 'y', .93, 24)
        cyl(tray, mat.gunmetal, [offset, 1, 0], .912, .452, 'y', .64, 24)
        cyl(tray, mat.blue, [offset, .818, 0], .61, .088, 'y', .44)
        fasteners(tray, mat.basalt, [offset, 1.126, 0], 1.168, .12, 8)
      } else louvers(tray, mat, [offset, .774, 0], span - .21, 2.98, 9)
    }
    if (length > 7.5) {
      const cable = part(run, 2, `bridge.${index}`, 'Inspection crossover bridge', mat.steel,
        [from + length * 1.5 / Math.ceil(length / 3.14), 1.386, 0], [2, 0, 4 + index * .14, 0])
      box(cable, mat.steel, [0, .14, 0], [1.22, .28, 9.46], .054)
      repeat(cable, block(.87, .113, .23, .023), mat.graphite, seq(17).map(serial => [[0, .3365, (serial - 8) * .523]]))
      for (const side of sides) {
        box(cable, mat.orange, [0, .406, side * 4.33], [1.02, .252, .65], .054)
      }
    }
  }
}
function frame(ctx) {
  const { part, mat, root, registry } = ctx
  const keel = part(root, 0, 'keel', 'Central shear keel', mat.graphite)
  box(keel, mat.graphite, [4, -1.7, 0], [128, .6, 10], .12)
  keel.userData.supportRoot = true
  registry.get(keel.name).tags.push('keel')
  for (const side of sides) {
    const flag = sideId(side)
    const beam = part(root, 0, `girder.${flag}`, 'Longitudinal I-spar', mat.steel, [4, 0, 3.65 * side], [4, 0, .58, 1.1 * side])
    box(beam, mat.basalt, [0, 0, 0], [128, 2.2, .72], .06)
    for (const up of sides) box(beam, mat.steel, [0, 1.25 * up, 0], [128, .3, 1.9])
    repeat(beam, block(.22, 2.2, 1.5), mat.gunmetal, seq(28).map(index => [[(index - 13.5) * 4.5, 0, 0]]))
    const wall = part(root, 1, `sill.${flag}`, 'Service channel bulkhead', mat.basalt, [4, -.2, 8.3 * side], [3, 0, 0, side * 5])
    box(wall, mat.basalt, [0, 0, 0], [128, 7.5, .6], .09)
  }
  for (const [index, along] of ribs.entries()) {
    const variant = index < 2 ? 0 : index >= 10 ? 2 : 1
    for (const side of sides) {
      const height = side === 1 ? 2.2 : 2
      const member = part(root, 0, `frame.${side === 1 ? 'U' : 'L'}${index + 1}`, 'Pierced transverse frame', mat.gunmetal,
        [along, side === 1 ? 2.5 : -3, 0], [4, 0, side * 2.2, 0])
      put(member, baked(`web-${variant}-${height}`, assets), mat.gunmetal)
    }
  }
  const bow = part(root, 0, 'collision', 'Forward collision bulkhead', mat.gunmetal, [-60.48, -.2, 0], [3, -3, 0, 0])
  box(bow, mat.gunmetal, [0, 0, 0], [.96, 9.2, 24.4], .22)
  for (const side of sides) {
    cyl(bow, mat.steel, [-.62, .2, side * 6.3], 3.45, .28, 'x', 2.75, 40)
    cyl(bow, mat.basalt, [-.93, .2, side * 6.3], 2.72, .9, 'x', 1.96, 40)
    fasteners(bow, mat.basalt, [-.83, .2, side * 6.3], 3.09, .14, 16, 'x')
  }
  const transom = part(root, 0, 'transom', 'Thrust distribution beam', mat.graphite, [68.75, 0, 0], [2, 5, 0, 0])
  box(transom, mat.graphite, [0, 0, 0], [1.5, 15.8, 56.4], .33)
  for (const side of sides) {
    box(transom, mat.steel, [0, side * 8.02, 0], [1.1, .24, 50.6], .06)
    repeat(transom, disc(.17, .16, 0, 6), mat.steel, seq(27).map(index => [[.83, side * 7.24, (index - 13) * 2], orient.x]))
    for (const station of seq(4)) {
      const center = (station - 1.5) * 13.5
      const pad = group(transom, [.75, side * 6.48, center])
      box(pad, mat.basalt, [.177, 0, 0], [.354, .93, 9.87], .082)
      repeat(pad, block(.242, .68, .189, .046), mat.gunmetal,
        seq(24).map(index => [[.475, 0, .384 * (index - 11.5)]]))
      for (const sign of sides) box(pad, mat.orange, [.461, 0, sign * 4.682], [.214, .74, .285], .05)
    }
  }
  for (const position of [-13.5, 0, 13.5]) {
    const post = group(transom, [.75, 0, position])
    box(post, mat.basalt, [.21, .55, 0], [.42, 6.77, 1.22], .088)
    box(post, mat.steel, [.58, .63, 0], [.32, 6.24, .63], .07)
    for (const side of sides) {
      cyl(post, mat.alloy, [.59, .68, .51 * side], .155, 6.1, 'y', 0, 16)
      box(post, mat.cyan, [.8, 2.43 * side + .61, 0], [.12, .87, .24], .027)
    }
    cyl(post, mat.gunmetal, [.923, .61, 0], .73, .366, 'x', .34)
    cyl(post, mat.amber, [.8, .61, 0], .309, .12, 'x')
  }
}

function rangingBoom(ctx) {
  const { root, mat, part, mount } = ctx
  const rack = mount(root, [-37, -4.8, 15.4], [0, 0, 0, 11.4])
  for (const [index, along] of [-8.6, -.4, 7.3].entries()) {
    const strut = part(rack, 1, `outrigger.${index}`, 'Interferometer outrigger', mat.gunmetal, [along, 0, 0])
    put(strut, polygon([[-2.96, 0], [2.42, 0], [1.32, 2.28], [-.95, 2.28]], .78, 'xz', .11), mat.gunmetal)
    box(strut, mat.alloy, [0, .491, 1.13], [1.59, .202, 1.83], .048)
    repeat(strut, disc(.146, .142, 0, 6), mat.basalt, sides.map(side => [[0, .663, 1.16 + .54 * side]]))
  }
  const carrier = part(rack, 1, 'baseline', 'Starboard interferometer bench', mat.steel, [0, 0, 2.28], [2, 0, 0, 3.75])
  put(carrier, loft([[-19, -.69, .61, .1, 1.7, .23], [-10.2, -2.07, 1.03, 0, 3.02, .51],
    [5.43, -2.41, 1.12, 0, 4.6, .62], [8.87, -1.76, .93, 0, 4.6, .52], [10.41, -1.33, .42, 0, 3.33, .33]]), mat.gunmetal)
  const flute = group(carrier, [-2.385, -.49, 3.81], [0, -Math.atan2(1.58, 15.63), 0])
  box(flute, mat.basalt, [0, 0, .153], [15.04, 1.53, .306], .074)
  repeat(flute, block(.33, 1.07, .23, .056), mat.steel, seq(21).map(index => [[(index - 10) * .66, 0, .421]]))
  box(flute, mat.orange, [0, .671, .39], [14.57, .18, .168], .038)
  box(flute, mat.cyan, [-4.63, -.674, .36], [4.95, .139, .108], .026)
  const aerial = part(rack, 1, 'interferometer', 'Long-baseline sensor tine', mat.anodized, [-19, 0, 3.18], [2, 0, 0, 3.75], [3, -5.47, 0, 0])
  put(aerial, loft([[-19.81, -.4, .37, -.4, .36, .132], [-11.57, -.81, .55, -.63, .63, .17], [-4.31, -.97, .55, -.93, .91, .22], [0, -.69, .61, -.8, .8, .26]]), mat.steel)
  const strip = group(aerial, [-7.94, .55, 0])
  box(strip, mat.graphite, [0, .084, 0], [6.8, .168, .92], .04)
  repeat(strip, block(.22, .09, .83, .022), mat.copper, seq(14).map(index => [[(index - 6.5) * .46, .213, 0]]))
  cyl(aerial, mat.orange, [-20.4, 0, 0], .42, 1.18, 'x')
  cyl(aerial, mat.graphite, [-22.58, 0, 0], .23, 3.18, 'x')
  cyl(aerial, mat.cyan, [-24.34, 0, 0], .187, .34, 'x')
}

function banks(ctx) {
  const { root, part, mat, mount, sockets } = ctx
  for (const up of sides) {
    const axis = up > 0 ? 'D' : 'V'
    const deck = mount(root, [0, up === 1 ? 3.6 : -4, 0], [3, 0, up * 9, 0])
    if (up < 0) deck.rotation.x = Math.PI
    for (const [index, [start, width]] of stations.slice(0, -1).entries()) {
      const [end, exitWidth] = stations[index + 1]
      const left = start + (index ? .065 : 0), right = end - (index === 6 ? 0 : .065)
      const hull = part(deck, 1, `deck.${axis}${index}`, up > 0 ? 'Dorsal deck cassette' : 'Ventral deck cassette', mat.gunmetal)
      const station = (along, breadth, offset) => [along, offset, 1.6 - offset, -breadth + offset, breadth - offset, .39]
      put(hull, loft([station(left, width, .13), station(left + .22, width, 0), station(right - .22, exitWidth, 0), station(right, exitWidth, .13)]),
        index % 3 ? mat.graphite : mat.gunmetal)
      const center = (left + right) * .5
      for (const side of sides) {
        const port = `A${axis}${index}${sideId(side)}`
        const pad = { pos: [center, 1.6, side * (Math.min(width, exitWidth) - .78)], normal: [0, 1, 0], tangent: [1, 0, 0] }
        defineSockets(hull, { [port]: pad })
        sockets.push({ id: port, parent: hull.name, ...pad })
        if (up === 1 && index === 5) continue
        const slab = part(deck, 1, `chine.${axis}${index}.${sideId(side)}`, 'Stepped shell stringer', mat.titanium,
          [0, 1.6, 0], [2, 0, 3.2, side * 1.7])
        if (side < 0) slab.rotation.y = Math.PI
        const near = side > 0 ? left : -right, far = side > 0 ? right : -left
        const inner = 5.6, outer = Math.min(width, exitWidth) - .42
        const length = far - near, height = chineRise(index, up)
        const head = side > 0 ? width : exitWidth, foot = side > 0 ? exitWidth : width
        const span = outer - inner, mid = (near + far) / 2, offset = (outer + inner) / 2
        put(slab, loft([[near + .07, 0, height * .32, inner + 1.5, head - 1, .12],
          [near + 2.5, 0, height, inner + .1, head - .33, .36], [far - 1.8, 0, height, inner, foot - .33, .4],
          [far - .1, 0, .59 * height, inner + .47, foot - .46, .19]]), index % 3 === 0 ? mat.steel : mat.gunmetal)
        const from = near + 2.61, to = far - 1.92
        const split = from + (to - from) * (index % 2 === 1 ? .58 : .36)
        const panel = (low, high, finish) => {
          put(slab, polygon([[low, inner + 1.15], [low + .6, inner + .54], [high, inner + .54], [high, outer - 1.3],
            [high - .78, outer - .52], [low, outer - .52]], .27, 'xz', .065), finish, [0, height + .135, 0])
        }
        panel(from, split - .085, [mat.titanium, mat.steel, mat.steel, mat.anodized, mat.titanium, mat.gunmetal, mat.titanium][index])
        panel(split + .085, to, [mat.gunmetal, mat.titanium, mat.anodized, mat.steel, mat.steel, mat.gunmetal, mat.anodized][index])
        const ventLeft = index % 2 === 1 ? from + .45 : split + .52
        const ventWidth = (to - from) * .36
        louvers(slab, mat, [ventLeft + ventWidth / 2, height + .27, offset - .31], ventWidth, span * .38, 9)
        const stripe = index % 2 ? split + .8 : from + 1.25
        box(slab, [0, 2, 6].includes(index) ? mat.orange : mat.graphite, [stripe, height + .31, offset], [.88, .08, span - 2.36], .018)
        box(slab, mat.steel, [mid, height + .39, inner + .84], [length - 6.4, .24, .31], .055)
        accessLine(slab, mat.basalt, [(from + to) / 2, height + .27, outer - .93], to - from - 2.3, 9)
        const latch = index % 2 ? to - 1.45 : split - 1.11
        for (const row of [0, 1, 2]) {
          const mark = group(slab, [latch, height + .27, inner + 1.74 + row * .78])
          box(mark, mat.basalt, [0, .043, 0], [1.29, .086, .51], .02)
          box(mark, mat.steel, [0, .12, 0], [.88, .068, .33], .016)
        }
        repeat(slab, block(.33, .143, .63, .036), mat.basalt, seq(4).map(serial => [[from + .72 + serial * .54, height + .342, outer - 1.53]]))
        repeat(slab, block(.46, .095, .19, .035), mat.cyan, seq(3).map(bulb => [[to - 1.23 - .73 * bulb, height + .32, outer - 1.14]]))
        box(slab, mat.basalt, [mid, height * .48, inner], [length - 5.4, height * .54, .22], .04)
      }
    }
  }
}

function forks(ctx) {
  const { root, part, mount, mat } = ctx
  for (const side of sides) {
    const flag = sideId(side), length = side > 0 ? 26 : 28.06
    const boom = mount(root, [-61.86, 0, 6.3 * side], [1, -11, 0, 0], [2, 0, 0, side * 5])
    const core = part(boom, 1, `prong.${flag}`, 'Magnetic launch fork', mat.graphite)
    put(core, loft([[-length + .4, -1.55, 1.55, -1.97, 1.97, .55], [-length + 5, -2.4, 1.94, -2.48, 2.48, .58],
      [-9, -3.2, 2.7, -3.96, 3.96, .82], [-1.67, -3.84, 3.4, -4.78, 4.78, 1.14], [0, -3.8, 3.4, -4.8, 4.8, 1.1]]), mat.graphite)
    box(core, mat.basalt, [-length + .2, 0, 0], [.4, 2.48, 3.4], .09)
    repeat(core, block(.08, .22, 2.55, .016), mat.cyan, sides.map(up => [[-length - .04, up * .42, 0]]))
    for (const up of sides) {
      const rail = part(boom, 1, `rail.${flag}${up > 0 ? 'A' : 'B'}`, 'Fork field rail', mat.titanium, [0, 0, 0], [3, 0, up * 4, 0])
      if (up < 0) rail.rotation.x = Math.PI
      const datum = up > 0 ? 3.4 : 3.84
      const lower = up > 0 ? [1.55, 1.94, 2.7, 3.4, 3.4] : [1.55, 2.4, 3.2, 3.84, 3.8]
      const at = [-length + .4, -length + 5, -9, -1.67, 0]
      put(rail, loft(at.map((along, index) => [along, lower[index], lower[index] + [.49, 1.18, 1.5, 1.4, 1.26][index],
        -[1.34, 2.16, 3.5, 3.9, 4.14][index], [1.34, 2.16, 3.5, 3.9, 4.14][index], .26])), up > 0 ? mat.titanium : mat.steel)
      box(rail, mat.orange, [-1.24, datum + 1.38, 0], [1.42, .24, 6.3], .055)
      const run = length - 14, rise = lower[2] + 1.5 - lower[1] - 1.18
      const wedge = group(rail, [-9 - run / 2, lower[1] + 1.18 + rise / 2, 0], [0, 0, Math.atan2(rise, run)])
      const span = Math.hypot(rise, run) - .48
      put(wedge, polygon([[-span / 2, -1.46], [span / 2 - .91, -2.3], [span / 2, -1.63], [span / 2, 2.35], [-span / 2 + .77, 1.46], [-span / 2, .76]], .21, 'xz', .041), mat.gunmetal, [0, .105, 0])
      box(wedge, mat.void, [0, .27, 0], [span - .93, .12, 1.12], .03)
      box(wedge, mat.cyan, [0, .37, 0], [span - 1.39, .08, .248], .019)
      repeat(wedge, block(.5, .147, 1.38, .033), mat.steel, seq(5).map(serial => [[(serial - 2) * (span - 1.82) / 4, .4835, 0]]))
      for (const sign of sides) accessLine(wedge, mat.titanium, [0, .21, sign * 1.16], span - 2.03, 11, .092)
    }
    const spine = part(boom, 1, `blade.${flag}`, 'Outboard sensor lance', mat.anodized, [0, 0, 0], [2, 0, 0, side * 3])
    const edge = [1.97, 2.48, 3.96, 4.78, 4.8]
    const at = [-length + .4, -length + 5, -9, -1.67, 0]
    put(spine, loft(at.map((along, index) => {
      const high = edge[index] + [.29, .84, 1.6, 1.43, 1.35][index]
      return [along, -.74, .9, side > 0 ? edge[index] : -high, side > 0 ? high : -edge[index], .14]
    })), mat.anodized)
    const lamp = [[-length + 5, 3.32], [-9, 5.56], [-1.67, 6.21], [0, 6.15]]
    put(spine, loft(lamp.map(([along, offset]) => [along, -.15, .15, side > 0 ? offset : -offset - .1, side > 0 ? offset + .1 : -offset, .025])), mat.cyan)
  }
}

function shoulders(ctx) {
  const { root, part, mat, mount } = ctx
  for (const side of sides) {
    const flag = sideId(side), wing = mount(root, [68, 0, side * 14.7], [2, 0, 0, side * 15])
    const edge = side > 0 ? 0 : 4
    const center = part(wing, 1, `pylon.${flag}`, 'Swept engine sponson', mat.graphite)
    const shape = [[-38 + edge, 2.7, 1.44], [-28 + edge, 7.38, 4.7], [-17, 11.34, 5.3], [-6, 13.3, 5.3], [0, 12.15, 5.3]]
    put(center, loft(shape.map(([along, width, high]) => [along, -high, high, side < 0 ? -width : 0, side < 0 ? 0 : width, Math.min(high * .34, 1.7)])), mat.graphite)
    for (const up of sides) {
      const cowl = part(wing, 1, `cowl.${flag}${up > 0 ? 'U' : 'L'}`, 'Drive bay cowl rail', mat.steel, [0, 0, 0], [3, 0, up * 8, 0])
      if (up < 0) cowl.rotation.x = Math.PI
      const sign = up * side
      const cowlSections = shape.map(([along, width, high], index) => {
        const outer = width - [.2, .67, 1.6, 1.56, 1.36][index]
        return [along, high, high + [.46, 1.2, 2.86, 2.86, 2.32][index], sign < 0 ? -outer : .18, sign < 0 ? -.18 : outer, .64]
      })
      put(cowl, loft(cowlSections), mat.gunmetal)
      const panel = [[-16.86, .92], [-7.8, .92], [-6.08, 2.61], [-6.08, 11.93], [-13.46, 10.54], [-16.86, 8.14]]
      put(cowl, polygon(panel.map(([along, offset]) => [along, offset * sign]), .43, 'xz', .1), mat.titanium, [0, 8.375, 0])
      louvers(cowl, mat, [-10.7, 8.59, 6.71 * sign], 6.5, 4.24, 13)
      box(cowl, mat.orange, [-12.54, 8.65, 2.62 * sign], [8.12, .12, 1.07], .024)
      accessLine(cowl, mat.basalt, [-12.47, 8.59, 1.57 * sign], 7.39, 10, .1)
      box(cowl, mat.graphite, [-15.46, 8.72, sign * 5.94], [1.91, .26, 4.77], .062)
      repeat(cowl, block(1.35, .13, .262, .027), mat.steel, seq(7).map(serial => [[-15.46, 8.915, sign * (4.17 + serial * .57)]]))
      const ramp = group(cowl, [-6, 8.16, 0], [0, 0, Math.atan2(-.54, 6)])
      box(ramp, mat.basalt, [3.01, .16, sign * 5.17], [5.44, .32, 8.96], .078)
      for (const row of [0, 1, 2]) {
        const lane = sign * (2.18 + 2.97 * row)
        box(ramp, mat.gunmetal, [3.37, .52, lane], [4.33, .4, 2.74], .079)
        louvers(ramp, mat, [3.36, .72, lane], 3.94, 2.16, 9)
        box(ramp, mat.orange, [.8, .41, lane], [.47, .18, 2.58], .032)
      }
      const wedge = [[-27 + edge, 1.06], [-18, 1.06], [-18, 9.2], [-21, 8.5], [-27 + edge, 5.67]]
      const face = group(cowl, [-17, 8.16, 0], [0, 0, Math.atan2(2.26, 11 - edge)])
      put(face, polygon(wedge.map(([along, offset]) => [(along + 17) / Math.cos(face.rotation.z), offset * sign]), .32, 'xz', .065), mat.steel, [0, .16, 0])
      box(face, mat.orange, [-2.19, .38, sign * 4.9], [1.46, .12, 6.98], .04)
    }
    const vane = part(wing, 1, `fin.${flag}`, 'Outboard cooling vane', mat.anodized, [0, 0, 0], [3, 0, 0, 5 * side])
    const lines = [[-28 + edge, 7.38, 8.26], [-17, 11.34, 12.4], [-6, 13.3, 14.18], [0, 12.15, 13.5]]
    put(vane, loft(lines.map(([along, near, far]) => [along, -2.17, 2.17, side > 0 ? near : -far, side > 0 ? far : -near, .18])), mat.anodized, [0, 0, 0])
    for (const [index, high] of [[0, 1.26], [1, -.96]]) {
      put(vane, loft(lines.map(([along, , offset]) => [along, high, high + .26, side > 0 ? offset : -offset - .12, side > 0 ? offset + .12 : -offset, .02])), index ? mat.orange : mat.cyan)
    }
    const panels = [[-28 + edge, 8.26], [-17, 12.4], [-6, 14.18], [0, 13.5]]
    for (const [serial, [start, low]] of panels.slice(0, -1).entries()) {
      const [stop, high] = panels[serial + 1]
      const span = Math.hypot(stop - start, high - low)
      const track = group(vane, [(start + stop) / 2, .16, side * (high + low) / 2], [0, -side * Math.atan2(high - low, stop - start), 0])
      const counts = [13, 19, 9][serial]
      repeat(track, block(.184, 1.27, .07, .017), mat.void, seq(counts).map(index => [[(index - (counts - 1) / 2) * (span - 1.39) / counts, 0, side * .035]]))
      for (const sign of sides) box(track, mat.titanium, [sign * (span / 2 - .47), 0, side * .043], [.46, 1.57, .086], .018)
    }
  }
  const skeg = part(root, 1, 'skeg', 'Ventral sensor skeg', mat.gunmetal, [0, -5.6, 0], [1, 0, -21, 0])
  put(skeg, polygon([[19, 0], [43, 0], [37, -5.2], [33.4, -5.2], [29, -8.4], [25, -8.4], [24, -4.4]], 3.4, 'xy', .26), mat.gunmetal)
  for (const side of sides) {
    box(skeg, mat.titanium, [30, -1.63, side * 1.82], [12.4, 2.5, .24], .05)
    box(skeg, mat.orange, [27.24, -6.84, side * 1.76], [3.4, 1.1, .12], .025)
  }
}
export function skeleton(ctx) {
  frame(ctx)
  banks(ctx)
  forks(ctx)
  shoulders(ctx)
  spineTrench(ctx)
  rangingBoom(ctx)
}
