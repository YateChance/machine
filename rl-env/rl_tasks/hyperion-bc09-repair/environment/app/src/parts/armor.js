import { block, box, cyl, disc, fasteners, group, loft, polygon, put, repeat, sections, seq, sides } from '../geometry.js'
import { chineRise, sideId, stations } from './structure.js'

const quadrant = (side, up) => `${sideId(side)}${up > 0 ? 'D' : 'V'}`
const mirror = (outline, sign) => outline.map(([along, offset]) => [along, offset * sign])

function inset(parent, mat, border, center, finish) {
  const [along, across] = center
  const pad = group(parent, [along, 0, across])
  put(pad, polygon(border, .048, 'xz', .011), mat.basalt, [0, .024, 0])
  put(pad, polygon(border.map(([length, width]) => [length * .959, width * .913]), .086, 'xz', .019), finish, [0, .091, 0])
}

function pointDefense(ctx, carrier, key, position, side) {
  const { mat, part, mount, actuators } = ctx
  const base = part(carrier, 9, `pd.${key}.bearing`, 'Point defense slewing pedestal', mat.graphite, position, [1, 0, 2.6, 0])
  cyl(base, mat.graphite, [0, .14, 0], 1.62, .28, 'y', 0, 40)
  cyl(base, mat.steel, [0, .35, 0], 1.29, .14, 'y', 0, 40)
  fasteners(base, mat.titanium, [0, .335, 0], 1.45, .11, 12)
  const swivel = mount(carrier, position, [1, 0, 2.6, 0], [2, 0, 1.48, 0])
  const race = part(swivel, 9, `pd.${key}.yoke`, 'Tracking fork and azimuth motor', mat.gunmetal)
  cyl(race, mat.gunmetal, [0, .57, 0], 1.22, .3, 'y', 0, 40)
  for (const sign of sides) {
    put(race, polygon([[-.87, .72], [.71, .72], [.74, 1.79], [.27, 2.07], [-.45, 2.07], [-.88, 1.53]], .32, 'xy', .05), mat.armor, [0, 0, sign * .89])
    cyl(race, mat.basalt, [0, 1.58, sign * 1.12], .43, .14, 'z')
    cyl(race, mat.orange, [0, 1.58, sign * 1.23], .28, .08, 'z')
  }
  const axis = mount(swivel, [0, 1.58, 0], [3, 0, 1.8, 0])
  const head = part(axis, 9, `pd.${key}.elevation`, 'Twin laser trunnion', mat.steel)
  cyl(head, mat.steel, [0, 0, 0], .36, 1.46, 'z')
  box(head, mat.slate, [.01, .06, 0], [1.42, .95, 1.21], .2)
  box(head, mat.basalt, [.42, .565, 0], [.46, .06, 1.08], .012)
  for (const sign of sides) {
    const laser = part(axis, 9, `pd.${key}.emitter.${sideId(sign)}`, 'Collimated laser emitter', mat.steel,
      [-.7, .06, sign * .34], [4, -1.44, 0, 0])
    cyl(laser, mat.graphite, [-.42, 0, 0], .265, .84, 'x')
    cyl(laser, mat.titanium, [-1.87, 0, 0], .152, 2.06, 'x', 0, 24)
    cyl(laser, mat.ceramic, [-2.67, 0, 0], .195, .46, 'x', .152, 24)
    cyl(laser, mat.cyan, [-2.925, 0, 0], .109, .05, 'x')
  }
  actuators.push(kin => {
    swivel.rotation.y = side * .59 + kin.yaw * .16
    axis.rotation.z = -.16 - kin.pitch * .4
  })
}

function deckPlates(ctx, side, up) {
  const { root, mat, mount, part } = ctx
  const flag = quadrant(side, up), sign = up * side
  for (const [index, [start, width]] of stations.slice(0, -1).entries()) {
    if (up > 0 && index === 5) continue
    const [end, exit] = stations[index + 1]
    const left = start + .24, right = end - .24
    const base = (up > 0 ? 5.2 : 5.6) + chineRise(index, up) + .536
    const thin = up > 0 && index < 3 || up < 0 && index > 0 && index < 4
    const gauge = thin ? .206 : index === 6 ? .77 : .63
    const low = index === 4 && up > 0 ? 7.02 : [1, 2, 6].includes(index) ? 6.36 : 5.86
    const high = Math.min(width, exit) - .07
    const support = mount(root, [0, up * base, 0], [0, 0, up * (39 + (index % 3) * 2.1), 0])
    if (up < 0) support.rotation.x = Math.PI
    const color = index === 2 || index === 5 ? mat.slate : mat.armor
    const panel = part(support, 8, `armor.${flag}.${index}`, 'Faceted longitudinal deck shield', color)
    const outline = [[left, low + 1.46], [left + 1.53, low], [right - .96, low], [right, low + .89],
      [right, high - 1.42], [right - 1.42, high], [left + 2.7, high], [left, high - 2.22]]
    put(panel, polygon(mirror(outline, sign), gauge, 'xz', Math.min(.16, gauge * .32)), color, [0, gauge / 2, 0])
    if ([1, 3, 6].includes(index)) {
      const hatch = group(panel, [left + 4.57, gauge, (low + 2.18) * sign])
      inset(hatch, mat, [[-2.12, -.83], [1.57, -.83], [2.12, -.28], [2.12, .83], [-1.58, .83], [-2.12, .29]], [0, 0], mat.slate)
      repeat(hatch, disc(.094, .039, 0, 6, .006), mat.basalt, sides.map(direction => [[direction * 1.66, .1535, 0]]))
    }
    if ([1, 4, 6].includes(index)) {
      const offset = index === 4 ? left + 3.3 : right - 4.2
      const stripe = [[offset, low + .21], [offset + 1.32, low + .21], [offset + 2.12, high - .25], [offset + .8, high - .25]]
      put(panel, polygon(mirror(stripe, sign), .024, 'xz', .005), mat.orange, [0, gauge + .012, 0])
      put(panel, polygon(mirror(stripe.map(([along, across]) => [offset + (along - offset) * .18 - .51 + (across - low) * .09, across]), sign), .024, 'xz', .005), mat.orange, [0, gauge + .012, 0])
    }
    if (up === 1 && (index === 0 || index === 3)) pointDefense(ctx, support, `${flag}.${index}`, [index ? 2.65 : -55.84, gauge, sign * (index ? 10.43 : 9.35)], side)
  }
}

function flanks(ctx, side, up) {
  const { root, mat, part } = ctx
  for (const index of [0, 1, 2, 3, 4]) {
    if (up < 0 && side > 0 && index < 3) continue
    const [start, width] = stations[index], [end, exit] = stations[index + 1]
    const flag = quadrant(side, up), sign = side * up, color = index === 3 ? mat.slate : mat.armor
    const item = part(root, 8, `armor.return.${flag}.${index}`, 'Compound rake belt armor', color, [0, 0, 0], [0, 0, 0, (28 + 2 * index) * side])
    if (up < 0) item.rotation.x = Math.PI
    const inner = index === 3 && side > 0 ? 15.65 : Math.max(width, exit) + .22, ext = [3.4, 4.38, 3.25, 2.71, 3.35][index]
    const top = (up < 0 ? 5.6 : 5.2) + chineRise(index, up) + .81
    const level = up > 0 ? 4.4 : 4.8
    const ring = (along, depth, rise, floor) => {
      const far = inner + depth, high = top - rise, cut = Math.min(depth * .72, (high - floor) * .5)
      return [along, mirror([[floor + .32, inner], [high - .16, inner], [high, inner + .16], [high, far - cut],
        [high - cut, far], [floor + .19, far], [floor, far - .19], [floor, inner + .32]], sign)]
    }
    const forward = start + 2.22, aft = end - 2.08
    put(item, sections([ring(start + .26, 1.23, .89, 3.21), ring(forward, ext * .83, .11, 2.87),
      ring(aft, ext, 0, 2.21), ring(end - .26, ext * .72, .57, 2.36)]), color)
    const angle = Math.atan2(ext * .17, aft - forward)
    const skin = group(item, [forward, 0, sign * (inner + ext * .83)], [0, -sign * angle, 0])
    const span = (aft - forward) / Math.cos(angle)
    if (index === 1 || index === 4) {
      const stripe = [[span - 4.66, 2.66], [span - 2.56, 2.55], [span - 1.55, 4.49], [span - 3.67, 4.52]]
      put(skin, polygon(stripe, .036, 'xy', .008), mat.orange, [0, 0, sign * .018])
      put(skin, polygon([[span - 5.49, 2.72], [span - 5.05, 2.69], [span - 4.06, 4.53], [span - 4.5, 4.53]], .036, 'xy', .008), mat.orange, [0, 0, sign * .018])
    }
    const slot = group(skin, [span * .23, 3.72, sign * .031])
    box(slot, mat.basalt, [0, 0, 0], [span * .32, .36, .062], .014)
    repeat(slot, block(span * .052, .111, .036, .008), mat.titanium, seq(4).map(serial => [[(serial - 1.5) * span * .071, 0, sign * .049]]))
    const port = start + .285 + (end - start - .57) / 2
    const depth = inner - (width + exit) / 2
    const rate = (exit - width) / (end - start - (index ? .57 : .505))
    const center = index ? port : port - .0325
    const lug = [[center - .81, inner - depth - rate * .81], [center + .81, inner - depth + rate * .81], [center + .81, inner], [center - .81, inner]]
    put(item, polygon(mirror(lug, sign), .69, 'xz'), mat.graphite, [0, level, 0])
  }
}

function bow(ctx, side, up) {
  const { root, mat, part } = ctx
  const length = side > 0 ? 26 : 28.06, flag = quadrant(side, up)
  const plate = part(root, 8, `armor.fork.${flag}`, 'Tapered bow sabaton', mat.armor, [-61.86, 0, side * 6.3], [0, 0, up * 23, 0])
  if (up < 0) plate.rotation.x = Math.PI
  const land = up > 0 ? 4.9 : 5.34
  const stations = [[-length + .19, 2.31, 2.63, 1.64, .095], [-length + 5, 4.41, 4.99, 3.22, .25],
    [-9, land + .55, land + 2.08, 5.17, .68], [-3.2, land + .32, land + 2.23, 5.71, .83], [-.51, land, land + 1.28, 5.56, .47]]
  put(plate, loft(stations.map(([along, low, high, width, cut]) => [along, low, high, -width, width, cut])), mat.armor)
  box(plate, mat.slate, [-1.34, land + .096, 0], [1.14, .192, 5.74], .037)
  const band = group(plate, [-6.42, land + 2.08 + .15 * 2.58 / 5.8, 0], [0, 0, Math.atan2(.15, 5.8)])
  box(band, mat.orange, [0, .024, 0], [1.38, .048, 8.79], .011)
  box(band, mat.orange, [1.12, .024, 0], [.27, .048, 8.86], .011)
  const rake = Math.atan2(land + 2.08 - 4.99, length - 14)
  const face = group(plate, [-9, land + 2.08, 0], [0, 0, rake])
  const span = (length - 14) / Math.cos(rake)
  const cap = [[-span * .45, -.87], [span * .31, -1.61], [span * .45, -.8], [span * .45, 1.58], [-span * .31, 1.08], [-span * .45, .45]]
  inset(face, mat, mirror(cap, up * side), [-span / 2, up * side * .41], mat.slate)
  const rail = group(face, [-span * .48, .134, up * side * .45])
  box(rail, mat.basalt, [0, .034, 0], [span * .68, .068, .46], .015)
  box(rail, mat.cyan, [-.53, .081, 0], [span * .47, .026, .117], .005)
  repeat(rail, block(.18, .058, .37, .011), mat.steel, seq(3).map(index => [[span * .204 + index * .49, .097, 0]]))
  const outer = side * up
  const cheek = part(root, 8, `armor.forkEdge.${flag}`, 'Fork chine deflector', mat.slate, [-61.86, 0, side * 6.3], [0, 0, 0, side * 13], [1, 0, up * 4, 0])
  if (up < 0) cheek.rotation.x = Math.PI
  const datum = up > 0 ? .9 : .74
  put(cheek, loft([[-length + 5, datum, datum + .56, 2.75, 3.98], [-9, datum, datum + 1.57, 4.18, 6.54],
    [-1.67, datum, datum + 1.94, 5.02, 7.87], [-.39, datum, datum + 1.16, 5.07, 7.34]].map(([along, low, high, inner, far]) =>
    [along, low, high, outer > 0 ? inner : -far, outer > 0 ? far : -inner, .35])), mat.slate)
}

function shoulders(ctx, side, up) {
  const { root, mat, mount, part } = ctx
  const flag = quadrant(side, up), sign = side * up
  const rack = mount(root, [0, 0, 0], [0, 0, up * 36, 0])
  if (up < 0) rack.rotation.x = Math.PI
  const shield = part(rack, 8, `armor.nacelle.${flag}`, 'Swept engine shoulder carapace', mat.armor)
  const station = (along, low, high, inside, outer, bevel) => [along, low, high, sign > 0 ? inside : -outer, sign > 0 ? outer : -inside, bevel]
  put(shield, loft([station(37, 5.26, 5.77, 15.25, 17.26, .2), station(44, 7.71, 9.16, 14.92, 23.94, .65),
    station(51.35, 9.12, 11.95, 14.78, 27.87, 1.28), station(61.72, 9.12, 12.61, 14.78, 30.46, 1.59),
    station(66.8, 9.14, 11.42, 16.04, 30.08, .88)]), mat.armor)
  box(shield, mat.graphite, [52.54, 9.05, 20.62 * sign], [1.82, .14, 4.04], .027)
  const band = group(shield, [55.8, 11.95 + (55.8 - 51.35) * .66 / 10.37, 21.5 * sign], [0, 0, Math.atan2(.66, 10.37)])
  box(band, mat.orange, [0, .025, 0], [2.43, .05, 10.54], .011)
  box(band, mat.orange, [1.92, .025, 0], [.57, .05, 10.78], .011)
  const ramp = group(shield, [51.35, 11.95, 0], [0, 0, Math.atan2(2.79, 7.35)])
  inset(ramp, mat, mirror([[-2.88, -2.57], [2.07, -2.57], [2.88, -1.76], [2.88, 3.01], [-2.88, 1.56]], sign), [-3.95, 20.65 * sign], mat.slate)
  box(ramp, mat.basalt, [-3.75, .166, sign * 20.45], [4.13, .064, 2.3], .015)
  repeat(ramp, block(.24, .105, 2.06, .022), mat.gunmetal, seq(9).map(index => [[-3.75 + (index - 4) * .441, .2505, sign * 20.45]]))
  const tail = part(rack, 8, `armor.after.${flag}`, 'Trailing thermal apron', mat.slate, [0, 0, 0], [1, 0, 3.4, 0])
  put(tail, loft([station(67.31, 9.18, 11.24, 14.91, 30.02, .84), station(68.11, 8.14, 11.17, 15.05, 29.98, 1.06), station(69.43, 8.14, 10.87, 15.54, 29.81, 1.15),
    station(74.67, 7.62, 9.47, 17.81, 28.94, .79), station(79.21, 7.41, 7.82, 23.29, 27.41, .19)]), mat.slate)
  const chine = part(root, 8, `armor.pauldron.${flag}`, 'Outboard vector fairing', mat.armor, [0, 0, 0], [0, 0, up * 8.6, side * 26])
  if (up < 0) chine.rotation.x = Math.PI
  const edge = (along, inner, outer, top, bottom) => [along, mirror([[bottom + .32, inner], [top - .3, inner], [top, inner + .3],
    [top, inner + .68], [top - (outer - inner - .68), outer], [bottom + .32, outer], [bottom, outer - .32], [bottom, inner + .32]], sign)]
  put(chine, sections([edge(45.17, 25.96, 27.42, 4.16, 2.51), edge(53.16, 28.07, 31.86, 8.31, 2.07),
    edge(62, 29.24, 33.68, 8.77, 1.61), edge(68.35, 29.24, 33.76, 8.13, 1.04), edge(75.92, 29.24, 30.27, 4.46, 2.13)]), mat.armor)
  box(chine, mat.graphite, [68.78, 3.76, 28.72 * sign], [.78, 3.27, 1.04], .16)
  const lateral = group(chine, [53.16, 0, 31.86 * sign], [0, -sign * Math.atan2(1.82, 8.84), 0])
  put(lateral, polygon([[.91, 2.37], [2.48, 2.29], [4.03, 4.87], [2.46, 4.92]], .046, 'xy', .01), mat.orange, [0, 0, sign * .023])
  put(lateral, polygon([[2.89, 2.28], [3.28, 2.25], [4.83, 4.83], [4.44, 4.85]], .046, 'xy', .01), mat.orange, [0, 0, sign * .023])
  box(lateral, mat.graphite, [6.92, 3.36, .068 * sign], [3.56, 1.31, .136], .031)
  repeat(lateral, block(.17, 1.08, .132, .025), mat.steel, seq(8).map(index => [[6.92 + (index - 3.5) * .402, 3.36, .202 * sign]]))
  if (up > 0) {
    const lamp = part(root, 9, `nav.${flag}`, 'Recessed navigation lantern', mat.graphite, [0, 0, 0], [0, 0, up * 8.6, side * 26], [1, 0, 0, side * 3])
    const facing = group(lamp, [65.175, 3.14, side * 33.72], [0, -side * Math.atan2(.08, 6.35), 0])
    box(facing, mat.basalt, [0, 0, side * .094], [3.3, .91, .188], .044)
    box(facing, side < 0 ? mat.port : mat.starboard, [0, 0, side * .294], [2.74, .45, .212], .091)
    for (const end of sides) box(facing, mat.slate, [end * 1.49, 0, side * .38], [.24, .78, .384], .06)
    box(facing, mat.beacon, [1.682, 0, side * .087], [.064, .58, .109], .014)
  }
}

export function armor(ctx) {
  for (const side of sides) for (const up of sides) {
    deckPlates(ctx, side, up)
    flanks(ctx, side, up)
    bow(ctx, side, up)
    shoulders(ctx, side, up)
  }
}
