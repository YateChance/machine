import {box,plate,profile,disk,torus,tube,repeat,tau,fastener,alongX,alongZ,alongY,stage,vec,metric} from '../geometry.js'
import {rotation} from '../model.js'
import {pivot,fixed,anchor,linkage,orientation,distance} from '../kin.js'

const atDoor=rotation([0,...pivot],'x',kin=>kin.doorAngle)
const rest=linkage(0)
const moving={motion:atDoor,followId:'door-frame',mate:'X 轴下翻 0–88°'}
function swing(position,angle) {
  return (frame,kin)=>{
    frame.position.set(0,...position(kin.hinge))
    frame.rotation.x=angle(kin.hinge)
  }
}
function coilSpring(length) {
  const points=repeat(22*14+1,index=>{
    const angle=index*tau/14
    return [5.3*Math.sin(angle),10+(length-20)*index/(22*14),5.3*Math.cos(angle)]
  })
  return tube([[0,4.8,0],[0,7,5.3],...points,[0,length-7,5.3],[0,length-4.8,0]],1.21,'chrome',8)
}
function springMotion(frame,kin) {
  const length=kin.hinge.springLength
  frame.position.set(0,...anchor)
  frame.rotation.x=kin.hinge.springAngle
  const [coil,,end]=frame.children
  if (coil.userData.length!==length) {
    coil.geometry.dispose()
    coil.geometry=metric(coilSpring(length).geometry,96,true)
    coil.userData.length=length
    end.position.y=length
  }
}
const pinSpec=[
  ['main','门铰主销',pivot,264,274,4],['fulcrum','摇臂支点销',fixed,264.5,278.35,3.5],
  ['cam','凸轮滚销',rest.crank,269,283.3,3.2],['joint','肘节联接销',rest.joint,274,293,3.15],['hook','弹簧固定销',anchor,264.5,293,3.15]
]
function hinges(add,mate,sign) {
  const side=sign===1?'右':'左'
  const path=(offset,begin=.11,end=.31)=>alongX(sign*(offset+148),begin,end)
  const origin=sign*266.5
  const slots=[...pinSpec.filter(([id])=>['main','fulcrum','hook'].includes(id)).map(([,name,[up,front],from,to,radius])=>[front,up,radius+.22]),
    [82,29,94,19,8],[184,29,43,12,5],[228,52,20,10,4]]
  const baseId=`receiver${sign}`
  add(baseId,`${side}铰链接收槽`,'zinc',path(76),[
    profile([origin,0,0],[[-3,7],[282,7],[287,12],[287,25],[274,36],[242,37],[237,62],[212,73],[164,73],[138,49],[3,49],[-3,41]],3,slots,'x'),
    box([sign*268,9,104],[5.5,3,211],.7),box([sign*268,68,177],[5.5,5,22],.7)
  ],{blockedBy:[`main${sign}`,`fulcrum${sign}`,`hook${sign}`]})
  const link=(id,name,offset,start,end,fromBore,toBore,travel,position,angle)=>{
    const span=distance(start,end)
    add(`${id}${sign}`,side+name,'steel',path(travel),[
      plate([sign*offset,span/2,0],[15,span+15,4],7.5,[[0,-span/2,fromBore+.23],[0,span/2,toBore+.23]],'x'),
      plate([sign*(offset+1.93),span/2,0],[5,span-17,.8],2.5,[],'x','chrome')
    ],{motion:swing(position,angle),mate:`平面连杆 · ${span.toFixed(2)} mm`,blockedBy:id==='crank'?[`cam${sign}`,`main${sign}`]:[`${id==='rocker'?'fulcrum':'cam'}${sign}`,`joint${sign}`]})
  }
  link('crank','门轴曲柄',271,pivot,rest.crank,4,3.2,92,()=>pivot,hinge=>orientation(pivot,hinge.crank))
  link('rocker','平衡摇臂',276,fixed,rest.joint,3.5,3.15,108,()=>fixed,hinge=>hinge.rockerAngle)
  link('coupler','凸轮连杆',281,rest.joint,rest.crank,3.15,3.2,124,hinge=>hinge.joint,hinge=>hinge.couplerAngle)
  for (const [key,name,point,inside,outside,radius] of pinSpec) {
    const follows = key==='joint'?kin=>kin.hinge.joint:key==='cam'?kin=>kin.hinge.crank:()=>point
    const id=`${key}${sign}`
    const travels={main:179,fulcrum:191,cam:202,joint:211,hook:211}
    add(id,side+name,'chrome',path(travels[key],0,.19),[
      disk([sign*(outside+inside)/2,0,0],radius,outside-inside,'x'),
      disk([sign*(outside+1.3),0,0],radius+1.8,2.6,'x','motor'),
      disk([sign*(outside+2.82),0,0],radius*.77,.5,'x','steel',12)
    ],{motion:(frame,kin)=>frame.position.set(0,...follows(kin)),mate:'X 轴铰接销'})
    if (['main','fulcrum','hook'].includes(key)) mate(baseId,id,radius+.22,radius,268-inside,[1,0,0],sign)
  }
  add(`roller${sign}`,side+'凸轮滚轮','brass',path(111),disk([sign*276,0,0],7,5.4,'x',null,28,3.46),{
    motion:swing(hinge=>hinge.crank,hinge=>hinge.couplerAngle),blockedBy:[`cam${sign}`]})
  const coil=coilSpring(rest.springLength)
  coil.position=[sign*290,0,0]
  add(`spring${sign}`,side+'配重螺旋拉簧','steel',path(143),[
    coil,torus([sign*290,0,0],4.65,1.22,'x'),torus([sign*290,rest.springLength,0],4.65,1.22,'x')
  ],{motion:springMotion,blockedBy:[`hook${sign}`,`joint${sign}`],mate:'双眼拉簧 · 4.1 N/mm'})
  add(`release${sign}`,side+'翻转拆卸锁扣','alloy',path(114),[
    plate([sign*271,53,220],[27,9,5],4,[[8,0,2.1]],'x'),box([sign*273.3,53,210],[.9,9,6],.35)
  ],{blockedBy:[`latch-pin${sign}`],motion:rotation([0,53,228],'x',kin=>kin.releaseAngle??0)})
  add(`latch-pin${sign}`,side+'锁扣铆轴','steel',path(171,0,.19),[disk([sign*271,53,228],1.9,5.6,'x'),disk([sign*275,53,228],3.6,2.4,'x')])
}

export function door(add,mate) {
  const travel=alongZ(637,.14,.58)
  const expand=(distance,side=0)=>[travel,stage(side,0,distance,.58,.98)]
  const doorOptions={...moving,blockedBy:['main-1','main1']}
  add('door-frame','门底承重横梁','graphite',[travel,alongY(-31,.58,.9)],plate([0,21,256],[493,30,48],3,[],'z',null,1),{motion:atDoor,mate:'X 轴门扇基准',blockedBy:['door-outer','door-inner']})
  for (const sign of [-1,1]) {
    hinges(add,mate,sign)
    const side=sign<0?'左':'右'
    add(`door-stile${sign}`,side+'铝合金门框立柱','graphite',[travel,alongX(sign*30,.59,.96)],
      [plate([sign*255.5,241,256],[48,470,17],3,[],'x',null,1.3),plate([sign*263.6,257,249],[18,409,1.2],3,[],'x','motor')],doorOptions)
    add(`door-edge${sign}`,side+'门侧防烫饰条','black',[travel,stage(sign*51,0,-45,.6,1)],
      plate([sign*256,246,231],[15,450,2],4),moving)
    for (const [index,up] of [55,232,410].entries()) {
      for (const [level,front,depth] of [[0,245.2,18],[1,269.3,20.7]]) {
        add(`spacer${sign}-${index}-${level}`,'玻璃硅胶防震垫','rubber',expand(level?101:32),box([sign*236.5,up,front],[20,22,depth],2),moving)
      }
    }
    for (const [level,front] of [245.2,269.3].entries()) {
      for (const [index,up] of [137,323].entries()) add(`separator${sign}-${index}-${level}`,'通风隔距条','motor',expand(level?101:32),
        plate([sign*242,up,front],[9,116,level?20.7:18],3),moving)
    }
    add(`handle-seat${sign}`,side+'把手绝热座','black',expand(178),plate([sign*207,420,289.2],[36,28,9.6],6,[],'z',null,1.5),moving)
    add(`handle-post${sign}`,side+'把手铝支架','steel',expand(200),plate([sign*207,420,305],[33,24,22],4,[],'z',null,1.8),{...moving,blockedBy:['handle']})
    add(`handle-plug${sign}`,side+'手柄端塞','alloy',expand(249,sign*26),plate([sign*250,420,327],[22,25,4],5,[],'x'),moving)
    for (const [index,up] of [36,450].entries()) add(`edge-screw${sign}-${index}`,'玻璃压条螺钉','steel',expand(-68,sign*51),fastener([sign*256,up,230],'z',3.35,-1),moving)
    add(`handle-fastener${sign}`,'把手锁紧螺栓','chrome',expand(279),fastener([sign*207,420,338],'z',4.2),moving)
  }
  add('door-inner','内层可抽洗耐热玻璃','glass',[travel,alongZ(-30,.57,.78),alongY(155,.8,1)],
    plate([0,255,234],[493,435,4],11,[],'z',null,.65),{...moving,blockedBy:['door-vent'],mate:'沿上槽抽出 · 4 mm'})
  add('door-middle','中层 Low-E 玻璃','glass',expand(65),plate([0,255,256.5],[493,435,4],9,[],'z',null,.65),{...moving,blockedBy:['door-inner']})
  add('door-outer','外层黑曜石玻璃','smoke',expand(155),[
    plate([0,241,282],[528,470,4],5,[],'z',null,.9),
    plate([0,241,284.12],[527,469,.24],5,[[0,-1,419,304,18]],'z','black')
  ],{...moving,blockedBy:['handle-seat-1','handle-seat1','sill']})
  add('door-vent','门顶双排散热槽盖','graphite',expand(124),[
    plate([0,457.5,269.3],[493,36,20.7],2,repeat(12,index=>[(index-5.5)*39,0,33,8,4])),
    plate([0,474.5,256],[493,45,3],2,repeat(14,index=>[(index-6.5)*34,0,29,5.5,2.7]),'y')
  ],doorOptions)
  add('handle','拉丝铝合金管状把手','steel',expand(231),[
    plate([0,420,327],[22,25,496],5,[[0,0,17,20,3]],'x',null,.8),box([0,431.5,327],[492,1.5,12],.7,'chrome')
  ],{...moving,blockedBy:['handle-fastener-1','handle-fastener1']})
  add('sill','门底不锈钢踢脚饰板','steel',expand(195),plate([0,21,286.3],[527,29,4],2,[],'z',null,.9),moving)
}
