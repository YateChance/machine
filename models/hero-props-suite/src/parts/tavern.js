import * as THREE from 'three'
import { circle, cut, disc, finish, panel, sphere, tube, turn } from '../solids.js'
import { travel } from '../kin.js'
import { grain, plate, roundBoard, upright, woods } from './craft.js'

const table = [-115,0,-72], seat = [346,0,257]
const signs = [-1,1]
const offset = ([first,,last], across, level, out) => [first + across,level,last + out]
const topLift = travel([0,140,0],.12,.65)
const lightLift = travel([0,95,0],0,.3)
const stoolShift = travel([105,0,92],0,.22)

export async function tavern({ part, add, box, cyl, ring, rod }) {
  const pedestal = part('pedestal-block',[0,0,0],null,true)
  const hub = turn([[0,0],[90,0],[96,6],[96,148],[99,152],[99,155],[0,155]],8,Math.PI / 8)
  const pockets = circle(4,1).map(([, , phase]) => panel(30.6,56.6,41,3.5,1).clone().translate(0,79,83).rotateY(Math.PI / 2 - phase))
  add(pedestal,upright(await cut(hub,pockets)),'oakDeep',table)
  const outline = [[89,14],[176,14],[201,9],[212,0],[320,0],[330,11],[330,44],[321,57],[303,65],[266,70],[211,70],[184,77],[163,92],[147,119],[136,143],[89,143]]
  const foot = plate(outline,68,4.2)
  const carving = plate([[105,105],[125,117],[147,82],[181,59],[216,52],[285,52],[305,39],[286,22],[244,25],[214,38],[160,43],[124,55]],5,1.8)
  for (const [index,[across,out,phase]] of circle(4,1).entries()) {
    const leg = part(`carved-foot-${index}`,[travel([across * 70,0,out * 70],.38,.85)],null,true)
    const rotation = [0,-phase,0]
    add(leg,foot,'oakEnd',table,rotation)
    box(leg,'oakDeep',offset(table,across * 77,79,out * 77),[30,56,26],3.5,1,0,[0,Math.PI / 2 - phase,0])
    for (const side of signs) {
      add(leg,carving,'oakWarm',offset(table,-out * side * 34.5,0,across * side * 34.5),rotation)
      const curl = [[115,80],[127,67],[155,55],[192,49],[226,44],[257,37],[276,40],[283,33],[279,29]]
      add(leg,tube(curl.map(([radius,height]) => [radius,height,side * 37]),2.2,34,8),'oakDeep',table,rotation)
    }
  }
  const spindle = part('baluster',[travel([0,44,0],.34,.79)])
  const vessel = [[0,155],[91,155],[99,159],[101,168],[97,177],[88,181],[87,188],[94,193],[96,198],[95,204],[89,210],[87,221],[91,237],[95,253],[98,270],[100,288],[99,309],[96,329],[90,349],[80,376],[74,400],[71,422],[72,446],[78,460],[91,470],[94,482],[92,489],[81,493],[82,502],[87,509],[91,526],[98,541],[109,557],[132,572],[147,581],[151,589],[148,596],[0,596]]
  add(spindle,upright(turn(vessel,96)),'oakEnd',table)
  for (const [height,radius] of [[178,92],[201,94],[483,92],[502,85],[586,148]]) ring(spindle,'oakDeep',offset(table,0,height,0),radius,3.6)
  for (const [across,out] of circle(16,1)) {
    const reed = [[91,224],[99,259],[103,286],[101,313],[95,340],[84,369],[76,400],[72,427]]
    add(spindle,tube(reed.map(([radius,height]) => [across * radius,height,out * radius]),4.8,26,10),'oakDeep',table)
  }
  const lower = part('long-bearer',[travel([0,73,0],.3,.8)])
  box(lower,'oakDeep',offset(table,0,613,0),[638,34,80],7,2.1)
  for (const side of signs) box(lower,'oakDeep',offset(table,side * 181,647.5,0),[274,35,80],4,2)
  box(part('cross-bearer',[travel([0,99,0],.24,.74)]),'oakEnd',offset(table,0,647.5,0),[636,35,80],6,2.8,0,[0,Math.PI / 2,0])
  for (let index = 0; index < 7; index++) {
    const owner = part(`table-board-${index}`,[topLift,travel([0,0,(index - 3) * 23],.65,1)])
    add(owner,roundBoard(416,7,index,52,.45,3.1), woods[index],offset(table,0,691,0),[-Math.PI / 2,0,-Math.PI / 2])
  }
  const stoolTop = part('stool-seat',[stoolShift,travel([0,99,0],.24,.72)])
  add(stoolTop,turn([[0,366],[158,366],[166,369],[170,376],[170,401],[167,407],[160,411],[0,411]],96),'oakHoney',seat)
  ring(stoolTop,'oakEnd',offset(seat,0,377,0),168.5,2.2)
  const distance = height => 118 - height * .085
  for (const [index,[across,out]] of circle(4,1,Math.PI / 4).entries()) {
    const side = Math.sign(across), end = Math.sign(out)
    const skew = new THREE.Matrix4().set(1,-side * .085,0,side * 118,0,1,0,0,0,-end * .085,1,end * 118,0,0,0,1)
    const blank = finish(panel(38,366,38,4,2.4).clone().translate(0,183,0).applyMatrix4(skew))
    const mortise = (height,angle) => panel(24.6,24.6,56,3,.65).clone().rotateY(angle).translate(side * distance(height),height,end * distance(height))
    const leg = upright(await cut(blank,[mortise(153,0),mortise(116,Math.PI / 2)]))
    const post = part(`stool-leg-${index}`,[stoolShift,travel([across * 55,0,out * 55],.79,1)],null,true)
    add(post,leg,'oakWarm',seat)
  }
  for (const [index,level] of [116,153].entries()) for (const [number,side] of signs.entries()) {
    const ordinal = index * 2 + number
    const point = axial => offset(seat,index ? distance(level) * side : axial,level,index ? axial : distance(level) * side)
    const axis = amount => index ? [0,0,amount] : [amount,0,0]
    const railPath = travel(axis(425),.25,.76)
    const rail = part(`stool-tenon-${ordinal}`,[stoolShift,railPath])
    add(rail,grain(panel(24,24,274,3,1.5).clone(),[0,0,1]),'oakEnd',point(0),index ? [0,0,0] : [0,Math.PI / 2,0])
    for (const [end, sign] of signs.entries()) {
      const peg = part(`oak-wedge-${ordinal}-${end}`,[stoolShift,travel(axis(sign * 75),.02,.23),...(end ? [railPath] : [])])
      box(peg,'oakDeep',point(sign * 140),[10,20,6],1.3,.7,0,index ? [0,0,.12] : [0,Math.PI / 2,.12])
      rail.blockedBy.push(peg.instanceId)
    }
  }
  const lighting = [topLift,lightLift]
  const base = part('pricket-base',lighting)
  add(base,turn([[0,717],[79,717],[83,719],[83,724],[78,728],[69,729],[67,734],[60,736],[47,739],[33,745],[29,751],[29,757],[24,760],[0,760]],64),'forged',table)
  for (const [height,radius] of [[724,80],[732,66],[755,28]]) ring(base,'rim',offset(table,0,height,0),radius,1.9)
  const stemLift = travel([0,33,0],.25,.63)
  const stem = part('pricket-shaft',[...lighting,stemLift])
  add(stem,turn([[0,760],[22,760],[23,767],[17,771],[14,778],[18,790],[21,802],[20,814],[15,823],[14,832],[13,855],[17,864],[17,880],[12,887],[9,901],[11,919],[16,927],[16,932],[0,932]],64),'iron',table)
  for (const level of [779,824,863,880,929]) ring(stem,'rim',offset(table,0,level,0),level === 779 ? 14 : 16,2.3)
  const wax = turn([[0,0],[12,0],[13.4,2],[13.6,56],[13.3,73],[12.6,78],[10.8,80],[6,77],[0,76]],40)
  function candle(owner, pos, height, index) {
    const body = add(owner,wax,'beeswax',pos,[0,index,0])
    body.scale.y = height / 80
    body.updateMatrix()
    for (const [drop,[across,out]] of circle(5,1,index * 1.7).entries()) {
      const length = 6 + height * (.15 + .12 * Math.cos(index * 4 + drop * 3))
      const path = [[11,1],[13.6,4],[14,length / 2],[13.8,length]].map(([radius,down]) => offset(pos,radius * across,pos[1] + height - down,radius * out))
      add(owner,tube(path,2.35,14,8),'waxLight')
      add(owner,sphere(2.8,4,2.8),'waxLight',path.at(-1))
    }
    const tip = pos[1] + height
    cyl(owner,'ink',offset(pos,0,tip,0),1.1,14,'y',10,.22)
    add(owner,turn([[0,0],[3,1],[5,4],[5.4,8],[4.6,13],[3.4,18],[.7,28],[0,30]],24),'flame',offset(pos,0,tip + 4,0),[0,0,.11 * Math.sin(index)])
    add(owner,sphere(3.1,6,3.1),'filament',offset(pos,0,tip + 11,0))
  }
  for (const [index,[across,out,angle]] of [...circle(4,1,.29),[0,0,0]].entries()) {
    const level = index === 4 ? 932 : 875
    const point = height => offset(table,across * 121,height,out * 121)
    const spread = travel([across * 63,0,out * 63],.36,.74)
    const path = [...lighting,stemLift,spread]
    if (index < 4) {
      const arm = part(`volute-${index}`,path)
      const curves = [[[13.8,845],[22,845],[34,825],[58,812],[81,813],[106,829],[121,850],[121,875]],[[17.3,871],[25,871],[34,858],[45,840],[44,828],[36,824],[29,831],[33,837]],[[66,813],[87,799],[104,802],[110,812],[104,819],[98,815]]]
      for (const [loop,curve] of curves.entries()) add(arm,tube(curve.map(([radius,height]) => [radius,height,0]),loop ? 3.6 : 5.3,42,12),'forged',table,[0,-angle,0])
      cyl(arm,'rim',point(869),8.4,12,'y',32,1)
    }
    const trayLift = travel([0,42,0],.52,.85)
    const tray = part(`drip-pan-${index}`,[...path,trayLift])
    add(tray,turn([[0,0],[12,0],[14,4],[26,7],[32,12],[33,16],[31,17],[25,13],[19,12],[17,14],[17,23],[15,24],[14,24],[14,12],[0,12]],48),'ironEdge',point(level))
    ring(tray,'rim',point(level + 16),32,1.4)
    const light = part(`taper-${index}`,[...path,trayLift,travel([0,51,0],.38,.69)])
    candle(light,point(level + 12),[88,69,80,74,97][index],index)
  }
  const stub = part('votive',[...lighting,travel([87,0,0],.64,.93)])
  const votivePos = offset(table,224,717,128)
  add(stub,disc(38,3.6,48,1.5),'waxLight',offset(votivePos,0,718.8,0))
  for (const [across,out] of circle(9,28)) add(stub,sphere(13,1.9,10),'beeswax',offset(votivePos,across,719,out))
  candle(stub,offset(votivePos,0,719,0),47,5)
}
