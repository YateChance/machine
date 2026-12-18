import { beam, drilled, extrude, halfPi, outline, pipe, plate, ring, tau } from '../geometry.js'

function matrix(item, width, height, thickness, center = [0, 0, 0]) {
  const [across, rise, depth] = center
  item.solid(plate(width, height, thickness, 5, [], 1), center, [0, 0, 0], 'steel')
  const fins = Math.floor(width / 6)
  for (let slot = 0; slot < fins; slot++) {
    const offset = (slot + .5) * width / fins - width / 2
    item.solid(plate(1.8, height - 3, thickness + 4, .4), [across + offset, rise, depth])
  }
  for (let row = 0; row < height / 18; row++) item.solid(plate(width, 1.8, thickness + 5, .4), [across, rise - height / 2 + 5 + row * 18, depth])
}

export function cooling({ part }) {
  const make = (...args) => part(8, ...args)
  const pitch = .26, local = (across, rise, depth) => [across, rise * Math.cos(pitch) - depth * Math.sin(pitch), rise * Math.sin(pitch) + depth * Math.cos(pitch)]
  const datum = frame => { frame.position.set(0, 371, 1770); frame.rotation.x = pitch }
  const modulePart = (id, name, english, finish, vector, start, end, options) => make(id, name, english, finish, [[local(...vector), start, end]], { pose: datum, ...options })
  const radiator = modulePart('radiator', '前倾主散热器', 'Canted primary radiator', 'silver', [0, 0, 120], .48, .84, { blockedBy: ['shroud'] })
  matrix(radiator, 674, 156, 25)
  const frame = drilled(outline([[-336, -77], [336, -77], [336, 77], [-336, 77]], 7), [[-160, 0, 70], [160, 0, 70]])
  const shroud = modulePart('shroud', '碳纤维风罩', 'Carbon fan shroud', 'carbon', [0, 0, -106], .31, .71)
  shroud.solid(extrude(frame, 8, 0, 'z', 32), [0, 0, -19.8])
  for (const side of [-1, 1]) {
    const tank = modulePart(`headerTank${side}`, side > 0 ? '上水室' : '下水室', side > 0 ? 'Upper header tank' : 'Lower header tank', 'silver', [0, side * 107, 0], .31, .61)
    tank.solid(plate(674, 22, 37, 9, [], 2), [0, side * 89.6, 0])
    for (const edge of [-1, 1]) tank.solid(plate(14, 24, 39, 6, [], 1), [edge * 321, side * 89.6, 0], [0, 0, 0], 'steel')
    const hub = modulePart(`fanHub${side}`, '散热风扇电机', 'Brushless fan motor', 'dark', [0, 0, -334], 0, .42)
    hub.solid(ring(22, 0, 27), [side * 160, 0, -40])
    hub.solid(ring(14, 4, 5, 'z', 18), [side * 160, 0, -55], [0, 0, 0], 'gold')
    const spider = modulePart(`fanFrame${side}`, '电机三臂支座', 'Fan motor spider', 'steel', [0, 0, -226], .1, .54)
    spider.solid(ring(76, 68, 5, 'z', 56), [side * 160, 0, -26.9])
    for (let spoke = 0; spoke < 3; spoke++) {
      const angle = spoke * tau / 3
      spider.solid(beam([side * 160 + 20 * Math.cos(angle), 20 * Math.sin(angle), -23], [side * 160 + 72 * Math.cos(angle), 72 * Math.sin(angle), -27.5], 3.1, 8))
    }
    for (let blade = 0; blade < 7; blade++) {
      const angle = blade * tau / 7
      const vane = modulePart(`fanBlade${side}_${blade}`, '弯掠冷却风叶', 'Swept cooling fan blade', 'carbon', [28 * Math.cos(angle), 28 * Math.sin(angle), -281], .05, .45)
      vane.solid(extrude(outline([[22.6, -2], [36, -6], [57, -3], [63, 6], [60, 21], [44, 12], [23, 5]], 3), 4, .6), [side * 160, 0, -37], [0, 0, angle])
    }
    const aux = modulePart(`auxCooler${side}`, '辅助低温散热器', 'Low temperature radiator', 'silver', [side * 155, 0, 0], .08, .32)
    matrix(aux, 96, 151, 23, [side * 386, 0, 0])
    for (const edge of [-1, 1]) {
      const end = modulePart(`auxHeader${side}_${edge}`, '低温散热器水室', 'Auxiliary radiator header', 'dark', [side * 155, edge * 71, 0], .08, .32)
      end.solid(plate(96, 19, 31, 7, [], 1), [side * 386, edge * 85.6, 0])
    }
    const shoe = make(`radiatorShoe${side}`, '散热器减振脚', 'Radiator isolator', 'rubber', [[[0, -168, 0], 0, .33]])
    shoe.solid(plate(41, 7.4, 9, 1), [side * 292, 269.7, 1739])
    const lateral = (id, name, english, finish, travel, options = {}) => make(`${id}${side}`, name, english, finish, travel, { flank: side, ...options })
    const sidePose = frame => { frame.position.set(side * 721, 433, -664); frame.rotation.y = side * 1.29 }
    const sidePart = (id, name, english, finish, across, rise, depth) => lateral(id, name, english, finish,
      [[[side * across, rise, depth], .08, .64]], { pose: sidePose })
    const cooler = sidePart('sideCooler', '侧进气机油冷却器', 'Side oil cooler', 'silver', 212, 0, 0)
    matrix(cooler, 206, 265, 30)
    const duct = sidePart('oilDuct', '侧箱进气导风框', 'Side induction duct', 'carbon', 443, 0, -50)
    const ductFrame = outline([[-117, -144], [117, -144], [117, 144], [-117, 144]], 15)
    ductFrame.holes.push(outline([[-97, -125], [97, -125], [97, 125], [-97, 125]], 12))
    duct.solid(extrude(ductFrame, 16, 1), [0, 0, 26.2])
    for (const edge of [-1, 1]) {
      const endTank = sidePart(`oilTank${edge}_`, '机油散热器集流室', 'Oil cooler header', 'dark', 212, edge * 117, 0)
      endTank.solid(plate(207, 25, 34, 9, [], 1), [0, edge * 145.5, 0])
      for (const port of [-1, 1]) endTank.solid(ring(9, 5, 8, 'y', 12), [port * 74, edge * 161, 0], [0, 0, 0], 'gold')
    }
    const bracket = lateral('oilFoot', '侧箱减振支座', 'Cooler support bracket', 'steel', [[[side * 190, -272, 0], .04, .56]])
    bracket.solid(beam([side * 714, 253.1, -636], [side * 714, 274.2, -636], 12, 12))
    for (const channel of [0, 1]) {
      const rise = 156 + 31.7 * channel, outward = 176 + channel * 112
      const tube = lateral(`coolantPipe${channel}_`, channel ? '冷却回水硬管' : '冷却供水硬管', channel ? 'Coolant return pipe' : 'Coolant delivery pipe', 'silver', [[[side * outward, 0, 0], .55, .91]])
      tube.solid(ring(12, 9.5, 1350, 'z', 28), [side * 630, rise, 175])
      for (const end of [-1, 1]) {
        const connection = lateral(`silicone${channel}_${end}_`, '硅胶弯管接头', 'Silicone coolant elbow', 'rubber', [[[0, 0, end * 348], 0, .32], [[side * outward, 0, 0], .55, .91]])
        const depth = 175 + end * 675.6
        connection.solid(pipe([[side * 630, rise, depth], [side * 630, rise, depth + end * 16], [side * 612, rise, depth + end * 39], [side * 572, rise, depth + end * 40]], 12.4, 18, 12))
        connection.solid(ring(14, 11, 8, 'z', 20), [side * 630, rise, depth + end * 7], [0, 0, 0], 'gold')
      }
      for (const slot of [-1, 1]) {
        const clamp = lateral(`pipeClip${channel}_${slot}_`, '冷却管固定箍', 'Coolant retaining clamp', 'steel', [[[0, 0, slot * 336], 0, .47], [[side * (outward + 81), -62, 0], .48, .84]])
        clamp.solid(ring(15.4, 12.45, 14, 'z', 24, .4), [side * 630, rise, 175 + slot * 520])
      }
    }
    if (side > 0) {
      const vessel = lateral('expansionTank', '冷却液膨胀壶', 'Coolant expansion tank', 'silver', [[[0, 192, -115], .21, .64]])
      vessel.solid(ring(42, 0, 139, 'y', 36, 9), [481, 210.2, -697])
      vessel.solid(ring(44, 40, 7, 'y', 32), [481, 249, -697], [0, 0, 0], 'steel')
      const cap = lateral('pressureCap', '膨胀壶压力盖', 'Pressure cap', 'gold', [[[0, 283, -115], 0, .56]])
      cap.solid(ring(27, 0, 14, 'y', 12), [481, 287.3, -697])
    }
  }
}
