import { arcBoard, axisY, dome, grain, plate, roundBoard, upright, woods } from './craft.js'
import { circle, cut, panel, tau, tube, turn } from '../solids.js'
import { travel } from '../kin.js'

const center = 338
const radiusAt = depth => 270 - 28 * (depth / 310) ** 2
const ends = [-1, 1]
const liftStand = travel([0,-112,0], 0, .24)
const origin = [0,center,0]
const endwise = [Math.PI / 2,0,0]

export async function barrel({ part, add, box, cyl, ring, rod, rivet }) {
  const throat = radiusAt(151) + .17
  const saddle = Array.from({ length: 65 }, (_, index) => {
    const angle = (.98 - index / 32 * .98)
    return [throat * Math.sin(angle), center - throat * Math.cos(angle)]
  })
  const base = [[-264,0],[-121,0],[-98,19],[-63,31],[-29,37],[29,37],[63,31],[98,19],[121,0],[264,0],[264,42],[243,64],[234,84],[234,190],[229,198]]
  const outline = [...base, ...saddle, [-229,198],[-234,190],[-234,84],[-243,64],[-264,42]]
  const timber = await cut(plate(outline, 54, 3), ends.map(sign => panel(46.6,38.6,80,4,.8).clone().translate(sign * 166,65,0)))
  for (const [index, sign] of ends.entries()) {
    add(part(`cradle-${index}`, [liftStand, travel([0,0,sign * 89], .22,.58)], null, true), timber, 'oakDeep', [0,0,sign * 178])
    const stretcher = part(`through-rail-${index}`, [liftStand, travel([sign * 43, -30,0],.63,1)])
    add(stretcher, grain(panel(46,38,430,4,1.7).clone(), [0,0,1]), 'oakWarm', [sign * 166,65,0])
    for (const [side, end] of ends.entries()) {
      const wedge = part(`wedge-${2 * index + side}`, [liftStand, travel([0,0,end * 148],0,.24)])
      add(wedge, plate([[-9,-17],[9,-17],[12,18],[-12,18]], 8, 1.3), 'oakEnd', [sign * 166,65,end * 219])
    }
  }
  const depths = [0,34,67,85,103,125,151,177,206,230,247,265,283,300,308,310]
  const stations = [...depths.slice(1).reverse().map(value => -value), ...depths]
  const stave = arcBoard(stations.map(depth => [depth, radiusAt(depth), Math.abs(depth) >= 265 ? 218.6 : radiusAt(depth) - 30, Math.abs(depth) === 310 ? 2 : 0]), tau / 20 - .0036, 1.35)
  for (const [index, [across, height, phase]] of circle(20,1).entries()) {
    const shift = travel([across * 49,height * 49,0],.75,1)
    add(part(`stave-${index}`, [shift]), stave, woods[index % woods.length], origin, [0,0,phase - Math.PI / 2])
  }
  for (const [side, sign] of ends.entries()) {
    for (let index = 0; index < 9; index++) {
      const panelShift = travel([0,0,sign * (55 + 9 * (4 - Math.abs(4 - index)))], .5,.96)
      const board = part(`head-${side}-${index}`, [panelShift, travel([(index - 4) * 4,0,0],.87,1)])
      add(board, roundBoard(218.2,9,index,22,.42,1.2), woods[(index + 3) % 7], [0,center,sign * 282])
    }
    for (const [index, depth] of [85,265].entries()) {
      const ordinal = 2 * side + index, depthShift = travel([0,0,sign * (index ? 312 : 352)],.25,.75)
      const hoop = part(`wrought-hoop-${ordinal}`, [depthShift])
      const profile = [[-18,1],[-17,0],[0,0],[17,0],[18,1],[18,5.5],[16.5,7],[0,7],[-16.5,7],[-18,5.5]]
      add(hoop, turn(profile.map(([level, extra]) => [radiusAt(depth + level) + .13 + extra,level]), 128), 'forged', [0,center,sign * depth], [sign * Math.PI / 2,0,0])
      const slope = 56 * depth / 310 ** 2
      const radius = radiusAt(depth) + 7.12
      for (const [nail, [across, height, phase]] of circle(8, 1, .21 + .26 * index).entries()) {
        const head = part(`hoop-rivet-${ordinal}-${nail}`, [travel([across * 18,height * 18,0], 0,.2),depthShift])
        add(head, dome(6.8), 'nail', [across * radius,center + height * radius,sign * depth],axisY([across,height,sign * slope]))
        hoop.blockedBy.push(head.instanceId)
        if (nail === 2) {
          const joint = phase + .11
          const pos = [(radius + .75) * Math.cos(joint),center + (radius + .75) * Math.sin(joint),sign * depth]
          box(hoop,'ironEdge',pos,[22,2.7,34],1,.55,0,[0,0,joint - Math.PI / 2])
        }
      }
    }
  }
  const bung = part('taper-bung', [travel([0,110,0],0,.26)])
  add(bung, upright(turn([[0,0],[22,0],[24,5],[27,30],[26,33],[23,34],[0,34]], 48)), 'oakEnd', [0,608,0])
  const draw = travel([0,0,154],.1,.6)
  const washer = part('tap-rosette', [draw])
  add(washer, turn([[0,0],[39,0],[41,2],[41,5],[39,7],[33,8],[30,10],[25,12],[0,12]],64), 'antique',[0,226,293],endwise)
  ring(washer,'gilt',[0,226,300],35,1.7,'z')
  for (const [across,up] of circle(4,33,Math.PI / 4)) rivet(washer,[across,226 + up,301],'z',.49,'brass')
  const tapPath = [draw, travel([0,0,62],.52,.86)]
  const cock = part('turned-tap', tapPath)
  add(cock,turn([[0,0],[23,0],[25,2],[25,7],[21,9],[17,12],[16,32],[18,36],[19,40],[17,44],[16,48],[16,62],[0,62]],64),'brass',[0,226,305],endwise)
  add(cock,turn([[0,-25],[13,-25],[16,-21],[18,-12],[19,12],[18,23],[21,26],[21,30],[18,33],[0,33]],56),'brass',[0,226,367])
  add(cock,tube([[0,226,373],[0,226,387],[0,223,399],[0,213,410],[0,202,414],[0,189,414]],13.6,36,24),'brass')
  cyl(cock,'gilt',[0,186,414],16,8,'y',48,1,10)
  cyl(cock,'cavity',[0,188,414],9.9,1,'y')
  for (const level of [207,246,253]) ring(cock,'gilt',[0,level,367],18,1.2)
  const handle = part('tap-key', [...tapPath, travel([0,63,0],.4,.9)], 'tap')
  add(handle,turn([[0,0],[13,0],[14,3],[12,7],[8,9],[7,23],[9,26],[12,29],[11,35],[0,35]],48),'gilt',[0,259,367])
  add(handle, turn([[0,-48],[7,-48],[9,-45],[9,-39],[7,-36],[6,-13],[9,-9],[10,0],[9,9],[6,13],[7,36],[9,39],[9,45],[7,48],[0,48]],36), 'brass', [0,289,367], [0,0,Math.PI / 2])
  for (const sign of ends) rod(handle,'gilt',[40 * sign,289,367],[43 * sign,289,367],9.6)
}
