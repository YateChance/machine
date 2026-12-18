import { add, at, attach, dimensions, mul, polar, rad, rotate, ry, tau } from '../kin.js'
import { around, axes, circle, coaxial, hole, loft, spread, step } from '../geometry.js'

export function airfoil(stations, leading = 0, trailing = 1, thickness = .123) {
  const ratios = Array.from({length:19},(_,index)=>leading+(trailing-leading)*(.5-.5*Math.cos(Math.PI*index/18)))
  const contour = [...ratios.map(ratio=>[ratio,1]), ...ratios.slice(leading ? 0 : 1).reverse().map(ratio=>[ratio,-1])]
  return loft(stations.map(([span,chord,twist,sweep = 0])=>contour.map(([fraction,side])=>{
    const vertical = 5*thickness*chord*(.2969*Math.sqrt(fraction)-.126*fraction-.3516*fraction**2+.2843*fraction**3-.1015*fraction**4)*side
    const depth = (fraction-.34)*chord, angle = twist*rad
    return [span,vertical*Math.cos(angle)-depth*Math.sin(angle),depth*Math.cos(angle)+vertical*Math.sin(angle)+sweep]
  })))
}

function starOutline() {
  const contour = [[235,-42],[235,42],[226,54],[162,63],[134,78],[108,108],[78,134],[63,162],[54,226]]
  return around(4,angle=>contour.map(([horizontal,depth])=>[horizontal*Math.cos(angle)-depth*Math.sin(angle),horizontal*Math.sin(angle)+depth*Math.cos(angle)])).flat()
}

export function buildRotor(model, factory) {
  const part = factory('main_rotor_hub','MR'), head = state=>state.head
  const lower = part('hub-flange','桅杆止推法兰','steel',spread(0,-155),head)
  lower.lathe([[0,-100],[105,-100],[121,-93],[121,-78],[105,-68],[0,-68]],[0,0,0])
  lower.tube(48,0,116,[0,-10,0],'y','titanium',48)
  const star = part('hub-star','四臂锻造星形桨毂','titanium',[],head,{blockedBy:around(4,(_,index)=>`flap-pin-${index}`)})
  const holes = [circle(48.12,48)]
  around(4,angle=>{
    for (const [radius, bore] of [[201,16.12],[139,24]]) holes.push(hole(radius*Math.cos(angle),radius*Math.sin(angle),bore,32))
    holes.push(hole(105*Math.cos(angle+tau/8),105*Math.sin(angle+tau/8),18))
  })
  star.plate(starOutline(),holes,116,[0,-10,0],'y')
  const washer = part('mast-lock-ring','主轴花键锁片','gold',spread(0,67),head)
  washer.tube(104,40,12,[0,54,0],'y','gold',48,2)
  const lock = part('mast-locknut','主轴十二角锁紧螺母','steel',spread(0,130),head)
  lock.tube(85,34,40,[0,80,0],'y','steel',12,4)
  lock.tube(34,0,40,[0,80,0],'y','titanium',32)
  const hat = part('hub-cap','防振整流帽','pearl',[[.17,.34,0,295,0]],head)
  hat.lathe([[0,100],[147,100],[181,106],[190,117],[185,126],[146,139],[88,147],[0,150]],[0,0,0],'y','pearl',64)
  hat.tube(49,0,10,[0,155,0],'y','titanium',48,3)
  around(4,(angle,index)=>{
    const arm = state=>state.blades[index].arm
    const hinge = state=>state.blades[index].hinge
    const grip = state=>state.blades[index].grip
    const surface = ['amber','red','blue','lime'][index]
    const path = (out,height = 0,side = 0,start = .47)=>[step(start,.96,rotate(ry(angle),[out,height,side]))]
    const pin = part(`flap-pin-${index}`,'挥舞铰固定销','steel',[[.31,.46,0,220,0]],arm)
    const journal = pin.tube(16,0,116,[201,-10,0],'y','steel',32)
    pin.tube(25,0,6,[201,51,0],'y','gold',24,1)
    pin.tube(19,0,16,[201,62,0],'y','titanium',6,2)
    coaxial(model,'hub-star',pin.record.id,journal,16.12,16,116,axes.y)
    const heel = part(`flap-seat-${index}`,'挥舞限位橡胶座','rubber',path(62),hinge)
    heel.ball(20)
    heel.lathe([[0,0],[20,0],[45,12],[58,19],[58,35],[0,35]],[0,0,0],'x')
    const damper = part(`lag-pack-${index}`,'摆振阻尼叠层','rubber',path(115),hinge)
    damper.tube(55,19,46,[58,0,0],'x')
    for (const distance of [37,50,64,79]) damper.tube(60,54,4,[distance,0,0],'x','titanium',32,1)
    const bearing = part(`pitch-bearing-${index}`,'变距滚子轴承','gold',path(180),grip)
    bearing.tube(61,21,38,[100,0,0],'x','gold',36,3)
    bearing.tube(63,54,6,[101,0,0],'x','steel')
    const horn = part(`pitch-horn-${index}`,'变距摇臂','titanium',path(238),grip)
    horn.tube(66,22,34,[136,0,0],'x','titanium',40,3)
    horn.plate([[-133,-91],[-133,-77],[-80,-56],[-50,-18],[9,-47],[-24,-81],[-112,-96]], [hole(-72,-73,8)],22,[135,0,0],'x')
    horn.tube(5.5,0,17,[135,-84,136.5],'z','steel',20)
    const barrel = part(`grip-barrel-${index}`,'桨夹锻造筒体','steel',path(298),grip)
    barrel.lathe([[22,153],[57,153],[58,168],[46,180],[46,227],[62,246],[62,256],[22,256]],[0,0,0],'x')
    barrel.tube(50,45,11,[207,0,0],'x',surface)
    const saddle = part(`grip-saddle-${index}`,'双耳桨夹连接鞍','titanium',path(364),grip)
    saddle.box([24,119,152],[268,0,0],7)
    const pinPositions = [360,505]
    const outline = [[280,-76],[530,-76],[570,-55],[579,-30],[579,30],[570,55],[530,76],[280,76]]
    const bores = pinPositions.map(distance=>hole(distance,0,18.13,32))
    for (const sign of [-1,1]) {
      const cheek = part(`grip-ear-${index}-${sign}`,sign>0?'桨夹上耳板':'桨夹下耳板','titanium',path(436,sign*106),grip,{blockedBy:pinPositions.map((_,order)=>`root-bolt-${index}-${order}`)})
      cheek.plate(outline,[...bores,hole(435,0,26)],27,[0,sign*45.5,0],'y')
    }
    const root = part(`blade-root-${index}`,'双孔桨根钛套筒','carbon',path(572),grip,{blockedBy:pinPositions.map((_,order)=>`root-bolt-${index}-${order}`)})
    root.plate([[280,-57],[316,-75],[555,-75],[580,-58],[580,58],[555,75],[316,75],[280,57]],bores,64,[0,0,0],'y')
    pinPositions.forEach((distance,order)=>{
      const bolt = part(`root-bolt-${index}-${order}`,'桨根承力螺栓','steel',[[.31,.46,0,192,0],...path(436,84)],grip)
      const shaft = bolt.tube(18,0,118,[distance,0,0],'y','steel',32)
      bolt.tube(30,0,6,[distance,62,0],'y','gold',32,1)
      bolt.tube(24,0,16,[distance,73,0],'y','titanium',6,2)
      coaxial(model,root.record.id,bolt.record.id,shaft,18.13,18,91,axes.y)
      const nut = part(`root-nut-${index}-${order}`,'桨根自锁螺帽','gold',[[.31,.46,0,-130,0],...path(436,-74)],grip)
      nut.tube(23,10,20,[distance,-69,0],'y','gold',6,2)
    })
    const cuff = part(`blade-cuff-${index}`,'桨根过渡整流套','pearl',path(633),grip)
    cuff.mesh(airfoil([[580,169,0,-20],[635,187,0,-14],[711,231,0,-4],[824.8,302,0]]))
    const blade = part(`blade-${index}`,'扭转复合主桨叶','pearl',path(720),grip,{variant:surface,blockedBy:[`blade-cuff-${index}`]})
    const stations = [[825,302,0],[972,315,-.3],[1580,316,-1.2],[2550,311,-3],[3640,303,-5.3],[4600,297,-7],[4920,286,-7.6,12]]
    blade.mesh(airfoil(stations,.075,1))
    blade.mesh(airfoil(stations,0,.075),[0,0,0],undefined,'titanium',axes.x)
    const stripe = part(`blade-band-${index}`,'桨尖识别带','pearl',path(789),grip,{variant:surface})
    stripe.mesh(airfoil([[4920.2,286,-7.6,12],[4974.8,282,-7.8,16]]),[0,0,0],undefined,surface,axes.x)
    const tip = part(`blade-tip-${index}`,'后掠桨尖配重','steel',path(853),grip)
    tip.mesh(airfoil([[4975,282,-7.8,16],[5060,262,-8,26],[5114,213,-8,49],[5145,139,-8,75]]),[0,0,0],undefined,'carbon',axes.x)
  })
}
