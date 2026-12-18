type Context = { width: number, height: number, seed: number, params: Record<string, number> }

export const families = [
  ['lacquer', .76, .82, .86, .21, .03, .12],
  ['carbon-weave', .026, .030, .034, .32, .15, .89],
  ['brushed-metal', .66, .71, .78, .26, .93, .23],
  ['anodized', .15, .33, .54, .32, .76, .19],
  ['heat-alloy', .53, .48, .47, .27, .91, .23],
  ['matte-rubber', .017, .020, .024, .72, .01, .34],
  ['copper', .89, .44, .24, .29, .94, .21],
  ['brass', .84, .58, .20, .25, .90, .20],
  ['enamel', .09, .13, .19, .24, .02, .13],
  ['insulation', .78, .71, .52, .91, 0, .41],
  ['wood-longitudinal', .43, .22, .086, .51, 0, .62]
] as const

export default function generate({ width, height, seed, params }: Context) {
  const family = params.family ?? 0, recipe = families[family]
  if (!recipe) throw Error(`Unknown family: ${family}`)
  const { red = recipe[1], green = recipe[2], blue = recipe[3], rough = recipe[4], metal = recipe[5], grain = recipe[6], gain = 1 } = params
  const count = width * height, tau = Math.PI * 2
  const baseColorLinear = new Float32Array(count * 3), roughness = new Float32Array(count)
  const metallic = new Float32Array(count), heightM = new Float32Array(count)
  const clamp = (value: number) => Math.max(0, Math.min(1, value))
  const noise = (index: number) => {
    let bits = Math.imul(index + seed, 0x45d9f3b)
    bits = Math.imul(bits ^ (bits >>> 16), 0x45d9f3b)
    return ((bits ^ (bits >>> 16)) >>> 0) / 4294967296 - .5
  }
  for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
    const index = row * width + col, across = (col + .5) / width, down = (row + .5) / height
    const fine = noise(index), lathe = noise(row + count), cross = noise(col + count * 2)
    const flow = Math.sin(tau * (across * 3 + down * 2)) * .5 + Math.cos(tau * (across * 2 - down * 5)) * .3
    let relief = fine, gloss = fine, tone = fine, depth = .000004, tint = 0
    if (family === 0 || family === 8) {
      const pearl = (fine + .5) ** 11
      relief = .25 * fine + .4 * flow
      tone = (family === 0 ? pearl * .24 : fine * .10) + flow * .05
      gloss = family === 0 ? pearl * .6 : relief * .65
    } else if (family === 1) {
      const warp = (across + down) * 10, weft = (across - down + 1) * 10
      const over = (Math.floor(warp) - Math.floor(weft) + 40) % 4 < 2
      const bundle = over ? warp : weft
      const crown = Math.sin(Math.PI * (bundle - Math.floor(bundle))) ** .55
      const tow = Math.sin(tau * 4 * bundle) * .12 + fine * .29
      relief = crown * .83 + tow * .21
      tone = (over ? .49 : -.28) * crown + tow - .43 * (1 - crown)
      gloss = tone * -.65 + fine * .3; depth = .000065
    } else if ([2, 3, 6, 7].includes(family)) {
      const toolMark = lathe * .82 + fine * .25 + Math.sin(tau * down * 45) * .1
      relief = family === 3 ? .55 * fine + .1 * toolMark : toolMark
      gloss = relief; tone = relief * .42; depth = family === 3 ? .000004 : .000009
    } else if (family === 4) {
      tint = Math.sin(tau * across + .4 * flow) * .19
      relief = cross * .45 + fine * .46; gloss = relief; tone = relief * .33 + flow * .21
    } else if (family === 9) {
      const fibre = Math.sin(tau * (down * 32 + across * 7 + flow * .6)) * Math.cos(tau * (across * 27 - down * 3))
      relief = .57 * fine + .38 * fibre + .32 * flow; tone = relief * .52; depth = .00044
    } else if (family === 10) {
      const growth = down * 12 + .19 * Math.sin(across * tau + Math.sin(tau * down * 3)) + .08 * flow
      const ring = Math.sin(tau * growth), pore = Math.cos(tau * 7 * growth)
      relief = ring * .26 + lathe * .31 + pore * .12 + fine * .22
      tone = .37 * ring + .17 * pore + .26 * lathe + .09 * fine
      depth = .000056; gloss = -tone * .6
    } else {
      relief = fine + .16 * flow; tone = fine * .8 + flow * .14; depth = .000023
    }
    if (family === 0) {
      const seam = (phase: number) => Math.max(0, 1 - Math.abs(phase - Math.round(phase)) * 256)
      const joint = Math.max(seam(down), .55 * seam(across + (down > .5 ? .25 : 0)), .32 * seam(down * 2))
      tone -= 1.4 * joint
      relief = relief * .085 + lathe * .017 - joint
      gloss += .6 * joint
      depth = .0024
    } else if (family === 2 || family === 6) {
      depth = family === 2 ? .00032 : .00012
    } else if (family === 4) depth = .00015
    const scale = gain * (1 + grain * tone)
    baseColorLinear[index * 3] = clamp(red * scale * (1 + tint))
    baseColorLinear[index * 3 + 1] = clamp(green * scale * (1 - .25 * Math.abs(tint)))
    baseColorLinear[index * 3 + 2] = clamp(blue * scale * (1 - tint * 1.65))
    heightM[index] = depth * relief
    roughness[index] = Math.min(.98, Math.max(.04, rough + gloss * .12))
    metallic[index] = clamp(metal)
  }
  return { baseColorLinear, roughness, metallic, heightM }
}
