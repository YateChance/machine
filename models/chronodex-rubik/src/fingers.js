import * as THREE from 'three'
import {axis,ball,cable,cyl,extrude,link,mesh,node,PI,plate,poly,rad,rect,ring,rounded,sleeve,TAU,turned,vec} from './geometry.js'

export const fingerSpecs=[
  ['thumb',[33,10,-13],[42,34,23],-1],['index',[77,-14,29],[42,34,24],1],['middle',[77,-15,9.7],[42,30,21],1],['ring',[77,-15,-9.7],[40,29,19],1],['pinky',[76,-14,-29],[39,28,18],1]
]
const names=['近节','中节','远节'],english=['Proximal','Medial','Distal'],codes=['mcp','pip','dip']
export const padRadius=6.05
export function fingers(assembly,hand){
  fingerSpecs.forEach(([key,origin,lengths,sign],index)=>{
    const make=assembly.registry[4+index],mats=assembly.materials
    const mount=node(hand,origin,index===0?[PI,0,0]:index===1?[-24*rad,0,0]:axis.z)
    let base=mount
    if(index===0||index===4){
      const thumb=index===0,title=thumb?'THJ5':'LFJ5',pitch=thumb?0:PI/4
      const axisBase=node(mount,[0,0,0],[0,pitch,0])
      const swivel=assembly.joint(axisBase,[0,0,0],'z',title,-24*rad,35*rad)
      base=node(swivel,[0,0,0],[0,-pitch,0])
      const hub=make(axisBase,key+'_metacarpal',thumb?'TH-C01':'LF-A45',thumb?'斜置对掌底座|Opposition pedestal':'斜置掌弓铰座|Arch hinge','structure','titanium',[0,0,0],'z',5,38,[key+'_arch_pin'],'palm_web')
      mesh(hub,sleeve(9.1,2.7,13,.45),mats.titanium)
      assembly.pin(make,axisBase,key+'_arch_pin',[0,0,0],'z',2.6,16.1,key+'_metacarpal')
      assembly[key+'Swivel']=swivel
    }
    const socket=make(base,key+'_anchor','FN-A14','指根承力耳座|Knuckle bracket','structure','titanium',[0,0,0],'y',5,28,[key+'_abd_pin'],index===0?'palm_spine':'palm_header')
    for(const side of [-1,1])mesh(socket,extrude(rect(14.5,14.5,4,-1),2,[[0,0,2.4]],.18),mats.titanium,[0,0,side*7.4])
    mesh(socket,rounded(4.8,14,13.5,1),mats.titanium,[-6,0,0])
    const abd=assembly.joint(base,[0,0,0],'y',key+'_J4',-74*rad,74*rad)
    const yoke=make(abd,key+'_yoke','FN-Y90','正交双销鞍座|Orthogonal U-yoke','structure','teal',[0,0,0],'z',4,37,[key+'_abd_pin',key+'_mcp_pin'],key+'_anchor','Revolute')
    mesh(yoke,sleeve(5.9,2.22,12.36,.28),mats.teal,[0,0,0],axis.y)
    for(const side of [-1,1]){
      const fork=extrude(poly([[-1,-5.7],[10,-5.7],[13.8,-4.15],[15,-1.9],[15,2],[13,4.7],[10,5.65],[-1,5.65],[-3.6,3.7],[-3.6,-3.7]]),2.65,[[9,0,3.76]],.21,10)
      mesh(yoke,fork,mats.teal,[0,0,side*6.2])
    }
    assembly.pin(make,base,key+'_abd_pin',[0,0,0],'y',2.12,19,key+'_anchor')
    const mountRing=make(base,key+'_washer','FN-F54','外展止推轴套|Abduction flange','bearing','bronze',[0,8.61,0],'y',3,23,[key+'_abd_pin'],key+'_anchor','Concentric+Coincident')
    mesh(mountRing,sleeve(4.35,2.15,.46),mats.bronze)
    const pivots=[],pulleys=[]
    let frame=abd
    const tip=vec(lengths[2],0,0)
    lengths.forEach((length,segment)=>{
      const keyJoint=key+'_'+codes[segment],point=[segment?lengths[segment-1]:9,0,0]
      const pivot=assembly.joint(frame,point,'z',keyJoint,segment?0:-89*rad,[130,135,114][segment]*rad)
      pivots.push(pivot)
      const pinId=keyJoint+'_pin',host=segment?key+'_'+codes[segment-1]+'_body':key+'_yoke'
      const coverId=keyJoint+'_cover',boneId=keyJoint+'_body'
      const bone=make(pivot,boneId,'FN-P'+length,names[segment]+'镂空指骨|'+english[segment]+' fenestrated link','structure','titanium',[0,0,0],'z',2,22+segment*19,[coverId,pinId,...segment===2?[key+'_pad']:[]],host,'Revolute')
      const end=segment===2?length-7:length
      for(const side of [-1,1]){
        const layer=segment%2?4.85:2.96
        mesh(bone,link(end,4.77,2.05,1.76,segment!==2),mats.titanium,[0,0,side*layer])
      }
      if(segment===2)mesh(bone,rounded(8.8,7.5,6,1.1),mats.titanium,[end-2,0,0])
      const pin=assembly.pin(make,frame,pinId,point,'z',1.97,17.55,host,[coverId],36+segment*5)
      const stroke=segment?6.43:7.08
      assembly.bearing(make,frame,keyJoint+'_race',[point[0],0,stroke],'z',3.58,2,1.82,pinId,34)
      const bush=make(frame,keyJoint+'_bush','FN-B65','法兰自润轴套|Flanged bushing','bearing','bronze',[point[0],0,-stroke],'nz',3,32,[pinId],host,'Concentric+Coincident')
      mesh(bush,sleeve(3.79,2,1.64),mats.bronze)
      mesh(bush,ring(3.1,.14),mats.steel,[0,0,.84])
      const wheel=assembly.joint(frame,point,'z',keyJoint+'_wrap')
      const pulley=make(wheel,keyJoint+'_pulley','FN-U74','指间导索轮|Interphalangeal pulley','pulley','teal',[0,0,0],'z',4,-32,[pinId],host,'PulleyWrap')
      mesh(pulley,turned([[2.02,-1.84],[3.76,-1.84],[3.76,-.68],[3.1,-.34],[3.1,.34],[3.76,.68],[3.76,1.84],[2.02,1.84]]),mats.teal)
      pulleys.push(wheel)
      const span=end-3.5,tx=[-span/2+2.6,span/2-2.6]
      const lid=make(pivot,coverId,'FN-Z'+length,names[segment]+'陶瓷背甲|'+english[segment]+' ceramic shield','cover','ceramic',[end/2,-5.28,0],'ny',1,24+segment*4,tx.map((value,offset)=>keyJoint+'_tx'+offset),boneId)
      mesh(lid,plate(span,11.3,2.05,2.65,tx.map(value=>[value,0,.94]),.33),mats.ceramic)
      tx.forEach((value,offset)=>{
        assembly.bolt(make,pivot,keyJoint+'_tx'+offset,[end/2+value,-6.335,0],'ny',coverId,1.28,3.1,36+segment*4,true)
        mesh(bone,sleeve(1.58,.77,1.92),mats.titanium,[end/2+value,-3.43,0],axis.y)
      })
      frame=pivot
    })
    const pad=make(frame,key+'_pad','FN-TP12','氟橡胶触觉指腹|Viton tactile pad','sensor','rubber',tip.toArray(),'x',2,52,[key+'_flex'],key+'_dip_body')
    mesh(pad,rounded(12.1,12.1,16.6,5.93,5),mats.rubber,[0,0,-2.25])
    for(let rib=0;rib<4;rib++)mesh(pad,ring(5.98,.12,36),mats.rubber,[0,0,-3.5-rib*.98])
    const flex=make(frame,key+'_flex','FN-FPC','柔性触觉基板|Flexible tactile substrate','sensor','bronze',[lengths[2]-9,0,0],'x',2,43,[],key+'_dip_body')
    mesh(flex,sleeve(5.8,4.6,.73),mats.bronze)
    const finger={key,base,sign,abd,mount,pivots,pulleys,lengths,tip,index,make,hand,pad}
    assembly.fingers.push(finger)
    buildLinkage(assembly,finger)
  })
}

function buildLinkage(assembly,finger){
  const {pivots,key,lengths,make}=finger,mats=assembly.materials
  const [proximal,middle,distal]=pivots
  const length=lengths[1],crank=3.75,depth=8.82
  const anchor=node(proximal,[lengths[0],0,depth])
  const rocker=assembly.joint(anchor,[0,0,0],'z',key+'_rocker')
  const rodPivot=assembly.joint(anchor,[0,0,0],'z',key+'_coupler')
  const follower=node(distal,[0,0,depth])
  const drivePoint=node(follower,[0,-crank,0])
  const coupler=make(rodPivot,key+'_coupler','FN-L'+length,'平面四连杆推杆|Planar coupler','rod','titanium',[0,0,0],'z',4,37,[key+'_rocker_pin',key+'_coupler_pin'],key+'_pip_body','FourBarPin')
  mesh(coupler,link(length,1.38,.71,.85),mats.titanium)
  const lever=make(rocker,key+'_rocker','FN-R38','输入摇杆|Input rocker','rod','bronze',[0,0,-.85],'z',4,28,[key+'_rocker_pin'],key+'_pip_body','FourBarPin')
  mesh(lever,link(crank,1.53,.72,.78,false),mats.bronze)
  const ear=make(follower,key+'_dog','FN-D38','远节偏心耳|Eccentric drive tab','rod','bronze',[0,0,-.85],'z',4,25,[key+'_coupler_pin'],key+'_dip_body','FourBarPin')
  mesh(ear,link(crank,1.53,.72,.78,false),mats.bronze,[0,0,0],[0,0,-PI/2])
  assembly.pin(make,rocker,key+'_rocker_pin',[crank,0,-.38],'z',.65,2.65,key+'_rocker',[],29)
  assembly.pin(make,drivePoint,key+'_coupler_pin',[0,0,-.38],'z',.65,2.65,key+'_dog',[],29)
  const tendon=make(finger.abd,key+'_tendon','FN-K'+length,'编织屈指肌腱|Flexor tendon','cable','rope',[9,0,0],'z',4,-37,[],key+'_yoke','PulleyWrap')
  finger.tendon=mesh(tendon,cable([[0,0,0],[length/2,0,0],[length,0,0]],.37,64),mats.rope)
  finger.linkage={anchor,rocker,rodPivot,drivePoint,coupler,crank,length}
  assembly.links.push(finger.linkage)
}
