import * as THREE from 'three'
import { multiSectionLoft } from '../../templates/kit/hs/surfaces.js'
import { contour, drill, normOptions, place, plate, prism, ring, screw, shift, sides, subtract, tau, turned, union } from './tools.js'

const rearPull=shift(-108,0,0)
const columnStations=[65,107]
const eyeCenters=[[27,218],[174,211]]

async function stock(add,hardware) {
  const outline=contour([[14,145,6],[51,145,7],[86,159,6],[93,173,4],[120,197,11],[158,197,9],
    [190,200,4],[190,247,5],[161,249,8],[120,227,4],[49,227,5],[31,251,5],[14,251,5]],0,10)
  const recess=contour([[25,166,6],[36,166,4],[107,199,9],[109,212,7],[38,212,5],[25,202,6]],0,10)
  const blank=prism(outline,38,'z',3.25,5)
  const keyhole=place(plate(40,7.4,48,3.6,0,0,0,0).rotateZ(.362),63,157.7,0)
  const holes=[keyhole,...eyeCenters.map(([station,height])=>drill('z',6.6,46,station,height,0)),
    ...columnStations.map(station=>drill('y',4.61,35,station,218,0))]
  for(const sign of sides) {
    holes.push(place(prism(recess,8,'z',1.18,3),0,0,sign*18.9),plate(37,9,6,3.65,0,139,215,sign*21))
    for(const [station,height] of eyeCenters) holes.push(drill('z',7.7,5,station,height,sign*19.74))
    for(const [station,height] of [[25,158],[153,231]]) holes.push(drill('z',2.64,5,station,height,sign*19.4))
  }
  add('buffer-frame','Sculpted stock frame','polymer',await subtract(blank,holes),[0,0,0],[rearPull],{panel:true})
  const insert=plate(36.78,8.8,1.15,3.55,.31,0,0,0)
  const small=await screw(2.54,1.98)
  for(const sign of sides) {
    add(`stock-inlay-${sign}`,'Recessed grip strip','rubber',insert,[139,215,sign*18.61],[rearPull,shift(0,0,sign*15)])
    for(const [index,[station,height]] of [[25,158],[153,231]].entries()) {
      const release=shift(0,0,sign*26)
      hardware(`stock-stud-${sign}-${index}`,'Flush frame socket','blackSteel',small,[station,height,sign*16.95],
        [rearPull,release],{flip:sign<0,followId:'buffer-frame',isolatedPath:[release]})
    }
  }
  const backing=prism(contour([[11.1,146],[13.94,145],[13.94,251],[11.1,250]],.58),38.5,'z',.47)
  add('butt-plate','Backing plate','gunmetal',backing,[0,0,0],[rearPull,shift(-9,0,0)])
  const pad=prism(contour([[0,154,8],[5,146,3],[11.05,146,2],[11.05,250,2],[4,249,3],[0,241,6]]),40,'z',1.65,5)
  const grooves=Array.from({length:17},(_,index)=>plate(5,2.15,45,1,0,-.23,153+index*5.6,0))
  add('rear-end','Ribbed heel pad','rubber',await subtract(pad,grooves),[0,0,0],[rearPull,shift(-22,0,0)])
  const socket=ring('z',6.5,34.38,4.45,.46,64)
  const bezel=turned('z',[[0,4.45],[0,7.35],[.28,7.6],[1.47,7.6],[2.26,6.81],[2.26,5.4],[1.31,4.45]],64)
  const inner=ring('z',4.36,11.55,3.5,.22,64)
  const bolt=await screw(3.4,1.92)
  for(const [index,[station,height]] of eyeCenters.entries()) {
    const path=[rearPull,shift(0,0,-46,.52,.73)]
    add(`tether-${index}`,'QD sleeve','blackSteel',socket,[station,height,0],path,
      {turning:{axis:'z',outer:6.5},mate:{host:'buffer-frame',boreRadius:6.6,insertionDepth:34.43,withdrawalSign:-1}})
    for(const sign of sides) {
      const at=distance=>[station,height,sign*distance]
      const out=distance=>[rearPull,shift(0,0,sign*distance,.24,.52)]
      add(`bezel-${index}-${sign}`,'Inset socket rim','blueSteel',bezel,at(17.3),out(83),{flip:sign<0})
      add(`lining-${index}-${sign}`,'Hardened inner race','steel',inner,at(12.8),[...path,shift(0,0,sign*23,.74,.94)])
      add(`qd-stop-${index}-${sign}`,'Socket end stop','oxide',bolt,at(6.62),[...path,shift(0,0,sign*15,.74,.94)],{flip:sign<0})
    }
  }
}

async function cheek(add) {
  const rest=contour([[33.5,251.1,4],[51.5,227.09,5],[119.5,227.09,4],[160,249.5,5],[157,256.9,6],[40,257,7]],0,12)
  const guide=turned('y',[[0,0],[0,3.82],[.7,4.5],[25.1,4.5],[25.15,4.28],[25.15,0]],56)
  const movement={motion:'riser'}
  const path=[rearPull,shift(0,44,0,.24,.52)]
  for(const [index,station] of columnStations.entries()) {
    add(`cheek-post-${index}`,'Guided riser post','blueSteel',guide,[station,201.88,0],path,{...movement,
      turning:{axis:'y',outer:4.5},mate:{host:'buffer-frame',boreRadius:4.61,insertionDepth:25.12,axisLocal:[0,1,0]}})
  }
  const platePath=[...path,shift(0,14,0,.52,.76)]
  add('cheek-rest','Adjustable cheekpiece','nylon',prism(rest,44,'z',2.8,6),[0,0,0],platePath,movement)
}

function palm(rows) {
  const sections=rows.map(([height,back,front,half,exponent=.72])=>{
    const signed=value=>Math.sign(value)*Math.abs(value)**exponent
    const profile2D=Array.from({length:56},(_,sample)=>{
      const angle=tau*sample/56
      return [(back+front)/2+signed(Math.cos(angle))*(front-back)/2,half*signed(Math.sin(angle))]
    })
    return {point:new THREE.Vector3(0,height,0),profile2D}
  })
  return multiSectionLoft(sections,{...normOptions,initialNormal:new THREE.Vector3(1,0,0)})
}

async function grip(add,hardware) {
  const path=[shift(0,-24,0,.49,.76),shift(-20,-38,0,.44,.78)]
  const body=palm([[80,179,222,15],[80.7,178.5,222.35,15.6],[82,178.4,222.4,16.2],[86,179,221,16.6],
    [90,180.1,221.75,16.8],[98,182.3,224.8,17.35],[110,185.95,229.1,17.95],[121,190.4,233.2,17.86],
    [129,194,236.4,17.55],[135,197.5,239.4,17.34],[139,200.65,243,16.75],[142,203.42,245.9,16.22],
    [144,205.6,246.4,16],[147,208.9,245.7,15.8],[151,211.8,245.6,15.43],[155,213.4,247,15.25],
    [159,214.2,251.6,15.35],[163,214.15,254.85,15.72],[167,212.95,255.5,16.41],[171,210.4,255.8,17,.55],
    [175,206.6,256.5,17.65,.52],[177.55,204,256.5,17.7,.51],[178.93,204,255.4,16.8,.5]])
  const cavity=palm([[76,184,217,11],[89,185,217,11.85],[111,192,224,12],[136,205,233.5,11.5],
    [149,215,240.5,10.8],[156,220,243,10],[159,224,241,9]])
  const recess=contour([[187.5,94,5],[209,88,4],[228.5,135,6],[207,143,5]],0,10)
  const cuts=[cavity,drill('y',2.32,18,234,168,0),drill('y',4.19,5,234,178.4,0)]
  for(const sign of sides) cuts.push(place(prism(recess,10),0,0,sign*18.4))
  for(let index=0;index<10;index++) {
    const height=93+index*4.38
    cuts.push(place(plate(7,1.7,25,.8,0,0,0,0).rotateZ(-.31),225.24+index*1.62,height,0))
  }
  const web=palm([[176.2,205.9,218,16],[178.48,203.3,217.35,16.8],[180.3,201.86,215.55,16.86],
    [183,200,212.75,16.62],[185.7,198.55,209.55,16.17],[188,198,206.85,15.38],[189.5,198.45,203.7,14.4],[190,199.4,202.2,13.43]])
  add('grip-tang','Hollow palm swell and beavertail','polymer',await subtract(await union([body,web]),cuts),[0,0,0],path)
  const bolt=await screw(4.03,2.8,'y',14.8)
  const release=shift(0,26,0,.77,.99)
  hardware('grip-bolt','Recessed grip socket','steel',bolt,[234,175.97,0],[...path,release],{followId:'grip-tang',isolatedPath:[release]})
  const cheek=prism(contour([[187.73,94.15,5],[208.88,88.24,4],[228.26,134.91,6],[207.1,142.74,5]],0,10),4.82,'z',1.37,5)
  for(const sign of sides) add(`palm-${sign}`,'Stippled thumb pad','nylon',cheek,[0,0,sign*15.87],[...path,shift(0,0,sign*20)])
  const heel=palm([[73,184,219,13.4],[73.7,181.6,220.8,14.3],[75.5,179.55,222.28,15.4],
    [77.8,178.75,222.95,15.88],[79.4,178.77,222.91,15.62],[79.94,179.1,222.44,15.25]])
  const exit=shift(0,-16,0,.62,.84)
  const pocket=plate(15.3,4.6,12,1.28,0,200,76.56,18.95)
  add('grip-cap','Storage shoe','rubber',await subtract(heel,pocket),[0,0,0],[...path,exit])
  add('grip-latch','Storage latch','gunmetal',plate(15.05,4.4,2.56,1.2,.49,200,76.56,14.29),[0,0,0],
    [...path,exit,shift(0,0,19,.36,.53)])
}

export async function buildFurniture(inventory) {
  const add=inventory.add('buttstock'), hardware=inventory.add('micro_hardware')
  await stock(add,hardware)
  await cheek(add)
  await grip(inventory.add('pistol_grip'),hardware)
}
