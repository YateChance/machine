import * as THREE from 'three'
import {frame,axes,rad,tau} from './rig.js'
import {ring,solid,plate,link,helix,half,pipe,extrude,polygon,regular,rounded} from './geometry.js'

export function boom({rig,part,fastener,sub,bearing,pin,block}) {
  sub('forearm_boom')
  for(const stage of rig.stages) {
    const {id,index,top,bottom,start,end,length,tail,travel,shaft,pivot}=stage
    const prefix=index?'小臂':'大臂', rootId=index?'elbow':'turntable'
    const chain=rig.drives[index?'fore':'J2']=[id+'_screw_pin',id+'_tail_pin',id+'_screw',id+'_nut',id+'_motor',id+'_upper',id+'_lower']
    if(!index) chain.push('j2_pin','lower_pin')
    if(!index) {
      for(const side of [1,-1]) {
        const bridge=part(side===1?'elbow':'elbow_back',end,`肘部侧桥 ${side>0?'A':'B'}|Elbow spider`,'ti','housing',[0,0,side*20],side>0?'z':'-z',4,88,['main_top_pin','main_bottom_pin','fore_root_pin','fore_low_pin'],'main_upper')
        bridge.add(plate(72,82,8,15,.95,[[21,27,10],[-21,27,10],[-21,-27,10],[21,-27,10],[0,0,15]]),[21,0,0])
          .add(ring(15.2,12.8,8.7,.4),[21,0,0],'z','dark')
        for(const row of [-1,1])for(const col of [0,42]) {
          const label=[row,col,side].join('_')
          bearing('el_b_'+label,end,[col,27*row,side*23],side>0?'z':'-z',10,5.5,bridge.meta.instanceId)
        }
      }
      for(const row of [-1,1])for(const col of [0,42]) {
        const tag=col?(row===1?'fore_root_pin':'fore_low_pin'):(row===1?'main_top_pin':'main_bottom_pin')
        pin(tag,end,[col,27*row,0],56,5.45,'elbow')
        chain.push(tag)
      }
    } else {
      for(const side of [-1,1]) {
        part('crosshead_'+side,end,'腕轴承桥|Wrist terminal clevis','ti','housing',[-7,0,side*20],side>0?'z':'-z',4,64,['wrist_shaft1','wrist_shaft-1'],'fore_upper')
          .add(link(54,12,7,7),[7,-27,0],[0,0,half]).add(plate(26,41,7,7),[-8,0,0])
      }
      for(const row of [-1,1]) {
        pin('wrist_shaft'+row,end,[0,27*row,0],53,6.9,'crosshead_1')
        chain.push('wrist_shaft'+row)
      }
    }
    for(const [key,parent] of [['upper',top],['lower',bottom]]) {
      const tag=id+'_'+key,outer=key==='upper'?11.9:10.6
      const tube=part(tag,parent,prefix+(key==='upper'?'主碳纤维管':'平行拉杆')+'|Twill tube '+key,'carbon','link',[length/2,0,0],key==='upper'?'y':'-y',4,50,[tag+'_left',tag+'_right'],rootId)
      tube.add(ring(outer,outer-2.4,length-45,.55,56),undefined,'x')
      for(const side of [-1,1]) {
        const toward=side<0?1:-1, tagEnd=tag+(side<0?'_left':'_right')
        const bore=index===0&&side<0?8:index===1&&side>0?7:5.5
        const fork=part(tagEnd,parent,'钛合金抱箍叉头|Titanium fork terminal','ti','mount',[side<0?0:length,0,0],side<0?'-x':'x',4,43,[],tag)
        fork.add(ring(outer+1.8,outer+.05,14,.65),[toward*27,0,0],'x')
          .add(ring(outer+1.95,outer+1,1.4,.18),[toward*31.5,0,0],'x','steel')
          .add(ring(outer+1.6,outer-.7,2,.26),[toward*33,0,0],'x','dark')
        for(const cheek of [-1,1]) {
          fork.add(plate(34,outer*2+1,6,10,.72,[[-5*toward,0,bore]]),[5*toward,0,10*cheek])
          fork.add(ring(bore+2,bore,6.4,.35),[0,0,10*cheek],'z','brass')
        }
        const clamp=fastener(tagEnd+'_cap',parent,[toward*25,0,outer+1.6],'z',3,tagEnd)
        block(tagEnd,clamp)
      }
    }
    const rodLength=index?153:180
    const rod=part(id+'_screw',shaft,prefix+'滚珠丝杠|Ball lead screw','steel','screw',[rodLength/2+17,0,0],'x',5,94,[id+'_nut'],id+'_motor')
    rod.add(solid(4.3,rodLength),undefined,'x','dark').add(helix(4.22,1.14,rodLength,5),undefined,'x')
      .add(helix(4.48,.7,rodLength-2,5),[1.76,0,0],'x','ti')
    part(id+'_motor',tail,prefix+'丝杠电机|Trunnion drive motor','steel','motor',[13,0,0],'-x',5,55,[id+'_tail_pin'],rootId)
      .add(ring(9,5.5,25,1),[9,0,0],'x').add(ring(9.5,6,6),[20,0,0],'x','dark')
      .add(ring(8,4,12),[-13,0,0])
    part(id+'_bracket',start,'丝杠耳轴座|Clevis pedestal','ti','mount',[0,-13,13],'z',4,63,[id+'_tail_pin'],rootId)
      .add(plate(16,27,11,5,.5,[[0,5,4.1]]),[0,-5,0])
    pin(id+'_tail_pin',start,[0,-13,22],26,4,id+'_bracket')
    part(id+'_nut',travel,prefix+'法兰滚珠螺母|Flanged ball nut','brass','slider',undefined,'x',5,67,[id+'_screw_pin'],id+'_screw')
      .add(ring(10.1,5.55,22,.8),undefined,'x').add(ring(14,5.5,4.5,.5),[4,0,0],'x')
      .add(ring(10.3,5.6,2,.36),[-9,0,0],'x','steel').add(ring(8.5,5.4,2,.23),[11,0,0],'x','dark')
    for(let step=0;step<6;step++) {
      const angle=tau*step/6
      fastener(id+'_nut_'+step,travel,[6.2,11.5*Math.cos(angle),11.5*Math.sin(angle)],'x',1.65,id+'_nut')
    }
    part(id+'_rocker',top,'螺母驱动拐臂|Nut drive rocker','ti','mount',[length*.73,0,0],'z',4,67,[id+'_screw_pin'],id+'_upper')
      .add(ring(14.1,12,11,.5),undefined,'x').add(link(23,8,7,3.65),[0,0,10],[0,0,-half])
    pin(id+'_screw_pin',pivot,[0,0,-9],15,3.6,id+'_rocker')
    for(const [step,fraction] of [.28,.72].entries()) {
      const band=part(id+'_clamp'+step,top,'线束抱箍|Cable saddle','dark','mount',[length*fraction,0,0],'y',2,55,[],id+'_upper')
      band.add(ring(13.35,12.1,7),undefined,'x').add(ring(6.4,4.8,8),[0,18,0],'x').add(plate(6,7,11),[0,13,0])
    }
    part(id+'_braid',top,'编织护套|Braided wire loom','rubber','cable',[length/2,18,0],'y',2,48,[id+'_clamp0',id+'_clamp1'],id+'_upper')
      .add(solid(4.7,length*.6,.43),undefined,'x').add(helix(4.58,.42,length*.6,2.05),undefined,'x','black')
  }
  const [first,last]=rig.stages
  const flex=[]
  function jumper(name,base,from,to,middle) {
    const hose=part(name,base,'柔性过肘护套|Flexible jumper','rubber','cable',undefined,'y',2,50,[],'main_braid')
    const points=()=>{
      const local=([parent,position])=>new THREE.Vector3(...position).applyMatrix4(parent.matrixWorld).applyMatrix4(base.matrixWorld.clone().invert())
      return [local(from[0]),local(from[1]),...middle.map(point=>new THREE.Vector3(...point)),local(to[0]),local(to[1])]
    }
    const path=new THREE.CatmullRomCurve3(points())
    const tube=new THREE.TubeGeometry(path,42,4.67,12,false)
    const geometry=tube.toNonIndexed()
    geometry.computeBoundingBox()
    const tex=geometry.attributes.uv
    for(let index=0;index<tex.count;index++) tex.setXY(index,tex.getX(index)*path.getLength(),tex.getY(index)*29.3)
    hose.add(geometry)
    flex.push(()=>{
      path.points=points()
      path.updateArcLengths()
      const live=new THREE.TubeGeometry(path,42,4.67,12,false).toNonIndexed()
      for(const key of ['position','normal']) {
        geometry.attributes[key].array.set(live.attributes[key].array)
        geometry.attributes[key].needsUpdate=true
      }
      geometry.computeBoundingSphere()
    })
  }
  const inlet=stage=>[[stage.top,[stage.length*.2-10,18,0]],[stage.top,[stage.length*.2+1,18,0]]]
  const outlet=stage=>[[stage.top,[stage.length*.8-1,18,0]],[stage.top,[stage.length*.8+10,18,0]]]
  jumper('elbow_cable',first.end,outlet(first),inlet(last),[[0,52,0],[19,56,0],[41,52,0]])
  jumper('base_cable',first.start,[[first.start,[-38,-60,0]],[first.start,[-42,-43,0]]],inlet(first),[[-40,4,0],[-25,32,0]])
  jumper('wrist_cable',last.end,outlet(last),[[last.end,[-4,36,0]],[last.end,[-6,27,0]]],[[0,62,0]])
  rig.flex=()=>flex.forEach(refresh=>refresh())
}
