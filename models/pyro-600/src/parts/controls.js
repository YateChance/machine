import {box,plate,disk,torus,turn,tube,bend,loop,repeat,tau,fastener,alongX,alongY,alongZ,stage,ball} from '../geometry.js'
import {rotation} from '../model.js'

export function racks(add) {
  const pull=alongZ(319,.299,.8)
  const slide=level=>(frame,kin)=>{frame.position.z=kin.slideMm*level}
  for (const sign of [-1,1]) {
    const side=sign<0?'左':'右'
    const rackPath=amount=>[pull,alongX(sign*amount,.8,1)]
    add(`ladder${sign}`,`${side}五层钢丝挂架`,'chrome',rackPath(56),[
      ...[113,190,269,342,395].map(top=>disk([sign*223.6,top,47],2.4,322,'z',null,12)),
      ...[-115,209].map(front=>disk([sign*223.6,254,front],2.5,287,'y',null,12))
    ],{blockedBy:[`ladder-nut${sign}-0`,`ladder-nut${sign}-1`,`rail${sign}-0`]})
    for (const [index,top] of [113,395].entries()) add(`ladder-nut${sign}-${index}`,'挂架锁紧螺母','chrome',rackPath(33),
      [disk([sign*218.8,top,134],3,4.8,'x',null,6),disk([sign*216,top,134],2.7,1.2,'x','motor')])
    for (const [index,across] of [218.8,212,205.2].entries()) {
      const labels=['外固定轨','中间伸缩轨','内承载滑轨']
      add(`rail${sign}-${index}`,side+labels[index],'steel',rackPath([43,24,5][index]),[
        plate([sign*across,260,50],[316,18,4.4],3,repeat(8,slot=>[(slot-3.5)*39,0,17,4,2]),'x'),
        ...[-1,1].map(end=>box([sign*across,260+end*7.8,50],[4.4,1.35,305],.5,'chrome'))
      ],{motion:slide(index/2),mate:`Z 轴 · ${index/2} s`,blockedBy:index===2?['grid']:[`rail${sign}-${index+1}`]})
    }
    for (const [row,across] of [215.4,208.6].entries()) for (const [slot,front] of [-15,20,61,98].entries()) {
      add(`ball${sign}-${row}-${slot}`,'滚道钢球','chrome',rackPath(row?14:34),
        ball([sign*across,264,front],1.2),
        {motion:slide(.25+.5*row),type:'slide-ball',mate:'滚动保持架'})
    }
    add(`stop${sign}`,side+'导轨防脱止挡','graphite',[pull,alongX(sign*5,.8,1),alongZ(25,.8,1)],box([sign*205.2,260,211.5],[7,17,7],1),{motion:slide(1)})
  }
  add('grid','伸缩镀铬烤网','chrome',[pull,alongY(38,.76,1)],[
    tube(loop(414,298,12).map(([across,front])=>[across,272,front+49]),3,null,12,true),
    ...repeat(23,index=>disk([(index-11)*17.4,276.55,49],1.65,297,'z',null,12)),
    ...[-39,73].map(front=>disk([0,273.25,front],1.68,414,'x',null,12)),
    tube(bend([[-194,272,-100],[-194,290,-100],[194,290,-100],[194,272,-100]],9),2.5)
  ],{motion:slide(1),mate:'Z 轴 · 全行程 320 mm',blockedBy:['stop-1','stop1']})
  add('tray','深冲搪瓷烤盘','pan',[pull,alongY(-23,.86,.98)],[
    plate([0,89,47],[420,295,3],18,[],'y',null,.8),
    plate([0,103,47],[420,295,26],18,[[0,0,414,289,15]],'y'),
    plate([0,118.3,47],[447,318,4.6],16,[[0,0,414,289,15],...[-1,1].flatMap(sign=>repeat(5,index=>[sign*217,(index-2)*51,6,34,3]))],'y'),
    tube(loop(441,314,15).map(([across,front])=>[across,120,front+47]),1.45,'enamel',10,true)
  ])
}

export function controls(add) {
  const front=amount=>[alongZ(amount,.17,.63),alongY(46,.61,.89)]
  add('fascia','拉丝控制面板','steel',front(355),[
    plate([0,549,271],[595,92,11],4,[[0,0,247.3,66.3,5],[-189,0,10.46],[189,0,10.46]]),
    ...[-1,1].map(side=>box([side*295,549,241],[5,91,49],1)),
    box([0,592.5,241],[587,5,49],1),box([0,505,241],[587,4,49],.8)
  ],{blockedBy:['display','selector','temperature']})
  add('display','黑晶显示窗','black',front(395),plate([0,549,272],[246.5,65.5,11],4.8,[],'z',null,.7),{blockedBy:['display-bracket']})
  add('display-bracket','显示模组背托','graphite',front(322),plate([0,549,260.8],[255,70,9.4],5))
  for (const sign of [-1,1]) {
    const center=189*sign,mode=sign===-1
    const rotationAxis=rotation([center,549,0],'z',kin=>-(mode?kin.knobMode:kin.knobTemp))
    add(`knob-bush${sign}`,'编码器衬套','brass',front(331),disk([center,549,270],10,14,'z',null,36,4.5))
    add(`encoder${sign}`,'旋转编码器','motor',front(307),[box([center,549,253],[29,29,19],3),disk([center,549,272.1],4.2,19.2)])
    add(`knob-trim${sign}`,'旋钮装饰压圈','graphite',front(383),[disk([center,549,279],27,4.8,'z',null,64,10.5),torus([center,549,281],25,1.1,'z','chrome')])
    add(mode?'selector':'temperature',mode?'模式编码旋钮':'温度编码旋钮','steel',front(431),[
      disk([center,549,293],22.8,22,'z',null,80),disk([center,549,304.5],22,1.6,'z','alloy',80),
      torus([center,549,304.2],22,.93,'z','chrome'),
      ...repeat(72,index=>{
        const angle=index*tau/72
        return disk([center+22.84*Math.sin(angle),549+22.84*Math.cos(angle),293],.49,17,'z','chrome',6)
      }),box([center,565,305.6],[1.6,9,.62],.25,'black')
    ],{motion:rotationAxis,mate:'Z 轴编码器'})
    add(`fascia-shield${sign}`,'控制面板隔热支座','zinc',front(206),box([sign*247,546,228.7],[19,65,23.4],1.5))
  }
  add('pcb','主控与显示电路板','pcb',front(228),[
    plate([0,548,242],[480,68,3],4),
    ...repeat(42,index=>box([(index-21)*10,575,243.7],[6,1.2,.5],0,'brass'))
  ],{blockedBy:['fascia','power-plug'],drives:['relay-0','display']})
  for (let index=0;index<4;index++) add(`relay-${index}`,'功率继电器','graphite',front(255),[
    box([-95+index*35,546,249.5],[31,31,12],1.8),box([-95+index*35,546,255.65],[16,5,.32],0,'zinc')])
  for (let index=0;index<5;index++) add(`key-${index}`,'面板微动按键','motor',front(265),[box([40+index*17,540,247],[12,12,7],1),disk([40+index*17,540,252.6],4,4.2,'z','rubber')])
  add('power-plug','主板电源接插件','ceramic',front(188),box([219,550,234],[29,14,13],2))
  add('shield','电控双层隔热屏','zinc',front(158),plate([0,548,216],[476,47,2],3,[[221,2,25,13,2],...repeat(12,index=>[(index-6)*30,-18,25,3,1.5])]))
  const rear=value=>alongZ(-value,.32,.82)
  add('terminal','五极陶瓷接线座','ceramic',rear(190),[
    plate([154,259,-222],[48,105,24],4),...repeat(6,index=>box([154,209+index*20,-236],[47,2.5,6],.6))
  ],{blockedBy:['feed','fan-feed','heater-feed'],drives:['feed']})
  for (let index=0;index<5;index++) {
    add(`terminal-bar${index}`,'黄铜接线桥','brass',rear(218),box([154,219+index*20,-236],[35,13,4],1.5))
    for (const sign of [-1,1]) add(`terminal-screw${index}-${sign}`,'接线柱压线螺钉','brass',rear(243),fastener([154+sign*10,219+index*20,-238],'z',5,-1,'brass'))
  }
  add('probe','PT100 温度探针','steel',rear(265),[disk([-199,400,-158],5.2,111),disk([-199,400,-217],8,7,'z','ceramic')],{drives:['pcb']})
  add('limit','双金属过温保护器','motor',rear(208),[disk([83,427,-217],19,14),disk([83,427,-227],14,6,'z','ceramic'),...[-1,1].map(sign=>box([83+sign*7,427,-234],[4,8,8],.5,'brass'))],{drives:['pcb']})
  add('light-socket','卤素灯陶瓷座','ceramic',rear(221),[disk([203,365,-194],16.65,37),disk([203,365,-218],22,11)])
  add('light','耐热炉灯玻璃罩','lamp',alongZ(96,.56,.92),[disk([203,365,-166],16,18),torus([203,365,-173],17,2,'z','steel')])
  const wire=(id,name,points,depth,material='braid',radius=2.35)=>add(id,name,material,Array.isArray(depth)?depth:rear(depth),tube(bend(points,9,6),radius))
  wire('fan-feed','电机编织供电线',[[46,260,-215],[93,260,-215],[93,259,-242],[134,259,-242],[134,259,-236]],284)
  wire('heater-feed','加热器耐热馈线',[[186,46,-229],[186,46,-250],[209,46,-250],[209,219,-250],[174,219,-250],[174,219,-237]],299,'copper')
  wire('probe-lead','测温探头引线',[[-199,400,-221],[-199,400,-248],[-199,454,-248],[76,454,-248],[76,427,-248],[76,427,-238]],289)
  wire('blower-feed','冷却电机引线',[[158,535,-97.28],[158,535,-93],[233,535,-93],[233,535,-242],[233,299,-242],[174,299,-242],[174,299,-237]],[alongX(121,.29,.4),alongZ(-335,.41,.78)],'copper',1.7)
  wire('feed','主控玻纤编织线束',[[174,279,-237],[174,279,-259],[260,279,-259],[260,550,-259],[260,550,210],[220,550,210],[220,550,227.5]],[alongX(139,.31,.44),alongZ(-433,.44,.83)],'braid',2.65)
  wire('cutoff-lead','限温器负载引线',[[90,427,-238],[90,427,-243],[90,404,-243],[195,404,-243],[195,429,-243],[195,429,-229]],282,'braid',2.1)
  wire('oven-return','上下管回线',[[-195,429,-229],[-195,429,-237],[-226,429,-237],[-226,46,-237],[-186,46,-237],[-186,46,-229]],263,'braid',2.2)
  wire('lamp-feed','灯座耐热引线',[[203,365,-223.5],[203,365,-240],[193,365,-240],[193,319,-240],[125,319,-240],[125,299,-240],[134,299,-240],[134,299,-236]],272,'braid',1.85)
  wire('ring-jumper','环形管跨接线',[[-15,130.896,-229],[-15,130.896,-238],[-15,155,-238],[15,155,-238],[15,130.896,-238],[15,130.896,-229]],258,'copper',1.95)
  wire('ring-feed','环管继电器馈线',[[34,119.16,-229],[34,119.16,-238],[118,119.16,-238],[118,219,-238],[134,219,-238],[134,219,-236]],261,'braid',2.12)
  wire('ring-return','对流管中性线',[[-34,119.16,-229],[-34,119.16,-241],[-34,84,-241],[158,84,-241],[158,192,-241],[184,192,-241],[184,239,-241],[174,239,-241],[174,239,-236]],273,'braid',1.9)
  wire('control-return','温控器复位引线',[[90,431,-238.35],[90,431,-256],[106,431,-256],[106,279,-256],[134,279,-256],[134,279,-236]],321,'copper',1.55)
  for (const [index,up] of [90,181].entries()) add(`clip${index}`,'线束不锈钢卡夹','steel',rear(269),[
    ...[-1,1].map(sign=>box([209+sign*3.5,up,-249],[1.6,7,8],.6)),box([209,up,-246.5],[8.6,7,1.7],.5),box([209,up,-228.1],[4,7,36.2],.6)])
}
