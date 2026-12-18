import { add, align, at, attach, composeQ, dimensions, identity, length, mul, polar, rotate, rx, ry, rz, servoAngles, sub, tau, unit } from '../kin.js'
import { along, around, axes, circle, coaxial, hole, spread, step } from '../geometry.js'

export function buildControls(model,factory) {
  const part = factory('swashplate_controls','SC')
  const fixed = state=>state.swashplate.lower, spinning = state=>state.swashplate.upper
  const mast = part('mast','花键旋翼主轴','titanium',[[.37,.69,0,1210,0]],state=>at([0,2590,0],ry(state.rotorAngle)),{drives:['hub-flange']})
  const shaft = mast.tube(48,27,660,[0,0,0],'y','titanium',64)
  around(16,angle=>mast.box([4,38,5],polar(49,angle,311),0,'steel',ry(angle)))
  const slide = part('uniball','球铰万向导套','steel',spread(0,310),state=>at([0,state.swashplate.height,0]))
  slide.lathe([[48.07,-30],[72,-30],...[ -27,-20,-10,0,10,20,27].map(height=>[Math.sqrt(80**2-height**2),height]),[72,30],[48.07,30]],[0,0,0],'y','steel',64)
  coaxial(model,'uniball','mast',shaft,48.07,48,375,axes.y)
  const cradle = part('uniball-race','万向导套外圈','gold',spread(0,-5),fixed)
  cradle.tube(118,80.08,56,[0,-1,0],'y','gold',96,3)
  const bottom = part('swash-lower','静止下倾斜盘','gold',spread(0,-112),fixed,{drives:['swash-race-fixed']})
  bottom.plate(circle(210,72),[circle(94,64),...around(12,angle=>hole(141*Math.cos(angle),141*Math.sin(angle),17))],21,[0,-39.5,0],'y')
  bottom.box([21,4,28],[0,-48,-155],1,'steel')
  for (const angle of servoAngles) {
    bottom.box([86,21,54],polar(227,angle,-39.5),7,'gold',ry(angle))
    bottom.tube(27,0,21,polar(248,angle,-39.5),'y','gold',32,2)
  }
  const race = part('swash-race-fixed','下盘角接触滚道','steel',spread(0,-54),fixed)
  race.tube(197,136,17,[0,-20.5,0],'y','steel',80,2)
  const topRace = part('swash-race-mobile','上盘角接触滚道','titanium',spread(0,59),spinning)
  topRace.tube(197,136,15,[0,19.5,0],'y','titanium',80,2)
  const cagePose = state=>attach(fixed(state),[0,0,0],ry(state.rotorAngle*.5))
  const cage = part('swash-cage','角接触滚珠保持架','gold',[],cagePose)
  cage.tube(157.94,137,10,[0,0,0],'y','gold',96,1)
  around(16,(angle,index)=>{
    const ball = part(`race-ball-${index}`,'角接触精密钢球','titanium',[[.58,.93,...polar(40,angle)]],cagePose)
    ball.ball(12,polar(170,angle),'titanium',20)
  })
  const top = part('swash-upper','同步旋转上倾斜盘','titanium',spread(0,125),spinning)
  top.plate(circle(207,72),[circle(96,64),...around(12,angle=>hole(152*Math.cos(angle),152*Math.sin(angle),15))],17,[0,35.5,0],'y')
  around(4,angle=>{
    top.box([80,17,47],rotate(ry(angle),[205,35.5,92]),6,'titanium',ry(angle))
    top.tube(23,0,17,rotate(ry(angle),[228,35.5,94]),'y','titanium',24,2)
  })
  const collar = part('scissor-collar','旋转剪刀臂驱动箍','steel',spread(0,545),state=>at([0,2860,0],ry(state.rotorAngle)))
  collar.tube(72,48.07,35,[0,0,0],'y','steel',64,3)
  collar.tube(72,65,6,[0,0,0],'y','gold',64)
  servoAngles.forEach((angle,index)=>{
    const pose = state=>state.swashplate.servos[index].frame
    const base = part(`servo-foot-${index}`,'伺服缸双耳底座','steel',spread(0,-482),pose)
    base.box([69,11,75],[0,13.5,0],4)
    base.ball(10,[0,10,0])
    for (const side of [-1,1]) base.box([48,35,12],[0,24,side*21],5,'titanium')
    base.tube(9,0,64,[0,29,0],'z','gold',16)
    const cylinder = part(`servo-barrel-${index}`,'液压伺服缸筒','gold',spread(0,-397),pose)
    cylinder.lathe([[0,41.5],[24,41.5],[28,47],[28,60],[24,64],[24,172],[28,176],[28,191],[25,195],[11.08,195],[11.08,79],[0,79]])
    for (const height of [68,168]) cylinder.tube(26,23,6,[0,height,0],'y','steel')
    cylinder.box([18,77,25],[31,112,0],4,'steel')
    for (const height of [87,137]) cylinder.tube(7,3,12,[44,height,0],'x','red',6)
    const piston = part(`servo-rod-${index}`,'镜面镀铬活塞杆','chrome',spread(0,-214),state=>attach(pose(state),[0,state.swashplate.servos[index].length,0]))
    const rod = piston.tube(11,0,143,[0,-85.5,0],'y','chrome',32)
    piston.tube(16,9,16,[0,-23,0],'y','steel',6,1)
    coaxial(model,cylinder.record.id,piston.record.id,rod,11.08,11,71,axes.y)
    const knuckle = part(`servo-head-${index}`,'伺服杆端关节','titanium',spread(0,-158),state=>at(state.swashplate.servos[index].top,ry(angle)))
    knuckle.ball(14)
    knuckle.tube(6,0,36,[0,0,0],'z','steel',16)
  })
  around(4,(angle,index)=>{
    const pose = state=>state.blades[index].link
    const linkPath = (extra,offset = 0)=>[step(0,.08,rotate(ry(angle),[0,0,43])),step(.34,.58,polar(200,angle)),step(.61,.94,rotate(ry(angle),add(mul(unit(dimensions.linkSpan),extra),[0,155,offset])))]
    const ballLower = part(`pitch-ball-base-${index}`,'上盘球头销','chrome',spread(0,172),state=>attach(spinning(state),[0,0,0],ry(angle)))
    ballLower.ball(10,dimensions.linkLower,'chrome',24)
    ballLower.box([19,27,16],[228,57.5,84],3,'steel')
    ballLower.tube(6,0,14,[228,63,90],'z','titanium',16)
    const ballUpper = part(`pitch-ball-horn-${index}`,'摇臂球头销','chrome',[step(.35,.74,polar(65,angle,260))],state=>attach(state.blades[index].grip,dimensions.linkUpper))
    ballUpper.ball(10,[0,0,0],'chrome',24)
    const shaftVector = dimensions.linkSpan
    const section = ratio=>mul(shaftVector,ratio)
    for (const end of [0,1]) {
      const pin = end ? ballUpper : ballLower
      const eye = part(`link-eye-${index}-${end}`,end?'上鱼眼球碗':'下鱼眼球碗','steel',linkPath(end ? 154:0),pose,{mates:[{type:'Spherical',other:pin.record.id,localCenter:section(end),radius:10,coneLimit:22}]})
      eye.tube(18,10.07,13,section(end),'z','titanium',48,1.5)
      eye.rod(section(end ? .82:.046),section(end ? .954:.18),7.5,'steel')
      eye.rod(section(end ? .82:.145),section(end ? .855:.18),11,'gold',6)
    }
    const link = part(`pitch-link-${index}`,'变距拉杆调节筒','titanium',linkPath(77),pose,{drives:[`pitch-horn-${index}`]})
    link.rod(section(.18),section(.82),8.5)
    link.rod(section(.385),section(.615),10.5,'steel',6)
    for (const ratio of [.24,.73]) link.rod(section(ratio),section(ratio+.03),9,'red')
  })
  for (const index of [0,1,2]) {
    const angle = index ? .88+(index-1)*Math.PI : Math.PI/2
    const scissor = state=>state.swashplate.scissors[index]
    const segments = index ? [[480,215],[219,215]] : [[-443,265],[-211,265]]
    for (const [side,[height,radial]] of segments.entries()) {
      const ends = state=>{
        const {start,elbow,end} = scissor(state)
        return side ? [end,elbow] : [start,elbow]
      }
      const pose = state=>{
        const [from,to] = ends(state)
        return at(from,align(axes.y,sub(to,from)))
      }
      const lever = part(`scissor-${index}-${side}`,index?'双联旋转剪刀臂':'防扭剪刀臂','titanium',[step(.43,.93,polar(radial,angle,height))],pose,{variant:side})
      const span = index ? 130 : 170
      lever.ball(index?8:7.99,[0,0,0],'steel',24)
      lever.tube(6,0,span-(side?8:16),[0,side?span/2-4:span/2,0],'y','titanium',12)
      if (side) lever.ball(8,[0,span,0],'gold')
    }
  }
  flightDeck(part)
  controlRuns(part)
}

function controlRuns(part) {
  for (const [index,horizontal] of [158,-158,0].entries()) {
    const side=Math.sign(horizontal), split=side*77
    const aft=part(`mix-rocker-${index}`,'混控输出摇臂','gold',spread(split,42,129),at([horizontal,592,1584]),{travel:[.46,.99,0,123,296],zone:'cockpit',drives:[`mix-rod-${index}`]})
    aft.box([22,144,30],[0,72,0],5)
    aft.tube(25,7,43,[0,148,0],'x','steel',24,2)
    aft.box([23,25,41],[0,148,-26],4,'titanium')
    const push=part(`mix-rod-${index}`,'水平操纵推拉杆','titanium',spread(split,56,67),at([horizontal,740,1036]),{travel:[.46,.99,0,123,296],zone:'cockpit',drives:[`mix-bellcrank-${index}`]})
    push.tube(8,4,1003.4,[0,0,-.25],'z','titanium',16)
    for (const sign of [-1,1]) push.tube(12,7,23,[0,0,sign*482],'z','gold',6,1)
    const bell=part(`mix-bellcrank-${index}`,'转向双耳叉','steel',spread(split,-117,0),at([horizontal,740,511]),{travel:[.46,.99,0,123,0],zone:'cockpit',drives:[`mix-vertical-${index}`]})
    bell.box([29,48,46],[0,0,0],5)
    bell.tube(18,5,41,[0,0,0],'x','gold',24,1)
    const riser=part(`mix-vertical-${index}`,'垂直操纵推拉杆','titanium',spread(split,0,0),at([horizontal,1542,511]),{drives:[`servo-feed-${index}`]})
    riser.tube(8,5,1556,[0,0,0],'y','titanium',16)
    for (const height of [-741,-175,188,741]) riser.tube(11,7,32,[0,height,0],'y','steel',12,1)
    const route = part(`servo-feed-${index}`,'伺服阀控制管','gold',[step(.38,.43,polar(8,servoAngles[index])),...spread(split,86,0)],at([0,0,0]),{drives:[`servo-barrel-${index}`]})
    route.box([38,47,35],[horizontal,2343.5,511],6,'steel')
    const path = side ? [[horizontal,2347,493],[side*176,2347,424],[side*338,2347,238],[side*366,2347,-89],[side*312,2347,-166],[side*293,2347,-169.16],[side*277.13,2347,-160]] : [[0,2347,493],[0,2347,440],[0,2347,350],[0,2347,320]]
    route.pipe(path,5.8,'gold',32,12)
    route.tube(9,3,15,[horizontal,2347,486],'z','titanium',6,1)
    const end=part(`servo-port-${index}`,'伺服阀浮动接头','steel',spread(split,38,0),state=>attach(state.swashplate.servos[index].frame,[50.08,87,0]))
    end.tube(6,3,11,[5.5,0,0],'x','titanium',16,1)
    end.tube(4,2,8,[15,0,0],'x','steel',16)
    end.tube(7,4,5,[7.5,0,0],'x','gold',6,.5)
    route.rod(polar(314,servoAngles[index],2347),polar(322,servoAngles[index],2347),7,'rubber',24,5.5)
  }
}

function flightDeck(part) {
  const flight = (id,name,material,path,pose)=>part(id,name,material,path,pose,{travel:[.46,.99,0,123,296],zone:'cockpit'})
  const base = flight('control-mixer','机械混控器','steel',spread(0,-44),at([0,556,1625]))
  base.box([680,72,180],[0,0,0],14)
  for (const horizontal of [-285,-125,125,285]) base.tube(22,8,100,[horizontal,0,93],'z','gold',16)
  for (const side of [-1,1]) {
    const mount = flight(`pedal-pushrod-${side}`,'脚蹬推拉杆','titanium',spread(0,0,65),at([side*125,556,1768]))
    mount.tube(9,0,150,[0,0,75],'z')
    const pedal = flight(`pedal-${side}`,'航向脚蹬','steel',spread(0,0,145),state=>at([side*125,556,1930],rx(side*state.input.pedal*.16)))
    pedal.ball(12)
    pedal.rod([0,0,0],[0,152,27],12)
    pedal.tube(17,6,157,[0,152,27],'x','rubber')
    const lever = flight(side===1?'cyclic':'collective',side===1?'周期变距操纵杆':'总距操纵杆','titanium',spread(side*80,110),state=>at([side*285,611,1625],side===1?composeQ(rx(.16*state.input.cyclicPitch),rz(.16*state.input.cyclicRoll)):rx(-state.input.collective*.34)))
    lever.ball(19,[0,0,0],'steel')
    lever.tube(16,0,306,[0,153,0])
    lever.pipe([[0,301,0],[0,352,0],[0,397,-42],[0,425,-80]],16)
    lever.rod([0,425,-80],[0,486,-140],23,'rubber')
    lever.ball(11,[0,490,-144],'red')
  }
}
