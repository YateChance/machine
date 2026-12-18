import { tube } from '../solids.js'
import { travel } from '../kin.js'

const horizontal = [Math.PI / 2, 0, 0]
const across = [0, Math.PI / 2, 0]
const late = vector => travel(vector, .46, 1)

export async function crate({ part, add, box, cyl, rivet, rod, model }) {
  const floor = part('lower-pan', [0, 0, 0], null, true)
  box(floor, 'oliveDark', [0, 12, 0], [680, 380, 24], 31, 5, 0, horizontal)
  for (const sign of [-1, 1]) box(floor, 'blackened', [sign * 195, 10, 190.8], [65, 15, 2], 2, 1)
  const body = part('drawn-shell', [late([0, 33, 0])])
  box(body, 'olive', [0, 159, 0], [680, 380, 270], 31, 3, 13, horizontal)
  for (const sign of [-1, 1]) {
    for (const end of [-1, 1]) {
      box(body, 'olive', [end * 144, 155, sign * 196], [28, 224, 17], 11, 7.5)
      box(body, 'olive', [end * 271, 160, sign * 196], [28, 169, 17], 11, 7.5)
      box(body, 'olive', [end * 342, 156, sign * 112], [155, 21, 11], 8, 4.8, 0, [0, Math.PI / 2, Math.PI / 2])
    }
    for (const height of [54, 256]) box(body, 'olive', [0, height, 194 * sign], [288, 24, 13], 11, 6)
    box(body, 'oliveLight', [0, 283, sign * 190], [302, 12, 8], 5.8, 3.4)
    box(body, 'oliveLight', [sign * 340, 283, 0], [315, 12, 8], 5.8, 3.4, 0, across)
    for (const height of [76, 244]) box(body, 'olive', [sign * 342, height, 0], [232, 24, 12], 10, 5.9, 0, across)
    rod(body, 'oliveLight', [sign * 118, 25, -190], [sign * 118, 291, -190], 2.1)
  }
  const gasket = part('compression-seal', [late([0, 91, 0])], 'lid')
  box(gasket, 'rubber', [0, 297, 0], [680, 380, 6], 31, 1.5, 12, horizontal)
  const lid = part('hinged-cover', [late([0, 183, 0])], 'lid')
  box(lid, 'olive', [0, 336, 0], [684, 384, 72], 32, 5, 13, horizontal)
  box(lid, 'oliveLight', [0, 377, 0], [684, 384, 10], 32, 4.7, 0, horizontal)
  box(lid, 'oliveDark', [0, 365, 0], [635, 330, 16], 29, 4, 12, horizontal)
  for (const sign of [-1, 1]) {
    for (const position of [174, 234]) box(lid, 'oliveLight', [sign * position, 386, 0], [33, 341, 15], 15, 6.4, 0, horizontal)
    box(lid, 'oliveLight', [0, 338, sign * 195], [276, 37, 15], 16, 6)
    box(lid, 'oliveLight', [sign * 345, 338, 0], [183, 36, 14], 15, 6, 0, across)
  }
  for (const [index, [side, end]] of [[-1, -1], [-1, 1], [1, -1], [1, 1]].entries()) {
    for (const top of [false, true]) {
      const cover = top ? 183 : 33
      const shift = [travel([side * 48, 0, end * 54], 0, .47), late([0, cover, 0])]
      const guard = part(`${top ? 'cap' : 'foot'}-protector-${index}`, shift, top ? 'lid' : null)
      const height = top ? 348 : 37, depth = top ? 192 : 190
      box(guard, 'oliveLight', [292 * side, height, (depth + 5) * end], [86, 60, 10], 12, 3)
      box(guard, 'oliveLight', [(depth + 155) * side, height, 153 * end], [72, 60, 10], 12, 3, 0, across)
      box(guard, 'oliveLight', [339 * side, height, (depth + 4) * end], [18, 58, 13], 7, 3, 0, [0, side * end * .73, 0])
      for (const delta of [-24, 22]) rivet(guard, [(287 + delta) * side, height, end * (depth + 10)], end < 0 ? 'z-' : 'z', 1.4, 'rim')
      rivet(guard, [side * (depth + 160), height, 144 * end], side < 0 ? 'x-' : 'x', 1.35, 'rim')
    }
  }
  for (const [index, sign] of [-1, 1].entries()) {
    const center = sign * 202
    const fixed = part(`strap-hinge-${index}`, [travel([0, 0, -65], .31, .52), late([0, 33, 0])])
    const rotating = part(`moving-leaf-${index}`, [travel([0, 0, -110], .31, .52), late([0, 183, 0])], 'lid')
    box(fixed, 'blackened', [center, 263, -195.5], [87, 48, 11], 6, 2)
    box(rotating, 'blackened', [center, 340, -197], [87, 46, 10], 6, 2)
    for (const side of [-1, 1]) {
      rivet(fixed, [center + side * 28, 261, -201], 'z-', 1.2)
      rivet(rotating, [center + side * 28, 340, -202], 'z-', 1.2)
    }
    for (const roll of [-2, -1, 0, 1, 2]) {
      const moving = Math.abs(roll) === 1, owner = moving ? rotating : fixed
      const position = center + roll * 17.6
      cyl(owner, 'tin', [position, 302, -215], 10, 16.9, 'x', 36, .65, 4.75)
      rod(owner, 'blackened', [position, moving ? 323 : 281, -199], [position, moving ? 308 : 296, -213], 5, 12)
    }
    const pin = part(`hinge-pin-${index}`, [travel([sign * 154, 0, 0], 0, .3), travel([0, 33, -93], .35, 1)])
    const pinMesh = cyl(pin, 'steel', [center, 302, -215], 4.5, 88, 'x', 32, .3)
    cyl(pin, 'tin', [center + sign * 46, 302, -215], 7.6, 4, 'x', 28, .55)
    for (const host of [fixed, rotating]) {
      host.blockedBy.push(pin.instanceId)
      model.coaxialInsertPairs.push({ host: host.instanceId, pin: pin.instanceId, boreRadius: 4.75, pinRadius: 4.5, insertionDepth: 88, axisLocal: [1, 0, 0], withdrawalSign: sign, pinMesh })
    }
    const mount = part(`catch-base-${index}`, [travel([0, 0, 55], .21, .54), late([0, 33, 0])])
    box(mount, 'blackened', [center, 224, 197.5], [68, 109, 15], 7, 2.4)
    box(mount, 'gunmetal', [center, 226, 207], [55, 90, 5], 5, 2)
    for (const side of [-1, 1]) {
      rivet(mount, [center + side * 24, 181, 205], 'z', .85)
      box(mount, 'tin', [center + side * 21, 262, 221], [6, 24, 34], 2.6, 1.3)
      cyl(mount, 'rim', [center + side * 22, 265, 238], 8.6, 7.5, 'x', 28, .8)
    }
    const hook = part(`keeper-${index}`, [travel([0, 0, 61], .21, .54), late([0, 183, 0])], 'lid')
    box(hook, 'blackened', [center, 342, 198], [64, 62, 12], 7, 1.7)
    box(hook, 'tin', [center, 331, 214], [43, 15, 21], 5, 2.3)
    box(hook, 'steel', [center, 337, 226], [43, 19, 5], 3, 1.9)
    box(hook, 'tin', [center, 343, 231.35], [39, 8, 5.7], 2.5, 1.2)
    for (const side of [-1, 1]) rivet(hook, [center + side * 19, 359, 204], 'z', .91)
    const handle = part(`over-center-lever-${index}`, [travel([0, 0, 146], 0, .5), late([0, 33, 0])], 'lever')
    cyl(handle, 'steel', [center, 265, 238], 8.5, 36.3, 'x', 32)
    box(handle, 'steel', [center, 227, 238], [34, 74, 12], 5, 3)
    box(handle, 'blackened', [center, 227, 244], [24, 48, 4], 4, 1.5)
    box(handle, 'tin', [center, 197, 242], [35, 14, 13], 5, 2.5)
    for (const level of [193, 197, 201]) cyl(handle, 'polished', [center, level, 248.2], .86, 26, 'x', 16, .3)
    const bail = part(`spring-bail-${index}`, [travel([0, 0, 195], 0, .5), late([0, 33, 0])], 'bail')
    const arc = [[-29.5, 265], [-29.5, 278], [-29.5, 320], [-29.5, 336], [-27, 342], [-20, 344], [0, 344], [20, 344], [27, 342], [29.5, 336], [29.5, 320], [29.5, 278], [29.5, 265]]
    add(bail, tube(arc.map(([across, height]) => [center + across, height, 238]), 3.6, 80, 14), 'polished')
    for (const side of [-1, 1]) cyl(bail, 'steel', [center + side * 29.5, 265, 238], 6.5, 7, 'x', 24)
    const socket = part(`handle-cleat-${index}`, [sign * 68, 33, 0])
    box(socket, 'oliveDark', [sign * 345, 201, 0], [170, 54, 10], 8, 2.2, 0, across)
    for (const side of [-1, 1]) {
      rivet(socket, [sign * 350, 205, side * 71], sign < 0 ? 'x-' : 'x', 1.2)
      box(socket, 'tin', [sign * 356, 204, side * 44], [24, 28, 12], 4, 2, 0, across)
    }
    const loop = part(`folding-handle-${index}`, [sign * 122, 33, 0], sign < 0 ? 'handleLeft' : 'handleRight')
    for (const side of [-1, 1]) cyl(loop, 'blackened', [sign * 368.1, 204, side * 50], 6, 24, 'z', 28, .3)
    const handlePath = [[-61.9, 204], [-68, 202], [-73, 194], [-73, 143], [-66, 134], [-54, 132], [55, 132], [66, 134], [73, 143], [73, 194], [68, 202], [61.9, 204]]
    add(loop, tube(handlePath.map(([depth, height]) => [sign * 368.1, height, depth]), 6, 74, 14), 'blackened')
    cyl(loop, 'hose', [sign * 368.1, 131.4, 0], 9, 93, 'z', 32)
  }
}
