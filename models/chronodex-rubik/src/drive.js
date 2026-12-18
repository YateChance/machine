import {axis,cable,cyl,extrude,helix,mesh,node,PI,plate,poly,rad,rect,regular,ring,rounded,sleeve,TAU,turned,vec} from './geometry.js'

export function pedestal(assembly){
  const {root,materials:mats,registry:[make]}=assembly
  const deck=make(root,'breadboard','LAB-2575','光学面包板|Optical breadboard','fixture','alloy',[-10,-85,0],'y',5,-52)
  const bores=[]
  for(let col=-12;col<=12;col++)for(let row=-7;row<=7;row++)bores.push([col*20,row*20,2.14])
  const panel=mesh(deck,plate(510,310,10,4,bores,.25),mats.alloy)
  panel.castShadow=false
  const base=make(root,'pedestal_sole','LAB-110','立柱底座|Anchor shoe','fixture','alloy',[-170,-74,0],'y',5,36,['anchor0','anchor1','anchor2','anchor3'],'breadboard')
  const holes=[[-20,40],[-20,-40],[20,40],[20,-40]]
  mesh(base,plate(62,102,12,2.5,holes.map(point=>[...point,3]),.75),mats.alloy)
  holes.forEach(([along,across],index)=>{
    const washer=make(root,'washer'+index,'LAB-W6','锁紧垫片|Hardened washer','retainer','steel',[-170+along,-67.25,across],'y',3,24,['anchor'+index],'pedestal_sole')
    mesh(washer,sleeve(6.1,2.8,1.45),mats.steel)
    assembly.bolt(make,root,'anchor'+index,[-170+along,-66.52,across],'y','pedestal_sole',4.65,16,48)
  })
  const stand=make(root,'pedestal_web','LAB-101','倒角安装立柱|Machined upright','fixture','alloy',[-181,-9,0],'x',5,-36,[0,1,2,3].map(index=>'adapter_bolt'+index),'pedestal_sole')
  const contour=poly([[-45,-58],[45,-58],[45,49],[37,58],[-37,58],[-45,49]])
  const adapterHoles=[[-33,-33],[33,-33],[33,33],[-33,33]]
  mesh(stand,extrude(contour,10,[[0,9,21],...adapterHoles.map(([across,up])=>[across,up+9,3.55])],.75),mats.alloy)
  const adapter=make(root,'pedestal_adapter','LAB-102','黑色阳极法兰|Black flange','fixture','graphite',[-171,0,0],'x',5,-20,adapterHoles.map((point,index)=>'adapter_bolt'+index),'pedestal_web')
  mesh(adapter,extrude(poly([[-42,-34],[-34,-42],[34,-42],[42,-34],[42,34],[34,42],[-34,42],[-42,34]]),10,[[0,0,22],...adapterHoles.map(point=>[...point,3.65])],.5),mats.graphite)
  adapterHoles.forEach(([across,up],index)=>assembly.bolt(make,root,'adapter_bolt'+index,[-166,up,-across],'x','pedestal_adapter',5.5,19,52))
  for(const [index,position,outer,thick] of [[0,-164,36,4],[1,-159,34,6],[2,-155,35,2]]){
    const collar=make(root,'rear_collar'+index,'LAB-F'+index,'定位止口环|Register flange','structure','steel',[position,0,0],'x',5,-32-index*7,[],'pedestal_adapter','Concentric+Coincident')
    mesh(collar,sleeve(outer,21,thick,.36,80),index===1?mats.titanium:mats.steel)
  }
  const gland=make(root,'gland','LAB-C17','锁紧缆塞|Cable gland','fixture','graphite',[-191,0,0],'nx',4,22,[],'pedestal_web')
  mesh(gland,cyl(19.5,12,12),mats.graphite);mesh(gland,sleeve(16,6,6),mats.steel,[0,0,8])
  const tether=make(root,'mains','LAB-C14','编织供电线|Braided supply','cable','rubber',[-200,0,0],'z',4,-45,[],'gland')
  mesh(tether,cable([[0,0,0],[-13,-2,0],[-26,-23,-4],[-30,-58,-18],[-40,-76,-38],[-58,-76,-76],[-56,-76,-132]],3.9,64,16),mats.rubber)
  for(let index=0;index<7;index++)mesh(tether,ring(4.15,.64),mats.graphite,[-index*1.6,-.15*index,0],[0,PI/2,-index*.02])
}

export function driveBay(assembly){
  const {root,materials:mats,registry:[,make]}=assembly
  const radius=34.8,half=radius*Math.tan(PI/8),mid=-89,span=124
  for(const sign of [-1,1]){
    const front=sign===1,position=mid+sign*65
    const frame=make(root,front?'front_frame':'rear_frame',front?'OC-F01':'OC-R01',front?'前八角隔框|Nose bulkhead':'后八角隔框|Tail bulkhead','structure','titanium',[position,0,0],'x',5,sign*40,Array.from({length:8},(_,index)=>'window'+index),front?'rear_frame':'rear_collar2')
    const bores=Array.from({length:8},(_,index)=>[Math.cos(index*PI/4)*31,Math.sin(index*PI/4)*31,1.9])
    mesh(frame,extrude(regular(37.1,8,PI/8),6,[[0,0,25.7],...bores],.38,14),mats.titanium)
    const race=make(root,front?'front_drum':'rear_drum','OC-D02','分度张紧轮盘|Tension index dial','pulley','teal',[position-sign*10.5,0,0],'x',4,sign*36,[],front?'front_frame':'rear_frame','Revolute')
    mesh(race,sleeve(29.4,26.8,4,.25,72),mats.teal)
    mesh(race,sleeve(28.5,27.2,5,.2,72),mats.bronze)
    for(let index=0;index<8;index++){
      const angle=index*PI/4
      assembly.bolt(make,root,`flange_${sign}_${index}`,[position+sign*3,Math.sin(angle)*31,-Math.cos(angle)*31],front?'x':'nx',front?'front_frame':'rear_frame',2.4,5,38)
    }
  }
  for(let index=0;index<8;index++){
    const angle=index*PI/4,side=node(root,[mid,0,0],[angle,0,0])
    const id='window'+index,locks=Array.from({length:4},(_,corner)=>id+'_tx'+corner)
    const holes=[[-58,-9.6],[-58,9.6],[58,9.6],[58,-9.6]]
    const backbone=make(side,'rail'+index,'OC-L75','八角纵向骨梁|Titanium stringer','structure','titanium',[0,0,radius-1.6],'z',5,38,[id],'rear_frame')
    mesh(backbone,plate(span,half*2-1,3.2,1,[rect(108,20.6,2.8),...holes.map(point=>[...point,1.1])],.29),mats.titanium)
    const shell=make(side,id,'OC-C81','陶瓷长窗护板|Ceramic window bezel','cover','ceramic',[0,0,radius+.85],'z',1,54,locks,'rail'+index)
    mesh(shell,plate(span-.5,half*2-.65,1.7,1.85,[rect(110,21.4,2.9),...holes.map(point=>[...point,1.13])],.26),mats.ceramic)
    holes.forEach(([along,across],corner)=>{
      const seat=make(side,id+'_seat'+corner,'OC-W16','锥形沉头座|Countersunk insert','retainer','steel',[along,across,radius+1.74],'z',1,58,[locks[corner]],id)
      mesh(seat,sleeve(1.86,.95,.15,.035,24),mats.steel)
      assembly.bolt(make,side,locks[corner],[along,across,radius+1.81],'z',id,1.42,4,70,true)
    })
  }
  const trunk=make(root,'tendon_loom','OC-LM','中空线束芯管|Central loom tube','structure','graphite',[mid,0,0],'x',5,-68,[],'rear_frame')
  mesh(trunk,sleeve(8,5.8,128),mats.graphite)
  for(let index=0;index<6;index++)linearSlide(assembly,index,mid)
}

function linearSlide(assembly,index,mid){
  const {root,materials:mats,registry:[,make]}=assembly
  const key=`drive${index}_`,track=node(root,[mid,0,0],[index*PI/3,0,0]),radial=21.7
  const shaft=assembly.joint(track,[0,0,radial],'x',key+'motor')
  const screw=make(shaft,key+'screw','LS-BS5','微型滚珠丝杠|Ball lead screw','screw','steel',[0,0,0],'x',5,68,[key+'nut',key+'motor'],'rear_frame','Screw')
  mesh(screw,cyl(2.12,120),mats.steel);mesh(screw,helix(92,2.18,.35,46),mats.steel,[0,0,5])
  const motor=make(track,key+'motor','LS-M12','无刷驱动电机|Brushless motor','motor','teal',[-52,0,radial],'nx',5,48,['rear_frame'],'rear_frame')
  mesh(motor,sleeve(5.7,2.3,18,.3),mats.teal)
  for(const offset of [-8,-6,7])mesh(motor,sleeve(5.88,5.48,.85),mats.steel,[0,0,offset])
  const carriage=node(track,[0,0,radial])
  const block=make(carriage,key+'slider','LS-S11','直线轴承滑台|Linear carriage','slider','teal',[0,0,0],'x',5,40,[key+'nut',key+'cable'],'rear_frame','Prismatic')
  mesh(block,plate(10,19,11,2,[[0,0,3.56],[0,-7.2,1.64],[0,7.2,1.64]],.28),mats.teal)
  const nut=make(carriage,key+'nut','LS-N05','磷青铜滚珠螺母|Ball nut','bearing','bronze',[0,0,0],'x',5,58,[],key+'slider','Screw')
  mesh(nut,sleeve(3.26,2.59,14),mats.bronze)
  for(const sign of [-1,1]){
    mesh(nut,sleeve(4.16,2.59,1.4),mats.bronze,[0,0,sign*6.28])
    const guide=make(track,key+'guide'+sign,'LS-G3','精磨导杆|Linear guide','guide','steel',[0,sign*7.2,radial],'x',5,sign*58,[key+'slider'],'rear_frame','Prismatic')
    mesh(guide,cyl(1.29,127,24),mats.steel)
    mesh(block,sleeve(1.86,1.31,1.1),mats.steel,[0,sign*7.2,6.08])
  }
  const wheels=[]
  for(const sign of [-1,1]){
    const point=[47,sign*5.2,radial+2.4],id=key+'wheel'+sign
    const pulley=assembly.joint(track,point,'y',id)
    const rim=make(pulley,id,'LS-P9','前导索滑轮|Tendon sheave','pulley','teal',[0,0,0],'y',4,sign*31,[id+'_pin'],'front_frame','Revolute')
    mesh(rim,turned([[1.2,-2],[4.4,-2],[4.65,-1.7],[4.65,-.8],[3.7,-.4],[3.7,.4],[4.65,.8],[4.65,1.7],[4.4,2],[1.2,2]]),mats.teal)
    mesh(rim,sleeve(2.16,1.16,.64),mats.bronze,[0,0,sign*2.3])
    assembly.pin(make,track,id+'_pin',point,'y',1.12,6.85,'front_frame',[],sign*34)
    wheels.push(pulley)
  }
  const carrier=make(track,key+'fork','LS-F7','滑轮承载叉|Sheave fork','structure','titanium',[54,0,radial+2.4],'x',4,25,[], 'front_frame')
  for(const sign of [-1,1])mesh(carrier,plate(7,16,1.2,2,[[0,-5,1.29]],.12),mats.titanium,[0,sign*8.1,-2],axis.y)
  mesh(carrier,rounded(6,17,3),mats.titanium,[0,0,6])
  const tendon=make(track,key+'cable','LS-K04','编织张紧索|Braided tension cable','cable','rope',[0,0,radial+6.56],'z',4,29,[],key+'slider','PulleyWrap')
  const runs=[]
  for(const sign of [-1,1]){
    const run=mesh(tendon,cyl(.46,1,12),mats.rope,[0,sign*5.2,0],axis.x)
    runs.push(run)
    const wrap=Array.from({length:17},(_,step)=>[47+4.16*Math.sin(step*PI/16),sign*5.2,-4.16+4.16*Math.cos(step*PI/16)])
    mesh(tendon,cable([...wrap,[6,sign*5.2,-8.32],[-42,sign*5.2,-8.32]],.43,48),mats.rope)
    mesh(block,cyl(.79,2.9),mats.bronze,[-5.6,sign*5.2,1],axis.x)
  }
  assembly.slides.push({key,carriage,shaft,track,wheels,runs,index,block,screw,radial,stroke:0})
}

export function setSlide(slide,stroke){
  slide.stroke=stroke
  slide.carriage.position.x=-27+slide.index*4.1+stroke
  slide.shaft.rotation.set(stroke*PI,0,0)
  for(const wheel of slide.wheels)wheel.rotation.set(0,stroke/3.7,0)
  for(const run of slide.runs){run.position.x=(slide.carriage.position.x+47)/2;run.scale.z=47-slide.carriage.position.x}
}
