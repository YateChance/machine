import {box,plate,profile,disk,torus,turn,tube,loop,repeat,tau,fastener,alongX,alongY,alongZ,stage,turnedCap} from '../geometry.js'
import {rotation} from '../model.js'

export function convection(add,mate) {
  const drive=rotation([0,256,0],'z',kin=>kin.fanAngle)
  const rotor={motion:drive,followId:'fan-shaft',mate:'Z 轴连续回转'}
  const rear=distance=>alongZ(-distance,.32,.82)
  const slots=[]
  for (let index=0;index<32;index++) {
    const angle=tau*index/32
    slots.push([72*Math.cos(angle),72*Math.sin(angle),84,5.1,2.5,angle+.105])
  }
  const corners=[[-143,-143],[-143,143],[143,-143],[143,143]]
  for (const sign of [-1,1]) for (let index=0;index<5;index++) {
    for (const side of [-1,1]) slots.push([sign*130,side*(84+index*12),35,5.6,2.8])
  }
  add('baffle','放射吸风导流罩','enamel',alongZ(170,.33,.8),[
    plate([0,256,-118],[336,336,3],34,[...slots,...corners.map(point=>[...point,2.55])]),
    tube(loop(324,324,31).map(([right,top])=>[right,256+top,-116.6]),2.3,'pan',10,true),
    ...[24,120,125].map(radius=>torus([0,256,-116.7],radius,1.5,'z','pan')),
    disk([0,256,-115],19,3,'z','pan'),disk([0,256,-113],9,1.5,'z','motor')
  ],{blockedBy:corners.map((_,index)=>`baffle-screw${index}`)})
  for (const [index,[right,up]] of corners.entries()) {
    add(`baffle-screw${index}`,'导流罩内六角螺栓','chrome',alongZ(190,.32,.8),[fastener([right,256+up,-116.5]),disk([right,256+up,-123.5],2.3,14)])
    add(`baffle-post${index}`,'导流罩隔离柱','motor',alongZ(21,.64,1),disk([right,256+up,-147.75],6,56.5,'z',null,24,2.6))
  }
  add('fan-shaft','耐热驱动轴','steel',alongZ(-501,.17,.57),disk([0,256,-202],4,136,'z',null,48),
    {motion:drive,mate:'Z 轴 · 反牙轴端',blockedBy:['acorn','rear-cover'],drives:['impeller','aux-fan']})
  add('impeller','冲压风轮背盘','steel',alongZ(35,.52,.97),[
    disk([0,256,-163],86,3,'z',null,80,4.22),torus([0,256,-163.7],85,1.9),torus([0,256,-161.6],30,1.8),
    ...repeat(10,index=>{
      const angle=(index+.5)*tau/10
      return turn(plate([55*Math.cos(angle),256+55*Math.sin(angle),-161],[48,5,2],2.4),2,angle)
    })
  ],{...rotor,blockedBy:['fan-washer']})
  mate('impeller','fan-shaft',4.22,4,30.5,[0,0,1],-1)
  for (let index=0;index<10;index++) {
    const angle=index*tau/10
    const blade=profile([0,0,0],[[-33,-13],[28,-13],[35,-9],[35,8],[31,12],[-24,12],[-33,4]],2,[],'y')
    blade.geometry.rotateX(Math.PI/2)
    const position=blade.geometry.attributes.position
    for(let vertex=0;vertex<position.count;vertex++) {
      const radius=position.getX(vertex),depth=position.getZ(vertex)
      position.setY(vertex,position.getY(vertex)-.46*(depth+13)+.0035*radius**2)
    }
    blade.geometry.computeVertexNormals()
    blade.geometry.rotateZ(.21).translate(67,0,-148.1).rotateZ(angle).translate(0,256,0)
    blade.rotation=[0,0,0]
    add(`blade${index}`,'离心后倾叶片','steel',alongZ(56,.48,.94),blade,{...rotor,type:'fan-blade'})
  }
  add('hub','风轮轴毂','alloy',alongZ(65,.49,.94),[disk([0,256,-157.5],24,8,'z',null,48,4.22),disk([0,256,-149],16,9,'z',null,40,4.22)],rotor)
  add('fan-washer','轴端碟形垫圈','chrome',alongZ(81,.45,.92),disk([0,256,-142.5],13,4,'z',null,40,4.25),{...rotor,blockedBy:['acorn']})
  add('acorn','左旋黄铜盖形螺母','brass',alongZ(106,.4,.89),[
    profile([0,256,-136.5],repeat(6,index=>[11*Math.cos(index*tau/6),11*Math.sin(index*tau/6)]),8,[[0,0,4.3]]),
    disk([0,256,-131.6],8.6,1.8),turnedCap([0,256,-130.7],8.6)
  ],{...rotor,blockedBy:['baffle']})
  const posts=[[-53,-53],[53,-53],[-53,53],[53,53]]
  add('motor-flange','电机减振安装法兰','zinc',rear(174),[
    plate([0,256,-182],[127,127,4],21,[[0,0,13],...posts.map(([right,up])=>[right,up,5.2])]),
    torus([0,256,-184],20,2.7)
  ],{blockedBy:['endbell']})
  for (const [index,[right,top]] of posts.entries()) {
    add(`grommet${index}`,'电机硅胶隔振垫','rubber',rear(193),disk([right,256+top,-187],9,6,'z',null,28,4.3))
    add(`motor-bolt${index}`,'电机固定肩栓','steel',rear(395),[disk([right,256+top,-185],4,10),fastener([right,256+top,-190],'z',7,-1)])
  }
  add('bearing','前端含油轴承','brass',rear(193),disk([0,256,-188],12.65,16,'z',null,40,4.18))
  mate('bearing','fan-shaft',4.18,4,62,[0,0,1],-1)
  add('rotor','罩极电机笼形转子','motor',rear(209),[disk([0,256,-214],19,35,'z',null,48,4.2),
    ...repeat(18,index=>{
      const angle=index*tau/18
      return disk([19*Math.cos(angle),256+19*Math.sin(angle),-214],.6,33,'z','copper',8)
    })],rotor)
  const coreOutline=[[-27,-44],[30,-44],[46,-28],[46,28],[30,44],[-27,44],[-27,27],[-17,27],[-17,22],[-23,22],[-23,-22],[-17,-22],[-17,-27],[-27,-27]]
  add('stator','叠片硅钢定子铁芯','motor',rear(257),[
    profile([0,256,-215],coreOutline,38,[[0,0,20.5]],'z'),
    ...repeat(15,index=>profile([0,256,-232+index*2.4],coreOutline,.46,[[0,0,20.6]],'z','steel')),
    ...[-1,1].map(side=>box([32,256+side*25,-190],[12,14,12],1.6))
  ],{blockedBy:['endbell','winding'],drives:['fan-shaft']})
  add('bobbin','耐热绕线骨架','ceramic',[rear(257),alongX(-26,.83,1)],[box([-42,256,-215],[15,66,27],2),box([-42,221.5,-215],[29,4,43],1.8)])
  add('bobbin-cap','绝缘骨架压盖','ceramic',[rear(257),alongY(110,.55,.83),alongX(-26,.83,1)],box([-42,291,-215],[29,4,43],1.8))
  add('winding','紫铜漆包励磁线圈','copper',[rear(257),alongY(81,.58,.86),alongX(-26,.83,1)],
    repeat(27,index=>tube(loop(23,36,6).map(([right,front])=>[right-42,225+index*2.38,front-215]),1.25,null,7,true)),{drives:['stator']})
  add('endbell','铝合金轴承端盖','alloy',rear(280),[
    disk([0,256,-237],26.5,5,'z',null,48,11.8),
    ...[-1,1].map(sign=>turn(plate([20,256+sign*23,-237],[35,12,5],5),2,sign*.87))
  ],{blockedBy:['aux-fan']})
  add('bearing-rear','后端含油轴承','brass',rear(302),disk([0,256,-240],11.5,16,'z',null,40,4.2))
  mate('bearing-rear','fan-shaft',4.2,4,114,[0,0,1],-1)
  add('aux-fan','电机外置散热叶轮','graphite',rear(321),[
    disk([0,256,-253],13,9,'z',null,32,4.2),
    repeat(9,index=>{
      const angle=index*tau/9
      return turn(box([28*Math.cos(angle),256+28*Math.sin(angle),-253],[34,3,9],1),2,angle+.19)
    })
  ],rotor)
  add('shaft-clip','驱动轴挡圈','steel',rear(369),disk([0,256,-259],8,2.5,'z',null,32,4.2),rotor)
}

export function cooling(add,mate) {
  const center=[0,535,-149]
  const roll=rotation(center,'x',kin=>kin.blowerAngle)
  const rotating={motion:roll,followId:'blower-shaft',mate:'X 轴连续回转'}
  const lift=alongY(268,.36,.76)
  const left=distance=>[lift,alongX(-distance,.76,1)]
  const right=distance=>[lift,alongX(distance,.76,1)]
  add('duct-floor','冷却风道下壳','zinc',alongY(122,.43,.79),[plate([0,494,1],[510,425,3],8,[[155,29,14.3]],'y'),
    ...[-1,1].map(side=>box([side*254,505,-1],[2,19,416],.6))])
  add('duct-lid','混风导流上壳','zinc',alongY(184,.4,.77),[plate([0,517,45],[498,270,2],11,[],'y'),
    ...[-1,1].map(side=>box([side*248,506,45],[2,20,255],.5)),...[-147,0,147].map(right=>plate([right,518.5,45],[19,245,2],7,[],'y'))])
  for (const sign of [-1,1]) add(`diffuser${sign}`,'混风分流隔板','alloy',alongY(151,.43,.79),turn(box([sign*94,505.75,45],[2,20.3,239],.7),1,sign*.31))
  add('vent-stack','内胆蒸汽烟道','steel',alongY(168,.43,.79),[disk([155,476,30],14,42,'y',null,36,11.4),disk([155,497.8,30],18,1.6,'y',null,36,11.4)],{blockedBy:['catalyst','duct-lid']})
  const perforations=[]
  for (let row=-3;row<=3;row++) for (let col=-3;col<=3;col++) if (row*row+col*col<=12) perforations.push([row*3,col*3,1])
  add('catalyst','催化除味滤网','ceramic',alongY(178,.43,.79),plate([155,500,30],[25,25,2.8],9,perforations,'y'))
  add('scroll','贯流风机蜗壳','zinc',[lift,alongZ(-151,.73,.99)],[
    ...repeat(16,index=>{
      const angle=(index+.5)*Math.PI/16
      return turn(box([-44,535+35*Math.cos(angle),-149-35*Math.sin(angle)],[328,2,7.35]),0,-angle)
    }),box([-44,569,-123],[326,2,52]),box([-44,500,-122],[326,2,54])])
  add('blower-shaft','贯流风机长轴','steel',[lift,alongX(623,.5,.86)],disk([-19,535,-149],3,423,'x'),{motion:roll,drives:['blower-wheel'],blockedBy:['blower-motor']})
  for (const [index,position] of [-211,123].entries()) {
    const path=index?right(59):left(59)
    add(`blower-side${index}`,'滚筒轴承架','zinc',path,[plate([position,533,-149],[78,75,5],14,[[0,2,8.2]],'x'),box([position,497,-149],[5,3,80],.7)])
    add(`blower-bush${index}`,'贯流含油轴套','brass',index?right(79):left(79),disk([position,535,-149],8,8,'x',null,32,3.24))
    mate(`blower-bush${index}`,'blower-shaft',3.24,3,index?111:446,[1,0,0],1)
  }
  for (const [index,position] of [-202,-122,-42,38,114].entries()) {
    add(index?`wheel-web${index}`:'blower-wheel','贯流滚筒端盘','alloy',[lift,alongX((index-2)*17,.949,1)],disk([position,535,-149],29,2,'x',null,48,3.2),rotating)
  }
  for (let index=0;index<24;index++) {
    const angle=tau*index/24,vertical=Math.cos(angle),depth=Math.sin(angle)
    const positions=[-201,-121,-41,39],lengths=[78,78,78,74]
    add(`blower-vane${index}`,'贯流前弯长叶片','steel',[lift,stage(0,40*vertical,40*depth,.87,.945)],
      positions.map((start,slot)=>turn(box([start+lengths[slot]/2,535+24*vertical,-149+24*depth],[lengths[slot],8,1.15]),0,angle+.28)),{...rotating,type:'tangential-vane'})
  }
  add('blower-motor','冷却罩极驱动电机','motor',right(133),[plate([158,535,-149],[57,55,40],9,[[0,0,5]],'x'),
    repeat(12,index=>plate([141+index*3,535,-149],[58,56,.6],9,[[0,0,5]],'x','zinc'))],{drives:['blower-shaft']})
  add('blower-coil','冷却电机绕组','copper',[lift,alongX(133,.76,1),alongZ(42,.75,.99)],repeat(13,index=>torus([143+index*2.5,535,-108.7],9.8,1.3,'x',null,24)))
  add('blower-mount','冷却电机折弯座','zinc',[lift,alongX(104,.76,1),alongY(-36,.76,1)],[plate([132,533,-149],[75,75,4],9,[[0,2,9]],'x'),box([154,500.9,-149],[48,10.8,61],1)])
  add('blower-clamp','电机减振夹','rubber',right(180),disk([181,535,-149],15,6,'x',null,32,3.25))
}
