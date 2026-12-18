import { smooth } from './kin.js'

const bodyMoves = {
  wallL: [-650, 0, 0], wallR: [650, 0, 0], base: [0, -570, 0], roof: [0, 420, 0], rear: [0, 0, -830], hatch: [0, 0, -830],
  doorL: [0, 0, 660], doorR: [0, 0, 660], drawer: [0, 0, 1040], bucket: [0, 0, 1040]
}
const remove = {
  doorL: [-751, 233, 0], doorR: [751, 233, 0], drawer: [0, -216, 0], bucket: [0, -216, 0],
  beam: [0, 0, 346], sill: [0, 0, 292], shelves: [0, 160, 390], ice: [0, 0, 280],
  fresh: [0, 0, -570], freshFan: [0, 0, -570], frozen: [0, 0, -570], frozenFan: [0, 0, -570], pipes: [0, 0, -570], filter: [0, 0, -570]
}
const service = {
  pump: [128, -98, 0], water: [328, -36, -110], tray: [0, -145, 274], radiator: [-247, -80, 0],
  deck: [0, -365, 0], blower: [-70, -80, 0], drive: [347, -104, 0], manifold: [0, 55, -160],
  bucket: [0, 197, 0], filter: [420, 0, 0], ice: [925, 0, 0], beam: [0, 0, 30], sill: [0, 0, -10],
  freshFan: [0, 125, 35], frozenFan: [185, 0, 0]
}

export function stepsFor(item, standalone) {
  const { zone, instanceId: id } = item
  const steps = []
  function add(vector, start, end) {
    if (vector && vector.some(Boolean)) steps.push({ vector, start, end })
  }
  if (!standalone) {
    add(bodyMoves[zone], 0, .46)
    add(remove[zone], .40, .60)
  }
  if (standalone && zone === 'doorR' && id.startsWith('hmi.')) add([-469, -1320, -120], 0, .4)
  const start = standalone ? 0 : .60
  const stage = (vector, from, to) => add(vector, start + from * (1 - start), start + to * (1 - start))
  if (zone === 'deck') stage(service.deck, 0, .24)
  else if (zone === 'manifold') {
    stage([0, 0, -160], 0, .18)
    stage([0, 40, 0], .18, .42)
  } else if (zone === 'filter' && standalone) stage([0, 0, -164], 0, .38)
  else if (zone === 'bucket' && standalone) stage([0, -137, 0], 0, .42)
  else if (zone === 'ice' && standalone) stage([0, 0, 86], 0, .42)
  else if (id === 'frozen.duct') stage(service.frozenFan, 0, .42)
  else stage(service[zone], ['radiator', 'drive', 'pump', 'blower'].includes(zone) ? .14 : 0, .42)
  if (id === 'comp.crank') stage(item.unlock, .74, .87)
  else stage(item.unlock, .42, .62)
  if (id === 'comp.rod') stage(item.spread, .62, .84)
  else if (id === 'comp.crank') stage(item.spread, .87, 1)
  else if (id === 'comp.rotor') stage(item.spread, .91, 1)
  else if (id === 'comp.saddle' || id.startsWith('comp.washer') || id.startsWith('comp.isolator')) stage([0, item.spread[1] - 65, 0], .43, .6)
  else if (id.startsWith('comp.seam')) {
    stage([id.startsWith('comp.seam.0') ? -17 : 17, 0, 0], .43, .6)
    stage(item.spread, .62, .8)
  } else if (id === 'comp.ptc' || id === 'comp.ptcRelay') stage(item.spread, .43, .6)
  else if (['comp.upper', 'comp.lower'].includes(id)) stage(item.spread, .62, .8)
  else if (['comp.cylinder', 'comp.valve', 'comp.piston'].includes(id)) stage(item.spread, .82, 1)
  else if (id === 'drawer.shaft' || id.endsWith('.rail.pinion')) {
    stage([0, 63, 0], .61, .95)
    stage(item.spread, .62, 1)
  } else if (id.includes('.rail.carrier')) {
    stage([0, 0, -28], .48, .61)
    stage(item.spread, .62, 1)
  } else if (id.endsWith('.gutter')) stage(item.spread, .42, .59)
  else if (id.startsWith('loop.') && (id.endsWith('.return') || id.includes('sleeve'))) {
    stage([item.spread[0], 0, 0], .42, .69)
    stage([0, 0, item.spread[2]], .7, 1)
  } else if (id.endsWith('.supply') && id.startsWith('loop')) stage(item.spread, .73, 1)
  else stage(item.spread, .62, 1)
  return steps
}
export function applyPath(item, factor, standalone) {
  const shift = item.object.position.set(0, 0, 0)
  if (!factor) return
  for (const { vector, start, end } of standalone ? item.localPath : item.globalPath) {
    const progress = smooth(factor, start, end)
    shift.x += vector[0] * progress; shift.y += vector[1] * progress; shift.z += vector[2] * progress
  }
}
