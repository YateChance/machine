import type { Context, Surface } from './kit.ts'
import { roundedBox, smooth, stream, wrap } from './kit.ts'

const sat = (x: number) => Math.max(0, Math.min(1, x))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Precompute each periodic, signed value field once. The lattice depends on
// physical texture extent, not on raster resolution. The spare row/column
// makes interpolation across the periodic boundary identical to the interior.
function lattice(seed: number, name: string, nx: number, ny = nx) {
  const random = stream(seed, name), stride = nx + 1
  const grid = new Float32Array(stride * (ny + 1))
  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) grid[y * stride + x] = random() * 2 - 1
    grid[y * stride + nx] = grid[y * stride]!
  }
  grid.copyWithin(ny * stride, 0, stride)
  return (u: number, v: number) => {
    const x = (u - Math.floor(u)) * nx, y = (v - Math.floor(v)) * ny
    const i = x | 0, j = y | 0, k = i + stride * j
    const a = x - i, b = y - j, t = a * a * (3 - 2 * a)
    return mix(mix(grid[k]!, grid[k + 1]!, t),
      mix(grid[k + stride]!, grid[k + stride + 1]!, t), b * b * (3 - 2 * b))
  }
}

function makeUnit(seed: number, key: string, index: number, start: number, end: number, pitch: number) {
  const rng = stream(seed, 'unit/' + key)
  const signed = () => rng() * 2 - 1
  const hx = (end - start) * 0.5 - 5 - 1.55 * signed()
  const hy = pitch * 0.5 - 5.6 - 1.45 * signed()
  const cuts: {x: number, y: number, rx: number, ry: number, shear: number}[] = []
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    if (rng() < 0.36) cuts.push({
      x: sx * (hx + signed() * 3), y: sy * (hy + signed() * 2),
      rx: 5 + rng() ** 2 * 25, ry: 4 + rng() ** 2 * 15, shear: signed() * .8
    })
  }
  const notches = 1 + Math.floor(rng() * 4)
  for (let i = 0; i < notches; i++) {
    cuts.push({x: signed() * hx, y: (rng() < .5 ? -1 : 1) * (hy + 2),
      rx: 5 + rng() ** 2 * 20, ry: 4 + rng() ** 2 * 9, shear: signed()})
  }
  return {
    id: index, end, cx: (start + end) * .5, hx, hy, cuts,
    radius: 1 + rng() * 4.4, tilt: signed() * 1.35, lift: signed() * 1.9,
    age: rng(), depth: signed() * 1.35, kiln: signed(), tint: signed(),
    iron: signed(), fire: rng() ** 4, crease: signed() * .65, strata: rng() * 2,
    split: rng() < .24, line: signed() * hx * .8, dir: rng() < .5 ? 1 : -1,
    drift: signed() * .48, length: 13 + rng() * hy * 2.4
  }
}

function layout(seed: number, w: number, h: number) {
  const rows = 2 * Math.max(1, Math.round(h / 152)), cols = Math.max(1, Math.round(w / 250))
  const step = w / cols, pitch = h / rows
  let count = 0
  const courses = Array.from({ length: rows }, (_, j) => {
    const random = stream(seed, 'row/' + j)
    const shift = (j % 2) * .5 * step + step * (.18 + (random() - .5) * .17)
    const joints: number[] = []
    for (let i = 0; i < cols; i++) {
      const start = i * step + (i ? (random() - .5) * 24 : 0)
      joints.push(start)
      if (random() < .085) joints.push(start + step * (.42 + .16 * random()))
    }
    const units = joints.map((start, i) =>
      makeUnit(seed, j + '/' + i, ++count, start, joints[i + 1] ?? w, pitch))
    return { shift, units }
  })
  return { courses, pitch, count }
}

// Generate unlit reflectance and millimetre-scale structure separately.
// The colours below are linear RGB. Height is converted to metres on output.
export default function generate(ctx: Context): Surface {
  const { width, height, seed, sizeM, params } = ctx
  const w = sizeM[0] * 1000, h = sizeM[1] * 1000
  const { courses, pitch, count } = layout(seed, w, h)
  const mortarWetness = sat(params.mortarWetness ?? .38)
  const filmAmount = sat(params.filmAmount ?? .55)
  const wear = sat(params.wear ?? .66)
  const n = width * height, plane = () => new Float32Array(n)
  const baseColorLinear = new Float32Array(3 * n)
  const heightM = plane(), metallic = plane(), roughness = plane()
  const brickId = plane(), mortar = plane(), chips = plane(), film = plane()
  const pixel = Math.max(w / width, h / height)
  const aa = Math.max(.62, pixel * .55)

  // Taper subpixel features in previews without changing the layout.
  const band = (mm: number) => smooth(.25, 1.35, mm / pixel)
  const fineWeight = band(2.1), midWeight = band(4.3)
  const field = (name: string, dx: number, dy = dx) =>
    lattice(seed, name, Math.max(1, Math.round(w / dx)), Math.max(1, Math.round(h / dy)))
  const sag = field('sag', 440, 135), bow = field('bow', 138, 246)
  const kinks = field('kinks', 34, 45), creep = field('creep', 63, 30)
  const age = field('age', 170, 85), seepage = field('seepage', 185, 212)
  const run = field('rivulets', 17, 107), soot = field('soot', 95, 130)
  const pigment = field('pigment', 38, 21), distortion = field('distortion', 20, 13)
  const grain = field('grain', 5.4, 4.1), firing = field('firing', 14, 9)
  const speck = field('aggregate', 1.31), binder = field('binder', 2.28)
  const chisel = field('chisel', 7.3, 6.1), salt = field('salt', 24, 20)
  const dryClay = field('dry-clay', 10, 2.6), crease = field('crease', 49, 7)
  const sealer = field('sealer', 76, 62)
  const clinkerRidges = field('clinker ridges', 28, 3.8)
  const damp = field('damp', 80, 85), deposit = field('deposits', 9.5)
  const abrasion = field('abrasion', 3.3), pores = field('pores', 2.75)

  for (let j = 0, i = 0; j < height; j++) {
    const v = (j + .5) / height
    for (let ix = 0; ix < width; ix++, i++) {
      const u = (ix + .5) / width
      const broad = sag(u, v), crooked = bow(u, v)
      const warp = kinks(u, v), skew = creep(u, v)
      const uvx = u + (warp * 5 + skew * 2) / w
      const uvy = v + (skew * 4 - warp * 2) / h
      const detail = grain(uvx, uvy), rake = chisel(uvx, uvy)
      const grit = speck(u, v) * fineWeight, dust = binder(u, v) * fineWeight
      // Resolve ownership before filtering shading detail. A preview must not
      // reassign pixels to a different brick just because its texels are larger.
      const unfilteredPits = abrasion(uvx, uvy)
      const pits = unfilteredPits * midWeight
      const kiln = firing(uvx, uvy), lump = distortion(uvx, uvy)
      const localClay = age(uvx, uvy)
      const precip = seepage(u + .04 * crooked, v + .02 * localClay), grime = soot(uvx, uvy)
      const flow = run(u + (crooked * 5 + warp * 1.1 + 1.5 * kiln + localClay * 7) / w, v)
      const wetPatch = damp(uvx + .014 * localClay, uvy + .012 * crooked)
      const mixClay = pigment(uvx, uvy)

      // Joints wander together in wall space. Extra brick-local tilt and
      // missing material cannot move a brick beyond its allotted course.
      const sy = wrap(v * h + .31 * pitch + broad * 6.7 + skew * 2.2 +
        lump * 1.35 + detail * .7 + unfilteredPits * .44, h)
      const row = Math.floor(sy / pitch), course = courses[row]!
      const sx = wrap(u * w + course.shift + crooked * 6 + warp * 2.5 +
        kiln * 1.3 + rake * .69 + unfilteredPits * .55, w)
      const units = course.units
      let k = 0
      while (k + 1 < units.length && sx >= units[k]!.end) k++
      const unit = units[k]!
      const x = sx - unit.cx
      const y = sy - (row + .5) * pitch - unit.tilt * x / unit.hx
      const dx = Math.abs(x), dy = Math.abs(y)
      const box = -roundedBox(x, y, unit.hx, unit.hy, unit.radius)
      const crumbles = .64 * detail + .74 * rake + .53 * dust + .54 * pits
      let fracture = 60
      if (box > -3 && (unit.hy - dy < 24 || unit.hx - dx < 18)) {
        for (let c = 0; c < unit.cuts.length; c++) {
          const cut = unit.cuts[c]!
          const py = y - cut.y, px = x - cut.x + py * cut.shear
          const ax = Math.abs(px) / cut.rx, ay = Math.abs(py) / cut.ry
          const polygon = Math.max(ax, ay, (ax + ay) * .71)
          fracture = Math.min(fracture, (polygon - 1) * Math.min(cut.rx, cut.ry))
        }
      }
      fracture += 1.5 * crumbles + 1.7 * kiln + .83 * lump + (0.66 - wear) * 13
      const lip = box + crumbles - (unit.age * .96 + .22) * Math.max(0, kiln + .33 * lump)
      // Remaining spalled brick can be visible below the fracture plane.
      const signed = Math.min(lip, fracture + 2.1)
      const core = smooth(-aa, aa, signed)
      const joint = 1 - core
      const chip = core * (1 - smooth(-1.5, 2.3, fracture))
      const border = 1 - smooth(0, 12, lip)
      const firingLine = y + (unit.crease * x + mixClay * 7.5) * .18 + unit.strata * pitch
      const grainY = (firingLine + lump * 1.7 + rake * .5) / h
      const pressed = dryClay(u, grainY) * midWeight
      const fold = crease(u, grainY)
      let crack = 0
      if (unit.split && core > 0) {
        const along = unit.hy - y * unit.dir
        const line = x - unit.line + unit.drift * along + 6 * skew + 3.6 * lump + 1.72 * rake + .57 * pits
        const crackWidth = sat(1 - along / unit.length)
        crack = crackWidth * (1 - smooth(.04, aa * .84 + 1.1 * crackWidth, Math.abs(line)))
      }
      const coarsePore = smooth(.51, .84, detail * .57 + rake * .49 + pits * .43 + kiln * .21)
      const voids = smooth(.53, .89, pores(uvx, uvy) + .24 * detail + .19 * grit) * fineWeight
      const furrow = clinkerRidges(uvx, grainY + pressed * 1.2 / h)
      const striae = smooth(.27, .8, furrow - .31 * pressed + .24 * kiln) * unit.age ** 2 * midWeight
      const clinker = smooth(.29, .73, -.66 * lump - .52 * kiln - .22 * detail - .29 * pits)
      const glaze = sealer(uvx + .008 * mixClay, uvy + .013 * warp)
      const saltBloom = salt(uvx, uvy)
      const residue = deposit(uvx, uvy)
      // Mineral bloom is patchy and favours grain boundaries near old joints.
      const lime = smooth(.37, .84, .49 * saltBloom + .32 * residue + .21 * border +
        .21 * precip + .18 * grime + .21 * pits + .18 * grit)
      const stain = smooth(.21, .83, .47 * grime + .3 * flow + .31 * wetPatch + .19 * precip + .23 * kiln + .1 * pits)
      const dampness = smooth(-.6, .78, .14 * flow + .36 * wetPatch + .22 * kiln +
        .16 * precip + .18 * glaze + .14 * detail + .18 * border + .17 * localClay)
      const filmSignal = .46 * wetPatch + .42 * glaze + .18 * precip + .39 * flow +
        .14 * kiln + .1 * detail - .12 * border + (filmAmount - .55) * 1.8
      const water = smooth(.26, .58, filmSignal) * smooth(0, .3, filmAmount) * (1 - .7 * coarsePore) * (1 - .49 * voids)
      brickId[i] = unit.id / count
      mortar[i] = joint
      chips[i] = chip
      film[i] = core * water

      // Cross section: recessed irregular mortar, battered bevel, high fired skin.
      // The joint height never references a per-unit attribute, so it is
      // continuous through cell boundaries, including the tile edges.
      const sand = .45 * rake + .28 * detail + .21 * dust + .35 * grit + .22 * pits
      const jointZ = -3.65 + .76 * wetPatch + .93 * mixClay + .65 * kiln +
        1.02 * sand - .73 * coarsePore - .59 * voids
      const texture = .34 * lump + .28 * fold + .17 * pressed + .18 * detail + .18 * rake +
        .13 * pits + .11 * dust + .073 * grit - .93 * coarsePore - .47 * voids - .5 * clinker
      const brickZ = 2.15 + unit.lift + unit.depth * x / unit.hx + .77 * localClay +
        .55 * mixClay + (.6 + .69 * unit.age) * texture - .86 * striae - 2.2 * crack
      const bevel = smooth(-1.6, 4.6 + unit.age * 2.9, lip)
      const damaged = smooth(-2.3, 4.6 + unit.age * 1.5, fracture + .58 * pits)
      const rise = Math.min(bevel, damaged)
      heightM[i] = mix(jointZ, brickZ, rise) * .001

      // Fired clay colour separates iron/temperature, pores, exposed interior
      // and leaching. No light direction or cavity darkening is baked into RGB.
      const iron = unit.iron * .78 + .42 * localClay + .5 * kiln
      const grade = .21 * unit.kiln + .084 * localClay + .105 * mixClay +
        .094 * kiln + .075 * detail + .074 * dust + .096 * grit + .064 * pits +
        .09 * pressed + .065 * fold + .064 * lump - .19 * striae
      const flash = sat(unit.fire * .74 + .31 * clinker + .16 * glaze - .17 * mixClay)
      const exposed = sat(chip + .41 * border * smooth(-.8, .47, saltBloom))
      const ironSpot = smooth(.33, .73, -.39 * residue - .39 * saltBloom - .33 * rake - .36 * dust)
      const surfaceValue = Math.max(.16, 1 + grade + .16 * exposed - .27 * coarsePore -
        .29 * voids - .43 * crack - .16 * clinker - .26 * ironSpot)
      const reflectance = surfaceValue * (1 - .22 * dampness - .093 * water) * (1 - .21 * stain)
      const fleck = smooth(.68, .95, grit + .19 * pits) * .18
      const pale = sat(lime * (.31 + .17 * border) + fleck + .11 * exposed)
      const bR = mix(.324 + .046 * unit.tint + .04 * iron, .128, flash)
      const bG = mix(.108 + .022 * unit.tint - .022 * iron, .063, flash)
      const bB = mix(.063 + .011 * unit.tint - .012 * iron, .047, flash)
      const clayR = mix(bR, .49, pale) * reflectance
      const clayG = mix(bG, .37, pale) * reflectance
      const clayB = mix(bB, .26, pale) * reflectance
      const substrate = sat(.765 + .088 * grit + .044 * rake + .081 * clinker + .076 * chip -
        .149 * dampness - .067 * flash - .044 * fold + .07 * coarsePore)
      const clayRough = mix(substrate, .327 + .019 * rake + .024 * lump + .021 * pits, water)

      // Changing mortarWetness is deliberately local to the joint mask.
      const absorbed = sat(mortarWetness * (.87 + .21 * wetPatch + .18 * flow + .11 * precip))
      const pebble = smooth(.43, .8, .58 * grit + .39 * detail + .34 * pits)
      const mortarValue = Math.max(.16, 1 + .58 * sand + .16 * mixClay + .12 * grime +
        .13 * localClay - .33 * coarsePore - .29 * voids + .32 * lime - .15 * stain + .64 * pebble)
        * (1 - .63 * absorbed)
      const mortarRough = sat(.85 - .35 * absorbed + .103 * sand + .07 * voids)
      baseColorLinear[i * 3] = sat(mix(clayR, .238 * mortarValue, joint))
      baseColorLinear[i * 3 + 1] = sat(mix(clayG, .203 * mortarValue, joint))
      baseColorLinear[i * 3 + 2] = sat(mix(clayB, .165 * mortarValue, joint))
      roughness[i] = mix(clayRough, mortarRough, joint)
    }
  }
  return { baseColorLinear, heightM, metallic, roughness, debug: { brickId, mortar, chips, film } }
}

