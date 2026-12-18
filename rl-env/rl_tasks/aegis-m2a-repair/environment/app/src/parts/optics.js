import { armor, dark, steel, rubber, bronze, rect, circle } from '../geometry.js'
import { sides, tag, DEG } from '../kin.js'
import { shift, rise, port, roofLift, rotary } from './armor.js'

const vision=[.19,.58,.93], glass=[.14,.34,.49]
const roof=(path,options={})=>({...rotary,datum:'炮塔顶板',...options,globalPath:roofLift.concat(path)})
const stationary={datum:'驾驶舱隔墙'}
function driver(make) {
  const slide=kin=>[0,1366,2090+kin.driverSlide]
  const lid=make('hatch-driver','01','驾驶员平推舱盖',armor,slide,rise(687,0,.9),{envelope:true,joint:'直线 · Z',datum:'驾驶舱滑轨',blockedBy:['driver-scope-L','driver-scope-R'],globalPath:rise(181,0,.51).concat(shift(876,0,0,.76,.92),rise(590,.92,1))})
  lid.plate('y',rect(427,728,54),52,undefined,armor,[rect(339,525,44)],4)
  lid.box([370,22,587],[0,37,0],armor,54,5,1.12)
  lid.cyl('y',103,17,[0,56.5,-128],dark,0,4,40)
  lid.bolts('y',10,87,8,8,[0,69,-128],steel)
  lid.hose([[-61,59,-128],[-51,91,-128],[51,91,-128],[61,59,-128]],10,steel,.71)
  const pad=make('liner-driver','02','驾驶舱盖内衬缓冲垫',rubber,[0,11,0],rise(-128,.3,1),{followId:'hatch-driver',datum:'驾驶舱盖内侧',globalPath:rise(-45,.27,.8)})
  pad.box([324,30,508],undefined,rubber,37,5)
  for(const side of sides) {
    const scope=make('driver-scope-'+tag(side),'03','驾驶员前向潜望镜',dark,[side*93,48,139],rise(128,.1,.82),{followId:'hatch-driver',datum:'驾驶舱盖观察口'})
    scope.box([147,30,175],[0,15,0],dark,19,4)
    scope.box([127,22,16],[0,15,95.5],steel,4,2,glass)
    scope.box([149,10,122],[0,35,58],armor,8,3)
  }
  const forward=shift(0,0,211,.12,.94)
  const base=make('driver-rails','07','驾驶座悬臂导轨',dark,[0,710,1488],forward,stationary)
  base.box([923,145,35],[0,0,17.5],armor,11,3)
  for(const side of sides) {
    base.box([66,48,892],[side*186,0,480],steel,6,3,.68)
    base.plate('x',[[35,-24],[35,-72],[460,-24]],39,[side*186,0,0],dark)
    for(const offset of [145,364,603,849])base.cyl('y',11,9,[side*186,28.5,offset],dark,0,1,6)
  }
  const chair=make('driver-seat','08','驾驶员座椅 · 折边座盆',armor,[0,763,1809],forward.concat(rise(43)),stationary)
  chair.box([482,40,494],undefined,armor,28,4)
  chair.box([432,56,437],[0,48,4],rubber,41,9,1.12)
  for(const side of sides)chair.box([38,94,409],[side*219,50,10],dark,15,6)
  const back=make('driver-back','09','驾驶员靠背与颈枕',rubber,[0,966,1545],forward.concat(rise(70)),stationary)
  back.box([457,366,34],undefined,dark,12,3)
  for(const side of sides)back.box([74,29,42],[side*145,-168.5,19],steel,5,2,.64)
  back.box([422,207,67],[0,-19,50.5],rubber,28,8)
  back.box([264,85,63],[0,134,48.5],rubber,21,6)
  const consolePath=forward.concat(shift(0,0,233,.04,.8))
  const panel=make('driver-dash','10','驾驶员仪表盒',armor,[0,916,2318],consolePath,stationary)
  panel.box([564,91,139],[0,-127.5,0],dark,13,4)
  panel.box([625,247,172],[0,41.5,0],armor,12,6)
  panel.plate('z',rect(591,212,21),11,[0,42,-91.5],dark,[],3)
  for(const side of sides) {
    panel.cyl('z',65,19,[side*199,61,-106.5],steel,0,3,40,.66)
    panel.cyl('z',52,6,[side*199,61,-119],rubber,0,1,40)
    panel.box([6,44,3],[side*188,72,-123.5],steel,0,0,1.2,[0,0,side*.57])
  }
  panel.box([216,81,6],[0,89,-100],steel,2,1,glass)
  for(let index=0;index<8;index++)panel.cyl('z',10,8,[(index-3.5)*68,-26,-101],index%3?steel:bronze,0,1,12)
  const yoke=make('driver-yoke','11','履带转向轭与握把',dark,[0,935,2152],forward.concat(shift(0,0,135,.09,.86)),stationary)
  yoke.cyl('z',26,69,[0,0,34.5],dark,0,3,28)
  yoke.box([289,44,41],[0,0,-20.5],steel,11,3,.7)
  for(const side of sides) {
    yoke.cyl('y',28,172,[side*132,21,-24],rubber,0,6,24)
    yoke.cyl('y',16,9,[side*132,111.5,-24],bronze,0,2,16)
  }
}

function hatches(make,side) {
  const code=tag(side), [across,,pivot]=port(side)
  const onboard={followId:'hatch-'+code,datum:'舱盖铰链销',separateSolids:true}
  const pad=make('hatch-liner-'+code,'04',side>0?'车长舱盖内衬缓冲垫':'装填手舱盖内衬缓冲垫',rubber,[0,-49,342],rise(-176,.23,.93),{...onboard,globalPath:rise(-117,.31,.87)})
  pad.cyl('y',224,38,undefined,rubber,0,7,64)
  for(const offset of [-132,-66,0,66,132])pad.box([51,14,2*Math.sqrt(203**2-offset**2)],[offset,-26,0],rubber,18,4,.79)
  const grab=make('hatch-grab-'+code,'05','舱盖把手与锁杆',steel,[0,44,342],rise(125,0,.62),onboard)
  grab.box([246,21,79],[0,10.5,0],dark,16,3)
  grab.hose([[-89,19,0],[-71,69,0],[71,69,0],[89,19,0]],12,steel,.81)
  for(const offset of [-98,98])grab.cyl('y',11,12,[offset,27,0],bronze,0,1,6,.8)
  for(let index=-2;index<=2;index++) {
    const angle=(index+side)*36*DEG, radius=376, path=rise(751,.03,.94).concat(shift(62*Math.sin(angle),122,62*Math.cos(angle),.16,.97))
    const scope=make(`periscope-${code}${index+3}`,'06','环视潜望镜 · 棱镜匣',dark,[across+radius*Math.sin(angle),2660,pivot+342+radius*Math.cos(angle),0,angle],path,roof(path))
    scope.box([192,43,95],[0,21.5,0],dark,12,3)
    scope.box([172,48,75],[0,67,0],armor,9,3)
    scope.box([135,33,11],[0,68,43],steel,4,2,glass)
    scope.box([186,12,98],[0,97,6],dark,9,2)
    for(const offset of [-77,77])scope.cyl('z',6,8,[offset,67,39],steel,0,1,6)
  }
}

function panoramic(make) {
  const across=873,forward=563,basePath=rise(729,.03,.94)
  const foot=make('citv-base','12','CITV · 周视仪固定座',armor,[across,2660,forward],basePath,roof(basePath,{blockedBy:['citv-rotor']}))
  foot.turn('y',[[76,0],[227,0],[227,24],[203,38],[178,38],[178,78],[76,78]],undefined,armor,64)
  foot.bolts('y',12,201,12,11,[0,41,0],steel)
  foot.cyl('y',183,13,[0,71.5,0],dark,161,2,56)
  const carrier=basePath.concat(rise(160,.02,.79))
  const azimuth=kin=>[across,2738,forward,0,kin.sightYaw]
  const rotor=make('citv-rotor','13','CITV · 独立回转台',dark,azimuth,carrier,roof(carrier,{joint:'周视 · Y',datum:'周视仪主轴',separateSolids:true}))
  rotor.cyl('y',178,111,[0,55.5,0],armor,0,7,64,.95)
  rotor.cyl('y',183,12,[0,13,0],steel,172,2,64,.69)
  rotor.cyl('y',183,15,[0,99,0],dark,174,2,64)
  for(let index=0;index<12;index++) {
    const angle=index*30*DEG
    rotor.cyl('z',11,9,[179*Math.sin(angle),53,179*Math.cos(angle)],steel,0,2,6,.79,[0,angle,0])
  }
  for(const side of sides) {
    const path=shift(side*155,0,0,.04,.36).concat(rise(80,.41,.82))
    const ear=make('citv-fork-'+tag(side),'14'+tag(side),'热像头俯仰叉耳',armor,[side*149,111,0],path,{followId:'citv-rotor',datum:'周视仪回转台'})
    ear.plate('x',[[-106,0],[106,0],[97,202],[53,258],[-58,258],[-113,207]],40,undefined,armor,[circle(0,192,31,40)],4)
    ear.cyl('x',55,11,[side*25.5,192,0],dark,31,2,36)
    ear.bolts('x',6,43,6,7,[side*34.5,192,0],steel)
  }
  const lift=carrier.concat(rise(335,.4,.95))
  const head=make('citv-head','15','CITV · 俯仰热像头',armor,kin=>[across,3041,forward,kin.sightPitch,kin.sightYaw],lift,
    roof(lift,{joint:'俯仰 · X',datum:'周视仪横轴',blockedBy:['citv-window','citv-fork-L','citv-fork-R']}))
  head.box([256,213,229],undefined,armor,24,8,1.12)
  head.box([255,19,247],[0,112,7],dark,13,3)
  head.cyl('x',30.6,354,undefined,steel,0,2,48)
  head.plate('z',rect(243,199,23),32,[0,0,130.5],dark,[rect(184,150,18)],3)
  for(const side of sides)for(const up of [-75,75])head.cyl('z',8,7,[side*105,up,150],steel,0,1,6)
  const lens=make('citv-window','16','热像仪 · 镀膜光学镜窗',steel,[0,0,114.5],shift(0,0,151,.01,.74),{followId:'citv-head',datum:'热像头视窗'})
  lens.plate('z',rect(181,147,18),20,[0,0,10],steel,[],3,vision)
  lens.cyl('z',62,6,[0,0,23],dark,52,1,48)
  lens.cyl('z',50,7,[0,0,23.5],steel,0,2,48,[.12,.38,.86])
  lens.cyl('z',28,4,[0,0,29],steel,0,1,40,[.06,.15,.37])
}

function primary(make) {
  const across=-902,forward=542,base=rise(736,.03,.94)
  const plinth=make('emes-seat','17','EMES · 隔振安装座',dark,[across,2682,forward],base,roof(base))
  plinth.box([557,44,388],undefined,dark,29,5)
  for(const offset of [-253,253])for(const end of [-150,150])plinth.cyl('y',13,10,[offset,27,end],steel,0,2,6)
  const path=base.concat(rise(154,.11,.76))
  const head=make('emes-housing','18','EMES · 炮长主瞄准镜',armor,[across,2839,forward],path,roof(path,{envelope:true,separateSolids:true}))
  head.box([467,270,294],undefined,armor,24,7,.89)
  head.box([506,25,373],[0,147.5,9],armor,13,4,1.13)
  for(const side of sides)head.box([24,232,310],[side*244,0,14],dark,5,3)
  const apertures=[[-113,7,80],[64,28,61],[151,-51,34]]
  head.plate('z',rect(440,241,21),38,[0,0,166],dark,apertures.map(([offset,up,radius])=>circle(offset,up,radius,48)),3)
  for(const [index,[offset,up,radius]] of apertures.entries()) {
    const optical=path.concat(shift(0,0,131+index*25,.18,.87))
    const lens=make('emes-lens-'+index,'19'+index,['主镜物镜组','夜视副镜组','辅助光学窗口'][index],steel,[across+offset,2839+up,forward+147.8],optical,
      roof(optical,{separateSolids:true,blockedBy:['emes-door-L','emes-door-R']}))
    lens.cyl('z',radius-.8,44,[0,0,22],steel,radius-12,2,48,.72)
    lens.cyl('z',radius-12,39,[0,0,19.5],steel,0,5,48,index===1?[.48,.17,.09]:vision)
    lens.cyl('z',radius*.45,3,[0,0,40.5],steel,0,1,40,[.12,.26,.44])
  }
  for(const side of sides) {
    const hingePath=path.concat(shift(side*205,0,310,.01,.54))
    const door=make('emes-door-'+tag(side),'20'+tag(side),'主瞄装甲保护门',armor,kin=>[across+side*245,2839,forward+221,0,side*kin.shutterAngle],hingePath,
      roof(hingePath,{joint:'门铰 · Y',datum:'主瞄外框',envelope:true}))
    door.box([241,256,33],[-side*122,0,0],armor,8,4,.97)
    door.box([183,159,11],[-side*127,0,22],dark,4,2,.72)
    door.box([151,129,8],[-side*127,0,31.5],armor,5,2,1.19)
    door.cyl('y',22,226,undefined,steel,0,3,24,.69)
    const mountPath=path.concat(shift(side*103,0,89,.13,.58))
    const bracket=make('emes-hinge-'+tag(side),'34'+tag(side),'主瞄门轴座',dark,[across+side*245,2839,forward+169],mountPath,roof(mountPath))
    bracket.box([21,219,30],[0,0,15],dark,3,2)
    for(const up of [-102,102])bracket.cyl('z',10,30,[0,up,15],steel,0,2,16)
  }
}

function roofHardware(make) {
  for(const side of sides) {
    const code=tag(side),across=side*1313,forward=-797,base=rise(717,.03,.94)
    const shoe=make('radio-foot-'+code,'21','通信天线法兰座',armor,[across,2660,forward],base,roof(base))
    shoe.cyl('y',83,40,[0,20,0],armor,0,4,40)
    shoe.bolts('y',6,66,8,7,[0,43.5,0],steel)
    shoe.cyl('y',43,48,[0,64,0],dark,0,2,32)
    const stem=base.concat(rise(138,.06,.85))
    const isolator=make('radio-flex-'+code,'22','天线防水波纹套',rubber,[across,2748,forward],stem,roof(stem))
    isolator.cyl('y',28,104,[0,52,0],rubber,0,3,24)
    for(let index=0;index<6;index++)isolator.cyl('y',35-index,8,[0,12+index*15,0],dark,24,2,24)
    const rod=stem.concat(rise(181,.1,.75))
    const wire=make('radio-whip-'+code,'23'+code,'通信天线 · 弹性振子',steel,[across,2852,forward],rod,roof(rod))
    wire.turn('y',[[0,0],[22,0],[22,52],[11,71],[7,side===1?922:780],[0,side===1?922:780]],undefined,steel,20,.65)
    wire.cyl('y',24,13,[0,37,0],bronze,17,2,16,.9)
  }
  const mount=rise(572,.03,.94).concat(rise(324,0,.82),rise(157,.22,.89))
  const ring=make('roof-pintle','24','顶部机枪架 · 回转法兰',dark,[0,2980,-160],mount,roof(mount,{strip:true}))
  ring.cyl('y',177,31,[0,15.5,0],dark,84,3,48)
  ring.bolts('y',10,153,9,9,[0,35.5,0],steel)
  ring.cyl('y',116,64,[0,63,0],armor,84,3,48)
  const postPath=mount.concat(rise(148,.12,.87))
  const post=make('roof-cradle','25','顶部机枪架 · 双耳托座',armor,[0,3075,-160],postPath,roof(postPath,{strip:true}))
  post.box([248,41,183],[0,20.5,0],dark,21,3)
  for(const side of sides)post.plate('x',[[-91,41],[-53,155],[93,155],[91,41]],29,[side*103,0,0],armor,[circle(26,105,26,24)],3)
  const clampPath=postPath.concat(rise(167,.03,.81))
  const clamp=make('roof-clamp','26','机枪架上部夹具',steel,[0,3230,-160],clampPath,roof(clampPath,{strip:true}))
  clamp.plate('y',rect(243,301,16),29,[0,14.5,0],dark,[rect(153,216,12)],3)
}

function stations(make,side) {
  const across=side*899,forward=-510,code=tag(side),role=side>0?'车长':'炮长'
  const base=shift(side*330,0,0,.47,.89),carrier=shift(side*576,0,0,.58,.96).concat(rise(947,.7,1))
  const seat=(name,number,label,family,location,path)=>make(name+'-'+code,number+code,role+label,family,
    [across+location[0],location[1],forward+location[2]],path,{...rotary,datum:'炮塔侧壁悬架',globalPath:carrier.concat(path)})
  const frame=seat('crew-console','27','座椅悬挂框',dark,[0,1660,0],base)
  frame.box([48,400,392],[side*257,160,0],armor,12,4)
  for(const offset of [-157,157]) {
    frame.box([438,64,51],[side*14,0,offset],steel,8,3,.63)
    frame.plate('z',[[side*233,32],[side*233,154],[side*175,32]],36,[0,0,offset],dark)
  }
  const pan=seat('crew-pan','28','座盆与滑座',armor,[0,1712,0],base.concat(rise(77,.17,.77)))
  pan.box([398,40,417],[-side*34,0,0],armor,26,4)
  const cushion=seat('crew-cushion','29','座垫',rubber,[-side*34,1772,0],base.concat(rise(183,.05,.74)))
  cushion.box([375,80,386],undefined,rubber,38,9,1.08)
  for(const offset of [-115,0,115])cushion.box([99,12,338],[offset,46,0],rubber,22,4,.84)
  const back=seat('crew-back','30','靠背骨架',dark,[-side*34,1985,-228],base.concat(shift(0,0,-139,0,.2),rise(149,.14,.9)))
  back.box([395,548,39],undefined,armor,13,4)
  back.box([368,330,60],[0,8,49.5],rubber,28,8)
  const head=seat('crew-headrest','31','防撞头枕',rubber,[-side*34,2307,-214],base.concat(shift(0,0,-139,0,.2),rise(302,.14,.9)))
  head.box([287,96,131],undefined,rubber,31,7)
  const controlPath=base.concat(shift(0,81,112,.19,.95))
  const panel=seat('crew-stick-bed','32','火控操作盒',armor,[side*39,1860,298],controlPath)
  panel.box([370,121,120],undefined,armor,13,4)
  panel.box([232,64,11],[0,0,-65.5],dark,5,2)
  for(const offset of [-71,0,71])panel.cyl('z',16,12,[offset,0,-77],bronze,0,2,16)
  panel.box([50,63,110],[side*210,0,-47],steel,7,3)
  const display=seat('crew-display','35','观察终端与软键',dark,[side*39,2012.5,318],controlPath.concat(rise(186,.16,.9)))
  display.box([131,184,62],undefined,dark,12,4)
  display.box([107,114,7],[0,19,-34.5],steel,2,1,glass)
  for(const offset of [-43,-15,15,43])display.cyl('z',7,8,[offset,-61,-35],steel,0,1,8,.89)
  for(const hand of sides) {
    const stick=seat('crew-grip-'+tag(hand),'33'+tag(hand),'火控手柄',dark,[side*39+hand*117,1920.5,298],controlPath.concat(shift(hand*39,129,0,.07,.7)))
    stick.cyl('y',43,22,[0,11,0],steel,0,3,24)
    stick.cyl('y',25,110,[0,77,0],rubber,0,3,24)
    stick.box([64,50,62],[0,153,0],dark,13,4)
    stick.cyl('y',13,9,[0,182.5,0],bronze,0,2,16)
  }
}

export function optics({make}) {
  driver(make)
  for(const side of sides) {
    hatches(make,side)
    stations(make,side)
  }
  panoramic(make)
  primary(make)
  roofHardware(make)
}
