import { block, box, canopy, cyl, fasteners, group, lathe, loft, orient, polygon, put, repeat, sections, seq, sides, torus } from '../geometry.js'
import { louvers, sideId } from './structure.js'

function shipyard(ctx, prefix, position) {
  const frame = ctx.mount(ctx.root, position, [0, 0, 0, Math.sign(position[2]) * 16])
  return (key, name, material, offset, ...path) => {
    const object = ctx.part(frame, 10, `${prefix}.${key}`, name, material, offset, ...path)
    if (key === 'keel') {
      object.userData.supportRoot = true
      ctx.registry.get(object.name).tags.push('keel')
    }
    return object
  }
}

function frigate(ctx) {
  const { mat } = ctx
  const make = shipyard(ctx, 'FF04', [-17, 16, -64])
  const keel = make('keel', 'Vanguard armored pressure hull', mat.graphite, [0, 0, 0])
  put(keel, loft([[-37.8, -.65, .32, -.85, .85, .27], [-30.2, -1.35, 1.52, -2.27, 2.27, .61],
    [-22, -2.1, 2.1, -3.5, 3.5, .56], [22, -2.1, 2.1, -3.5, 3.5, .56], [28.2, -2.1, 2.1, -3.5, 3.5, .61]]), mat.graphite)
  box(keel, mat.cyan, [-37.82, -.17, 0], [.04, .26, 1.12], .009)
  for (const up of sides) {
    const face = up > 0 ? 'D' : 'V'
    const bow = make(`bow.${face}`, 'Raked prow shield', mat.armor, [0, 0, 0], [0, 0, 6 * up, 0])
    if (up < 0) bow.rotation.x = Math.PI
    put(bow, loft([[-37.42, .79, 1.12, -.96, .96, .12], [-30.2, 1.61, 2.27, -2.87, 2.87, .3],
      [-22, 2.1, 3.31, -4.2, 4.2, .54], [-19.56, 2.1, 3.16, -4.41, 4.41, .43]]), mat.armor)
    const hull = make(`spine.${face}`, 'Armored primary service duct', mat.slate, [0, up * 2.1, 0], [1, 0, up * 3.5, 0])
    if (up < 0) hull.rotation.x = Math.PI
    put(hull, polygon([[-19.33, -3.02], [24.27, -3.02], [27.67, -1.88], [27.67, 1.88], [24.27, 3.02], [-19.33, 3.02]], .95, 'xz', .21), mat.slate, [0, .475, 0])
    for (const [index, [start, length]] of [[-18.93, 4.13], [-6.66, 9.7], [14.62, 10.34]].entries()) {
      const cover = make(`hatch.${face}.${index}`, 'Recessed systems hatch', mat.armor, [start + length / 2, up * 3.05, 0], [0, 0, up * (6 + index), 0])
      if (up < 0) cover.rotation.x = Math.PI
      box(cover, mat.armor, [0, .27, 0], [length, .54, 5.31], .13)
      if (index !== 1) louvers(cover, mat, [0, .54, 0], length - 1.33, 3.58, index ? 13 : 5)
      else box(cover, mat.orange, [-2.7, .566, 0], [1.64, .052, 4.89], .012)
    }
  }
  for (const side of sides) {
    const flag = sideId(side)
    for (const [index, along] of [-10.67, 8.91].entries()) {
      const radiator = make(`ventral.${flag}.${index}`, 'Ventral transformer cooling bank', mat.basalt, [along, -3.05, 1.39 * side], [0, 0, -8.5, 0], [1, 0, 0, side * .6])
      radiator.rotation.x = Math.PI
      box(radiator, mat.graphite, [0, .24, 0], [6.96, .48, 2.51], .11)
      louvers(radiator, mat, [0, .48, 0], 6.62, 1.89, 12)
    }
    const outer = (along, low, high, inside, outside, bevel) => [along, low, high, side < 0 ? -outside : inside, side < 0 ? -inside : outside, bevel]
    const spar = make(`spar.${flag}`, 'Separated nacelle carrier', mat.gunmetal, [0, 0, 0], [2, 0, 0, side * 5])
    put(spar, loft([outer(-18.95, -.62, .62, 3.5, 4.27, .24), outer(-10, -1.6, 1.6, 3.5, 6.04, .35),
      outer(9, -1.6, 1.6, 3.5, 6.04, .35), outer(17, -2.59, 2.59, 3.5, 9.44, .62), outer(28.2, -2.59, 2.59, 3.5, 9.44, .62)]), mat.gunmetal)
    for (const up of sides) {
      const face = `${flag}${up > 0 ? 'D' : 'V'}`
      const shield = make(`belt.${face}`, 'Vanguard shoulder tile', mat.armor, [0, 0, 0], [0, 0, up * 7, 0], [2, 0, 0, side * 5])
      put(shield, loft([[-18.47, .99, 1.38, 4.62], [-10, 1.6, 2.87, 7.31], [4.62, 1.6, 3.17, 7.05], [8.64, 1.6, 2.71, 6.25]]
        .map(([along, bottom, top, width]) => outer(along, up > 0 ? bottom : -top, up > 0 ? top : -bottom, 3.72, width, .49))), mat.armor)
      const fairing = make(`fairing.${face}`, 'Delta nacelle armor', mat.armor, [0, 0, 0], [0, 0, up * 9, 0], [2, 0, 0, side * 5])
      put(fairing, loft([[9.12, 1.82, 2.77, 6.35], [17, 2.59, 4.31, 10.58], [24.74, 2.59, 4.31, 11.7], [27.86, 2.59, 3.32, 10.17]]
        .map(([along, bottom, top, width]) => outer(along, up > 0 ? bottom : -top, up > 0 ? top : -bottom, 3.68, width, .71))), mat.armor)
      box(fairing, mat.orange, [20.88, up * 4.34, side * 7.29], [2.15, .06, 5.54], .013)
      box(fairing, mat.orange, [22.62, up * 4.34, side * 7.29], [.38, .06, 5.54], .013)
    }
    for (const index of seq(3)) {
      const cooler = make(`cooler.${flag}.${index}`, 'Exposed helium cooler', mat.basalt, [-6.5 + 6 * index, 0, 6.04 * side], [1, 0, 0, side * (8 + index)])
      box(cooler, mat.basalt, [0, 0, .2 * side], [5.66, 2.17, .4], .079)
      repeat(cooler, block(.19, 1.6, .48), mat.steel, seq(13).map(serial => [[(serial - 6) * .392, 0, side * .64]]))
      for (const up of sides) cyl(cooler, up > 0 ? mat.copper : mat.blue, [0, up * .88, side * .55], .15, 5.39, 'x', 0, 16)
    }
    const axis = side * 6.34
    const pump = make(`pump.${flag}`, 'Vanguard plasma pump', mat.steel, [28.2, 0, axis], [1, 5, 0, 0], [2, 0, 0, side * 5])
    cyl(pump, mat.steel, [.42, 0, 0], 2.78, .84, 'x', 0, 48)
    fasteners(pump, mat.graphite, [.94, 0, 0], 2.51, .2, 16, 'x')
    cyl(pump, mat.graphite, [1.98, 0, 0], 2.14, 2.28, 'x', 0, 48)
    for (const along of [1.21, 1.77, 2.33]) put(pump, torus(2.27, .13, 40), mat.copper, [along, 0, 0], orient.x)
    cyl(pump, mat.cyan, [3.19, 0, 0], 1.24, .14, 'x')
    const bell = make(`bell.${flag}`, 'Vanguard expansion nozzle', mat.ceramic, [31.32, 0, axis], [1, 5, 0, 0], [2, 0, 0, side * 5], [3, 3, 0, 0])
    put(bell, lathe([[0, 1.47], [0, 2.34], [.48, 2.34], [1.35, 1.96], [3.45, 2.71], [6.48, 3.19], [6.48, 2.81], [3.45, 2.32], [1.35, 1.47]], 48), mat.ceramic, [0, 0, 0], orient.x)
    cyl(bell, mat.steel, [6.13, 0, 0], 3.34, .64, 'x', 3.18, 48)
    put(bell, torus(1.42, .06, 48), mat.blue, [1, 0, 0], orient.x)
    const fin = make(`radiator.${flag}`, 'Side thrust radiator', mat.slate, [0, 0, 0], [1, 0, 0, side * 11])
    put(fin, loft([outer(17.24, -.6, .6, 9.44, 10.4, .27), outer(24.7, -1.24, 1.24, 9.44, 12.81, .43), outer(28.14, -.87, .87, 9.44, 12.24, .32)]), mat.slate)
    box(fin, side < 0 ? mat.port : mat.starboard, [25, 0, side * 12.79], [.84, .34, .12], .024)
  }
  const bridge = make('bridge', 'Vanguard command citadel', mat.armor, [8.75, 3.05, 0], [0, 0, 7.6, 0])
  put(bridge, polygon([[-5.24, 0], [5.23, 0], [3.34, 2.86], [-2.73, 2.86]], 5.23, 'xy', .29), mat.slate)
  const gallery = make('gallery', 'Vanguard optical gallery', mat.glass, [8.75, 5.91, 0], [0, 0, 7.6, 0], [1, 0, 2, 0])
  box(gallery, mat.glass, [0, .56, 0], [7.64, 1.12, 6.08], .24)
  box(gallery, mat.armor, [0, 1.44, 0], [8.43, .64, 6.71], .14)
  for (const side of sides) repeat(gallery, block(.55, .24, .05), mat.cyan, seq(8).map(index => [[(index - 3.5) * .86, .57, 3.065 * side]]))
  const antenna = make('array', 'Vanguard surface acquisition array', mat.steel, [9.95, 7.67, 0], [0, 0, 7.6, 0], [1, 0, 4, 0])
  cyl(antenna, mat.graphite, [0, .18, 0], 1.12, .36)
  cyl(antenna, mat.titanium, [0, .94, 0], .21, 1.16)
  box(antenna, mat.basalt, [0, 2.08, 0], [.43, 1.12, 4.38], .1)
  const bearing = make('turret', 'Vanguard dorsal gun mount', mat.graphite, [-10.61, 3.05, 0], [0, 0, 8, 0])
  cyl(bearing, mat.graphite, [0, .39, 0], 2.85, .78, 'y', 0, 48)
  fasteners(bearing, mat.steel, [0, .855, 0], 2.6, .15, 18)
  const gear = make('race', 'Dorsal azimuth bearing', mat.steel, [-10.61, 3.83, 0], [0, 0, 8, 0], [1, 0, 1, 0])
  cyl(gear, mat.steel, [0, .18, 0], 2.22, .36, 'y', 1.5, 48)
  const hood = make('mantlet', 'Vanguard faceted mantlet', mat.armor, [-10.61, 4.19, 0], [0, 0, 8, 0], [1, 0, 2, 0])
  put(hood, loft([[-2.28, .27, 1.92, -1.79, 1.79, .42], [-1.22, 0, 2.63, -2.28, 2.28, .61], [2.33, 0, 2.16, -2.31, 2.31, .51]]), mat.armor)
  for (const side of sides) {
    cyl(hood, mat.graphite, [0, 1.21, side * 2.41], .76, .27, 'z')
    const barrel = make(`barrel.${sideId(side)}`, 'Escort acceleration tube', mat.steel, [-12.89, 5.36, side * .82], [0, 0, 8, 0], [1, 0, 2, 0], [2, -3, 0, 0])
    cyl(barrel, mat.steel, [-3.68, 0, 0], .31, 7.36, 'x')
    cyl(barrel, mat.gunmetal, [-1.2, 0, 0], .48, 2.4, 'x', .31)
    cyl(barrel, mat.orange, [-2.62, 0, 0], .42, .44, 'x', .31)
    box(barrel, mat.cyan, [-5.13, .32, 0], [4.38, .047, .17], .01)
  }
}

function dart(ctx, prefix, position) {
  const { mat } = ctx, make = shipyard(ctx, prefix, position)
  const keel = make('keel', 'Dart monocoque keel', mat.slate, [0, 0, 0])
  put(keel, loft([[-9.9, -.24, .12, -.18, .18, .09], [-6.7, -.54, .48, -.88, .88, .21], [-3.8, -.85, 1.05, -1.61, 1.61, .37],
    [5.9, -.85, 1.05, -1.61, 1.61, .37], [7.2, -.84, .77, -1.61, 1.61, .34]]), mat.slate)
  const nose = make('radome', 'Dart conformal radome', mat.armor, [0, 0, 0], [0, 0, 2.7, 0])
  put(nose, loft([[-9.63, .19, .3, -.26, .26, .04], [-6.7, .49, .94, -.96, .96, .19], [-3.8, 1.05, 1.49, -1.26, 1.26, .18], [-3.31, 1.05, 1.52, -1.28, 1.28, .21]]), mat.armor)
  const pod = make('hatch', 'Cockpit coaming', mat.graphite, [-.74, 1.05, 0], [0, 0, 2, 0])
  box(pod, mat.graphite, [0, .125, 0], [4.91, .25, 2.44], .059)
  const bubble = make('canopy', 'Optical bubble canopy', mat.glass, [-.74, 1.3, 0], [0, 0, 2, 0], [1, 0, 1.1, 0])
  put(bubble, canopy(4.74, 1.1, 2.28), mat.glass)
  const bay = make('spine', 'Dart avionics spine', mat.armor, [3.89, 1.05, 0], [0, 0, 3, 0])
  box(bay, mat.armor, [0, .32, 0], [4.11, .64, 2.51], .15)
  louvers(bay, mat, [0, .64, 0], 3.2, 1.73, 8)
  const tray = make('belly', 'Ventral access pan', mat.graphite, [1, -.85, 0], [0, 0, -2, 0])
  box(tray, mat.graphite, [0, -.17, 0], [8.97, .34, 2.13], .078)
  for (const side of sides) {
    const flag = sideId(side)
    const wing = make(`wing.${flag}`, 'Swept delta lifting surface', mat.armor, [0, 0, 1.61 * side], [1, 0, 0, 2.8 * side])
    const mounted = group(wing, [0, 0, 0], [0, -side * Math.PI / 2, 0])
    const airfoil = (span, leading, trailing, thick) => {
      const skin = seq(25).map(index => {
        const ratio = (1 - Math.cos(Math.PI * index / 24)) / 2
        return [thick * (.08 + .92 * Math.sqrt(ratio) * (1 - ratio) * 2.59), -side * (leading + ratio * (trailing - leading))]
      })
      return [span, [...skin, ...skin.toReversed().map(([rise, along]) => [-rise, along])]]
    }
    const ribs = [[0, -3.59, 6.68, .43], [4.6, 1.54, 6.94, .28], [7.2, 4.69, 6.31, .16]]
    put(mounted, sections(ribs.map(rib => airfoil(...rib))), mat.armor)
    for (const [index, rib] of ribs.slice(0, 2).entries()) {
      const next = ribs[index + 1]
      const edge = (station, leading) => {
        const [span, front, aft, radius] = station
        const chord = leading ? front : aft
        const thickness = radius * .08
        const outer = chord + (leading ? -1 : 1) * (7.5 - span) * (leading ? .09 : .168)
        return [span, [[-thickness, -side * chord], [thickness, -side * chord], [thickness * .48, -side * outer], [-thickness * .48, -side * outer]]]
      }
      const start = index ? rib : rib.map((value, channel) => value + (next[channel] - value) * .028)
      for (const leading of [true, false]) put(mounted, sections([edge(start, leading), edge(next, leading)]), leading ? mat.orange : mat.graphite)
    }
    const tip = make(`tip.${flag}`, 'Wingtip launch rack', mat.graphite, [5.46, 0, 8.81 * side], [1, 0, 0, 2.8 * side], [2, 0, 0, side * 1.4])
    box(tip, mat.graphite, [0, 0, .17 * side], [4.68, .43, .34], .082)
    box(tip, mat.orange, [-1.19, .243, .17 * side], [1.31, .056, .27], .012)
    cyl(tip, side < 0 ? mat.port : mat.starboard, [-2.39, 0, .17 * side], .117, .1, 'x')
    const pylon = make(`pylon.${flag}`, 'Wingtip hardpoint', mat.slate, [5.46, -.215, 8.98 * side], [0, 0, -1.38, 0], [1, 0, 0, 2.8 * side], [2, 0, 0, side * 1.4])
    put(pylon, polygon([[-1.89, 0], [1.21, 0], [.81, -.76], [-.91, -.76]], .29, 'xy', .06), mat.slate)
    const boom = make(`store.${flag}`, 'Underwing sensor pod', mat.graphite, [5.46, -.975, 8.98 * side], [0, 0, -1.92, 0], [1, 0, 0, 2.8 * side], [2, 0, 0, side * 1.4])
    cyl(boom, mat.graphite, [-.75, -.23, 0], .23, 5.67, 'x', 0, 24)
    cyl(boom, mat.blue, [-3.63, -.23, 0], .17, .09, 'x')
    const fin = make(`fin.${flag}`, 'Canted vertical stabilizer', mat.slate, [0, 1.69, side * .98], [0, 0, 3, 0], [1, 0, 1, side])
    const cant = group(fin, [0, 0, 0], [side * .38, 0, 0])
    put(cant, polygon([[2.31, .024], [5.81, .024], [6.62, 2.17], [5.07, 2.17]], .18, 'xy', .03), mat.slate)
    put(cant, polygon([[4.63, 1.71], [6.37, 1.71], [6.48, 2.02], [5.03, 2.02]], .032, 'xy'), mat.orange, [0, 0, side * .106])
    const pump = make(`pump.${flag}`, 'Dart microdrive', mat.steel, [7.2, 0, side * .81], [1, 2, 0, 0])
    cyl(pump, mat.graphite, [.47, 0, 0], .76, .94, 'x')
    cyl(pump, mat.orange, [.57, 0, 0], .8, .24, 'x', .76)
    const bell = make(`bell.${flag}`, 'Dart vector nozzle', mat.ceramic, [8.14, 0, side * .81], [1, 2, 0, 0], [2, 1, 0, 0])
    put(bell, lathe([[0, .41], [0, .71], [.44, .62], [1.76, .78], [1.76, .64], [.44, .41]], 32), mat.ceramic, [0, 0, 0], orient.x)
    cyl(bell, mat.cyan, [.13, 0, 0], .415, .23, 'x')
  }
}

export function escorts(ctx) {
  frigate(ctx)
  dart(ctx, 'IC02-A', [-24, -9, 60])
  dart(ctx, 'IC02-B', [4, -12, 70])
}
