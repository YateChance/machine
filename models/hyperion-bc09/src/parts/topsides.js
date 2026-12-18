import { block, box, cyl, disc, fasteners, group, loft, polygon, put, repeat, seq, sides } from '../geometry.js'
import { louvers, sideId } from './structure.js'

function hangar(ctx) {
  const { root, part, mat, mount, actuators } = ctx
  const bay = mount(root, [-7, -.2, 8.6], [1, 0, 0, 15])
  for (const side of sides) {
    const flag = sideId(side)
    const lintel = part(bay, 7, `bay.lintel.${flag}`, side < 0 ? 'Landing deck' : 'Overhead door track', mat.graphite,
      [0, side * 3.15, 0], [3, 0, side * 3.4, 0])
    box(lintel, mat.graphite, [0, 0, 3.25], [34, .7, 6.5], .089)
    box(lintel, mat.steel, [0, 0, 6.65], [33.5, .6, .3], .074)
    repeat(lintel, block(.99, .16, .06, .014), mat.cyan, seq(13).map(index => [[(index - 6) * 1.24, 0, 6.83]]))
    for (const sign of sides) {
      if (side < 0) box(lintel, mat.cyan, [sign * 5.18, .377, 2.29], [.21, .054, 3.29], .009)
    }
    const baySide = part(bay, 7, `bay.jamb.${flag}`, 'Door pocket & jamb', mat.steel, [side * 12.55, 0, 0], [2, 0, 0, 7.8])
    box(baySide, mat.gunmetal, [4 * side, 0, 2.5], [.9, 5.6, 5], .1)
    box(baySide, mat.steel, [0, 0, 5.68], [8.9, 5.6, 1.36], .24)
    box(baySide, mat.orange, [-3.73 * side, 0, 6.49], [.72, 5.29, .26], .052)
    louvers(baySide, mat, [0, .47, 6.36], 5.54, 2.31, 11, Math.PI / 2)
    box(baySide, mat.graphite, [0, -1.24, 6.46], [5.54, .41, .2], .04)
    const pivot = group(bay)
    const leaf = part(pivot, 7, `bay.shutter.${flag}`, 'Sliding blast door', mat.gunmetal, [side * 4, 0, 4.43], [2, 0, 0, 4])
    box(leaf, mat.basalt, [0, 0, 0], [7.98, 5.6, .46], .1)
    repeat(leaf, block(.43, 5.37, .24, .05), mat.steel, seq(6).map(index => [[(index - 2.5) * 1.39, 0, .35]]))
    box(leaf, mat.orange, [-3.77 * side, 0, .325], [.2, 5.32, .19], .035)
    actuators.push(kin => { pivot.position.x = side * kin.doorTravel })
  }
  for (const index of seq(3)) {
    const arch = part(bay, 7, `bay.arch.${index}`, 'Internal portal frame', mat.gunmetal, [0, 0, .34 + 1.58 * index], [2, 0, 0, .23 + index])
    const archShape = [[-8.06, -2.8], [-8.06, 2.8], [8.06, 2.8], [8.06, -2.8], [7.59, -2.8], [7.59, 1.19],
      [6.44, 2.25], [-6.44, 2.25], [-7.59, 1.19], [-7.59, -2.8]]
    put(arch, polygon(archShape, .42, 'xy', .068), mat.gunmetal)
    for (const side of sides) box(arch, mat.amber, [side * 7.8, .1, .25], [.18, 1.84, .08], .016)
  }
}
function bridge(ctx) {
  const { root, part, mat, mount, actuators } = ctx
  const deck = mount(root, [18, 5.2, 0], [1, 0, 23, 0])
  const plinth = part(deck, 6, 'command.base', 'Bridge service trunk', mat.graphite)
  put(plinth, loft([[-7.36, 0, .73, -4.52, 4.52, .27], [-5, 0, 2.38, -5.16, 4.82, .66],
    [5.59, 0, 2.38, -5.16, 4.82, .66], [6.75, 0, 1.96, -4.2, 4.28, .44]]), mat.gunmetal)
  const tier = (suffix, level, position, extent, height, paint, drift) => {
    const pod = part(deck, 6, `command.${suffix}`, 'Faceted command gallery', paint, position, [2, 0, level, 0])
    const [length, width] = extent
    const armor = mount(deck, position, [2, 0, level, 0])
    for (const side of sides) {
      const visor = part(armor, 9, `visor.${suffix}.${sideId(side)}`, 'Gallery visor and recessed glazing', mat.armor,
        [0, 0, side * width], [1, 0, 0, side * 2.24])
      const panel = [[-length + 1.34, .04], [length - 1.41, .04], [length - 1.76, height * .405], [-length + 2.01, height * .405]]
      put(visor, polygon(panel, .54, 'xy', .094), mat.armor, [0, 0, side * .27])
      box(visor, mat.graphite, [.2, .447 * height, .17 * side], [2 * length - 3.99, .081 * height, .38], .033)
      box(visor, mat.window, [.2, .631 * height, .064 * side], [2 * length - 4.25, .286 * height, .084], .017)
      box(visor, mat.armor, [.2, .882 * height, .286 * side], [2 * length - 3.48, .16 * height, .372], .073)
    }
    const profile = (along, across, shift) => [[-along + shift, -across + 1.13], [-along + shift + 1.08, -across], [along + shift - .54, -across],
      [along + shift, -across + .56], [along + shift, across - .56], [along + shift - .54, across], [-along + shift + 1.08, across], [-along + shift, across - 1.13]]
    put(pod, polygon(profile(length, width, 0), height * .43, 'xz', .13), paint, [0, height * .215, 0])
    put(pod, polygon(profile(length - .42, width - .4, 0), height * .37, 'xz', .046), mat.glass, [0, height * .615, 0])
    put(pod, polygon(profile(length + .18, width + .1, drift), height * .2, 'xz', .065), mat.titanium, [0, height * .9, 0])
    for (const side of sides) {
      const span = 2 * length - 3.23, spacing = span / 11
      repeat(pod, block(.119, height * .37, .26, .022), mat.steel,
        seq(12).map(index => [[(index - 5.5) * spacing + .27, height * .615, side * (width - .27)]]))
      repeat(pod, block(spacing - .23, height * .153, .055, .01), mat.cyan,
        seq(11).filter(index => index % 4 !== 2).map(index => [[(index - 5) * spacing + .27, height * .62, side * (width - .3725)]]))
      box(pod, mat.graphite, [length - .87, height * .225, width * side], [.55, height * .34, .2], .046)
    }
    const panes = 7, pitch = (width * 2 - 3.2) / panes
    repeat(pod, block(.062, height * .16, pitch - .17, .014), mat.blue,
      seq(panes).map(index => [[-length + .389, height * .61, (index - 3) * pitch]]))
    return pod
  }
  tier('lower', 1.35, [0, 2.38, -.9], [6.53, 5.46], 2.11, mat.steel, -.14)
  const trunk = part(deck, 6, 'command.riser', 'Offset conning tower', mat.anodized, [0, 4.49, -1.46], [2, 0, 2.73, 0])
  put(trunk, polygon([[-5.5, 0], [5.43, 0], [5.43, 1.18], [3.81, 2.39], [-3.43, 2.39]], 7.71, 'xy', .18), mat.anodized)
  for (const side of sides) {
    box(trunk, mat.orange, [1.89, 1.13, 3.916 * side], [2.09, 1.96, .122], .028)
    louvers(trunk, mat, [-1.48, 1.11, 3.855 * side], 3.53, 1.45, 7, side * Math.PI / 2)
  }
  tier('crown', 4.17, [.12, 6.88, -1.92], [5.37, 4.39], 1.97, mat.gunmetal, -.41)
  const sensor = part(deck, 6, 'sensor.foot', 'Radar azimuth bearing', mat.steel, [-1.96, 8.85, -2.24], [2, 0, 5.85, 0])
  cyl(sensor, mat.basalt, [0, .2, 0], 1.69, .4)
  cyl(sensor, mat.steel, [0, .55, 0], 1.36, .3)
  fasteners(sensor, mat.alloy, [0, .457, 0], 1.52, .114)
  const pedestal = mount(deck, [-1.96, 9.55, -2.24], [2, 0, 7.47, 0])
  const yoke = part(pedestal, 6, 'sensor.yoke', 'Tracking yoke', mat.steel)
  cyl(yoke, mat.gunmetal, [0, .23, 0], 1.22, .46)
  box(yoke, mat.graphite, [0, .73, 0], [1.7, .54, 4.86], .12)
  for (const side of sides) {
    box(yoke, mat.steel, [0, 1.86, 2.34 * side], [.71, 1.72, .34], .076)
    cyl(yoke, mat.orange, [0, 2.24, 2.58 * side], .45, .14, 'z')
  }
  const axis = group(pedestal, [0, 2.24, 0])
  const array = part(axis, 6, 'sensor.array', 'Phased radar array', mat.graphite, [0, 0, 0], [4, -3.02, 0, 0])
  box(array, mat.basalt, [0, 0, 0], [.52, 1.86, 4.34], .11)
  repeat(array, block(.13, .426, .449, .03), mat.anodized,
    seq(24).map(index => [[-.325, (Math.floor(index / 8) - 1) * .53, (index % 8 - 3.5) * .514]]))
  actuators.push(kin => { pedestal.rotation.y = kin.radarSpin; axis.rotation.z = kin.tilt })
  for (const index of seq(4)) {
    const [along, across, length] = [[3.55, -4.57, 5.95], [3.61, .1, 4.43], [1.95, -4.68, 3.02], [3.8, -1.83, 3.54]][index]
    const aerial = part(deck, 6, `antenna.${index}`, 'Braced antenna mast', mat.titanium, [along, 8.85, across], [2, 0, 6.48 + .78 * index, 0])
    cyl(aerial, mat.gunmetal, [0, .17, 0], .65, .34, 'y', 0, 12)
    cyl(aerial, mat.alloy, [0, .53, 0], .38, .38)
    fasteners(aerial, mat.steel, [0, .402, 0], .502, .124, 6)
    cyl(aerial, mat.steel, [0, 1.25, 0], .22, 1.06)
    cyl(aerial, mat.titanium, [0, (length + 1.61) / 2, 0], .084, length - 1.95, 'y', 0, 16)
    cyl(aerial, mat.amber, [0, length - .085, 0], .11, .17, 'y', 0, 12)
    for (const side of sides) box(aerial, mat.graphite, [side * .35, .84, 0], [.112, 1.04, .2], .025, [0, 0, side * .28])
  }
}
export function topsides(ctx) {
  bridge(ctx)
  hangar(ctx)
}
