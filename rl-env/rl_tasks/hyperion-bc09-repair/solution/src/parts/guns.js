import { block, box, cyl, disc, fasteners, full, group, orient, polygon, put, repeat, seq, sides } from '../geometry.js'
import { dimensions } from '../kin.js'
import { sideId } from './structure.js'

function mantle(ctx, azimuth, key) {
  const { part, mat, mount, actuators } = ctx
  const fit = (frame, id, name, material, position, ...moves) => part(frame, 9, `shield.${key}.${id}`, name, material, position, ...moves)
  for (const side of sides) {
    const cheek = fit(azimuth, sideId(side), 'Sloping trunnion shield', mat.armor, [0, 0, 5.22 * side], [1, 0, 0, 11.4 * side])
    const shape = [[-3.27, 2.79], [-2.72, 2.36], [2.84, 2.36], [3.18, 2.79], [3.18, 5.33], [1.81, 6.07],
      [-1.29, 6.07], [-2.41, 5.03], [-2.41, 3.24]]
    put(cheek, polygon(shape, .59, 'xy', .137), mat.armor, [0, 0, .295 * side])
    box(cheek, mat.slate, [2.5, 3.89, -.043 * side], [.66, 2.43, .086], .018)
    cyl(cheek, mat.graphite, [0, 4.3, .652 * side], 1.22, .124, 'z', 0, 48)
    cyl(cheek, mat.steel, [0, 4.3, .792 * side], .96, .156, 'z', .52, 48)
    cyl(cheek, mat.orange, [0, 4.3, .78 * side], .48, .132, 'z', .24, 32)
    fasteners(cheek, mat.basalt, [0, 4.3, .918 * side], .746, .096, 10, 'z')
    put(cheek, polygon([[-2.35, 2.56], [-1.41, 2.56], [-.97, 3.31], [-1.91, 3.31]], .05, 'xy', .01), mat.orange, [0, 0, .615 * side])
    repeat(cheek, block(.97, .146, .18, .03), mat.graphite, seq(6).map(index => [[2.19, 2.93 + index * .39, side * .68]]))
  }
  const top = mount(azimuth, [0, 6.14, 0], [1, 0, 8.7, 0])
  const roof = fit(top, 'crown', 'Mantlet roof armor', mat.armor, [0, 0, 0])
  put(roof, polygon([[.19, -4.86], [1.54, -4.86], [3.04, -3.18], [3.04, 3.18], [1.54, 4.86], [.19, 4.86]], .62, 'xz', .142), mat.armor, [0, .31, 0])
  const returnPanel = fit(azimuth, 'bustle', 'Rear heat exchanger cassette', mat.slate, [3.2, 0, 0], [1, 5.37, 0, 0])
  put(returnPanel, polygon([[0, 2.48], [1.31, 2.91], [1.31, 4.89], [.4, 5.69], [0, 5.24]], 9.72, 'xy', .16), mat.slate)
  box(returnPanel, mat.basalt, [1.384, 3.94, 0], [.148, 1.69, 8.73], .028)
  repeat(returnPanel, block(.24, 1.48, .108, .024), mat.gunmetal, seq(21).map(index => [[1.578, 3.94, .393 * (index - 10)]]))
  const bearing = fit(top, 'optic.base', 'Sight azimuth bearing', mat.graphite, [1.43, .62, -1.91], [2, 0, 1.3, 0])
  cyl(bearing, mat.graphite, [0, .165, 0], .88, .33, 'y', 0, 40)
  fasteners(bearing, mat.steel, [0, .369, 0], .74, .078, 10)
  const swivel = mount(top, [1.43, .95, -1.91], [2, 0, 1.3, 0], [3, 0, 1.4, 0])
  const optic = fit(swivel, 'optic.head', 'Electro-optical tracker', mat.steel, [0, 0, 0])
  cyl(optic, mat.steel, [0, .14, 0], .61, .28)
  box(optic, mat.graphite, [0, .78, 0], [1.43, 1, 1.71], .21)
  for (const side of sides) {
    cyl(optic, mat.slate, [-.82, .78, .35 * side], .303, .21, 'x', .203)
    cyl(optic, side > 0 ? mat.cyan : mat.glass, [-.81, .78, .35 * side], .196, .19, 'x')
  }
  actuators.push(kin => { swivel.rotation.y = kin.radarSpin * .4 })
}

function turret(ctx, key, position, down, reverse) {
  const { root, part, mount, mat, actuators } = ctx
  const { baseX, baseY, crank, gunHeight, piston } = dimensions
  const lift = reverse ? 1.15 : 0
  const base = mount(root, [position[0], position[1] + lift, position[2]], [0, 0, down ? -21 : 21, 0])
  if (down) base.rotation.x = Math.PI
  const make = (parent, suffix, name, material, offset, ...path) => part(parent, 5, `gun.${key}.${suffix}`, name, material, offset, ...path)
  const bearing = make(base, 'ring', 'Fixed slew bearing', mat.gunmetal)
  if (lift) cyl(bearing, mat.anodized, [0, -lift / 2, 0], 5.32, lift, 'y', 0, 48, .16)
  cyl(bearing, mat.gunmetal, [0, .255, 0], 5.28, .51, 'y', 2.84, 64, .09)
  cyl(bearing, mat.steel, [0, .635, 0], 4.61, .25, 'y', 2.87, 64)
  fasteners(bearing, mat.basalt, [0, .61, 0], 4.92, .2, 24)
  cyl(bearing, mat.basalt, [0, .38, 0], 2.78, .76, 'y', 0, 48)
  const azimuth = mount(base, [0, 0, 0], [1, 0, 3.6, 0])
  mantle(ctx, azimuth, key)
  const rotor = make(azimuth, 'drive', 'Ring gear and saddle', mat.steel)
  cyl(rotor, mat.graphite, [0, 1.005, 0], 4.47, .49, 'y', 0, 64)
  repeat(rotor, block(.214, .327, .29, .042), mat.alloy, seq(56).map(index => {
    const angle = full * index / 56
    return [[4.577 * Math.cos(angle), 1.005, 4.577 * Math.sin(angle)], [0, -angle, 0]]
  }))
  for (const side of sides) box(rotor, mat.steel, [baseX, 1.5, side * 2.13], [.76, .5, .48], .048)
  const elevation = group(azimuth, [0, gunHeight, 0])
  const cradle = make(elevation, 'axis', 'Elevation cradle', mat.graphite, [0, 0, 0], [3, 0, 3.8, 0])
  cyl(cradle, mat.graphite, [0, 0, 0], 1.09, 4.4, 'z', 0, 40)
  box(cradle, mat.gunmetal, [-.97, 0, 0], [.7, 1.46, 4.38], .09)
  cyl(cradle, mat.alloy, [0, 0, 0], 1.18, .81, 'z', 1.09, 40)
  const drum = make(elevation, 'drum', 'Capacitor drum', mat.gunmetal, [2.06, 0, 0], [3, 0, 3.8, 0], [4, 3.1, 0, 0])
  cyl(drum, mat.gunmetal, [0, 0, 0], .88, 4.12, 'z', 0, 32)
  for (const side of sides) {
    cyl(drum, mat.copper, [0, 0, side * 2.13], .78, .14, 'z', .31, 28)
    const flag = sideId(side)
    const plate = make(azimuth, `yoke.${flag}`, 'Slab trunnion cheek', mat.steel, [0, 0, 3.87 * side], [2, 0, 0, side * 5.6])
    put(plate, polygon([[-2.23, 1.25], [1.96, 1.25], [2.86, 2.32], [2.7, 4.87], [1.35, 5.72], [-.78, 5.72], [-1.56, 4.84], [-1.56, 3.22]], .94, 'xy', .13), mat.gunmetal)
    cyl(plate, mat.steel, [0, gunHeight, side * .62], 1.21, .3, 'z', 0, 40)
    cyl(plate, mat.graphite, [0, gunHeight, side * .91], .94, .28, 'z', .41, 32)
    cyl(plate, mat.orange, [0, gunHeight, side * 1.07], .42, .22, 'z', .17, 24)
    fasteners(plate, mat.titanium, [0, gunHeight, side * 1.11], .723, .112, 8, 'z')
    const trunnion = make(elevation, `journal.${flag}`, 'Pitch journal', mat.steel, [0, 0, 2.8 * side], [2, 0, 0, 2.61 * side], [3, 0, 3.8, 0])
    cyl(trunnion, mat.steel, [0, 0, 0], .68, 1.199, 'z')
    const shield = make(azimuth, `guard.${flag}`, 'Chamfered shield frame', mat.titanium, [0, 0, side * 4.69], [2, 0, 0, side * 7.4])
    put(shield, polygon([[-2.95, 1.76], [2.39, 1.76], [3.2, 2.32], [3.2, 5.32], [1.58, 6.14], [-1.54, 6.14],
      [-1.96, 5.62], [1.22, 5.62], [1.59, 5.32], [1.59, 3.19], [.94, 2.73], [-2.95, 2.73]], .7, 'xy', .076), mat.titanium)
    box(shield, mat.orange, [2.5, 3.89, side * .397], [.79, 2.63, .094], .021)
    box(shield, mat.graphite, [-.24, 2.18, side * .41], [3.73, .37, .12], .025)
    repeat(shield, block(.12, .26, .06, .013), mat.blue, seq(5).map(index => [[-1.83 + index * .25, 2.18, side * .5]]))
    const cylinderPivot = group(azimuth)
    const cylinder = make(cylinderPivot, `jack.${flag}`, 'Hydraulic elevation cylinder', mat.graphite, [0, 0, 0], [2, 0, 0, side * 3.61])
    cyl(cylinder, mat.graphite, [0, piston / 2, 0], .324, piston, 'y', .17, 32)
    cyl(cylinder, mat.steel, [0, 0, -.205 * side], .15, .41, 'z')
    cyl(cylinder, mat.orange, [0, piston - .23, 0], .377, .25, 'y', .324, 32)
    const rodPivot = group(azimuth)
    const rod = make(rodPivot, `rod.${flag}`, 'Chromed piston rod', mat.steel, [0, 0, 0], [2, 0, 0, side * 3.61], [4, 0, piston + .3, 0])
    cyl(rod, mat.titanium, [0, -piston / 2, 0], .161, piston, 'y', 0, 32)
    cyl(rod, mat.alloy, [0, 0, -.29 * side], .216, .58, 'z')
    cyl(cradle, mat.graphite, [-crank, 0, 2.196 * side], .26, .008, 'z', 0, 24)
    const launcher = make(elevation, `ram.${flag}`, 'Recoil slide and breech', mat.graphite, [-2.1, 0, 1.24 * side], [3, 0, 3.8, 0], [4, -2.56, 0, 0])
    cyl(launcher, mat.graphite, [0, 0, 0], .764, 1.56, 'x', .492, 40)
    cyl(launcher, mat.steel, [-.56, 0, 0], .887, .4, 'x', .764, 40)
    const railGroup = group(elevation)
    const gun = make(railGroup, `lance.${flag}`, 'Twin magnetic rail barrel', mat.steel, [0, 0, side * 1.24], [3, 0, 3.8, 0], [4, -8.91, 0, 0])
    cyl(gun, mat.steel, [-3.59, 0, 0], .491, 2.66, 'x', .31, 40)
    cyl(gun, mat.basalt, [-4.41, 0, 0], .724, .93, 'x', .491, 32)
    box(gun, mat.graphite, [-9.64, 0, 0], [9.44, .61, .84], .1)
    for (const up of sides) {
      box(gun, mat.titanium, [-9.96, up * .491, 0], [10.16, .372, .8], .071)
      box(gun, mat.blue, [-10.59, up * .309, side * .45], [8.41, .13, .12], .023)
    }
    repeat(gun, disc(.88, .195, .491, 16), mat.copper, seq(4).map(index => [[-3.91 - index * .236, 0, 0], orient.x]))
    repeat(gun, block(.234, 1.56, 1.08, .053), mat.gunmetal, seq(8).map(index => [[-5.37 - index * .436, 0, 0]]))
    box(gun, mat.anodized, [-14.34, 0, 0], [1.01, 1.5, 1.063], .13)
    cyl(gun, mat.basalt, [-15.12, 0, 0], .31, .224, 'x', .128, 20)
    actuators.push(kin => {
      cylinderPivot.position.set(baseX, baseY, 2.78 * side)
      rodPivot.position.set(kin.hydraulic.tipX, kin.hydraulic.tipY, 2.78 * side)
      cylinderPivot.rotation.z = rodPivot.rotation.z = kin.hydraulic.angle
      railGroup.position.x = kin.rollback
    })
  }
  actuators.push(kin => {
    azimuth.rotation.y = (reverse ? Math.PI : 0) + (down ? -1 : 1) * kin.yaw
    elevation.rotation.z = -kin.pitch
  })
}
export function guns(ctx) {
  turret(ctx, 'A', [-37, 5.2, 0], false, false)
  turret(ctx, 'B', [55, 5.2, 0], false, true)
  turret(ctx, 'C', [-20, -5.6, 0], true, false)
}
