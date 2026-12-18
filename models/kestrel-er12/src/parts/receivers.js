import * as THREE from 'three'
import { box, contour, deck, drill, fluted, place, plate, prism, ring, screw, shift, sides, subtract, turned } from './tools.js'

const lowerDrop = shift(0,-24,0,.49,.76)
const boltOut = shift(0,0,66,.22,.54)
const sideFacing = sign => sign < 0 ? { flip: true } : {}

async function rearFrame(add) {
  const profile = [[-18,-22],[-18,15],[-11,22],[11,22],[18,15],[18,-22],[12,-27],[-12,-27]]
  add('coupler','Rear attachment lug','gunmetal',prism(profile,5,'x',.65),[192.5,226,0],[shift(-77,0,0)])
  add('buffer-sleeve','Buffer collar','blackSteel',turned('x',[[0,0],[0,18],[.6,19],[1.3,19],[1.6,18.4],[7.8,18.4],[8.1,19],[9.5,19],[10,18.5],[10,0]]),[195,226,0],[shift(-34,0,0)])
}

async function shells(add) {
  const cross = [[-22,-16],[-16,-22],[16,-22],[22,-16],[22,17],[13,30],[-13,30],[-22,17]]
  const stock = place(prism(cross,201,'x',1.25),305.5,226,0)
  const cuts = [plate(181,22,26,5.5,0,302,226,16),plate(184,25,6,6.7,0,302,226,23.7),
    plate(91,12,36,5.95,0,342,226,-6),plate(134,12,8,5.9,0,303,226,-22)]
  for (const sign of sides) {
    cuts.push(plate(128,2.8,7,1.4,0,297,241,sign*24))
    for(let index=0;index<4;index++) cuts.push(place(plate(2.6,14,6,1,0,0,0,0).rotateZ(.38),222+index*5.2,220,-23))
  }
  add('upper','Faceted upper shell','titanium',await subtract(stock,cuts),[0,0,0],[],{panel:true})
  const outline = contour([[207,204,2],[406,204,2],[406,185,4],[399,180,4],[399,151,2],[318,151,2],
    [307,146,3],[273,146,5],[262,152,5],[259,179,2],[218,179,3],[207,189,4]])
  const guard = contour([[266,179,6],[313,179,6],[313,159,5],[305,152,3],[275,152,4],[266,157,4]],0,10)
  const holes = [prism(guard,49),deck(66,65,32,3,0,356,175,0),drill('z',4.1,48,224,194,0),drill('z',4.1,48,396,194,0)]
  const relief = contour([[325,160,2],[325,174,3],[334,174,3],[340,187,4],[387,187,3],[391,181,3],[391,160,3]])
  for(const sign of sides) {
    holes.push(place(prism(relief,5),0,0,sign*20.9),plate(63,2.4,4,1.15,0,360,195,sign*21))
  }
  add('lower','Lower shell and integral bow','pewter',await subtract(prism(outline,40,'z',1.5),holes),[0,0,0],[lowerDrop],{panel:true})
  const rim = await subtract(deck(81,5,44,5,.85,358.5,148.45,0),deck(66.2,10,32.2,3,0,356,148,0))
  add('well-rim','Flared skirt','titanium',rim,[0,0,0],[lowerDrop,shift(0,-11,0,.55,.76)])
  const crossPin = ring('z',4,42,0,.3,48), knob = fluted('z',5.8,2.8,42,.23), circlip = await subtract(ring('z',5.2,1.15,4.09,.16),box(4,1.45,3,5,0,0))
  for(const station of [224,396]) {
    add(`pivot-${station}`,'Cross pin','steel',crossPin,[station,194,0],[lowerDrop,shift(0,0,61,.2,.48)],{turning:{axis:'z',outer:4},mate:{host:'lower',boreRadius:4.1,insertionDepth:41}})
    add(`retainer-${station}`,'Spring clip','blackSteel',circlip,[station,194,-20.62],[lowerDrop,shift(0,0,-32,.18,.42)])
    add(`pivot-head-${station}`,'Knurled pin button','gunmetal',knob,[station,194,22.45],[lowerDrop,shift(0,0,82,.18,.47)])
  }
}

async function controls(add) {
  const recesses = [plate(44,13,6,5.8,0,347,226,19.8),drill('z',1.5,18,351,228,13),drill('z',1.5,18,351,223.5,13)]
  for(let notch=0;notch<11;notch++) recesses.push(plate(2.2,11,5,1.05,0,297+notch*2.55,218,19.7))
  const bolt = await subtract(plate(115,21.8,16,5.5,1.3,328,226,11.1),recesses)
  add('carriage','Slotted cosmetic slider','steel',bolt,[0,0,0],[boltOut],{motion:'bolt', panel:true})
  const handle = await subtract(prism(contour([[274,217],[291,217],[295,235],[277,235]],2),19,'z',1.3),
    [0,1,2].map(index=>plate(11,1.45,4,.7,0,284,222+index*3,10)))
  add('charge','Side paddle','gunmetal',handle,[0,0,28.65],[boltOut,shift(0,0,25)],{motion:'bolt'})
  const trigger = new THREE.Shape()
  trigger.absarc(280,175,3.92,Math.PI,0,true)
  trigger.bezierCurveTo(280,168,281,161,289,156.8); trigger.quadraticCurveTo(287,154,283,156)
  trigger.bezierCurveTo(276,160,273,166,276.08,175)
  const blade = new THREE.ExtrudeGeometry(trigger,{depth:7,bevelEnabled:true,bevelOffset:-.32,bevelSize:.32,bevelThickness:.32,bevelSegments:2,curveSegments:12}).translate(0,0,-3.5)
  add('trigger','Curved display lever','steel',blade,[0,0,0],[lowerDrop,shift(0,0,48,.24,.49)],{motion:'trigger'})
  const pivot = await screw(3.2,2.2), disc = fluted('z',6.3,2.2,48,.27), button = await screw(2.15,1.45)
  const flag = prism(contour([[231,193],[242,193],[246,196],[252,194],[254,189],[250,185],[244,185],[242,188],[231,189]],1.3),2,'z',.55)
  const catchBase = plate(14,15,2,3,.45,0,0,0)
  const catchKey = fluted('z',4.85,2.8,32,.34)
  for (const sign of sides) {
    const path = distance => [lowerDrop,shift(0,0,sign*distance,.24,.57)]
    add(`selector-${sign}`,'Selector tab','steel',flag,[0,0,sign*21.06],path(15))
    add(`dial-${sign}`,'Index collar','gunmetal',disc,[247,190.5,sign*23.24],path(24))
    add(`detent-${sign}`,'Detent','oxide',pivot,[247,190.5,sign*24.4],path(35),sideFacing(sign))
    for(const [index,[station,height]] of [[275,188],[296,194],[310,188],[277,149.2]].entries()) {
      add(`index-${index}-${sign}`,'Control pin','blackSteel',button,[station,height,sign*20.05],path(24),sideFacing(sign))
    }
    add(`release-bezel-${sign}`,'Recess frame','blackSteel',catchBase,[323,184,sign*21.05],path(22))
    add(`release-${sign}`,'Pack release','steel',catchKey,[323,184,sign*23.5],path(34))
  }
  const rocker = await subtract(plate(22,7,4,2,.6,0,0,0),[-6,-3,0,3,6].map(station=>plate(1.2,8,2,.45,0,station,0,2.3)))
  add('catch','Hold-open rocker','gunmetal',rocker,[351,195,22.03],[lowerDrop,shift(0,0,32)])
}

async function battery(add) {
  const path = [shift(0,-100,0,.24,.57)]
  const cuts = []
  for (const sign of sides) for (const station of [335,350,365,380]) cuts.push(plate(5,23,3,2.45,0,station,136,sign*16.15))
  const body = await subtract(deck(65.8,67,31.8,3,1,356,154.5,0),cuts)
  add('battery','Power pack shell','polymer',body,[0,0,0],path,{motion:'mag',panel:true})
  const cap = deck(71,6,36,4,1.5,0,0,0), gasket = deck(69,3,34,4,.55,0,0,0)
  add('battery-cap','Shoe','basalt',cap,[356,115,0],[...path,shift(0,-20,0,.57,.92)],{motion:'mag'})
  add('battery-seal','Shoe gasket','gunmetal',gasket,[356,119.5,0],[...path,shift(0,-9,0,.57,.92)],{motion:'mag'})
  const rib = plate(3.4,19,1.9,1.65,.39,0,0,0)
  const indicator = plate(2.3,4,1.1,1.05,.18,0,0,0)
  for(const sign of sides) {
    for(const station of [335,350,365]) add(`pack-rib-${station}-${sign}`,'Reinforcement','basalt',rib,[station,136,sign*15.62],
      [...path,shift(0,0,sign*14,.58,.88)],{motion:'mag'})
    for(let index=0;index<3;index++) add(`gauge-${sign}-${index}`,'Charge lens',index===2?'oxide':'ice',indicator,[380,130+index*6,sign*15.25],
      [...path,shift(0,0,sign*14,.58,.88)],{motion:'mag'})
  }
  const lip = deck(65,5,31,3,1,0,0,0), terminal = deck(7,3.5,15,1,.5,0,0,0)
  add('contact-carrier','Terminal header','steel',lip,[356,190.5,0],[...path,shift(0,9,0,.58,.88)],{motion:'mag'})
  for(let index=0;index<5;index++) add(`contact-${index}`,'Bus contact','copper',terminal,[334+index*11,194.75,0],
    [...path,shift(0,21,0,.58,.88)],{motion:'mag'})
}

export async function buildReceivers(inventory) {
  const add = inventory.add('receivers')
  await rearFrame(add)
  await shells(add)
  await controls(inventory.add('bolt_controls'))
  await battery(inventory.add('energy_magazine'))
}
