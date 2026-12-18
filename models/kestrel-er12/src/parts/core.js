import { deck, plate, ring, shift, sides, subtract, turned } from './tools.js'

export async function buildCore(inventory) {
  const add = inventory.add('accelerator_core')
  let cursor = 406, order = 0
  function axial(id,name,material,geometry,depth) {
    add(id,name,material,geometry,[cursor+depth/2,226,0],[shift(15+order*2.45,0,0,.866,1)])
    cursor += depth
    order++
  }
  const socket = turned('x',[[-8,0],[-8,17.5],[-7,18.5],[-4,18.5],[-3,16.75],[3,16.75],[4,18.5],[7,18.5],[8,17.5],[8,0]])
  axial('rear-dielectric','Terminal bulkhead','oxide',socket,16)
  const barrel = depth => turned('x',[[-depth/2,0],[-depth/2,10],[-depth/2+.65,10.65],[-depth/2+2.25,10.65],
    [-depth/2+3,9.5],[-depth/2+4.4,9.5],[-depth/2+5,8.5],[depth/2-5,8.5],[depth/2-4.4,9.5],
    [depth/2-3,9.5],[depth/2-2.25,10.65],[depth/2-.65,10.65],[depth/2,10],[depth/2,0]])
  const flange = ring('x',13.1,2.8,0,.4), liner = ring('x',11.95,2,0,.25)
  const winding = turned('x',[[-1.35,0],[-1.35,11.3],[-1.17,11.8],[-.8,12.1],[.8,12.1],[1.17,11.8],[1.35,11.3],[1.35,0]],96)
  const separator = ring('x',12.35,1.2,0,.16), spacer = barrel(28)
  axial('stack-feed','Input insulator','blackSteel',barrel(25.5),25.5)
  for(let bank=0;bank<3;bank++) {
    if(bank) axial(`bypass-${bank}`,'Interstage neck','blackSteel',spacer,28)
    axial(`coil-${bank}-collar-a`,'Copper clamp','copper',flange,2.8)
    axial(`coil-${bank}-seat-a`,'Ceramic baffle','ceramic',liner,2)
    for(let turn=0;turn<4;turn++) {
      if(turn) axial(`coil-${bank}-band-${turn}`,'Confinement ring','oxide',separator,1.2)
      axial(`coil-${bank}-lamp-${turn}`,'Luminous winding','ice',winding,2.7)
    }
    axial(`coil-${bank}-seat-b`,'Ceramic baffle','ceramic',liner,2)
    axial(`coil-${bank}-collar-b`,'Copper clamp','copper',flange,2.8)
  }
  axial('heat-bridge','Thermal bridge','gunmetal',barrel(33.5),33.5)
  const fin = turned('x',[[-2.25,0],[-2.25,10],[-1.1,10],[-.85,10.3],[-.85,16.5],[-.65,16.7],[.65,16.7],[.85,16.5],[.85,10.3],[1.1,10],[2.25,10],[2.25,0]],72)
  for(let index=0;index<10;index++) axial(`fin-${index}`,'Radial thermal disc','pewter',fin,4.5)
  axial('stack-termination','Insulated nose','blackSteel',ring('x',13,6,0,.52),6)
  axial('front-dielectric','Forward bulkhead','gunmetal',socket,16)
  if(Math.abs(cursor-676)>.001) throw Error(`Stack length: ${cursor}`)

  const bus = deck(182.9,3.6,23.5,1,.44,0,0,0)
  const bed = plate(182.9,3.9,9.4,.8,.35,0,0,0)
  const tooth = await subtract(plate(14.55,5.4,4.7,.6,.45,0,0,0),[-5.65,5.65].map(station=>plate(.66,7,1,.3,0,station,0,2.39)))
  const contact = plate(1.6,5.4,4,.3,.18,0,0,0)
  for (const up of sides) {
    add(`bridge-${up}`,'Laminated busbar','copper',bus,[513.5,226+up*15.8,0],[shift(9,up*42,0,.82,.966)])
    for(const sign of sides) {
      add(`carrier-${up}-${sign}`,'Insulating comb bed','oxide',bed,[513.5,226+up*12.01,sign*13.22],
        [shift(9,up*40,sign*28,.82,.966)])
      for(let index=0;index<10;index++) {
        const station = 438.15 + index*16.3
        const path = [shift(0,0,sign*51,.783,.885),shift(2.5*index,up*22,sign*12,.887,1)]
        add(`electrode-${up}-${sign}-${index}`,'Segmented electrode','copper',tooth,[station,226+up*7.3,sign*16.75],path,{flip:sign<0})
        if (index<9) add(`spacer-${up}-${sign}-${index}`,'Separator key','ceramic',contact,[station+8.15,226+up*7.3,sign*16.4],
          [shift(0,0,sign*51,.783,.885),shift(2.5*index+1.25,up*12,sign*12,.887,1)])
      }
    }
  }
}
