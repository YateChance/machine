import { arcBoard, axisY, dome, plate, woods } from './craft.js'
import { cut, disc, panel, tube, turn } from '../solids.js'
import { pins, rad, travel } from '../kin.js'

const sides = [-1, 1]
const roof = travel([0,239,0],.49,.87)
const across = [0,Math.PI / 2,0]
const flat = [Math.PI / 2,0,0]
const back = displacement => travel([0,0,-displacement],.22,.43)

export async function chest({ part, add, box, cyl, ring, rivet, rod, model }) {
  const base = part('plinth', [0,0,0], null, true)
  box(base,'oakDeep',[0,13,0],[720,420,26],5,2,0,flat)
  for (const sign of sides) {
    box(base,'forged',[0,13,215 * sign],[720,26,10],3,1.5)
    box(base,'forged',[365 * sign,13,0],[420,26,10],3,1.5,0,across)
    for (const across of [-331,-159,0,159,331]) rivet(base,[across,13,220 * sign],sign < 0 ? 'z-' : 'z',1.08,'nail')
  }
  box(part('velvet-bed',[travel([0,38,0],.48,1)]),'velvet',[0,30,0],[656,360,8],12,3,0,flat)
  for (const [index, sign] of sides.entries()) {
    const batten = part(`inside-cleat-${index}`, [travel([-sign * 36,0,0],0,.25),travel([0,46,0])])
    box(batten,'oakDeep',[sign * 318,162,0],[24,256,36],4,1.7)
    for (let row = 0; row < 4; row++) {
      const rise = travel([0,64 + 16 * row,0],.55,.96)
      const height = 61.5 + row * 71
      const plank = part(`long-plank-${index}-${row}`,[travel([0,0,sign * 43],.38,.6),rise])
      box(plank,woods[(row * 2 + index) % 7],[0,height,sign * 195],[720,71,30],3,2.3)
      box(plank,'velvet',[0,height + (row === 0 ? 9 : 0),sign * 179],[653,row === 0 ? 52 : row === 3 ? 56 : 70.7,2],1.4,.7)
      const end = part(`end-plank-${index}-${row}`,[travel([sign * 47,0,0],.36,.63),rise])
      box(end,woods[(row + 2 * index) % 7],[sign * 345,height,0],[359.5,71,30],3,2.1,0,across)
    }
    for (const [side, corner] of sides.entries()) {
      const guard = part(`angle-iron-${index * 2 + side}`,[travel([corner * 94,0,sign * 95],.03,.37), travel([0,88,0],.59,.95)])
      box(guard,'forged',[corner * 341,168,sign * 215],[54,283.6,10],4,1.7)
      box(guard,'forged',[corner * 365,168,sign * 184],[52,283.6,10],3,1.8,0,across)
      const wrap = part(`body-strap-${index * 2 + side}`,[travel([0,0,sign * 102],.22,.37),travel([0,86,0],.58,1)])
      box(wrap,'forged',[corner * 159,168,sign * 215],[38,283.6,10],3,1.4)
      for (const height of [46,106,171,239,291]) {
        for (const offset of [159,337]) rivet(offset === 159 ? wrap : guard,[corner * offset,height,sign * 220], sign > 0 ? 'z' : 'z-',1.13,'nail')
        rivet(guard,[corner * 370,height,sign * 185],corner > 0 ? 'x' : 'x-',1.11,'nail')
      }
      const gusset = plate([[-23,-21],[20,-21],[28,-9],[28,6],[8,24],[-22,24]],5,1.5)
      for (const height of [51,284]) add(guard,gusset,'ironEdge',[corner * 336,height,sign * 222.5],[0,0,corner === 1 ? Math.PI : 0])
    }
    const handle = part(`drop-ring-${index}`, [travel([sign * 118,0,0],.04,.36),travel([0,92,0],.55,.98)])
    add(handle,plate([[-71,-16],[-60,21],[-24,31],[0,48],[24,31],[60,21],[71,-16],[38,-22],[0,-41],[-38,-22]],10,2),'iron',[sign * 365,213,0],across)
    for (const end of sides) {
      rivet(handle,[sign * 370,216,end * 53],sign > 0 ? 'x' : 'x-',1.26,'nail')
      add(handle, tube([[370,228],[382,228],[397,222],[396,205],[387,197],[370,198]].map(([out,level]) => [sign * out,level,end * 24]),6.5,30),'ironEdge')
    }
    add(handle,tube([[-22,212],[22,212],[51,197],[56,167],[42,139],[0,127],[-42,139],[-56,167],[-51,197]].map(([depth,level]) => [sign * 384,level,depth]),8.6,76,16,true),'forged')
    cyl(handle,'rim',[sign * 384,127,0],10.5,40,'z',28,1)
  }
  const cap = [[-210,0],[210,0]]
  for (let sample = 1; sample < 80; sample++) cap.push([210 * Math.cos(sample * Math.PI / 80),210 * Math.sin(sample * Math.PI / 80)])
  const cheek = plate(cap,24,2.3)
  for (const [index, sign] of sides.entries()) {
    const member = part(`arched-cheek-${index}`, [roof,travel([sign * 47,0,0],.69,.99)],'chest')
    add(member,cheek,'oakEnd',[sign * 348,310.25,0],across)
    box(member,'iron',[365 * sign,324,0],[412,27,10],5,1.4,0,across)
    for (const offset of [-170,-83,0,83,170]) rivet(member,[370 * sign,324,offset],sign === 1 ? 'x' : 'x-',1,'nail')
  }
  const plank = arcBoard([[-335.85,210,185,1.5],[-334,210,185],[334,210,185],[335.85,210,185,1.5]],Math.PI / 12 - .002,1.7)
  for (let index = 0; index < 12; index++) {
    const angle = (index - 5.5) * Math.PI / 12
    const owner = part(`arched-plank-${index}`, [roof,travel([0,Math.cos(angle) * 58,Math.sin(angle) * 58],.78,1)],'chest')
    add(owner,plank,woods[(index * 3 + 1) % 7],[0,310.25,0],[angle,Math.PI / 2,0])
  }
  const strap = arcBoard([[-19,220,210.12,1],[-17.7,220,210.12],[17.7,220,210.12],[19,220,210.12,1]],Math.PI,1.2,96)
  for (const [index, offset] of [-337,-159,159,337].entries()) {
    const sign = Math.sign(offset)
    const slide = travel([sign * (Math.abs(offset) > 200 ? 267 : 402),0,0],.42,.76)
    const belt = part(`lid-strap-${index}`, [slide,roof],'chest')
    add(belt,strap,'forged',[offset,310.25,0],across)
    for (let nail = 0; nail < 9; nail++) {
      const angle = (nail - 4) * 20 * rad, up = Math.cos(angle), out = Math.sin(angle)
      const stud = part(`strap-rivet-${index}-${nail}`,[travel([0,up * 28,out * 28],0,.21),slide,roof],'chest')
      add(stud,dome(7.6),'nail',[offset,310.25 + up * 220.15,out * 220.15],axisY([0,up,out]))
      belt.blockedBy.push(stud.instanceId)
    }
  }
  for (const [index, sign] of sides.entries()) {
    const offset = sign * 237
    const lower = part(`heel-leaf-${index}`,[back(110),travel([0,80,0],.55,.95)])
    const upper = part(`lid-leaf-${index}`,[back(157),roof],'chest')
    box(lower,'iron',[offset,234,-215],[66,123,10],12,2)
    box(upper,'iron',[offset,365,-215],[54,84,10],11,2)
    box(upper,'ironEdge',[offset,335,-209.75],[28,17,1.3],2,.28)
    for (const level of [193,230,275,342,386]) for (const side of sides) rivet(level < 300 ? lower : upper,[offset + side * 15,level,-220],'z-',.95,'nail')
    for (const index of [-1,0,1]) {
      const fixed = index !== 0, owner = fixed ? lower : upper, across = offset + index * 22
      cyl(owner,'ironEdge',[across,312,-232],10,21.5,'x',40,.66,5.25)
      rod(owner,'iron',[across,fixed ? 286 : 331,-216],[across,fixed ? 305 : 319,-228],6)
    }
    const pin = part(`hinge-pin-${index}`,[travel([-sign * 190,0,0],0,.21),back(192),travel([0,153,0],.56,1)])
    const pinMesh = cyl(pin,'steel',[offset,...pins.chest.slice(1)],5,66,'x',36,.3)
    cyl(pin,'rim',[offset - sign * 35,312,-232],8,4,'x',32,.45)
    for (const host of [lower,upper]) {
      host.blockedBy.push(pin.instanceId)
      model.coaxialInsertPairs.push({ host: host.instanceId, pin: pin.instanceId, pinMesh, boreRadius: 5.25, pinRadius: 5, axisLocal: [1,0,0], insertionDepth: 66, withdrawalSign: -sign })
    }
  }
  const keeper = part('keeper',[travel([0,0,97],.24,.48),travel([0,83,0],.53,.92)])
  box(keeper,'iron',[0,262,215],[102,90,10],13,1.7)
  for (const sign of sides) for (const level of [234,290]) rivet(keeper,[sign * 40,level,220],'z',1,'nail')
  const leaf = part('hasp-crown',[travel([0,0,132],.26,.48),roof],'chest')
  add(leaf,plate([[-44,310.5],[44,310.5],[44,365],[31,379],[15,382],[0,397],[-15,382],[-31,379],[-44,365]],10,1.6),'forged',[0,0,215])
  for (const sign of sides) {
    for (const level of [324,365]) rivet(leaf,[sign * 33,level,220],'z',.99,'nail')
    cyl(leaf,'ironEdge',[sign * 31,346,232],10,17,'x',36,.6,4.45)
    box(leaf,'iron',[sign * 31,346,223],[14,14,7],2,.65)
  }
  rivet(leaf,[0,379,220],'z',1.08,'nail')
  const haspPath = [travel([0,0,191],.13,.37),roof]
  const latch = part('hinged-hasp',haspPath,['chest','hasp'])
  cyl(latch,'ironEdge',pins.hasp,10,44.5,'x',40,.6,4.45)
  const journal = part('hasp-pin',[travel([109,0,0],0,.115),travel([0,0,171],.16,.42),roof],'chest')
  const pinMesh = cyl(journal,'steel',pins.hasp,4.2,80,'x',32,.2)
  for (const host of [latch,leaf]) {
    host.blockedBy.push(journal.instanceId)
    model.coaxialInsertPairs.push({ host: host.instanceId, pin: journal.instanceId, pinMesh, boreRadius: 4.45, pinRadius: 4.2, axisLocal: [1,0,0], insertionDepth: 80, withdrawalSign: 1 })
  }
  add(latch,plate([[-22,340],[22,340],[18,310],[26,277],[20,252],[0,241],[-20,252],[-26,277],[-18,310]],10,1.6),'ironEdge',[0,0,225])
  for (const sign of sides) rivet(latch,[sign * 13,315,230],'z',.78,'nail')
  const staple = part('staple',[travel([0,0,165],0,.11),...haspPath],['chest','hasp'])
  const lock = part('captive-padlock',[travel([0,0,99],.06,.15),...haspPath],['chest','hasp'])
  latch.blockedBy.push(lock.instanceId)
  lock.blockedBy.push(staple.instanceId)
  add(staple,tube([[0,259,230.32],[0,259,258],[0,262,276],[0,273,281],[0,285,276],[0,288,258],[0,288,230.32]],5.2,48,14),'iron')
  add(lock,tube([[-23,231,261],[-23,253,261],[-19,264,261],[-10,269.6,261],[0,271.1,261],[10,269.6,261],[19,264,261],[23,253,261],[23,231,261]],6.5,48,18),'nail')
  const profile = [[-43,27],[-40,33],[40,33],[43,27],[41,-7],[37,-20],[27,-31],[13,-37],[0,-39],[-13,-37],[-27,-31],[-37,-20],[-41,-7]]
  const keyway = plate([[-3,0],[-5,-16],[5,-16],[3,0]],19,.4).translate(0,0,13)
  const blank = await cut(plate(profile,34,3.2),[disc(6,19,40,.2).clone().rotateX(Math.PI / 2).translate(0,3,13),keyway])
  add(lock,blank,'brass',[0,201,261])
  for (const sign of sides) {
    cyl(lock,'antique',[sign * 23,234,261],10,5,'y',32,.55)
    rivet(lock,[sign * 31,219,278],'z',.61,'gilt')
  }
  ring(lock,'gilt',[0,204,278],8.5,1.35,'z')
  cyl(lock,'ink',[0,204,271.8],5.84,13.6,'z',40,.3)
  add(lock,plate([[-2.8,0],[-4.8,-15.8],[4.8,-15.8],[2.8,0]],12.9,.2),'ink',[0,201,271.2])
}
