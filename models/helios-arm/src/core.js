import {frame,tau,rad} from './rig.js'
import {half,ring,solid,lathe,helix,knurl,plate,extrude,regular} from './geometry.js'

export function core({rig,sub,part,block,fastener,bearing}) {
  sub('gyro_core')
  const {stator,tilt,lock,outer,inner,rotor}=rig
  const shell=part('stator',stator,'卡口定子外筒|Bayonet stator','dark','housing',[-36,0,0],'-x',5,78,['end_stop','cartridge'],'v_jawR')
  shell.add(ring(36,31.65,24,.5),[3,0,0],'x')
    .add(ring(36.2,32,2,.32),[-7,0,0],'x','steel').add(ring(36.3,34,2.4),[8,0,0],'x','steel')
    .add(ring(36.4,33,1.3),[13,0,0],'x','ti')
  part('end_stop',stator,'定子止口法兰|Register flange','steel','mount',[-47,0,0],'-x',2,55,[],'stator')
    .add(ring(36.1,25,4),undefined,'x').add(ring(28,23,3),[-2,0,0],'x','dark')
  const lockRing=part('bayonet_ring',lock,'菱形滚花卡口环|Diamond-knurled bayonet ring','brass','gear',undefined,'x',2,146,['reticle','lug_0','lug_1','lug_2'],'cartridge')
  lockRing.add(ring(43.32,37,22,.74,128),undefined,'x').add(knurl(43.26,19.5,128,9),undefined,'x')
    .add(ring(43.4,36.6,2.2,.44),[10.65,0,0],'x').add(ring(43.4,36.6,2.2,.44),[-10.65,0,0],'x')
    .add(ring(41.2,37.2,11),[-16.5,0,0],'x','dark')
  for(let index=0;index<3;index++) {
    const angle=index*tau/3, socket=frame(lock,[0,0,0],[angle,0,0])
    for(const [start,sweep,center,width] of [[64,52,-18.5,5.2],[0,56,-12.8,5.9],[64,56,-12.8,5.9]]) {
      const arc=frame(stator,[0,0,0],[(angle+Math.PI+start*rad),0,0])
      const land=part('land'+index+'_'+start+'_'+width,arc,'L 型卡口导轨|Bayonet J-slot land','steel','mount',[center,0,0],'x',4,52,[],'stator')
      land.add(ring(36,32,width,.24,26,sweep*rad),undefined,[0,half,0])
    }
    part('lug_'+index,socket,'径向锁销|Bayonet lug pin','steel','pin',[-18,36,0],'y',3,43,[],'bayonet_ring').add(solid(1.6,8.9),undefined,'y')
    part('spring_'+index,frame(stator,[0,0,0],[angle,0,0]),'预紧螺旋弹簧|Preload coil','steel','spring',[-25.5,39,0],'-x',4,63,['lug_'+index],'stator')
      .add(helix(2.1,.4,6,1.12),undefined,'x')
  }
  part('cartridge',tilt,'钛合金陀螺芯盒|Gyro cartridge','ti','housing',[-20,0,0],'x',5,55,['bayonet_ring','gimbal_outer','sapphire'],'stator')
    .add(ring(31,27,38,.52),[-3,0,0],'x').add(ring(36.8,30,12),[22,0,0],'x')
    .add(ring(30,25,3),[-20,0,0],'x','dark')
  part('contact',tilt,'镀金触点环|Slip contact ring','gold','sensor',[-41,0,0],'-x',3,66,[],'cartridge').add(ring(31.2,26,2,.28),undefined,'x')
  part('o_ring',tilt,'氟橡胶密封圈|FKM seal','rubber','retainer',[-35,0,0],'-x',3,55,[],'cartridge').add(ring(31.44,29,2,.47),undefined,'x')
  const reticle=part('reticle',lock,'光学刻度压圈|Graduated bezel','steel','cover',[12.5,0,0],'x',1,195,['lens_bolt0','lens_bolt1','lens_bolt2','lens_bolt3'],'bayonet_ring')
  reticle.add(ring(37.5,32,3.2,.46,128),undefined,'x').add(ring(32.45,31.8,1.68,.21,96),[.7,0,0],'x','dark')
  for(let mark=0;mark<60;mark++) {
    const angle=tau*mark/60
    reticle.add(plate(.26,mark%5===0?3:1.3,.15,.04,.02),[1.61,34.9*Math.cos(angle),34.9*Math.sin(angle)],[angle,half,0],mark%5===0?'brass':'dark')
  }
  for(let index=0;index<4;index++) {
    const angle=(index+.5)*tau/4
    fastener('lens_bolt'+index,lock,[14.1,35*Math.cos(angle),35*Math.sin(angle)],'x',1.9,'reticle')
  }
  const lensProfile=Array.from({length:30},(_,index)=>{const radius=index*32/29;return [4.1-.0038*radius**2,radius]})
  const back=lensProfile.map(([height,radius])=>[height-1.8,radius])
  part('sapphire',tilt,'蓝宝石凸透镜|Sapphire meniscus','glass','optic',[13,0,0],'x',2,168,['reticle'],'cartridge')
    .add(lathe([...back,...lensProfile.reverse()],96),undefined,'x')
  part('gimbal_outer',outer,'香槟铜外常平架|Outer gimbal','brass','rotor',undefined,'x',4,114,['gimbal_inner','gimbal_pin_y'],'cartridge')
    .add(ring(26.7,23,6,.59,96),undefined,'x').add(ring(26.8,26,1,.16),[2.4,0,0],'x','steel')
  part('gimbal_inner',inner,'不锈钢内环|Inner gimbal','steel','rotor',undefined,'x',4,96,['rotor','gimbal_pin_z'],'gimbal_outer')
    .add(ring(21,17.8,6,.54),undefined,'x')
  for(const [axis,group,distance] of [['y',tilt,27],['z',outer,22]]) {
    const pins=part('gimbal_pin_'+axis,group,'常平架支轴|Gimbal trunnions','steel','pin',undefined,axis,3,68,[],'cartridge')
    for(const sign of [-1,1])pins.add(solid(1.62,7),axis==='y'?[0,sign*distance,0]:[0,0,sign*distance],axis)
  }
  const rotorPart=part('rotor',rotor,'动平衡黄铜飞轮|Balanced flywheel','brass','rotor',undefined,'x',4,76,['spindle'],'gimbal_inner')
  rotorPart.add(ring(16.6,11,7,.62),undefined,'x').add(ring(13.6,6.7,3,.24),undefined,'x','dark')
  for(let index=0;index<6;index++) {
    const angle=index*tau/6
    rotorPart.add(solid(1.08,.52,.12),[3.44,14.3*Math.cos(angle),14.3*Math.sin(angle)],'x','dark')
  }
  part('spindle',rotor,'转子中心主轴|Optical spindle','steel','shaft',undefined,'x',3,86,['axial_f','axial_b'],'rotor').add(ring(6.8,3.2,16),undefined,'x')
  for(const sign of [1,-1])bearing(sign===1?'axial_f':'axial_b',inner,[sign*5,0,0],sign===1?'x':'-x',9,6.9,'spindle')
  part('optic',rotor,'光学物镜|Optical objective','optic','optic',[8,0,0],'x',2,125,[],'spindle')
    .add(lathe([[-1,0],[-1,6],[.5,6.6],[2,5],[2.8,3],[3.1,0]]),undefined,'x')
}
