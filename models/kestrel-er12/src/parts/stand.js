import { deck, drill, prism, ring, screw, shift, sides, subtract } from './tools.js'

export async function buildStand(inventory) {
  const add = inventory.add('display_stand')
  const seats = [], foot = ring('y', 10, 2.45, 0, .45)
  for (const station of [97, 609]) for (const sign of sides) {
    const lateral = sign * 43
    seats.push(drill('y', 10.1, 6, station, -.5, lateral))
    add(`pad-${station}-${sign}`, 'Isolator', 'rubber', foot, [station, 1.225, lateral], [shift(0,-9,0,.05,.28)])
  }
  const base = await subtract(deck(560,14,130,15,1.55,353,7,0), seats)
  add('plinth', 'Exhibition plinth', 'basalt', base, [0,0,0], [], { supportRoot: true, tags: ['fixture'] })
  const flange = await subtract(deck(52,6,70,6,1,0,3,0), sides.map(sign => drill('y',4.4,5,sign*18,6,0)))
  const fastener = await screw(4.25, 2.4, 'y')
  for (const [index, station] of [135, 553].entries()) {
    const top = index ? 196 : 197, height = top - 29
    const post = deck(16,height,54,3.2,.55,0,0,0)
    const neck = index ? 11.12 : 19.1
    const shoulder = index ? 19.68 : 19.1
    const saddle = prism([[-27,-7],[-25,-9],[25,-9],[27,-7],[27,9],[25,11],[shoulder,11],[neck,0],[-neck,0],[-shoulder,11],[-25,11],[-27,9]],23,'x',1)
    add(`pedestal-${index}`, 'Foot flange', 'gunmetal', flange, [station,14,0], [shift(0,9,0)])
    add(`column-${index}`, 'Upright', 'basalt', post, [station,20 + height/2,0], [shift(0,21,0)])
    add(`saddle-${index}`, 'Lined cradle', 'rubber', saddle, [station,top,0], [shift(0,34,0)])
    for (const sign of sides) add(`anchor-${index}-${sign}`, 'Recessed anchor', 'steel', fastener,
      [station + sign*18,17.55,0], [shift(0,29,0)])
  }
}
