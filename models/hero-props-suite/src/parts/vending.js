import * as THREE from 'three'
import { panel, turn, cut, cable, tube, roundPoints, torus, vec } from '../solids.js'
import { travel, rad } from '../kin.js'

const face = shift => [0, 0, shift]
const side = [0, Math.PI / 2, 0]
const level = [Math.PI / 2, 0, 0]
const left = [-1, 0, 0]

function corrugation(owner, add, start, end, radius, slack) {
  const head = vec(start), tail = vec(end), span = head.distanceTo(tail)
  const guide = Math.min(span * .2, Math.max(radius * 6, 50))
  const lead = new THREE.Vector3(-guide, 0, 0)
  const mid = head.clone().lerp(tail, .5).add(lead)
  mid.y -= span * Math.sqrt(slack) * .65
  const curve = new THREE.CatmullRomCurve3([head, head.clone().add(lead), mid, tail.clone().add(lead), tail])
  const rings = Math.round(curve.getLength() / 10)
  for (let index = 1; index < rings; index++) {
    const ratio = index / rings
    const rotation = new THREE.Quaternion().setFromUnitVectors(vec([0, 0, 1]), curve.getTangentAt(ratio))
    add(owner, torus(radius - .4, 2.1, 16, 6), 'gunmetal', curve.getPointAt(ratio).toArray(), rotation)
  }
}

export async function vending({ part, box, add, cyl, rivet, ring, hex, model }) {
  for (const [index, [across, depth]] of [[-374, 269], [374, 269], [-374, -269], [374, -269]].entries()) {
    const pad = part(`foot-${index}`, [0, 0, 0], null, true)
    box(pad, 'rubber', [across, 11, depth], [101, 98, 22], 13, 4, 0, level)
    box(pad, 'tin', [across, 34, depth], [100, 96, 24], 9, 4, 0, level)
    cyl(pad, 'blackened', [across, 55, depth], 37, 18, 'y', 8)
  }
  const body = part('rolled-case', [0, 52, 0])
  box(body, 'cabinet', [0, 819, -10], [900, 1510, 640], 32, 6, 28)
  const rear = part('service-back', [0, 52, -130])
  box(rear, 'cabinet', [0, 819, -342], [900, 1510, 24], 32, 6)
  box(rear, 'edge', [0, 899, -356], [778, 1145, 8], 23, 3, 14)
  box(rear, 'cavity', [0, 778, -330], [790, 1330, 8], 24, 2)
  for (const height of [260, 1380]) {
    box(rear, 'blackened', [0, height, -360], [580, 125, 15], 7, 3)
    for (let index = -3; index <= 3; index++) box(rear, 'edge', [0, height + index * 16, -369], [558, 7, 12], 2.6, 2.5, 0, [.37, 0, 0])
  }
  for (const across of [-405, 405]) for (const height of [145, 512, 941, 1446]) rivet(rear, [across, height, -354], 'z-', 1.32)
  const header = part('header-cowling', [0, 189, 0])
  box(header, 'cabinet', [0, 1707, -11], [900, 266, 686], 72, 14)
  box(header, 'edge', [0, 1591, -18], [884, 34, 665], 13, 5)
  box(header, 'gunmetal', [0, 1707, 334], [838, 222, 8], 55, 3)
  const sign = part('recessed-fascia', [0, 189, 73])
  box(sign, 'edge', [0, 1707, 344], [828, 210, 12], 52, 4, 21)
  box(sign, 'cabinet', [0, 1707, 351], [732, 132, 26], 35, 8)
  const glass = part('neon-envelope', [0, 189, 163])
  const outline = roundPoints(780, 171, 37, 15).map(([across, up]) => [across, 1707 + up, 364])
  const path = new THREE.CurvePath()
  for (const [index, point] of outline.entries()) path.add(new THREE.LineCurve3(vec(point), vec(outline[(index + 1) % outline.length])))
  add(glass, tube(path, 7.7, 264, 14, true), 'neon')
  add(glass, tube(path, 10.5, 264, 14, true), 'glassTube')
  for (const [index, [across, height]] of [[-224, 1792.5], [224, 1792.5], [-224, 1621.5], [224, 1621.5], [-390, 1707], [390, 1707]].entries()) {
    const clamp = part(`tube-saddle-${index}`, [0, 189, 235])
    const vertical = index > 3
    const orientation = vertical ? [0, 0, Math.PI / 2] : [0, 0, 0]
    for (const sign of [-1, 1]) {
      const position = [across + (vertical ? 16 * sign : 0), height + (vertical ? 0 : 16 * sign)]
      box(clamp, 'tin', [...position, 363], [27, 6.5, 26], 2.5, 1.3, 0, orientation)
      rivet(clamp, [...position, 379.5], 'z', .55, 'polished')
    }
    box(clamp, 'steel', [across, height, 377.2], [26, 39, 5.3], 2.3, 1.25, 0, orientation)
    box(clamp, 'rubber', [across, height, 380.2], [9, 21, 1.3], .5, .45, 0, orientation)
  }
  const front = part('aperture-door', [0, 52, 169])
  const fascia = await cut(panel(900, 1510, 27, 31, 6), [panel(596, 1030, 70, 44, 1).clone().translate(-92, 185, 0), panel(404, 174, 70, 11, 1).clone().translate(-94, -510, 0)])
  add(front, fascia, 'cabinet', [0, 819, 323.5])
  for (const across of [-433, 413]) for (const height of [129, 443, 898, 1356, 1512]) rivet(front, [across, height, 337], 'z', 1.06)
  box(front, 'blackened', [246, 819, 337.7], [5, 1476, 2], 2.3, .8)
  box(front, 'edge', [0, 102, 339], [837, 13, 7], 4.2, 2)
  const seal = part('window-gasket', [0, 52, 215])
  box(seal, 'rubber', [-92, 1004, 345], [654, 1088, 16], 67, 4, 30)
  const windowpane = part('toughened-glass', [0, 52, 272])
  box(windowpane, 'glass', [-92, 1004, 357], [617, 1051, 8], 48, 2)
  const trim = part('display-reveal', [0, 52, 333])
  box(trim, 'steel', [-92, 1004, 368], [641, 1076, 14], 60, 5, 20)
  box(trim, 'blackened', [-92, 1004, 375], [615, 1051, 5], 52, 1.5, 7)
  for (const [index, across] of [-380, 196].entries()) {
    const lamp = part(`shelf-led-${index}`, [0, 52, 242])
    box(lamp, 'blackened', [across, 1004, 342], [18, 940, 13], 6, 2)
    box(lamp, 'lightStrip', [across, 1004, 349.5], [6, 920, 3], 2.8, .8)
  }
  const can = turn([[0, 3], [25, 3], [27, 0], [30, 0], [31, 1], [32, 5], [35, 9], [36, 14], [36, 126], [35.5, 131], [34, 134], [30, 138], [30, 140], [31, 141], [31, 143], [30, 144], [27.8, 144], [27, 141], [0, 141]], 44)
  const pitch = 2 * rad, back = -325.9, depth = 610
  for (let row = 0; row < 5; row++) {
    const height = 524 + row * 197
    const tray = part(`gravity-tray-${row}`, [0, 52, 47])
    const trayZ = back + depth / 2 * Math.cos(pitch), trayY = height + (226 - trayZ) * Math.tan(pitch) - 6
    box(tray, 'zincDark', [-92, trayY, trayZ], [566, depth, 12], 9, 2.6, 0, [Math.PI / 2 + pitch, 0, 0])
    box(tray, 'tin', [-92, height - 4, 287], [563, 20, 9], 3, 1)
    box(tray, 'polished', [-92, height + 6, 290], [554, 3.6, 6], 1.3, .8)
    for (let col = 0; col < 6; col++) {
      const across = -320 + col * 91.2
      const item = part(`aluminium-can-${row * 6 + col}`, [travel([0, 24, 0], 0, .35), travel([0, 52, 47])])
      const tilt = new THREE.Quaternion().setFromAxisAngle(vec([1, 0, 0]), pitch)
      const at = (up, out = 0) => vec([0, up, out]).applyQuaternion(tilt).add(vec([across, height + .08, 226])).toArray()
      add(item, can, 'can', at(0), tilt)
      add(item, torus(30.3, 1.45, 44, 8), 'polished', at(142.4), [Math.PI / 2 + pitch, 0, 0])
      add(item, torus(26, 1.15, 40, 8), 'tin', at(141), [Math.PI / 2 + pitch, 0, 0])
      box(item, 'steel', at(141.65, -3), [12, 23, 1.6], 5.9, .5, 3.5, [Math.PI / 2 + pitch, 0, 0])
      box(tray, 'blackened', [across, height + 1, 292], [68, 10, 3], 2, .85)
      box(tray, 'steel', [across, height - 4, 294], [37, 7, 3], 1.8, .8)
      ring(tray, 'zincDark', [across, height + 39, 272], 31.5, 3.6, 'z', 40)
      box(tray, 'zincDark', [across, height + 5, 273], [10, 12, 9], 2, .65)
    }
  }
  const controls = part('payment-console', [0, 52, 218])
  box(controls, 'blackened', [331, 989, 345], [143, 522, 16], 18, 5)
  const plate = await cut(panel(134, 510, 12, 13, 3.6), [panel(69, 9, 23, 3, 1).clone().translate(-7, 63, 0)])
  add(controls, plate, 'zinc', [331, 989, 359])
  box(controls, 'tin', [331, 1165, 370], [108, 104, 10], 9, 3, 9)
  box(controls, 'screen', [331, 1165, 366], [90, 86, 2], 5, .9)
  box(controls, 'polished', [324, 1052, 370], [86, 27, 10], 5.2, 2, 8.5)
  for (const height of [750, 1228]) for (const across of [280, 382]) rivet(controls, [across, height, 365], 'z', .61)
  cyl(controls, 'gunmetal', [379, 1052, 370], 9, 10, 'z')
  for (let index = 0; index < 12; index++) {
    const key = part(`key-${index}`, [0, 52, 255])
    const pos = [331 + (index % 3 - 1) * 33, 991 - Math.floor(index / 3) * 32]
    box(key, 'rubber', [...pos, 368], [27, 26, 6], 3.5, 1.5)
    box(key, 'steel', [...pos, 373], [23, 22, 7], 3.5, 2.7)
  }
  const change = part('change-trap', [0, 52, 257])
  box(change, 'blackened', [331, 807, 371], [100, 63, 12], 9, 3)
  box(change, 'polished', [331, 807, 379], [98, 62, 11], 9, 3, 8)
  box(change, 'gunmetal', [331, 817, 379], [77, 19, 9], 3, 1)
  const delivery = part('delivery-surround', [0, 52, 311])
  box(delivery, 'tin', [-94, 309, 346], [456, 220, 18], 19, 4, 24)
  box(delivery, 'polished', [-94, 309, 357], [453, 217, 12], 17, 3, 13)
  box(delivery, 'blackened', [-94, 309, 360], [421, 189, 10], 14, 2.5, 11)
  const flap = part('collection-flap', [0, 52, 213], 'flap')
  box(flap, 'gunmetal', [-94, 307, 345], [394, 157, 10], 8, 3)
  box(flap, 'blackened', [-94, 310, 350], [376, 124, 4], 8, 1.5)
  cyl(flap, 'steel', [-94, 386, 347], 7, 407.6, 'x')
  const grille = part('intake-louvre', [0, 52, 214])
  box(grille, 'blackened', [327, 310, 342], [128, 111, 10], 6, 2)
  box(grille, 'steel', [327, 310, 347], [128, 111, 9], 6, 1.8, 8)
  for (let index = 0; index < 6; index++) box(grille, 'edge', [327, 273 + index * 15, 351], [109, 5, 12], 2.1, .9, 0, [.52, 0, 0])
  for (const sign of [-1, 1]) {
    box(body, 'cavity', [sign * 452, 363, -83], [253, 213, 5], 7, 2, 0, side)
    for (let index = 0; index < 12; index++) box(body, 'edge', [sign * 457, 279 + 15 * index, -83], [238, 7, 11], 3, 2, 0, [0, Math.PI / 2, 0])
    for (const depth of [-279, 272]) for (const height of [132, 634, 1215, 1513]) rivet(body, [sign * 450, height, depth], sign > 0 ? 'x' : 'x-', 1.45, 'steel')
  }
  for (const [index, depth] of [103, 193].entries()) {
    const upper = 887 - index * 54, lower = 238 + index * 60
    const terminals = []
    for (const [end, height] of [lower, upper].entries()) {
      const gland = part(`strain-relief-${2 * index + end}`, [-44, 52, 0])
      box(gland, 'blackened', [-456, height, depth], [73, 82, 12], 6, 2, 0, side)
      cyl(gland, 'tin', [-471, height, depth], 29, 18, 'x', 6, 1.3)
      cyl(gland, 'steel', [-486, height, depth], 22, 12, 'x', 28)
      cyl(gland, 'blackened', [-499, height, depth], 20, 14, 'x', 36, .5, 14.35)
      terminals.push(gland)
    }
    const lead = part(`power-conduit-${index}`, [-108, 52, 0])
    const start = [-504, upper, depth], end = [-504, lower, depth]
    const shape = cable([start, left], [end, left], 14, .055)
    const mesh = add(lead, shape, 'hose')
    corrugation(lead, add, start, end, 14, .055)
    model.cables.push({ mesh, terminals })
  }
}
