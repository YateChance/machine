import { armor, dark, steel, bronze, hot, rubber, rect, circle, teeth } from '../geometry.js'
import { TAU, datum, sides, tag } from '../kin.js'

const rise = (height, start = 0, end = 1) => [[start,end,0,height,0]]
const shift = (across, height, forward, start = 0, end = 1) => [[start,end,across,height,forward]]
const rotary = { rotates:true, joint:'回转 · Y', datum:'座圈中心' }
const stationary = { joint:'固定 · 定子', datum:'座圈安装面' }
const ringZ = datum.ringZ

export function ring({make}) {
  const boltHoles = Array.from({length:48},(_,index) => circle(1045*Math.cos(index*TAU/48),1045*Math.sin(index*TAU/48),13,12))
  const base = make('ring-base','01','内齿固定下座圈',steel,[0,1340,ringZ],rise(-35),{...stationary,envelope:true})
  base.plate('y',circle(0,0,1140,160),60,undefined,steel,[teeth(120,941.5,920.5,0,.305),...boltHoles],0,.79)
  base.cyl('y',1156,23,[0,-18.5,0],dark,1139,3,144)
  base.cyl('y',1132,12,[0,24,0],dark,1118,2,144,.88)
  base.cyl('y',1007,8,[0,26,0],dark,997,1,144,.71)
  base.bolts('y',48,972,10,9,[0,34.5,0],dark,Math.PI/48)
  base.cyl('y',1113,6,[0,27,0],steel,1077,1,144)
  const race = 1095, ballCount = 32
  const pockets = []
  for (let index=0;index<ballCount;index++) {
    const angle = TAU * index / ballCount, across = race*Math.cos(angle), forward = race*Math.sin(angle)
    pockets.push(circle(across,forward,28.9,24))
    const ball = make(`ring-ball-${index+1}`,'02','回转滚珠',steel,kin => [race*Math.cos(angle-kin.yaw*.5),1398,ringZ+race*Math.sin(angle-kin.yaw*.5),0,0,-kin.yaw*race/56],rise(144,.38,1),{joint:'滚道 · 半速公转'})
    ball.ball(28)
  }
  const cage = make('ring-cage','03','滚珠隔离保持架',bronze,kin=>[0,1398,ringZ,0,kin.yaw*.5],rise(287,.25,.89),{joint:'保持架 · 半速公转'})
  cage.plate('y',circle(0,0,1130,160),16,undefined,bronze,[circle(0,0,1060,160),...pockets],0,.74)
  const upper = make('ring-upper','04','随动上滚道与吊耳',dark,[0,1456,ringZ],rise(525,.02,.74),{...rotary,envelope:true})
  upper.plate('y',circle(0,0,1140,160),60,undefined,steel,[circle(0,0,950,144),...boltHoles],0,.84)
  upper.cyl('y',1146,22,[0,11,0],dark,1139,3,144)
  upper.cyl('y',995,10,[0,22,0],dark,950,2,128)
  upper.cyl('y',1014,4,[0,28,0],dark,1001,1,144)
  upper.cyl('y',1111,4,[0,28,0],dark,1097,1,144)
  for (const side of sides) for (const other of sides) upper.box([232,52,242],[side*747,-4,other*500],dark,32,4)
  const basket = make('ring-platform','05','吊篮地板骨架',armor,[0,707,ringZ],rise(-142,.2,.96),rotary)
  const slots = Array.from({length:8},(_,index)=>circle(528*Math.cos(index*TAU/8),528*Math.sin(index*TAU/8),150,32))
  basket.plate('y',circle(0,0,856,96),46,undefined,armor,[circle(0,0,155,64),...slots])
  basket.cyl('y',852,16,[0,-28,0],dark,782,3,80)
  basket.bolts('y',32,744,15,10,[0,28,0],steel)
  for (const side of sides) for (const other of sides) {
    const id=tag(side)+tag(other), across=side*680, forward=other*430
    const hanger=make('ring-brace-'+id,'06'+id,'吊篮悬挂支柱',dark,[across,1078,ringZ+forward],rise(202,.27,.94),rotary)
    hanger.box([68,696,70],undefined,dark,9,4)
    hanger.box([91,40,88],[0,-328,0],steel,10,3,.7)
    hanger.box([94,24,96],[0,336,0],steel,5,2)
  }
  const hub = make('slip-base','07','滑环下法兰与绝缘筒',dark,[0,767,ringZ],rise(-73,.45,1),stationary)
  hub.cyl('y',257,42,[0,-16,0],steel,49,6,72,.71)
  hub.cyl('y',139,466,[0,238,0],dark,53,5,56,.6)
  hub.bolts('y',16,221,13,14,[0,12,0],dark)
  for (let index=0;index<12;index++) {
    const band=make('slip-band-'+index,'08','紫铜导电环',bronze,[0,811+index*35,ringZ],rise(389+index*18,.32,.9),stationary)
    band.cyl('y',172,23,undefined,bronze,139.7,3,64,[1,.76,.56])
  }
  const rotor=make('slip-rotor','09','中心液压旋转接头',steel,[0,1260,ringZ],rise(775,.08,.86),rotary)
  rotor.cyl('y',245,44,undefined,steel,59,6,80)
  rotor.cyl('y',156,30,[0,37,0],bronze,60,5,64)
  rotor.cyl('y',108,36,[0,70,0],dark,45,4,64)
  rotor.bolts('y',14,202,14,14,[0,29,0],dark)
  rotor.bolts('y',8,87,10,12,[0,94,0],steel)
  for (const side of sides) {
    const brush=make('slip-brush-'+tag(side),'10'+tag(side),'电刷架与接片',dark,[side*208,1014,ringZ],shift(side*185,0,0,0,.27),rotary)
    brush.box([44,448,91],undefined,dark,11,3)
    for (let index=0;index<12;index++) brush.box([13,11,49],[-side*20.5,-203+index*35,0],bronze,2,1)
    brush.box([70,38,112],[side*11,204,0],steel,8,3)
    for (const offset of [-167,-83,0,83,167]) brush.cyl('x',12,13,[side*28,offset,0],bronze,0,2,6)
  }
  const wire=make('slip-feed','11','滑环电源线束',rubber,[0,0,ringZ],shift(0,60,213,.03,.46),{...rotary,drives:['ring-motor']})
  for (const side of sides) wire.hose([[side*110,770,258],[side*188,785,332],[side*272,879,439],[side*257,1165,316],[side*148,1242,212]],14,side>0?hot:rubber)
  wire.box([300,39,53],[0,749.5,290],dark,8,3)
  const drive = { ...rotary, datum:'方向机节圆' }
  const pinion=make('ring-pinion','12','方向机小齿轮 · 12T',steel,kin=>[837,1340,ringZ,0,kin.pinion],rise(177,.35,1),{...drive,drives:['ring-upper']})
  pinion.plate('y',teeth(12,81,103,Math.PI/12,.305),56,undefined,steel,[circle(0,0,30,28)])
  pinion.cyl('y',56,54,[0,55,0],dark,30,3,40)
  const gear=make('ring-reducer','13','方向机行星减速箱',dark,[837,1474,ringZ],rise(616,.01,.73),{...drive,drives:['ring-pinion']})
  gear.cyl('y',109,104,undefined,dark,0,5,56)
  gear.cyl('y',124,20,[0,28,0],steel,0,4,52,.6)
  gear.box([65,38,172],[128,31,0],dark,12,3)
  gear.bolts('y',12,95,9,12,[0,46,0],steel)
  const motor=make('ring-motor','14','方向机驱动电机',dark,[837,1660,ringZ],rise(715,0,.68),{...drive,drives:['ring-reducer']})
  motor.cyl('y',98,268,undefined,dark,0,8,48)
  for (let index=0;index<10;index++) motor.cyl('y',112,9,[0,-96+index*19,0],steel,94,2,40,.58)
  motor.cyl('y',62,32,[0,150,0],bronze,0,4)
  motor.box([74,130,60],[0,30,-126],dark,13,5)
}
function halfRing(inner,outer,sign,offset=0,innerOffset=0) {
  const angles=Array.from({length:41},(_,index)=>Math.PI*index/40)
  return [...angles.map(angle=>[outer*Math.cos(angle),(sign*outer+offset)*Math.sin(angle)]),
    ...angles.reverse().map(angle=>[inner*Math.cos(angle),(sign*inner+innerOffset)*Math.sin(angle)])]
}

export function gun({make,mate}) {
  const fixed = { ...rotary, datum:'耳轴基座' }
  const cradle = { elevates:true, joint:'俯仰 · X', datum:'耳轴中心' }
  const slide = { ...cradle, joint:'后坐 · Z', datum:'摇架导向套' }
  const local = (across,up,forward) => [across,datum.gunY+up,datum.gunZ+forward]
  const recoil = (across,up,forward) => kin=>local(across,up,forward-kin.recoil)
  const settle = shift(0,0,2050,.46,1)
  const barrel = make('gun-barrel','01','120 mm 滑膛炮管',dark,recoil(0,0,2585),settle,{...slide,blockedBy:['gun-muzzle']})
  barrel.turn('z',[[60,-2915],[107,-2915],[107,2904],[101,2915],[60,2915]],undefined,dark,72,1.14)
  const tube = make('gun-liner','02','摇架青铜导向衬套',bronze,local(0,0,86),shift(0,0,715,.53,.94),cradle)
  tube.cyl('z',135,618,undefined,bronze,107.65,4,80,.76)
  const sleeve = make('gun-bushing','03','炮口侧滑动轴承',steel,local(0,0,507),shift(0,0,964,.47,.93),cradle)
  sleeve.cyl('z',143,224,undefined,steel,107.65,7,80)
  sleeve.cyl('z',157,28,[0,0,94],dark,142,3,72)
  sleeve.bolts('z',14,128,8,9,[0,0,116.5],dark)
  for (const [index,forward] of [-165,302].entries()) {
    const yoke = make('gun-yoke-'+index,'04'+index,index?'摇架前桥':'摇架后桥',armor,local(0,0,forward),shift(0,0,index?77:-153,.51,1),{...cradle,envelope:true})
    yoke.plate('z',[[-411,123],[-340,204],[340,204],[411,123],[411,-90],[240,-169],[-240,-169],[-411,-90]],96,undefined,armor,
      [circle(0,0,135.65,80),circle(-274,69,91.65,64),circle(274,69,91.65,64)])
    for (const side of sides) {
      yoke.bolts('z',10,105,9,9,[side*274,69,52.5],steel)
      yoke.box([104,67,34],[side*312,-72,50],dark,7,3)
    }
  }
  for (const side of sides) {
    const code = tag(side), lateral = side*274
    const rail = make('gun-rail-'+code,'06'+code,'炮塔承力纵梁',dark,[side*590,1518,205],shift(side*122,-460,0,.06,.67),fixed)
    rail.box([165,64,2060],undefined,dark,22,5)
    for (const forward of [-970,-734,-285,12,761,989]) rail.cyl('y',19,12,[0,38,forward],steel,0,2,6)
    for (const forward of [-842,-612,-382,-152,76,306,536,766]) rail.box([21,41,143],[side*82,0,forward],steel,8,3,.56)
    const support=make('gun-support-'+code,'07'+code,'双肋耳轴支承',armor,local(side*590,0,0),shift(side*355,0,0,.36,.98),{...fixed,blockedBy:['gun-trunnion-'+code]})
    support.plate('x',[[-277,-690],[280,-690],[255,-592],[143,43],[93,132],[-89,132],[-147,53],[-251,-575]],150,undefined,armor,
      [circle(0,0,88.35,80),[[-136,-536],[136,-536],[76,-190],[-76,-190]]])
    for(const direction of sides) support.box([45,519,44],[side*83,-363,direction*180],steel,6,3,.63,[direction*-.19,0,0])
    support.box([196,53,549],[0,-663.5,0],dark,24,4)
    support.cyl('x',139,20,[side*85,0,0],steel,88.35,5,80,.79)
    support.bolts('x',12,115,11,12,[side*101,0,0],dark,.12)
    for (const sign of sides) {
      support.cyl('y',25,28,[0,-623.5,sign*242],dark,0,3,6)
      support.box([34,42,63],[side*90,-478,sign*168],dark,7,3)
    }
    for(const forward of [-72,72])support.cyl('y',21,26,[0,142,forward],steel,0,3,6,.72)
    const cheek=make('gun-cheek-'+code,'08'+code,'摇架侧板',dark,local(side*432,0,0),shift(side*68,0,0,.46,.92),cradle)
    cheek.plate('x',[[-245,-76],[-175,-138],[298,-138],[369,-55],[369,93],[298,142],[-186,142],[-245,58]],42,undefined,dark,[circle(226,0,62,40)])
    cheek.cyl('x',132,42,undefined,steel,0,5,56,.62)
    const pin=make('gun-trunnion-'+code,'09'+code,'俯仰耳轴',steel,local(side*582,0,0),shift(side*679,0,0,0,.36),cradle)
    pin.journal('x',88,258,undefined,steel,80)
    pin.cyl('x',101,20,[side*139,0,0],dark,0,4,48)
    pin.cyl('x',76,12,[side*155,0,0],steel,0,3,48)
    pin.bolts('x',8,60,9,8,[side*165,0,0],dark)
    mate('gun-support-'+code,'gun-trunnion-'+code,[side,0,0],88,232)
    const out = shift(0,0,746,.21,.65).concat(shift(side*236,412,0,.65,1))
    const cylinder=make('gun-cylinder-'+code,'10'+code,side===1?'液压驻退缸':'液气复进缸',bronze,local(lateral,69,173),out,{...cradle,envelope:true})
    cylinder.cyl('z',91,894,undefined,bronze,41.65,5,64)
    for(const forward of [-407,-320,309,406]) cylinder.cyl('z',91.2,13,[0,0,forward],steel,86,1,56,.85)
    for(const forward of [-259,41,266]) cylinder.cyl('z',91.1,7,[0,0,forward],dark,88,1,56,.84)
    const cap=make('gun-head-'+code,'11'+code,'驻退缸前盖与接头',steel,local(lateral,69,647),
      shift(0,0,924,.05,.62).concat(shift(side*236,412,0,.65,1)),cradle)
    cap.cyl('z',102,54,undefined,steel,0,7,56,.79)
    cap.cyl('z',58,31,[0,0,42.5],dark,0,5)
    cap.cyl('z',31,14,[0,0,65],bronze,0,2,8)
    cap.bolts('z',10,79,10,12,[0,0,33],dark)
    const piston=make('gun-rod-'+code,'12','驻退活塞杆',steel,recoil(lateral,69,49.6),shift(0,0,-163,.26,.91),slide)
    piston.cyl('z',41,758,undefined,steel,0,3,48)
    piston.cyl('z',65,42,[0,0,-358],dark,0,5)
    const line=make('gun-fluid-'+code,'13'+code,'液压硬管与端口',steel,local(lateral,69,0),shift(side*102,481,0,0,.39),cradle)
    line.hose([[0,91,-255],[0,181,-253],[0,201,-116],[0,201,404],[0,191,514],[0,91,515]],10,steel)
    for(const forward of [-255,515]) {
      line.cyl('y',26,41,[0,111.5,forward],dark,0,3,8)
      line.cyl('y',23,22,[0,143,forward],bronze,0,3,6)
    }
    line.box([94,58,153],[0,198,31],dark,12,4)
    for (const forward of [-17,49,93]) {
      line.cyl('x',18,36,[side*65,199,forward],bronze,0,3,6)
      line.cyl('x',12,18,[side*92,199,forward],steel,0,3,12)
    }
    line.hose([[side*85,199,49],[side*111,199,49],[side*120,199,133],[side*128,191,375],[side*106,191,445],[0,191,464]],7,hot)
  }
  const bridge = make('gun-lift-bed','14','高低机横梁',armor,[0,1580,1095],shift(0,-359,124,.28,.92),fixed)
  bridge.box([1050,60,124],undefined,armor,12,4)
  const actuatorPose = (end=false) => kin=>{
    const {base,tip,angle}=kin.lift, point = end ? tip : base
    return [...local(0,point[1],point[0]),-angle]
  }
  const retract = (travel,start) => kin=>shift(0,-travel*Math.sin(kin.lift.angle),-travel*Math.cos(kin.lift.angle),start,1)
  const hydraulic = make('gun-lift','15','高低机液压作动筒',dark,actuatorPose(),retract(267,.36),{...fixed,joint:'定铰 · X'})
  hydraulic.cyl('x',26,110,undefined,steel,0,3)
  hydraulic.cyl('z',54,259,[0,0,155],dark,24,4)
  hydraulic.cyl('z',64,25,[0,0,273],bronze,24,3)
  const jack = make('gun-lift-rod','16','高低机活塞杆',steel,actuatorPose(true),retract(59,.52),{...fixed,joint:'伸缩 · 作动轴'})
  jack.cyl('z',23,241,[0,0,-120.5],steel,0,2)
  jack.cyl('x',41,92,undefined,steel,0,4)
  const receiver=make('gun-receiver','17','炮尾环与摇架连接面',steel,recoil(0,0,-490),shift(0,0,-318,.23,.9),slide)
  receiver.plate('z',rect(754,397,68),320,undefined,steel,[circle(0,0,60,52)],6,.65)
  for (const side of sides) {
    receiver.plate('x',rect(244,235,45),22,[side*388,0,0],dark,[rect(139,135,30)],3)
    receiver.bolts('x',8,91,11,9,[side*401,0,0],steel,0,.87)
    receiver.box([132,28,242],[side*216,212,0],dark,12,4)
  }
  const block = make('gun-wedge','18','立楔式炮闩',dark,kin=>local(0,kin.breech,-756-kin.recoil),shift(0,525,0,0,.26).concat(shift(0,0,-360,.26,.85)),{...slide,joint:'直线 · Y'})
  block.box([411,375,212],undefined,steel,14,7,.66)
  block.box([345,74,172],[0,218,0],dark,9,4)
  block.cyl('z',102,22,[0,0,-117],dark,0,6)
  block.cyl('z',41,20,[0,0,-138],steel,0,4)
  block.bolts('z',10,83,9,10,[0,0,-133],steel)
  for (const side of sides) {
    const guard=make('gun-guard-'+tag(side),'19'+tag(side),'炮尾护手架',dark,recoil(side*247,0,-850),shift(side*155,0,-460,.2,.88),slide)
    guard.plate('x',rect(400,375,40),53,undefined,dark,[rect(250,219,38)],4)
    guard.box([74,44,362],[0,169,0],steel,7,2,.77)
  }
  const chute=make('gun-chute','20','退壳导槽',steel,recoil(0,-209,-867),shift(0,-198,-529,.05,.84),slide)
  chute.box([528,43,433],undefined,steel,20,4,.6)
  for (const [index,start,end,outer] of [[0,942,1570,145],[1,1570,2330,143],[2,2330,3090,143],[3,3090,3730,195],[4,3730,4540,135],[5,4540,5370,131]]) {
    for (const side of sides) {
      const id=index+tag(side), at=recoil(0,side*.42,(start+end)/2), eccentric = index===3 ? 37 : 0
      const path=shift(0,side*(264+index*17),0,.12,.47).concat(shift(0,0,index*59,.55,.93))
      const cover=make('gun-jacket-'+id,`21${index}${tag(side)}`,index===3?'偏心抽烟器半壳':'分段隔热护套',armor,at,path,{...slide,envelope:true,blockedBy:['gun-band-'+id]})
      cover.plate('z',halfRing(107.8,outer,side,eccentric),end-start-8,undefined,armor,[],0,index===3?1.18:.92)
      for(const forward of [-(end-start)/2+18,(end-start)/2-18]) cover.plate('z',halfRing(outer-6,outer+4,side,eccentric,eccentric),23,[0,0,forward],dark)
      const band=make('gun-band-'+id,'27'+index+tag(side),'护套锁紧箍',steel,recoil(0,side*.42,start+93),
        shift(0,side*(431+index*17),0,0,.42).concat(shift(0,0,index*59,.55,.93)),slide)
      band.plate('z',halfRing(outer+.8,outer+12,side,eccentric,eccentric),44,undefined,steel,[],0,.64)
      for(const direction of sides) band.box([29,20,39],[direction*(outer+14),side*11,0],dark,4,1)
    }
  }
  const muzzle=make('gun-muzzle','34','炮口护环',steel,recoil(0,0,5435),shift(0,0,2260,.25,.95),{...slide,blockedBy:['gun-mrs']})
  muzzle.cyl('z',128,130,undefined,dark,107.7,5,80)
  muzzle.cyl('z',131,25,[0,0,41],steel,125,3,80,.59)
  const mrs=make('gun-mrs','35','炮口校准基准镜',dark,recoil(0,157,5427),shift(0,264,0,0,.2).concat(shift(0,0,2260,.25,.95)),slide)
  mrs.box([83,58,68],undefined,dark,8,4)
  mrs.cyl('z',25,44,[0,6,-56],steel,0,4)
  mrs.cyl('z',19,4,[0,6,-80],rubber,0,1)
  const mount = make('gun-coax-bed','36','并列组件座',dark,local(-787.5,-348,187),shift(-498,-102,0,.19,.95),fixed)
  mount.box([184,90,96],undefined,dark,11,3)
  const coax=make('gun-coax','37','7.62 mm 并列机枪外形件',dark,local(-807,-241,242),shift(-628,0,132,.17,.96),fixed)
  coax.box([145,124,626],[0,0,-94],dark,14,4)
  coax.cyl('z',37,917,[0,0,677],dark,4,3)
  for(let index=0;index<13;index++) coax.cyl('z',45,15,[0,0,277+index*34],steel,35,2,24,.6)
  const bin=make('gun-coax-bin','38','并列组件弹箱',armor,local(-995,-241,310),shift(-905,25,161,.02,.82),fixed)
  bin.box([231,268,352],undefined,armor,15,5)
  bin.box([230,23,354],[0,145,0],dark,12,3)
}
export function bustle({make}) {
  const rack = { ...rotary, datum:'尾舱基架' }, slots = []
  for (const side of sides) {
    const beam = make('rack-strut-'+tag(side),'01'+tag(side),'尾舱悬臂梁',dark,[side*590,1518,-1630],shift(side*221,-318,-147,.25,1),rack)
    beam.box([163,64,1610],undefined,dark,12,5)
    beam.plate('x',[[-735,-31],[657,-31],[56,-60],[-700,-60]],53,undefined,armor,[circle(-541,-45,10),circle(-332,-45,10),circle(-123,-45,10)])
  }
  const tray = make('rack-base','02','弹架底托与导轨',armor,[0,1585,-1750],rise(-164,.36,1),rack)
  tray.box([2060,70,1460],undefined,armor,76,7)
  for (const side of sides) tray.box([72,46,1224],[side*953,-58,0],dark,11,3)
  for (let row=0;row<2;row++) for (let column=0;column<6;column++) {
    const across=(column-2.5)*310, up=1830+row*340, key=`${row+1}${column+1}`
    slots.push(circle(across,up-2040,103.1,48))
    const retreat = shift(0,0,-1190,0,.54).concat(shift((column-2.5)*48,(row-.5)*116,0,.55,.95))
    const casing = make('rack-case-'+key,'03','展示弹 · 合金筒体',bronze,[across,up,-1930],retreat.concat(shift(0,0,-216,.55,1)),rack)
    casing.turn('z',[[0,-405],[101,-405],[102,-400],[102,-367],[93,-361],[93,-349],[102,-342],[102,297],[84,331],[0,331]],undefined,bronze,48,.83)
    casing.cyl('z',62,10,[0,0,-410],dark,0,3,32)
    casing.cyl('z',35,12,[0,0,-411],steel,0,3,32)
    casing.cyl('z',105,12,[0,0,-394],steel,100,1,48)
    const nose = make('rack-display-'+key,'04','展示弹 · 惰性头部',dark,[across,up,-1599],retreat,{ ...rack,blockedBy:['rack-case-'+key] })
    nose.turn('z',[[0,0],[84,0],[84,69],[75,106],[38,185],[8,282],[0,289]],undefined,dark,40)
    nose.cyl('z',86,22,[0,0,32],steel,80,2,40,.86)
    nose.cyl('z',79,13,[0,0,90],bronze,65,1,40)
  }
  for (const [index,forward] of [-2190,-1670].entries()) {
    const wall=make('rack-grid-'+index,'05'+index,'十二孔定位隔架',steel,[0,2040,forward],shift(0,0,index?129:-135,.61,1),rack)
    wall.plate('z',rect(1896,840,52),54,undefined,steel,slots,0,.54)
    for(const [across,up] of [[-820,371],[-820,-371],[820,371],[820,-371]]) wall.cyl('z',20,15,[across,up,-34],dark,0,2,6)
  }
  const barrier = make('rack-bulkhead','07','隔离舱壁',armor,[0,2040,-1130],shift(0,0,186,.46,1),{...rack,envelope:true})
  barrier.plate('z',rect(1990,840,36),44,undefined,armor,[rect(632,690,34)],4)
  for(const side of sides) barrier.box([1900,37,29],[0,side*394,36.5],dark,6,2)
  const door = make('door-blast','08','隔离滑门',dark,kin=>[kin.door,2040,-1085],shift(0,0,361,.12,.92),{...rack,joint:'直线 · X',envelope:true})
  door.box([661,740,45],undefined,dark,22,4)
  door.box([599,682,15],[0,0,30],armor,27,3)
  for (const side of sides) door.box([40,410,25],[side*193,0,50],steel,9,3,.71)
  for(const side of sides) {
    const code=tag(side)
    const channel = make('rack-sill-'+code,'09'+code,'泄压板侧支轨',dark,[side*972,2040,-1750],shift(side*261,0,0,.3,.87),rack)
    channel.box([48,840,1090],undefined,dark,8,3)
    for(let index=0;index<6;index++) {
      const forward=-460+index*180
      channel.plate('x',rect(148,557,26),26,[side*37,-38,forward],armor,[rect(80,444,21)],2)
      for(const height of [-285,209])channel.cyl('x',13,12,[side*56,height,forward],steel,0,2,6)
      for(let vent=0;vent<8;vent++)channel.box([25,14,83],[side*35,-217+vent*51,forward],steel,3,2,.44)
    }
    channel.box([86,66,1096],[side*32,-377,0],armor,8,4)
    const cover=make('rack-panel-'+code,'10'+code,'可卸泄压顶板',armor,[side*514,2486,-1745],shift(side*162,462,0,0,.63),{...rack,envelope:true})
    cover.box([1021,52,1390],undefined,armor,64,6)
    cover.box([932,15,1280],[0,33.5,0],armor,62,4,1.13)
    for(const direction of sides) {
      cover.box([52,22,1090],[direction*373,52,0],dark,11,3,.85)
      for(let index=0;index<8;index++) cover.cyl('y',14,8,[direction*465,30,index*162-569],steel,0,2,6)
    }
    for (const offset of [-510,510]) {
      cover.box([310,17,81],[0,49.5,offset],dark,14,3,.8)
      cover.hose([[-107,55,offset],[-93,102,offset],[93,102,offset],[107,55,offset]],13,steel,.6)
    }
    for(let index=0;index<9;index++)cover.box([496,8,25],[0,45,index*88-352],armor,9,2,.77)
    for(const [index,forward] of [-2130,-1410].entries()) {
      const clasp=make(`rack-clasp-${code}${index}`,'11'+code,'检修锁扣',steel,[side*1047,2370,forward],shift(side*451,36,0,0,.54),rack)
      clasp.box([102,108,114],undefined,dark,9,4)
      clasp.cyl('x',39,30,[side*66,0,0],steel,0,6)
      clasp.cyl('x',23,20,[side*91,0,0],bronze,0,2,6)
    }
  }
}
