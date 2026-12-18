import generate from '../templates/pbr-generate.template.ts'

export default function surface(context: Parameters<typeof generate>[0]) {
  const { width, height, seed, params } = context
  const field = generate(context)
  if (![4, 9, 10].includes(params.family)) return field
  function noise(across: number, down: number, cols: number, rows: number) {
    const hash = (col: number, row: number) => {
      let bits = Math.imul(((col % cols + cols) % cols) + 32749 * ((row % rows + rows) % rows) + seed, 1597334677)
      bits = Math.imul(bits ^ (bits >>> 16), 2246822519)
      return ((bits ^ (bits >>> 15)) >>> 0) / 4294967296 - .5
    }
    const col = Math.floor(across * cols), row = Math.floor(down * rows)
    const mix = (first: number, last: number, weight: number) => first + (last - first) * weight * weight * (3 - 2 * weight)
    const blend = (line: number) => mix(hash(col, line), hash(col + 1, line), across * cols - col)
    return mix(blend(row), blend(row + 1), down * rows - row)
  }
  for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
    const index = row * width + col, along = col / width, across = row / height
    const fine = noise(along, across, width, height)
    let tone, depth
    if (params.family === 10) {
      let warp = across + .028 * noise(along, across, 3, 5) + .006 * noise(along, across, 7, 16)
      let knots = 0
      for (const [center, level, scale] of [[.27,.76,1], [.74,.25,.61], [.46,.52,.38]]) {
        const delta = across - level, distance = Math.hypot((along - center) * .49, delta) / scale
        warp -= .8 * delta * Math.exp(-distance * distance * 270)
        knots += Math.exp(-distance * distance * 1650) * (.52 + .33 * Math.cos(600 * distance))
      }
      const latewood = Math.pow(.5 + .5 * Math.sin(2 * Math.PI * (warp * 36 + noise(along, warp, 2, 16) * 4)), 6)
      const pore = noise(along, warp, 90, 900), fibre = noise(along, warp, 9, 376)
      tone = .11 - .34 * latewood + .66 * fibre + .61 * pore + .34 * fine + .35 * noise(along, warp, 4, 46) - knots
      depth = .000105 * (tone - .6 * latewood + pore)
    } else if (params.family === 9) {
      const thread = (coord: number) => Math.sin(Math.PI * 72 * coord)
      const warp = thread(along), weft = thread(across)
      const crown = Math.abs(warp * weft) + .22 * (warp * weft > 0 ? Math.abs(warp) : Math.abs(weft))
      tone = (crown - .56) * .45 + .34 * fine + .28 * noise(along, across, 8, 9)
      depth = .00026 * (crown + .33 * fine)
    } else {
      tone = .32 * fine + .36 * noise(along, across, 145, 145) + .23 * noise(along, across, 48, 48)
      depth = .000038 * tone
    }
    const value = Math.min(.89, Math.max(.055, .48 * (1 + tone * params.grain)))
    field.baseColorLinear.fill(value, index * 3, index * 3 + 3)
    field.heightM[index] = depth
    field.roughness[index] = Math.min(.99, params.rough - .12 * tone)
  }
  return field
}
