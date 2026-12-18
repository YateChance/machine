import type {Context, Surface} from './kit.ts'

export default function generate(ctx: Context): Surface {
  const {width, height, seed, params} = ctx
  const count = width * height
  const baseColorLinear = new Float32Array(count * 3)
  const roughness = new Float32Array(count)
  const metallic = new Float32Array(count)
  const heightM = new Float32Array(count)
  const {kind, value, relief, finish, metal, red, green, blue} = params
  const wave = (phase: number) => Math.cos(phase * Math.PI * 2)
  const frac = (phase: number) => phase - Math.floor(phase)
  const hash = (col: number, row: number) => {
    let word = Math.imul(col + seed, 18994163) ^ Math.imul(row, 102479)
    word = Math.imul(word ^ (word >>> 16), 0x45d9f3b)
    return ((word ^ (word >>> 17)) >>> 0) / 4294967296 - .5
  }
  for (let index = 0; index < count; index++) {
    const across = (index % width + .5) / width
    const down = (Math.floor(index / width) + .5) / height
    const horizontal = frac(across * 2)
    const vertical = frac(down * 2)
    const grain = hash(Math.floor(horizontal * 256), Math.floor(vertical * 256))
    const drift = wave(horizontal * 3 + vertical) * wave(vertical * 4 - horizontal)
    const feed = wave(horizontal * 78 + .12 * wave(vertical * 3))
    let field = 0, albedo = 1, gloss = 0
    if (kind === 0) {
      const pits = grain * grain - .081
      field = .19 * feed + grain - pits * 2
      albedo += .09 * grain + .016 * drift
      gloss = .102 * grain - .014 * feed
    } else if (kind === 1) {
      const cutter = wave(vertical * 94 + wave(horizontal) * .28)
      const scuff = Math.max(0, wave(vertical * 17 + horizontal) - .96) * Math.max(0, drift)
      field = .38 * cutter + .46 * grain - scuff * 4
      albedo += grain * .058 + cutter * .025 + scuff * 4
      gloss = grain * .052 + cutter * .028 - scuff
    } else if (kind === 2) {
      const warp = horizontal * 12 + .5, weft = vertical * 12 + .5
      const over = (Math.floor(warp) - Math.floor(weft) + 16) % 4 < 2
      const cross = over ? warp : weft
      const tow = Math.sin(frac(cross) * Math.PI) ** .65
      const filament = wave(cross * 7)
      field = .68 * tow + .07 * filament + grain * .028
      albedo = (.47 + .72 * tow + .065 * filament) * (over ? 1.36 : .68)
      gloss = (over ? -.032 : .021) - tow * .02 + grain * .036
    } else if (kind === 3) {
      const turn = wave(93 * horizontal + .3 * wave(vertical * 2))
      const oxide = Math.max(0, drift) * .057
      field = .38 * turn + .17 * feed + grain * .31
      albedo += .024 * turn - oxide + .04 * grain
      gloss = .023 * turn + oxide * .72 + grain * .034
    } else if (kind === 4) {
      const row = Math.floor(vertical * 8)
      const arc = frac(horizontal * 7 + (row % 2) * .5) - .5
      const scrape = Math.max(0, 1 - Math.abs(frac(vertical * 8) - .27 - arc * arc * 1.8) * 4) * (1 - 4 * arc * arc)
      field = grain * .8 + drift * .17 - scrape * .44 + .09 * feed
      albedo += drift * .05 - .052 * scrape + grain * .15
      gloss = grain * .10 + drift * .02 - scrape * .05
    } else {
      const dimple = (1 - wave(16 * (horizontal + vertical))) * (1 - wave(16 * (horizontal - vertical))) / 4
      field = -Math.sqrt(dimple) + .06 * grain
      albedo += .08 * grain - dimple * .25
      gloss = .05 * grain + dimple * .056
    }
    const intensity = value * albedo
    baseColorLinear.set([red * intensity, green * intensity, blue * intensity], 3 * index)
    roughness[index] = finish + gloss
    metallic[index] = metal
    heightM[index] = field * relief * 1e-6
  }
  return {baseColorLinear, roughness, metallic, heightM}
}
