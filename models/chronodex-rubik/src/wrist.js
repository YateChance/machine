import * as THREE from 'three'
import {axis,cable,cyl,extrude,mesh,node,PI,plate,poly,rad,rect,ring,rounded,sleeve,TAU,turned} from './geometry.js'

function differential(body,mats){
  mesh(body,turned([[3.5,-3.1],[7.5,-3.1],[10.85,.6],[10.85,2.1],[9.25,2.55],[6.1,2.55],[6.1,3.1],[3.5,3.1]],60),mats.bronze)
  for(let tooth=0;tooth<24;tooth++){
    const rot=node(body,[0,0,0],[0,0,TAU*tooth/24])
    mesh(rot,extrude(poly([[-.54,-2.8],[.54,-2.8],[.88,2.6],[-.88,2.6]]),1.45,[],.09),mats.bronze,[9.83,0,-1.34],[0,.79,-PI/2])
  }
  mesh(body,ring(5.5,.28),mats.steel,[0,0,3.13])
}

export function wrist(assembly){
  const {root,materials:mats,registry:[,,make]}=assembly
  const pitch=assembly.joint(root,[0,0,0],'z','wristPitch',-18*rad,18*rad)
  const yaw=assembly.joint(pitch,[0,0,0],'y','wristYaw',-20*rad,20*rad)
  const outer=make(root,'wrist_fork','WG-O22','俯仰外叉架|Pitch clevis','structure','titanium',[-19,0,0],'nx',5,39,['pitch_front_pin','pitch_back_pin'],'front_frame')
  mesh(outer,sleeve(23,12.3,4,.5,72),mats.alloy)
  const inner=make(yaw,'yaw_fork','WG-I18','偏航内叉架|Yaw clevis','structure','titanium',[19,0,0],'x',5,48,['yaw_top_pin','yaw_lower_pin'],'cross_spider')
  mesh(inner,sleeve(22,11,4,.5,72),mats.alloy)
  const spider=make(pitch,'cross_spider','WG-X14','万向十字轴芯|Universal cross','structure','graphite',[0,0,0],'y',4,44,['pitch_front_pin','pitch_back_pin','yaw_top_pin','yaw_lower_pin'],'wrist_fork','Revolute')
  mesh(spider,rounded(10,10,10,2),mats.graphite)
  const gears=[]
  for(const outerAxis of [true,false])for(const sign of [-1,1]){
    const id=outerAxis?(sign>0?'pitch_front':'pitch_back'):(sign>0?'yaw_top':'yaw_lower')
    const fixed=outerAxis?root:pitch,frame=outerAxis?outer:inner,host=outerAxis?'wrist_fork':'yaw_fork'
    const direction=outerAxis?(sign>0?'z':'nz'):(sign>0?'y':'ny')
    const point=offset=>outerAxis?[0,0,sign*offset]:[0,sign*offset,0]
    const ear=poly([[-17,-10],[-5,-10.7],[3,-10.4],[8,-7.6],[10.5,-3.4],[10.5,3.4],[8,7.6],[3,10.4],[-5,10.7],[-17,10]])
    const bracket=extrude(ear,5,[[0,0,6.85]],.35,14)
    const datum=node(frame,[0,0,-19],outerAxis?axis.x:axis.nx)
    if(outerAxis)mesh(datum,bracket,mats.titanium,[0,0,sign*17.8])
    else mesh(datum,bracket,mats.titanium,[0,sign*17.8,0],[PI/2,0,PI])
    const driven=assembly.joint(fixed,point(10.5),outerAxis?'z':'y',id+'_diff')
    const gear=make(driven,id+'_bevel','WG-B24','磷青铜差动锥齿|Differential bevel gear','gear','bronze',[0,0,0],direction,4,41,[id+'_pin'],'cross_spider','Revolute')
    differential(gear,mats);gears.push({driven,outerAxis,sign})
    assembly.pin(make,fixed,id+'_pin',point(13.3),direction,3.41,17.4,host,[],47)
    assembly.bearing(make,fixed,id+'_bearing',point(17.85),direction,6.45,3.45,5.3,id+'_pin')
    const bush=make(fixed,id+'_bush','WG-S13','轴向止推垫圈|Thrust race','bearing','bronze',point(14.5),direction,3,31,[id+'_pin'],host,'Concentric+Coincident')
    mesh(bush,sleeve(6.4,3.5,1.3),mats.bronze)
  }
  assembly.wrist={pitch,yaw,gears}
  return yaw
}

export function palm(assembly,hand){
  const {materials:mats,registry:[,,,make]}=assembly
  const lockIds=['palm_tx0','palm_tx1','palm_tx2','palm_tx3']
  const web=make(hand,'palm_web','PC-W60','镂空桁架掌框|Truss palm chassis','structure','titanium',[0,-14,0],'y',5,36,['palm_cover','palm_spine'],'yaw_fork')
  const border=poly([[21,-12],[29,-23],[47,-36],[75,-41],[83,-37],[83,37],[75,41],[47,36],[29,23],[21,12]])
  const screws=[[46,-30],[76,-34],[46,30],[76,34]]
  const cutouts=[poly([[32,-18],[47,-25],[61,-5],[38,-5]]),poly([[32,18],[38,5],[61,5],[47,25]]),poly([[52,-28],[76,-31],[67,-7]]),poly([[52,28],[67,7],[76,31]]),poly([[72,-9],[79,-24],[79,24],[72,9]]),rect(23,4,1.4,53,0)]
  mesh(web,extrude(border,6,[...cutouts,...screws.map(point=>[...point,1.32])],.55),mats.titanium)
  const spine=make(hand,'palm_spine','PC-V17','鱼际环带|Thenar bridge','structure','alloy',[0,0,0],'z',5,28,['palm_fascia'],'yaw_fork')
  mesh(spine,extrude(poly([[20,-18],[30,-18],[40,-10],[38,6],[27,15],[20,15]]),32,[rect(8,13,2,30,-2)],.64),mats.titanium)
  mesh(spine,sleeve(21.8,14.7,5,.38),mats.titanium,[22.5,0,0],axis.x)
  const name=make(hand,'palm_fascia','PC-NS5','激光蚀刻铭牌|Laser-etched nameplate','cover','alloy',[48,-7,22],[0,.31,.025],1,28,[],'palm_spine')
  mesh(name,plate(43,10,1.4,2,[[18.6,0,1.03],[-18.6,0,1.03]]),mats.alloy)
  assembly.badge=name
  for(const sign of [-1,1]){
    const wing=make(hand,'palm_side'+sign,'PC-S77','掌侧陶瓷翼板|Side armour rail','cover','ceramic',[60,-20,sign*37.2],[0,-sign*.155,0],1,sign*31,[], 'palm_web')
    mesh(wing,plate(42,7.6,2.5,2,[[-17,0,1.25],[17,0,1.25]],.33),mats.ceramic)
    for(const socket of [-17,17])mesh(wing,cyl(1.07,2.7),mats.steel,[socket,0,0])
    const truss=make(hand,'palm_rib'+sign,'PC-TR8','侧桁承力梁|Side truss beam','structure','titanium',[58,-18.5,sign*32],[0,-sign*.155,0],5,sign*27,['palm_side'+sign],'palm_web')
    mesh(truss,plate(47,11,7,2,[rect(13,5,1.35,-11),rect(16,5,1.35,9)],.45),mats.titanium)
    for(const offset of [10,21]){
      const rod=make(hand,`palm_rod_${sign}_${offset}`,'PC-PR2','内置传感拉杆|Sensor push rod','rod','steel',[58,-19,sign*offset],'x',4,30,[],'palm_web','Prismatic')
      mesh(rod,cyl(1.13,45),mats.steel)
      mesh(rod,sleeve(2.21,1.15,9),mats.bronze,[0,0,4])
    }
  }
  const pcb=make(hand,'palm_board','PC-P14','触觉采集电路板|Tactile sensor PCB','sensor','pcb',[57,-22.2,0],'ny',4,24,['palm_cover'],'palm_web')
  mesh(pcb,plate(36,49,1,3),mats.pcb)
  for(let index=0;index<6;index++){
    mesh(pcb,rounded(5,4,1.9,.18),mats.graphite,[3,index*7-17.5,-1.4])
    mesh(pcb,rounded(16,.31,.14,.04),mats.bronze,[-8,index*7-17.5,-.58])
  }
  const cover=make(hand,'palm_cover','PC-B66','掌背陶瓷护盖|Dorsal shell','cover','ceramic',[0,-24,0],'ny',1,45,lockIds,'palm_web')
  mesh(cover,extrude(poly([[35,-18],[46,-33],[76,-37],[81,-31],[81,31],[76,37],[46,33],[35,18]]),2.5,[...screws.map(point=>[...point,1.17]),rect(22,6,2,59,0)],.36),mats.ceramic)
  screws.forEach(([along,across],index)=>assembly.bolt(make,hand,lockIds[index],[along,-25.3,across],'ny','palm_cover',1.64,12,54,true))
  const cushion=make(hand,'palm_pad','PC-F12','防滑承托胶垫|Palm support','sensor','rubber',[73,-8,0],'y',2,33,[],'palm_web')
  mesh(cushion,plate(17,45,5.8,3,[rect(5,31,2)],.65),mats.rubber)
  const header=make(hand,'palm_header','PC-H84','指根安装横梁|Knuckle header','structure','titanium',[81,-16,0],'x',5,33,[],'palm_web')
  mesh(header,plate(80,17,9,4,[-29,-10,10,29].map(across=>[across,0,4.6]),.43),mats.titanium)
  const lenSlope=Math.hypot(11,9),nx=9/lenSlope,ny=11/lenSlope
  const spinePos=spine.children[0].geometry.attributes.position
  let deckDist=29.35
  for(let i=0;i<spinePos.count;i++){
    const px=spinePos.getX(i),py=spinePos.getY(i),pz=spinePos.getZ(i)
    if(pz>1&&pz<13&&px>27.5&&px<37.5&&py>6.2)deckDist=Math.max(deckDist,px*nx+py*ny)
  }
  const midBase=27*nx+15*ny,shift=deckDist-midBase
  const deckFrame=node(hand,[32.5+nx*shift,10.5+ny*shift,0])
  const basis=new THREE.Matrix4().makeBasis(new THREE.Vector3(-11/lenSlope,9/lenSlope,0),new THREE.Vector3(0,0,1),new THREE.Vector3(nx,ny,0))
  deckFrame.quaternion.setFromRotationMatrix(basis)
  assembly.thenarWheels=[]
  for(const [idx,sign] of [-1,1].entries()){
    const uSlope=idx===0?1.25:-1.25,vAcross=idx===0?1.85:10.45
    const slot=node(deckFrame,[uSlope,vAcross,0])
    mesh(spine,cyl(2.65,.72,32),mats.titanium,[32.5+nx*(shift+.36)-11/lenSlope*uSlope,10.5+ny*(shift+.36)+9/lenSlope*uSlope,vAcross],deckFrame.rotation)
    const bush=make(slot,'thenar_bush'+sign,'PC-TB4','导索止推轴套|Sheave thrust bushing','bearing','bronze',[0,0,1.04],'z',3,22,['thenar_guide'+sign],'palm_spine','Concentric+Coincident')
    mesh(bush,sleeve(2.85,1.35,.68),mats.bronze)
    const wheel=assembly.joint(slot,[0,0,2.72],'z','thenar_wrap'+sign)
    const guide=make(wheel,'thenar_guide'+sign,'PC-T6','鱼际导索轮|Thenar pulley','pulley','teal',[0,0,0],'z',4,26,['thenar_axis'+sign],'palm_spine','Revolute')
    mesh(guide,turned([[1.36,-1.3],[3.48,-1.3],[3.64,-1.08],[3.64,-.5],[2.82,-.23],[2.82,.23],[3.64,.5],[3.64,1.08],[3.48,1.3],[1.36,1.3]]),mats.teal)
    mesh(guide,sleeve(1.86,1.34,2.62),mats.bronze)
    mesh(guide,sleeve(2.35,1.35,.22),mats.steel,[0,0,1.42])
    assembly.pin(make,slot,'thenar_axis'+sign,[0,0,2.46],'z',1.32,5.2,'palm_spine',[],32)
    const rGroove=3.18,ang0=PI/2-.42,ang1=PI/2+.42
    const arcPts=Array.from({length:9},(_,s)=>{
      const a=ang0+(ang1-ang0)*s/8
      return [uSlope+rGroove*Math.cos(a),vAcross+rGroove*Math.sin(a),2.72]
    })
    const dRun=3.85
    const entryPort=[arcPts[0][0]+dRun*Math.sin(ang0),arcPts[0][1]-dRun*Math.cos(ang0)]
    const exitPort=[arcPts[8][0]-dRun*Math.sin(ang1),arcPts[8][1]+dRun*Math.cos(ang1)]
    const leadIn=[arcPts[0][0]+1.65*Math.sin(ang0),arcPts[0][1]-1.65*Math.cos(ang0),2.18]
    const leadOut=[arcPts[8][0]-1.65*Math.sin(ang1),arcPts[8][1]+1.65*Math.cos(ang1),2.18]
    const guideCable=make(deckFrame,'thenar_cable'+sign,'PC-TK4','掌背导引肌腱|Thenar guide tendon','cable','rope',[0,0,0],'z',4,24,[],'thenar_guide'+sign,'PulleyWrap')
    mesh(guideCable,cable([[...entryPort,.35],leadIn,...arcPts,leadOut,[...exitPort,.35]],.36,48),mats.rope)
    for(const [px,py] of [entryPort,exitPort]){
      mesh(guideCable,sleeve(1.18,.44,.86),mats.bronze,[px,py,.43])
      mesh(guideCable,sleeve(1.52,.44,.26),mats.bronze,[px,py,.14])
    }
    assembly.thenarWheels.push(wheel)
  }
}
