import { baked, block, box, cyl, disc, fasteners, full, group, lathe, orient, polygon, put, repeat, seq, sides, torus } from '../geometry.js'
import assets from '../baked.json' with { type: 'json' }

function engine(ctx, index, offset) {
  const { root, part, mat, mount, registry, coaxialInsertPairs } = ctx
  const frame = mount(root, [69.5, 0, offset], [1, 12, 0, 0], [2, 0, index === 1 || index === 2 ? 5 : -5, offset * .68])
  const key = `engine.${index + 1}`
  const make = (suffix, name, material, ...moves) => part(frame, 4, `${key}.${suffix}`, name, material, [0, 0, 0], ...moves)
  const flange = make('flange', 'Twelve-hole mounting flange', mat.steel)
  put(flange, baked('drive-flange', assets), mat.steel, [.36, 0, 0], orient.x)
  for (const serial of seq(12)) {
    const angle = full * serial / 12
    const bolt = part(frame, 4, `${key}.bolt.${serial + 1}`, 'Captive flange stud', mat.gunmetal,
      [0, -5.34 * Math.cos(angle), 5.34 * Math.sin(angle)], [0, 1.78, 0, 0])
    const pinMesh = put(bolt, lathe([[.001, 0], [.001, .18], [.055, .225], [.72, .225], [.72, .397], [.82, .397], [.82, 0]], 32), mat.gunmetal, [0, 0, 0], orient.x)
    pinMesh.userData.turning = { axis: 'y', outer: 225 }
    coaxialInsertPairs.push({ host: flange.name, pin: bolt.name, pinMesh, boreRadius: 225.6, pinRadius: 225, insertionDepth: 719,
      axisLocal: [1, 0, 0], withdrawalSign: 1, restDeltaWorld: bolt.position.toArray() })
    cyl(bolt, mat.alloy, [.974, 0, 0], .345, .308, 'x', .115, 6, .05)
    registry.get(flange.name).blockedBy.push(bolt.name)
  }
  const pump = make('pump', 'Turbopump pressure casing', mat.graphite, [3, 1.7, 0, 0])
  put(pump, lathe([[.72, 0], [.72, 4.32], [1.01, 4.59], [1.65, 4.59], [1.72, 4.03], [4.89, 4.03],
    [5.34, 4.5], [5.8, 4.5], [6.52, 3.93], [6.72, 3.93], [6.72, 0]], 64), mat.basalt, [0, 0, 0], orient.x)
  for (const band of [2.13, 2.94, 4.19]) put(pump, torus(4.28, .25), band === 2.94 ? mat.orange : mat.copper, [band, 0, 0], orient.x)
  const jacket = make('jacket', 'Axial heat shield', mat.gunmetal, [3, 2.16, 0, 0])
  cyl(jacket, mat.gunmetal, [5.57, 0, 0], 5.58, .44, 'x', 4.501, 64)
  repeat(jacket, block(2.09, .56, 1.66, .13), mat.titanium, seq(16).map(serial => {
    const angle = full * serial / 16
    return [[4.305, 5.133 * Math.cos(angle), 5.133 * Math.sin(angle)], [angle, 0, 0]]
  }))
  const turbine = make('turbine', 'Radial impeller stage', mat.steel, [3, 3.13, 0, 0])
  cyl(turbine, mat.graphite, [7.21, 0, 0], 4.32, .98, 'x', 3.79, 64)
  cyl(turbine, mat.steel, [7.21, 0, 0], 1.35, .98, 'x', .7, 48)
  repeat(turbine, block(.84, 2.44, .22, .05), mat.alloy, seq(24).map(serial => {
    const angle = full * serial / 24
    return [[7.21, 2.57 * Math.cos(angle), 2.57 * Math.sin(angle)], [angle, 0, 0]]
  }))
  const injector = make('injector', 'Plasma injector plate', mat.ceramic, [3, 4.35, 0, 0])
  cyl(injector, mat.ceramic, [8, 0, 0], 4.28, .6, 'x', 0, 64)
  cyl(injector, mat.cyan, [8.36, 0, 0], 2.02, .12, 'x', .97, 64)
  cyl(injector, mat.hot, [8.42, 0, 0], .95, .24, 'x', .42, 48)
  cyl(injector, mat.hot, [8.48, 0, 0], .42, .36, 'x', 0, 48)
  fasteners(injector, mat.steel, [8.41, 0, 0], 3.95, .22, 16, 'x')
  const bell = make('bell', 'Divergent thrust bell', mat.gunmetal, [3, 5.51, 0, 0])
  const radii = [[8.3, 3.47], [8.5, 3.68], [9.41, 3.68], [9.6, 3.23], [10.1, 3.23], [10.7, 3.36], [11.45, 3.69],
    [12.5, 4.18], [14.5, 4.91], [16.9, 5.55], [19.5, 5.98]]
  put(bell, lathe([...radii, [19.5, 5.54], [16.9, 5.11], [14.5, 4.49], [12.5, 3.72], [11.2, 3.09], [10.1, 2.78], [8.3, 2.78]], 80), mat.gunmetal, [0, 0, 0], orient.x)
  cyl(bell, mat.copper, [8.87, 0, 0], 3.93, .38, 'x', 3.681, 80)
  for (const [along, radius] of [[12.5, 4.18], [14.5, 4.91], [16.9, 5.55]]) {
    put(bell, torus(radius + .145, .14, 80), along === 14.5 ? mat.copper : mat.steel, [along, 0, 0], orient.x)
  }
  const liner = make('liner', 'Ceramic nozzle liner', mat.ceramic, [3, 5.51, 0, 0], [4, 4.8, 0, 0])
  put(liner, lathe([[8.3, 2.12], [10.1, 2.12], [11.2, 2.49], [12.5, 3.1], [14.5, 3.92], [16.9, 4.6], [19.45, 5.15],
    [19.45, 5.47], [16.9, 5.03], [14.5, 4.41], [12.5, 3.61], [11.2, 3.02], [10.1, 2.7], [8.3, 2.7]], 80), mat.ceramic, [0, 0, 0], orient.x)
  for (const [along, radius] of [[9.71, 2.12], [12.45, 3.076], [16.9, 4.6], [18.73, 4.99]]) {
    put(liner, torus(radius - .092, .091, 80), along < 11 ? mat.cyan : along < 13 ? mat.blue : mat.ceramic, [along, 0, 0], orient.x)
  }
  const hoop = make('rim', 'Exit cooling ring', mat.ceramic, [3, 6.96, 0, 0], [4, 6.77, 0, 0])
  put(hoop, lathe([[19.5, 5.24], [19.5, 6.12], [19.62, 6.31], [20.24, 6.31], [20.318, 6.1], [20.318, 5.63], [20.26, 5.39]], 80), mat.ceramic, [0, 0, 0], orient.x)
  cyl(hoop, mat.ceramic, [19.88, 0, 0], 6.355, .37, 'x', 6.31, 80, .012)
  cyl(hoop, mat.ceramic, [20.14, 0, 0], 5.35, .34, 'x', 5.18, 80, .028)
  fasteners(hoop, mat.alloy, [20.409, 0, 0], 5.93, .182, 48, 'x')
  repeat(hoop, block(.298, .143, .52, .033), mat.graphite, seq(40).map(serial => {
    const angle = full * (serial + .5) / 40
    return [[20.16, 6.38 * Math.cos(angle), 6.38 * Math.sin(angle)], [angle, 0, 0]]
  }))
  const vanes = seq(48).map(serial => {
    const angle = full * serial / 48
    return [[0, 0, 0], [angle, 0, 0]]
  })
  repeat(liner, polygon([[12.63, 3.15], [14.5, 3.91], [16.9, 4.59], [19.36, 5.13], [19.36, 5.04], [16.9, 4.46], [14.5, 3.81], [12.63, 3.09]], .087, 'xy'), mat.graphite, vanes)
  for (const serial of seq(10)) {
    const angle = full * serial / 10, vertical = Math.cos(angle), across = Math.sin(angle)
    const fin = make(`blade.${serial + 1}`, 'Radial vector vane', mat.titanium, [3, 5.51, vertical * 3.3, across * 3.3])
    fin.rotation.x = angle
    const blade = [[9.65, 3.23], [10.1, 3.23], [11.06, 4.07], [12.52, 4.56], [14.53, 5.28], [16.94, 5.91],
      [19.2, 6.04], [19.2, 6.42], [15.33, 6.42], [10.23, 5.53], [9.65, 5.04]]
    put(fin, polygon(blade, .42, 'xy', .062), serial % 5 ? mat.steel : mat.orange)
    box(fin, mat.graphite, [16.42, 6.484, 0], [2.01, .128, .31], .03)
    for (const side of sides) {
      put(fin, polygon([[10.44, 4.69], [12.53, 5.01], [16.21, 6.14], [15.62, 6.14], [10.44, 5.24]], .071, 'xy', .014), mat.basalt, [0, 0, .2455 * side])
      repeat(fin, disc(.096, .076, 0, 6), mat.alloy, seq(5).map(serial => [[10.76 + 1.1 * serial, 5.31 + .196 * serial, .248 * side], orient.z]))
    }
  }
}
export function drives(ctx) {
  const { root, part, mat } = ctx
  for (const index of seq(4)) engine(ctx, index, (index - 1.5) * 13.5)
  for (const side of sides) {
    const aux = part(root, 4, `vernier.${side > 0 ? 1 : 2}`, 'Attitude vernier', mat.ceramic,
      [69.5, -5, 13.5 * side], [1, 12, 0, 0], [2, 0, -14, 0])
    cyl(aux, mat.steel, [.37, 0, 0], 1.81, .74, 'x')
    put(aux, lathe([[.74, .76], [.74, 1.51], [1.38, 1.51], [2.03, 1.1], [4.39, 1.79], [4.63, 1.79], [4.63, 1.53], [2.03, .76]], 48), mat.ceramic, [0, 0, 0], orient.x)
    cyl(aux, mat.cyan, [.82, 0, 0], .74, .16, 'x')
    put(aux, torus(1.52, .09), mat.blue, [1.16, 0, 0], orient.x)
  }
}
