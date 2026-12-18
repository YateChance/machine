import {tau,rad,frame} from './rig.js'
import {ring,solid,plate,link,half,extrude,regular,facets,lathe,helix,involute} from './geometry.js'

function bevelTeeth(teeth) {
  const coords=[]
  for(let step=0;step<teeth;step++) {
    const points=[]
    for(const distance of [7.4,17.3]) {
      for(const [factor,height] of [[-.35,-.095],[-.16,.075],[.16,.075],[.35,-.095]]) {
        const angle=(step+factor)*tau/teeth,radius=distance*(1+height)
        points.push([Math.cos(angle)*radius,Math.sin(angle)*radius,distance*(1-height)])
      }
    }
    const side=(first,second,third,fourth)=>coords.push(...points[first],...points[second],...points[third],...points[first],...points[third],...points[fourth])
    side(0,1,5,4);side(1,2,6,5);side(2,3,7,6);side(3,0,4,7);side(0,3,2,1);side(4,5,6,7)
  }
  return facets(coords)
}

export function wrist({rig,sub,part,pin,fastener,bearing,clip,block}) {
  sub('bevel_wrist')
  const {wrist,pitch,gears,roll}=rig
  part('wrist_hub',pitch,'腕俯仰法兰|Wrist pitch hub','ti','housing',[0,0,0],'-x',5,41,['pitch_pin','housing'],'crosshead_1')
    .add(ring(34,17,14,1.5),[1,0,0],'x').add(ring(30,16,2),[9,0,0],'x','dark')
  pin('pitch_pin',wrist,[0,0,0],76,6.9,'crosshead_1')
  rig.drives.J3=['pitch_pin','wrist_hub','housing']
  const housing=part('housing',pitch,'钴蓝差动齿轮箱|Anodized differential case','blue','housing',[0,0,0],'-x',5,23,['bevel_0','bevel_1','bevel_2','bevel_3','roll_flange'],'wrist_hub')
  housing.add(ring(30,14,19,.52),[18,0,0],'x')
  for(let index=0;index<5;index++) {
    const fin=part('fin_'+index,pitch,'散热鳍片|Cooling fin','blue','cover',[10.2+index*3.95,0,0],'-x',2,16+(5-index)*6,[],'housing')
    fin.add(ring(35.2-index*.27,30.1,2.35,.48),undefined,'x')
    block('housing','fin_'+index)
  }
  for(const side of [-1,1]) {
    const axis=side>0?'y':'-y',key='ear_'+side
    part(key,pitch,'差动桥轴承耳座|Bevel carrier lug','blue','housing',[45,side*25.5,0],axis,4,80,['diff_bearing'+side],'housing')
      .add(plate(44,32,8,11,.8,[[3,0,10]]),[-3,0,0],'y')
    bearing('diff_bearing'+side,pitch,[45,side*28,0],axis,10,4.9,key)
    clip('diff_clip'+side,pitch,[45,side*31.1,0],axis,7.3,'diff_bearing'+side)
    block('diff_bearing'+side,'diff_clip'+side)
    block('housing',key)
  }
  const tooth=bevelTeeth(16)
  for(const [index,node] of gears.entries()) {
    const axis=['-x','x','y','-y'][index],side=index===0||index===3?-1:1
    const body=part('bevel_'+index,node,'Z16 精密伞齿轮|Miter gear Z16','steel','gear',undefined,axis,3,32+index*7,[], 'housing')
    const turn=index<2?[0,side*half,0]:[-side*half,0,tau/32]
    body.add(tooth,undefined,turn)
      .add(lathe([[7.3,4.7],[7.3,6.2],[18.7,15.8],[19.5,15.4],[19.5,4.7],[7.3,4.7]]),undefined,turn,'dark')
      .add(solid(4.63,30,.32),index<2?[side*15,0,0]:[0,side*15,0],index<2?'x':'y')
  }
  part('roll_flange',roll,'连续回转法兰|Roll output flange','blue','shaft',[69,0,0],'x',4,78,['palm'],'bevel_1')
    .add(ring(30,14,7.2,.7),undefined,'x').add(ring(24,12,3,.5),[4,0,0],'x','steel')
  const palm=part('palm',roll,'八角镂空掌盘|Octagonal tool plate','ti','mount',[76,0,0],'x',5,92,[],'roll_flange')
  const bores=[[0,0,14]]
  for(let index=0;index<8;index++) {
    const angle=tau*index/8
    bores.push([Math.cos(angle)*21,Math.sin(angle)*21,4.4])
    const bolt=fastener('flange_'+index,roll,[65.5,26*Math.cos(angle),26*Math.sin(angle)],'-x',3.4,'roll_flange')
    block('roll_flange',bolt)
  }
  palm.add(extrude(regular(34,8,Math.PI/8),6,bores,.62,10),undefined,'x')
  rig.drives.J4=['bevel_0','bevel_1','bevel_2','bevel_3','roll_flange','palm']
  rig.drives.splay=['sector_2','sector_3']
}

export function hand({rig,part,sub,clip,pin,bearing,fastener,block}) {
  for(const digit of rig.digits) {
    const {id,index,upper,spread,saddle,crank,carrier,guide,motor,length,offset,origin,radius}=digit
    sub(id)
    const label=upper?'上指':'对置指',width=upper?6:7.25
    const drive=rig.drives[id]=[id+'_crank',id+'_guide',id+'_jaw',id+'_motor',id+'_pad',id+'_base']
    const mount=part(id+'_base',saddle,label+'分度座|Finger indexing saddle','ti','mount',undefined,'y',5,69,[id+'_pin0',id+'_pin1'],'palm')
    mount.add(link(Math.hypot(offset,5),7,8,2.55),[0,0,0],[0,0,-Math.atan2(5,offset)])
      .add(plate(12,27,13,2.2,.43),[76-origin,37-radius,0])
    if(!upper) {
      const sector=part('sector_'+index,spread,'对置同步分度轮|Splay synchronizer','brass','gear',[82,0,0],'x',3,66,[id+'_base'],'palm')
      const phase=(index===2?264.5:275.5+180/22)*rad
      sector.add(involute(22,.95,4,3.6),undefined,[0,half,phase])
      part('splay_pin_'+index,digit.mount,'分度轮轴|Indexing spindle','steel','shaft',[80,digit.hub,0],'x',3,44,['sector_'+index],'palm')
        .add(solid(3.48,12),undefined,'x').add(solid(4.35,1.7),[5.6,0,0],'x')
      mount.add(plate(4,22,7,1.3),[82-origin,24-radius,0])
    }
    const actuator=part(id+'_motor',motor,'微型行星减速器|Finger actuator','dark','motor',[0,0,-10],'-z',5,55,[id+'_pin0'],id+'_base')
    actuator.add(ring(8.8,2.6,6,.6)).add(ring(8,3.8,1,.34),[0,0,-3.5],'z','steel')
    const main=part(id+'_crank',crank,label+'钛合金主曲柄|Forked primary crank','ti','link',undefined,'z',4,44,[id+'_pin0',id+'_pin2'],id+'_base')
    const cheeks=link(length,width,3.3,3.45,upper?4.6:5.4)
    for(const face of [-1,1])main.add(cheeks,[0,0,face*6.2])
    main.add(plate(25,7,9,1.5,.5),[length*.44,0,0])
    const blue=part(id+'_guide',guide,'钴蓝平行导向连杆|Anodized guide rod','blue','link',undefined,'-z',4,46,[id+'_pin1',id+'_pin3'],id+'_base')
    blue.add(link(length,5.2,6.3,2.55,3.6))
    const jaw=part(id+'_jaw',carrier,label+'远节夹爪架|Distal jaw carrier','ti','link',undefined,'x',4,51,[id+'_pad',id+'_pin2',id+'_pin3'],id+'_crank')
    jaw.add(link(Math.hypot(offset,5),6,7.2,2.6),undefined,[0,0,-Math.atan2(5,offset)])
    for(const face of [-1,1])jaw.add(link(22,5.8,3.3,3.45),[offset,-5,face*6.2],[0,0,.035])
    jaw.add(plate(25,7.4,10,2.4,.44),[31,-3,0])
    pin(id+'_tip_pin',carrier,[offset+22*Math.cos(.035),-5+22*Math.sin(.035),0],18.6,3.1,id+'_jaw')
    block(id+'_jaw',id+'_tip_pin')
    part(id+'_sensor',carrier,'镀金薄膜传感片|Gold film force sensor','gold','sensor',[31,-6.95,0],'-y',2,39,[id+'_pad'],id+'_jaw')
      .add(plate(20,12,.4,1.4,.09),undefined,'y')
    const pad=part(id+'_pad',carrier,'氟橡胶夹爪垫|V-grooved Viton pad','rubber','sensor',[31,-8.53,0],'-y',2,60,[],id+'_sensor')
    pad.add(plate(21,13,2.87,2,.56),undefined,'y')
    for(let step=-3;step<=3;step++)for(const face of [-1,1])pad.add(plate(.58,5.6,.37,.18,.09),[step*2.45,-1.39,face*2.5],[-half,face*.29,0])
    for(const [number,[parent,point]] of [[saddle,[0,0,0]],[saddle,[offset,-5,0]],[carrier,[0,0,0]],[carrier,[offset,-5,0]]].entries()) {
      const pinId=id+'_pin'+number
      pin(pinId,parent,point,number===0?26:20,2.38,id+'_base')
      drive.push(pinId)
      const [across,up]=point
      for(const face of [-1,1]) {
        bearing(pinId+'_'+face,parent,[across,up,face*7.58],face===1?'z':'-z',3.47,2.4,pinId)
        part(pinId+'_bushing'+face,parent,'偏心黄铜衬套|Eccentric bushing','brass','bearing',[across,up,face*8.52],face>0?'z':'-z',3,37,[pinId],pinId)
          .add(ring(4.22,2.53,.78,.18))
      }
      part(pinId+'_spring',parent,'扭转复位簧|Torsion spring','steel','spring',[across,up,-4.04],'-z',4,29,[pinId],pinId)
        .add(helix(3.17,.18,1.21,.44))
    }
    block('palm',id+'_base')
  }
}
