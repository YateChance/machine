import { bankVector, crankHeight } from '../kin.js'
import { beam, extrude, outline, pipe, plate, ring, tau } from '../geometry.js'

export function fuel({ part }) {
  const make = (...args) => part(9, ...args)
  const cell = make('fuelCell', '双腔马鞍防爆油箱', 'Kevlar saddle fuel cell', 'silver', [[[0, -114, 0], .6, .93]], { shell: true })
  const saddle = outline([[-183, 144], [83, 144], [83, 172], [157, 172], [157, 144], [183, 144], [183, 192], [-183, 192]], 7)
  cell.solid(extrude(saddle, 46, 3), [0, 0, -457])
  for (const side of [-1, 1]) {
    const at = (width, height, depth = -467) => [side * width, height, depth]
    const half = (id, name, english, finish, path, meta) => make(`${id}${side}`, name, english, finish, path, meta)
    const body = outline([[158, 153], [187, 149], [467, 149], [495, 198], [486, 324], [442, 416], [216, 416], [161, 366]].map(([width, rise]) => [side * width, rise]), 21)
    cell.solid(extrude(body, 60, 3), at(0, 0, -469))
    const strap = half('cellStrap', '不锈钢油箱箍带', 'Stainless tank strap', 'steel', [[[0, 0, 149], .04, .4]])
    strap.solid(plate(26, 260, 3, 1), at(258, 277, -436.9))
    for (const rise of [162, 394]) strap.solid(ring(8, 3, 2, 'z', 6), at(258, rise, -434.6), [0, 0, 0], 'gold')
    const base = half('cellShoe', '油箱底座支架', 'Fuel cell cradle', 'dark', [[[side * 111, -228, 0], .23, .65]])
    base.solid(plate(132, 5, 53, 2), at(360, 143.1, -467))
    const foil = half('heatShield', '金箔隔热板', 'Gold foil thermal shield', 'gold', [[[0, 0, -136], .13, .57]])
    foil.solid(plate(266, 244, 3, 18, [], .5), at(326, 275, -501.1))
    for (let pleat = 0; pleat < 10; pleat++) foil.solid(plate(5, 206, 1.4, 2), at(214 + pleat * 25, 275, -504), [0, 0, 0], 'steel')
    const pump = half('fuelPump', '燃油泵法兰盖', 'Fuel pump service flange', 'steel', [[[0, 129, 0], .32, .66]])
    pump.solid(ring(32, 0, 8, 'y', 36), at(343, 423.5))
    pump.solid(ring(19, 0, 8, 'y', 28), at(343, 431), [0, 0, 0], 'silver')
    for (let slot = 0; slot < 6; slot++) {
      const bolt = half(`pumpStud${slot}_`, '油泵法兰锁紧螺母', 'Fuel pump flange nut', 'gold', [[[0, 208, 0], .16, .55]], { fastener: true, mate: 'Screw' })
      bolt.solid(ring(4.3, 1.7, 6, 'y', 6), at(343 + 25 * Math.cos(slot * tau / 6), 431, -467 + 25 * Math.sin(slot * tau / 6)))
      pump.blockedBy.push(bolt.id)
    }
    for (const channel of [-1, 1]) {
      const nipple = half(`fuelUnion${channel}_`, '供回油锥面接头', 'AN fuel union', 'gold', [[[0, 250, 0], .14, .56]])
      nipple.solid(ring(7, 3, 14, 'y', 6), at(343 + channel * 9, 442.6))
      const hose = half(`fuelLine${channel}_`, channel < 0 ? '编织供油管' : '编织回油管', channel < 0 ? 'Braided fuel feed' : 'Braided fuel return', 'steel', [[[0, 364 + channel * 14, 0], 0, .43]])
      const width = 343 + channel * 9
      const [railX, railY] = bankVector(1, 46, 383)
      const railEnd = -840 + side * 11 + 311, port = at(railX, crankHeight + railY + channel * 6.5, railEnd + 1)
      hose.solid(pipe([at(width, 450.3), at(width, 488), at(330 + channel * 10, 564 + channel * 10), at(286, 602 + channel * 10), at(railX, port[1], -487), [port[0], port[1], railEnd + 13], port], 4, 50, 9))
      hose.solid(ring(5.5, 3.5, 11, 'z', 8), [port[0], port[1], railEnd + 6], [0, 0, 0], 'gold')
      nipple.blockedBy.push(hose.id)
    }
    cell.blockedBy.push(strap.id, pump.id)
  }
  const neck = make('fillerNeck', '碳纤维加注管颈', 'Carbon filler neck', 'carbon', [[[182, 85, 0], .13, .53]])
  neck.solid(pipe([[416, 420, -467], [416, 471, -467], [469, 522, -467], [505, 576, -467]], 21, 32, 16))
  const cap = make('fillerCap', '快开加油盖', 'Quick release filler cap', 'silver', [[[285, 192, 0], 0, .38]])
  cap.solid(ring(30, 0, 10, 'y', 32), [508.2, 580.9, -467], [0, 0, -.588])
  cap.solid(beam([497, 599, -467], [529, 578, -467], 4, 8), [0, 0, 0], [0, 0, 0], 'dark')
  neck.blockedBy.push(cap.id)
}
