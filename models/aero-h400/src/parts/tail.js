import { add, at, attach, dimensions, mul, rx, ry, rz, sub, tau, unit } from '../kin.js'
import { around, axes, coaxial, spread, step } from '../geometry.js'
import { bevel } from './gearbox.js'
import { airfoil } from './rotor.js'

function halfBearing(outer,inner,sign,opening=0) {
  return [outer,inner].flatMap(radius=>Array.from({length:25},(_,index)=>{
    const angle = (radius===outer?index:24-index)*(Math.PI-opening)/24
    return [Math.cos(angle)*radius,sign*Math.sin(angle)*radius]
  }))
}

export function buildTail(model,factory) {
  const part = factory('tail_drive_rotor','TR')
  const line = (id,name,finish,offset,depth,shift,spin = true,extra = [])=>part(id,name,finish,[...extra,...spread(0,0,shift)],state=>at([offset,1790,-depth],rz(spin?state.tailDriveAngle:0)),{drives:spin?['tail-pinion']:[]})
  const sections = [[380,465,1350,920],[380,1426,2440,1970],[0,2600,3580,3060],[0,3656,4710,4170],[0,4786,5830,5300],[0,5906,6910,6400]]
  for (const [index,[offset,start,end,station]] of sections.entries()) {
    const shift = 415-185*index
    const shaft = line(`tail-shaft-${index}`,'空心铝合金尾传轴', 'titanium',offset,(start+end)/2,shift)
    shaft.record.variant = end-start
    shaft.tube(29,24,end-start,[0,0,0],'z','titanium',40,1)
    for (const side of [-1,1]) {
      shaft.tube(40,28,17,[0,0,side*((end-start)/2-8.5)],'z','steel',32,2)
      shaft.tube(30,28,14,[0,0,side*((end-start)/2-46)],'z','gold')
    }
    if (index!==1 && index!==5) {
      const coupling = line(`tail-coupling-${index}`,'挠性膜片联轴器','gold',offset,end+38,shift-84)
      coupling.tube(35,21,76,[0,0,0],'z','steel',36,2)
      for (const depth of [-30,-9,0,9,30]) coupling.tube(49,34,6,[0,0,depth],'z',depth===0?'rubber':'gold',32,1)
      around(6,angle=>coupling.tube(4,0,76,[42*Math.cos(angle),42*Math.sin(angle),0],'z','titanium',6))
    }
    for (const side of [-1,1]) {
      const bearing = line(`hanger-${index}-${side}`,side===1?'吊架上轴瓦':'吊架下轴瓦','gold',offset,station,shift,false,[[.39,.61,0,side*137,0]])
      bearing.plate(halfBearing(46,29.42,side),[],52)
      bearing.plate(halfBearing(53,43,side),[],34,[0,0,0],'z','steel')
      for (const sign of [-1,1]) bearing.box([25,12,49],[sign*54,side*6,0],2,'titanium')
    }
    const size = offset ? 180 : 130
    const mount = line(`tail-support-${index}`,'传动轴吊架底座','steel',offset,station,shift,false,[[.39,.61,0,-239,0]])
    mount.box([129,14,92],[0,7-size,0],4)
    mount.box([65,size-53,30],[0,-(size+53)/2,0],3,'titanium')
    for (const side of [-1,1]) mount.beam([side*46,-size+12,0],[side*22,-65,0],13,38,'steel')
    for (const sign of [-1,1]) {
      const stud = line(`hanger-lock-${index}-${sign}`,'吊架锁紧螺钉','titanium',offset,station,shift,false,[[.39,.61,0,238,0]])
      stud.tube(7,0,11,[sign*60,17.5,0],'y','titanium',6,1)
    }
  }
  const bridge = line('tail-pto-relay','尾传平行轴转接器','steel',0,2520,147,false)
  bridge.box([380,116,160],[190,0,0],19)
  for (const horizontal of [0,380]) {
    bridge.tube(67,0,160,[horizontal,0,0],'z','gold',40,5)
    bridge.tube(71,65,7,[horizontal,0,0],'z','titanium',40,1)
  }
  for (const depth of [-54,-20,20,54]) bridge.box([268,125,9],[190,0,depth],4,'titanium')
  const housing = (id,name,finish,side,drop,axial,pose=at(dimensions.tail),options={})=>part(id,name,finish,[[.43,.94,side,drop,axial-743]],pose,options)
  const pinion = housing('tail-pinion','尾减输入伞齿 Z16','gold',0,0,117,state=>at(dimensions.tail,rz(state.tailDriveAngle)),{drives:['tail-wheel']})
  bevel(pinion,16,22,32,8,45,89,'z','gold')
  pinion.tube(21,8,51,[0,0,114.5],'z','steel',32,2)
  const flange = housing('tail-pinion-flange','尾减入口连接盘','gold',0,0,224,state=>at(dimensions.tail,rz(state.tailDriveAngle)))
  flange.tube(33,21.3,10,[0,0,135],'z','gold',32,1)
  const bearing = housing('tail-pinion-bearing','尾减输入轴承','steel',0,0,195)
  bearing.tube(48,21.4,38,[0,0,109],'z','steel',40,3)
  const block = housing('tail-gear-shell','尾减铸造后半壳','gold',-197,0,0,at(dimensions.tail),{envelope:true})
  block.plate(halfBearing(117,99,-1,.56),[],174,[4,0,0],ry(Math.PI/2),'gold')
  block.box([48,137,96],[-67,0,42],9,'steel')
  block.box([120,13,90],[0,-123.5,0],4,'steel')
  block.box([29,60,20],[-62.5,0,108],3,'steel')
  const front = housing('tail-gear-hood','尾减前半壳','gold',119,0,0,at(dimensions.tail),{envelope:true})
  front.plate(halfBearing(117,99,1,.56),[],112,[35,0,0],ry(Math.PI/2))
  const wheel = housing('tail-wheel','尾减从动伞齿 Z40','titanium',5,0,0,state=>state.tailFrame,{drives:['tail-spindle']})
  bevel(wheel,40,50,83,16,35,73,'x','titanium',-.081)
  const spindle = housing('tail-spindle','尾桨变距主轴','steel',208,0,0,state=>state.tailFrame)
  const journal = spindle.tube(22,10,157,[151.5,0,0],'x','titanium',48,1)
  const cover = housing('tail-gear-cap','尾轴端盖轴承','steel',445,0,0,at(dimensions.tail),{envelope:true})
  cover.tube(115,22.4,22,[102,0,0],'x','steel',48,3)
  cover.tube(55,22.4,12,[119,0,0],'x','gold',36,2)
  coaxial(model,cover.record.id,spindle.record.id,journal,22.4,22,52,axes.x,-1)
  const slider = housing('tail-slider','尾桨变距滑套','gold',620,0,0,state=>attach(state.tailFrame,[state.tailSlider,0,0]),{mates:[{type:'Prismatic',other:'tail-spindle',axis:axes.x,travel:[-14,14]}]})
  slider.tube(41,22.4,38,[168,0,0],'x','gold',48,3)
  slider.tube(47,39,9,[168,0,0],'x','steel',40,1)
  const hub = housing('tail-hub','双叶尾桨桨毂','titanium',918,0,0,state=>state.tailFrame)
  hub.tube(51,12,80,[270,0,0],'x','titanium',36,4)
  hub.tube(27,0,16,[318,0,0],'x','gold',6,2)
  for (const [index,sign] of [1,-1].entries()) {
    slider.rod([168,sign*26,sign*14],[168,sign*96,sign*57],8,'titanium')
    slider.ball(10,[168,sign*96,sign*57],'steel')
    const tie = housing(`tail-link-${index}`,'尾桨球铰变距拉杆','chrome',733,0,0,state=>state.tailBlades[index].link)
    tie.tube(5,0,82,[51,0,0],'x')
    tie.tube(7,4,27,[51,0,0],'x','steel',6)
    const pivot = state=>state.tailBlades[index].pivot
    const grip = housing(`tail-grip-${index}`,'尾桨变距桨夹','steel',891,sign*110,0,pivot)
    grip.tube(28,0,90,[96,0,0],'x','steel',28,4)
    grip.tube(33,24,11,[124,0,0],'x','gold')
    grip.rod([96,0,sign*17],[96,0,sign*57],9,'titanium')
    grip.ball(10,[96,0,sign*57],'steel')
    const blade = housing(`tail-blade-${index}`,'扭转尾桨叶','carbon',891,sign*242,0,pivot)
    blade.mesh(airfoil([[141,70,0],[185,118,-.7],[226,151,-1],[674,153,-6],[764,143,-7,9]]))
    const tip = housing(`tail-tip-${index}`,'尾桨高可视端帽','pearl',891,sign*319,0,pivot)
    tip.mesh(airfoil([[764.7,143,-7,9],[811,140,-7,10]]),[0,0,0],undefined,'amber')
    tip.mesh(airfoil([[811,140,-7,10],[852,120,-7.2,17]]))
  }
}
