import {frame,dims,tau} from './rig.js'
import {plate,extrude,polygon,ring,solid,helix,half,involute,pipe,regular,rounded,link} from './geometry.js'

export function bench({rig,part,sub,block,fastener}) {
  sub('metrology_table')
  const bed=part('bed',rig.root,'刮研铸铁平台|Metrology bed','iron','structure',[0,-20,0],'-y',5,18)
  bed.add(plate(800,470,12,5,.9),[0,0,0],'y','dark')
  const holes=[]
  for(const col of [-47,47])for(let row=-3;row<=3;row++)holes.push([col,row*65,5.2])
  for(const [index,across] of [-300,-100,100,300].entries()) {
    bed.add(plate(180,470,7,1,.4),[across,9.5,0],'y').add(plate(191,470,7,1,.65,holes),[across,16.5,0],'y')
    for(const [horizontal,up] of holes) {
      const point=[across+horizontal,14.6,-up]
      bed.add(ring(5.18,4.58,8.9,.18,28),point,'y','dark')
        .add(helix(4.6,.23,4.1,1.35),[point[0],16.6,point[2]],'y','iron')
    }
    bed.add(plate(18,445,15,2),[across,-13,0],'y','dark')
    const foot=[-349+698*(index%2),-32,index<2?-181:181]
    part('foot'+index,rig.root,'调平减震支脚|Leveling foot','rubber','mount',foot,'-y',5,45)
      .add(solid(21,12,2),undefined,'y').add(ring(19,5,4),[0,7,0],'y','steel').add(solid(8,13),[0,15,0],'y','steel')
    block('bed','foot'+index)
  }
  const fixture=frame(rig.root,[200,0,0])
  const base=part('v_base',fixture,'检定鞍座底板|Cradle bed','dark','mount',[0,6,0],'y',5,33,[],'bed')
  base.add(plate(66,135,12,3,.75,[[-1,-56,4.5],[-1,56,4.5]]),undefined,'y')
  for(const side of [-1,1]) {
    const suffix=side===1?'R':'L',height=dims.height-36*Math.hypot(1,.25)
    const profile=polygon([[-33,12],[33,12],[33,23],[14,29],[14,height+3.5],[2,height+.5],[2,height-2],[-2,height-2],[-2,height+.5],[-14,height+3.5],[-14,29],[-33,23]])
    const station=side>0?15:3
    part('v_jaw'+suffix,fixture,'精密 V 型定位鞍座|Ground V cradle','iron','mount',[station,0,0],'y',4,47,['toe'+suffix],'v_base')
      .add(extrude(profile,8,[[22,19,3],[-22,19,3]],.22),undefined,'x')
    const bolt=fastener('toe_bolt'+suffix,fixture,[0,21,56*side],'y',7,'toe'+suffix)
    part('toe'+suffix,fixture,'压紧爪|Toe clamp','ti','mount',[0,16.5,56*side],'y',2,53,[bolt],'v_base')
      .add(plate(32,18,9,2,.45,[[0,0,4.3]]),undefined,'y')
    part('t_nut'+suffix,fixture,'T 槽滑块螺母|T-slot nut','steel','fastener',[0,-10,56*side],side>0?'z':'-z',4,82,[bolt],'bed')
      .add(plate(18,26,6,1,.28,[[0,0,3.4]]),undefined,'y')
    block('v_base','v_jaw'+suffix)
  }
  part('stop',fixture,'定子定位挡块|Axial backstop','ti','mount',[-30,30,0],'-x',4,38,['v_jawL'],'v_base').add(plate(38,36,6,3),undefined,'x')
  block('bed','v_base','base_flange')
}

export function turret({rig,part,sub,fastener,bearing,pin,block}) {
  sub('slew_turret')
  const {base,turret,pinion}=rig
  const holes=[[-64,-57,5.2],[64,-57,5.2],[64,57,5.2],[-64,57,5.2]]
  part('base_flange',base,'喷砂安装法兰|Cast base flange','ti','housing',[0,5,0],'y',5,13,['pedestal'],'bed')
    .add(plate(154,140,10,10,1,holes),undefined,'y')
  const column=part('pedestal',base,'回转支承座|Slew pedestal','ti','housing',[0,31,0],'y',5,34,['race'])
  column.add(ring(58,38,42,2),undefined,'y').add(ring(61,37,5,.72),[0,20,0],'y')
    .add(ring(62,40,4,.7),[0,-19,0],'y')
  for(const [index,[across,forward]] of holes.entries()) {
    const bolt=fastener('foundation_'+index,base,[across,10,forward],'y',8,'base_flange')
    block('base_flange',bolt)
    const rotation=Math.atan2(-forward,across)
    column.add(extrude(polygon([[52,-20],[73,-20],[73,-16],[56,16],[52,16]]),8,[],1),undefined,[0,rotation,0])
  }
  part('badge',base,'设备铭牌|Engraved identification plate','steel','cover',[0,31,58.3],'z',1,22,['badge_0','badge_1'],'pedestal')
    .add(plate(61,23,3,2,.36)).add(plate(53,20,.24,1,.06),[0,0,1.55],'z','ink')
  for(const [index,side] of [-1,1].entries())fastener('badge_'+index,base,[side*27,31,60],'z',2,'badge')
  part('race',base,'交叉滚子回转轴承|Cross roller race','steel','bearing',[0,57,0],'y',3,44,['spur_60'],'pedestal')
    .add(ring(58,38,7),undefined,'y').add(ring(56,50,2),[0,3,0],'y','dark')
  part('spur_60',turret,'Z60 黄铜外齿圈|Involute slew gear Z60','brass','gear',[0,65,0],'y',4,72,['turntable','pinion_15'],'race')
    .add(involute(60,2,10,45),undefined,'y').add(ring(56,45,1.4),[0,5,0],'y')
  part('pinion_15',pinion,'Z15 主动小齿轮|Drive pinion Z15','steel','gear',undefined,'y',3,65,['pinion_bolt'],'reducer').add(involute(15,2,10,5),undefined,[-half,0,Math.PI/15])
  fastener('pinion_bolt',pinion,[0,5,0],'y',6,'pinion_15')
  part('servo',base,'云台伺服电机|Rotary servomotor','dark','motor',[-75,28,0],'-x',5,69,['reducer'],'base_flange').add(plate(31,34,33,4),undefined,'y')
  part('reducer',base,'行星减速器|Planetary reducer','steel','motor',[-75,51,0],'y',5,36,['pinion_15'],'servo')
    .add(solid(15,15),undefined,'y').add(solid(4.8,12),[0,13,0],'y')
  rig.drives.J1=['pinion_15','spur_60','servo','reducer','race']
  part('turntable',turret,'云台上法兰|Rotary upper flange','ti','mount',[0,79,0],'y',5,91,['column_L','column_R'],'spur_60')
    .add(ring(56,29,12,.9),undefined,'y').add(ring(54,30,3),[0,-7.5,0],'y','steel')
  for(const side of [-1,1]) {
    const idx=side===1?'R':'L'
    const ear=part('column_'+idx,turret,'CNC 双耳立柱|Machined cheek plate','ti','housing',[0,144,side*34],side>0?'z':'-z',4,72,['j2_pin','lower_pin'],'turntable')
    ear.add(link(54,24,11,15,0),[0,-27,0],[0,0,half]).add(plate(60,20,12,4),[0,-50,0])
      .add(plate(34,12,11.6,3),[0,0,0],'z','blue')
    for (const level of [-27,27]) bearing('j2_bearing_'+idx+level,turret,[0,144+level,side*39],side>0?'z':'-z',15,8.1,'column_'+idx)
    const gland=part('gland_'+idx,base,'金属格兰头|EMC cable gland','steel','fastener',[-63,26,side*20],'-x',1,47,[],'pedestal')
    gland.add(extrude(regular(10,6),15,[[0,0,4.6]]),undefined,'x').add(ring(8,4.3,14),[-12,0,0],'x')
    part('cable_'+idx,base,'电源护套线束|Power conduit','rubber','cable',[-82,26,side*20],'-x',2,46,[],'gland_'+idx)
      .add(pipe([[0,0,0],[-23,0,0],[-60,-18,-9],[-78,-21,-65],[-74,-21,-135]],4.2))
  }
  pin('j2_pin',turret,[0,171,0],89,8,'column_L')
  pin('lower_pin',turret,[0,117,0],89,8,'column_L')
}
