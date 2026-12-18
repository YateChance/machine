import { densityGreeble } from '../../templates/kit/hs/density-greeble.js'
import { attachSocket, defineSockets } from '../../templates/kit/hs/assembly.js'
import { block, box, cyl, disc, fasteners, full, group, lathe, orient, pipe, put, repeat, seq, sides, torus, units } from '../geometry.js'
import { sideId } from './structure.js'

const zones = side => side < 0 ? [[-59.6, -24.5, 6], [-24.5, 10.5, 6], [10.5, 67.6, 10]] : [[-59.6, -24.5, 6], [10.5, 67.6, 10]]
export function density(along, vertical, across) {
  return Math.abs(vertical + .2) < 3.55 && Math.abs(Math.abs(across) - 8.6) < .001 &&
    zones(Math.sign(across)).some(([left, right]) => along > left && along < right) ? .95 : 0
}
function cooler(parent, mat, width, height) {
  box(parent, mat.void, [0, 0, .55], [width - .34, height - .24, .7], .13)
  repeat(parent, block(.17, height - .38, 2.13, .042), mat.steel,
    seq(12).map(index => [[(index - 5.5) * (width - .94) / 11, 0, 1.965]]))
  for (const side of sides) {
    box(parent, mat.graphite, [0, side * (height * .5 - .51), 3.17], [width - .36, .31, .28], .058)
    box(parent, mat.copper, [0, side * (height * .5 - .51), 3.37], [width - .62, .14, .12], .026)
  }
}
function tanks(parent, mat, width) {
  for (const side of sides) {
    const offset = side * width * .23
    cyl(parent, mat.steel, [offset, 0, .45], .85, .5, 'z')
    cyl(parent, mat.basalt, [offset, 0, .88], .41, .36, 'z')
    put(parent, lathe(seq(33).map(index => [1.06 + .95 * (1 - Math.cos(Math.PI * index / 32)), index === 32 ? 0 : .95 * Math.sin(Math.PI * index / 32)]), 48),
      mat.satin, [offset, 0, 0], orient.z)
    cyl(parent, mat.graphite, [offset, 0, 2.01], 1.02, .19, 'z', .945)
    cyl(parent, mat.orange, [offset, 0, 2.997], .27, .074, 'z', 0, 8)
    for (const up of sides) {
      cyl(parent, mat.basalt, [offset, 1.56 * up, .92], .34, 1.44, 'x')
      box(parent, mat.gunmetal, [offset, 1.56 * up, .39], [1.5, .65, .38], .08)
    }
  }
}
function valve(parent, mat) {
  cyl(parent, mat.graphite, [0, 0, .78], 1.75, 1.16, 'z', 0, 12)
  cyl(parent, mat.steel, [0, 0, 1.55], 1.6, .38, 'z', .91)
  cyl(parent, mat.copper, [0, 0, 1.83], .88, .94, 'z', .49)
  cyl(parent, mat.basalt, [0, 0, 1.67], .44, .62, 'z')
  cyl(parent, mat.cyan, [0, 0, 2.02], .33, .08, 'z')
  fasteners(parent, mat.basalt, [0, 0, 1.82], 1.31, .16, 10, 'z')
  for (const side of sides) {
    box(parent, mat.alloy, [side * 1.98, 0, .55], [.39, 3.66, .7])
    cyl(parent, mat.graphite, [side * 1.98, 0, 1.23], .33, 3.43)
  }
}
function manifold(parent, mat, width) {
  for (const side of sides) {
    const offset = side * (width / 2 - .62)
    box(parent, mat.gunmetal, [offset, 0, .69], [1.19, 4, .98], .13)
    for (const row of seq(4)) {
      cyl(parent, mat.steel, [offset, (row - 1.5) * .92, 1.32], .38, .28, 'z', .18, 16)
    }
  }
  const reach = width / 2 - .62
  for (const row of seq(4)) {
    const height = (row - 1.5) * .92
    const route = pipe([[-reach, height, 1.18], [0, 0, 1]], [[reach, height, 1.18], [0, 0, 1]], .159, 1.73)
    put(parent, route, row === 0 ? mat.steel : mat.copper)
  }
  box(parent, mat.steel, [0, 0, 3.22], [.61, 3.88, .302], .066)
  repeat(parent, disc(.171, .14, 0, 6), mat.basalt, sides.map(side => [[0, 1.57 * side, 3.441], orient.z]))
}
function trench(ctx, side) {
  const { root, part, mat, registry, sites } = ctx
  const flag = sideId(side)
  const wall = registry.get(`BC09.sill.${flag}`).object
  const candidates = densityGreeble(wall.children[0].geometry, (along, vertical, depth) => density(along + 4, vertical - .2, 8.3 * side + depth),
    { ...units, spacing: .32, denseThreshold: .601, seed: 42 })
  let serial = side > 0 ? 0 : 3
  for (const [zone, [left, right, columns]] of zones(side).entries()) {
    const pitch = (right - left) / columns
    for (const column of seq(columns)) {
      const center = left + (column + .5) * pitch
      const site = candidates.filter(({ normal }) => normal.z * side > .999).reduce((best, candidate) => {
        const score = Math.hypot(candidate.position.x + 4 - center, candidate.position.y)
        return score < best.score ? { ...candidate, score } : best
      }, { score: Infinity })
      if (site.score >= .61) throw Error(`Empty service window ${center}`)
      const width = pitch - 1.02, height = 4.19
      const along = site.position.x + 4, vertical = site.position.y - .2
      const corners = sides.flatMap(horizontal => sides.map(up => [along + horizontal * width / 2, vertical + up * height / 2, side * 8.6]))
      if (corners.some(coords => density(...coords) <= .6)) throw Error('Service window crossed a keep-out')
      const kind = [0, 3, 1, 0, 2, 3, 0, 1, 3, 2][serial % 10]
      const frame = group(root)
      const id = `trench.${flag}${serial++}`
      defineSockets(wall, { [id]: { pos: site.position.toArray(), normal: site.normal.toArray(), tangent: [1, 0, 0] } })
      defineSockets(frame, { foot: { pos: [0, 0, 0], normal: [0, 0, -1], tangent: [1, 0, 0] } })
      attachSocket(frame, 'foot', wall, id, { ...units, clearance: 0, reparent: false })
      const body = part(frame, 2, id, ['Radiator stack', 'Pressure accumulator', 'Flow regulator', 'Return manifold'][kind], mat.graphite,
        [0, 0, 0], [3, 0, 0, 10.4 + kind * 1.68])
      sites.push({ id: body.name, density: site.density, center: frame.position.toArray(), corners })
      box(body, mat.graphite, [0, 0, .1], [width, height, .2], .045)
      ;[cooler, tanks, valve, manifold][kind](body, mat, width, height)
    }
    for (const up of sides) {
      const rail = part(root, 2, `bus.${flag}${zone}${up > 0 ? 'H' : 'L'}`, up > 0 ? 'Power bus' : 'Feed line', mat.copper,
        [(left + right) / 2, -.2 + 3.02 * up, 8.6 * side], [3, 0, 0, 9.1 * side])
      if (side < 0) rail.rotation.x = Math.PI
      const length = right - left - .5
      box(rail, mat.basalt, [0, 0, .56], [length, .88, 1.12], .12)
      for (const lane of sides) {
        cyl(rail, lane === 1 ? mat.copper : mat.steel, [0, lane * .222, 1.3], .18, length - .28, 'x', 0, 16)
      }
      repeat(rail, block(.32, .93, .26), mat.gunmetal, seq(columns * 2).map(index => [[(index - columns + .5) * pitch * .5, 0, 1.61]]))
      repeat(rail, block(1.76, .123, .132, .025), mat.cyan, seq(columns).map(index => [[(index - (columns - 1) * .5) * pitch, .226, 1.545]]))
    }
  }
}
function reactor(ctx) {
  const { root, part, mat, mount } = ctx
  const frame = mount(root, [35.5, 5.2, 0], [1, 0, 20, 0])
  const base = part(frame, 3, 'fusion.base', 'Confinement collar', mat.steel)
  cyl(base, mat.graphite, [0, .42, 0], 7.68, .84, 'y', 0, 64, .14)
  const cage = part(frame, 3, 'fusion.cage', 'Radial load cage', mat.steel, [0, .84, 0], [2, 0, 1.2, 0])
  cyl(cage, mat.steel, [0, .15, 0], 7.48, .3, 'y', 6.52, 64)
  const ribs = seq(16).map(index => {
    const angle = index * full / 16
    return [[6.95 * Math.cos(angle), 2.08, 6.95 * Math.sin(angle)], [0, -angle, 0]]
  })
  repeat(cage, block(.77, 3.56, .7, .11), mat.titanium, ribs)
  const core = part(frame, 3, 'fusion.vessel', 'Vacuum chamber', mat.ceramic, [0, .84, 0], [3, 0, .45, 0])
  cyl(core, mat.ceramic, [0, 1.93, 0], 4.9, 3.86, 'y', 0, 64, .17)
  for (const index of seq(3)) {
    const coil = part(frame, 3, `fusion.torus.${index}`, 'Toroidal confinement winding', mat.copper, [0, .84 + 1.93 * index, 0], [2, 0, 4.6 + .74 * index, 0])
    put(coil, torus(5.4, .5), index === 1 ? mat.cyan : mat.copper, [0, index === 0 ? .5 : index === 1 ? 0 : -.5, 0])
  }
  const cap = part(frame, 3, 'fusion.lid', 'Reactor manifold head', mat.gunmetal, [0, 4.7, 0], [2, 0, 6.65, 0])
  cyl(cap, mat.gunmetal, [0, .36, 0], 7.48, .72, 'y', 0, 64, .13)
  cyl(cap, mat.copper, [0, .84, 0], 6.7, .24, 'y', 6.31, 64)
  cyl(cap, mat.basalt, [0, .88, 0], 3.54, .32, 'y', 0, 56)
  fasteners(cap, mat.steel, [0, .84, 0], 7.08, .24, 24)
  const hatch = part(frame, 3, 'fusion.hatch', 'Flux monitoring port', mat.titanium, [0, 5.74, 0], [2, 0, 7.32, 0])
  cyl(hatch, mat.steel, [0, .3, 0], 3.23, .6, 'y', 2.37, 48)
  cyl(hatch, mat.cyan, [0, .23, 0], 2.36, .46, 'y', 1.64, 48)
  cyl(hatch, mat.basalt, [0, .35, 0], 1.61, .7, 'y', 0, 48)
  fasteners(hatch, mat.graphite, [0, .7, 0], 2.77, .2)
  for (const side of sides) {
    const flag = sideId(side)
    const sink = part(frame, 3, `fusion.sink.${flag}`, 'Primary heat exchanger', mat.gunmetal, [0, 0, side * 10.81], [3, 0, 0, side * 6])
    box(sink, mat.basalt, [0, .31, 0], [12.85, .62, 4.36], .15)
    repeat(sink, block(.33, 4.19, 4.2, .078), mat.steel, seq(22).map(index => [[(index - 10.5) * .575, 2.715, 0]]))
    box(sink, mat.graphite, [0, 5.115, 0], [12.85, .61, 4.36], .12)
    for (const lane of [-1, 0, 1]) {
      const offset = lane * 2.83
      const branch = part(frame, 3, `fusion.line.${flag}${lane + 2}`, 'Coolant crossover', mat.copper, [offset, 5.42, 0], [2, 0, 9.6 + lane * 1.06, 0])
      const source = 4.39 * side, end = 10.81 * side
      put(branch, pipe([[0, 0, source], [0, 1, 0]], [[0, 0, end], [0, 1, 0]], .235, 2.49), mat.copper)
      for (const port of [source, end]) {
        cyl(branch, mat.steel, [0, .25, port], .56, .5, 'y', .239, 12)
        cyl(branch, mat.basalt, [0, .64, port], .4, .28, 'y', .239, 20)
      }
    }
  }
}
export function machinery(ctx) {
  for (const side of sides) trench(ctx, side)
  reactor(ctx)
}
