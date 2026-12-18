import * as THREE from 'three'
import {frame} from './assembly.js'
import {corners,wheelSpec} from './wheels.js'
import {rad,pi,tau,vec,rod,pipe,ring,pin,plate,slab,ball,fastener,forward,up} from './geometry.js'

export function circles(first,radius,second,reach,branch=1){
  const horiz=second[0]-first[0],vert=second[1]-first[1],distance=Math.hypot(horiz,vert)
  if(distance<=Math.abs(radius-reach)||distance>=radius+reach)throw Error('Linkage outside travel')
  const adjacent=(radius**2-reach**2+distance**2)/(2*distance),opposite=branch*Math.sqrt(Math.max(0,radius**2-adjacent**2))
  return [first[0]+(adjacent*horiz-opposite*vert)/distance,first[1]+(adjacent*vert+opposite*horiz)/distance]
}
export function ackermann(angle,side){
  if(Math.abs(angle)<1e-10)return 0
  return Math.sign(angle)*Math.atan(2700/(2700/Math.tan(Math.abs(angle))-side*Math.sign(angle)*830))
}
const axisY=vec(up)
function bridge(part,start,stop){
  const delta=stop.clone().sub(start)
  part.node.position.copy(start).lerp(stop,.5);part.node.scale.y=delta.length()
  part.node.quaternion.setFromUnitVectors(axisY,delta.normalize())
}
function corner(model,key){
  const {side,front,station,radius,track}=wheelSpec(key),sub=front?'front_suspension':'rear_suspension'
  const make=model.factory(sub,3),anchor=frame(model.datums[sub],key+' cross plane',[0,0,station])
  const suspensionPart=(id,names,finish,geometry,position,travel,options={})=>make(`${key}-${id}`,names,finish,geometry,position,travel,{parent:anchor,...options})
  const span=front?676:655,bottom=radius-127,top=radius+106
  const baseLower=[side*293,bottom+19,0],baseUpper=[side*359,top+8,0]
  const lowerVec=[side*(span-293),-19,0],upperVec=[side*(span-359),-8,0]
  const lowerLen=vec(lowerVec).length(),upperLen=vec(upperVec).length()
  function wishbone(high){
    const base=high?baseUpper:baseLower,tip=high?upperVec:lowerVec,reach=high?113:169,id=high?'upper':'lower'
    const pivot=model.pivot(anchor,key+'-'+id+'-hinge',base,forward,[-.29,.29])
    const arm=suspensionPart(id,high?'上叉臂|Upper wishbone':'下叉臂|Lower wishbone','silver',null,[0,0,0],[side*438,high?370:-335,0],{parent:pivot,mate:'Revolute',blockedBy:[key+'-upright'],local:[side*143,high?176:-148,0]})
    for(const sign of [-1,1]){
      const end=[0,0,sign*reach]
      arm.add(rod(end,tip,17,16,11));arm.add(ring(25,11,48),'dark',end)
      const bushing=suspensionPart(id+'-bush-'+sign,'摆臂衬套|Wishbone bushing','gold',ring(12,7,53),end,[0,0,sign*356],{parent:pivot,local:[0,0,sign*99],category:'bearing',blockedBy:[key+'-'+id]})
      bushing.add(pin(6.7,63),'steel')
    }
    arm.add(ball(23),'steel',tip);arm.add(rod([tip[0]*.45,tip[1]*.45,-reach*.53],[tip[0]*.45,tip[1]*.45,reach*.53],9),'silver')
    return {pivot,tip,arm}
  }
  const lower=wishbone(false),upper=wishbone(true)
  const uprightAxis=model.pivot(anchor,key+'-camber',[side*span,bottom,0],forward,[-.13,.13])
  const upright=suspensionPart('upright','锻铝轮端立柱|Upright','silver',plate([[-30,0],[-49,95],[-40,172],[-19,233],[19,233],[42,167],[46,78],[26,0]],47,5,'x',[[0,126,29],[0,41,12],[0,200,12]]),[0,0,0],[side*692,45,0],{parent:uprightAxis,local:[side*289,0,0],blockedBy:[key+'-knuckle']})
  upright.add(ring(53,32,61,'x'),'steel',[0,127,0])
  const knucklePivot=model.pivot(uprightAxis,key+'-kingpin',[0,127,0],up,[-.51,.51])
  const knuckle=suspensionPart('knuckle',front?'转向节主销|Steering knuckle':'后轮轴承座|Rear hub carrier','dark',ring(72,37,71,'x'),[side*48,0,0],[side*821,0,0],{parent:knucklePivot,local:[side*401,0,0],mate:front?'Revolute':'Fastened',category:'bearing'})
  knuckle.add(pin(14,209,'y'),'bright',[-side*48,-9,0])
  const rockerBase=[side*370,front?525:497,0],rockerTip=[side*73,15,0],mountTip=[-side*12,65,0]
  const rocker=model.pivot(anchor,key+'-rocker',rockerBase,forward,[-.85,.85])
  const offsets=[[-19,-13],[67,-6],[92,11],[85,31],[2,77],[-24,74],[-33,57]]
  const lever=suspensionPart('rocker','推杆摇臂|Bellcrank','gold',plate(offsets.map(([across,height])=>[side*across,height]),23,3,'z',[[0,0,12],rockerTip.slice(0,2),mountTip.slice(0,2)]),[0,0,0],[side*261,590,0],{parent:rocker,local:[side*98,262,0],mate:'Revolute',blockedBy:[key+'-pushrod']})
  lever.add(ring(13,8,33),'steel');lever.add(fastener(10),'bright',[0,0,18])
  const push=suspensionPart('pushrod','悬架推杆|Suspension pushrod','bright',pin(10.5,1,'y'),[0,0,0],[side*308,144,355],{category:'link',mate:'FourBarPin',local:[side*117,71,144]})
  const rodEnd=suspensionPart('rod-end','推杆球头|Pushrod spherical end','steel',ring(18,8,24),[0,0,0],[side*280,148,409],{category:'bearing',local:[side*118,73,196]})
  const pushLength=Math.hypot(span-370-Math.abs(rockerTip[0]),rockerBase[1]+rockerTip[1]-bottom)
  const eye=vec([side*80,rockerBase[1]+56,0])
  const springPath=Array.from({length:181},(_,step)=>[36*Math.cos(step*tau/18),step*1.21-108.9,36*Math.sin(step*tau/18)])
  const spring=suspensionPart('spring','绞牙螺旋弹簧|Coil spring','gold',pipe(springPath,5.5,184,9),[0,0,0],[side*186,816,0],{local:[side*130,418,0]})
  const body=suspensionPart('shock','单筒减振器|Damper body','dark',pin(25,137,'y'),[0,0,0],[side*186,690,0],{local:[side*93,325,0],blockedBy:[key+'-spring']})
  body.add(pin(40,11,'y'),'silver',[0,-58,0]);body.add(ring(34,21,12,'y'),'gold',[0,-40,0])
  const shaft=suspensionPart('damper-shaft','阻尼活塞杆|Damper piston rod','bright',pin(11,165,'y'),[0,0,0],[side*386,695,0],{local:[side*213,325,0],mate:'Prismatic',category:'shaft'})
  shaft.add(pin(40,12,'y'),'silver',[0,65,0]);shaft.add(ball(19),'steel',[0,83,0])
  const wheel=model.wheels[key]
  const result={key,side,anchor,lower,upper,upright,knuckle,rocker,lever,push,spring,body,shaft,rodEnd,pushLength,upperLen,lowerLen,eye,rockerTip,mountTip,baseUpper,baseLower,span,bottom,top,uprightAxis,knucklePivot}
  result.update=(jump,steering)=>{
    if(!model.chain([key+'-lower',key+'-upper',key+'-upright']))return
    const vertical=bottom+jump-baseLower[1],outside=293+Math.sqrt(lowerLen**2-vertical**2)
    const toe=[outside,bottom+jump],crown=circles([359,baseUpper[1]],upperLen,toe,top-bottom)
    lower.pivot.turn(side*(Math.atan2(vertical,outside-293)-Math.atan2(-19,span-293)))
    upper.pivot.turn(side*(Math.atan2(crown[1]-baseUpper[1],crown[0]-359)-Math.atan2(-8,span-359)))
    uprightAxis.position.set(side*outside,toe[1],0)
    const camber=-side*Math.atan2(crown[0]-outside,crown[1]-toe[1]);uprightAxis.turn(camber)
    wheel.hub.position.set(side*(track+outside-span),radius+jump,station);wheel.hub.rotation.z=camber
    if(!front||model.chain(['rack',key+'-tie',key+'-knuckle'])){
      const lock=front?ackermann(steering,side):0;wheel.steer.turn(lock);knucklePivot.turn(lock)
    }
    if(!model.chain([key+'-pushrod',key+'-rocker']))return
    const joint=circles([370,rockerBase[1]],Math.hypot(...rockerTip),toe,pushLength)
    rocker.turn(side*(Math.atan2(joint[1]-rockerBase[1],joint[0]-370)-Math.atan2(rockerTip[1],Math.abs(rockerTip[0]))))
    const start=vec([side*outside,toe[1],0]),end=vec([side*joint[0],joint[1],0]);bridge(push,start,end);rodEnd.node.position.copy(end)
    const damperEnd=vec(mountTip).applyQuaternion(rocker.quaternion).add(vec(rockerBase)),dir=damperEnd.clone().sub(eye),length=dir.length()
    dir.normalize();const orient=new THREE.Quaternion().setFromUnitVectors(axisY,dir)
    spring.node.position.copy(eye).lerp(damperEnd,.5);spring.node.quaternion.copy(orient);spring.node.scale.y=(length-42)/217.8
    body.node.position.copy(eye).addScaledVector(dir,78);body.node.quaternion.copy(orient)
    shaft.node.position.copy(damperEnd).addScaledVector(dir,-83);shaft.node.quaternion.copy(orient)
    result.damperEnd=damperEnd;result.damperLength=length
  }
  return result
}

export function buildSuspension(model){
  const suspension=Object.fromEntries(corners.map(key=>[key,corner(model,key)]));model.suspension=suspension
  const front=model.factory('front_suspension',3),rear=model.factory('rear_suspension',3)
  const halfRack=328.38,rackHeight=341.46,rackStation=1210.54,armOffset=70.25,reach=158.15
  const rack=front('rack','转向齿条|Steering rack','bright',pin(16,2*(halfRack-17),'x'),[0,rackHeight,rackStation],[0,0,-632],{mate:'Prismatic',category:'shaft',local:[0,0,-289]})
  const housing=front('rack-case','转向机壳体|Steering rack housing','dark',ring(31,18,436,'x'),[0,rackHeight,rackStation],[0,0,-485],{local:[0,0,-189],blockedBy:['rack']})
  for(const side of [-1,1])housing.add(ring(42,28,32,'x'),'silver',[side*191,0,0])
  const bar=rear('anti-roll','后防倾杆|Anti-roll bar','dark',pipe([[-562,290,-1300],[-540,290,-1144],[-405,290,-1113],[0,290,-1113],[405,290,-1113],[540,290,-1144],[562,290,-1300]],14,66),[0,0,0],[0,0,443],{local:[0,0,217]})
  for(const key of corners){
    const unit=suspension[key],{side,knucklePivot}=unit
    if(key[0]==='R'){
      unit.link=rear(key+'-drop','防倾杆吊耳|Drop link','bright',pin(9,1,'y'),[0,0,0],[side*369,-228,157],{mate:'FourBarPin',category:'link',local:[side*132,-167,0]})
      unit.link.add(ball(15,.11,15),'dark',[0,.5,0]);unit.link.add(ball(15,.11,15),'steel',[0,-.5,0])
      bar.info.blockedBy.push(unit.link.id);continue
    }
    const armTip=[-side*armOffset,-15,-reach]
    const arm=front(key+'-steer-arm','转向节臂|Steering arm','silver',rod([side*30,0,0],armTip,23,16,14),[0,0,0],[side*584,0,-314],{parent:knucklePivot,local:[side*254,0,-155]})
    arm.add(ball(19),'gold',armTip)
    unit.tie=front(key+'-tie','转向拉杆|Steering tie rod','steel',pin(10,1,'y'),[0,0,0],[side*322,0,-584],{mate:'FourBarPin',category:'link',local:[side*139,0,-232]})
    unit.tieLength=Math.hypot(unit.span-armOffset-halfRack,331-rackHeight,1350-reach-rackStation)
    unit.tie.add(ball(14,14/unit.tieLength,14),'steel',[0,.5,0]);unit.armTip=armTip
    unit.socket=front(key+'-rack-ball','齿条球头及弹性衬套|Rack ball and compliant seat','bright',ball(18),[side*halfRack,rackHeight,rackStation],[side*317,0,-476],{category:'bearing',mate:'Spherical',local:[side*105,0,-187],blockedBy:[unit.tie.id]})
    unit.socket.add(ring(23,15,20,'x'),'rubber',[-side*14,0,0])
    rack.info.blockedBy.push(unit.socket.id)
  }
  model.rack=rack
  model.updateSuspension=(jump,angle)=>{
    const connected=[]
    for(const key of corners){
      const unit=suspension[key],{side}=unit
      unit.update(typeof jump==='number'?jump:jump[key],angle)
      if(unit.tie){
        if(!model.chain([unit.tie.id,unit.socket.id]))continue
        const end=vec(unit.armTip).applyQuaternion(unit.knucklePivot.quaternion).add(unit.knucklePivot.position).applyQuaternion(unit.uprightAxis.quaternion).add(unit.uprightAxis.position).add(unit.anchor.position)
        const axial=Math.sqrt(unit.tieLength**2-(end.y-rackHeight)**2-(end.z-rackStation)**2)
        const start=unit.socket.node.position.set(end.x-side*axial,rackHeight,rackStation)
        connected.push(unit);bridge(unit.tie,start,end)
      }else{
        const end=vec(unit.lower.tip).multiplyScalar(.76).applyQuaternion(unit.lower.pivot.quaternion).add(unit.lower.pivot.position).add(unit.anchor.position)
        bridge(unit.link,vec([side*562,290,-1300]),end)
      }
    }
    if(connected.length&&model.chain(['rack'])){
      rack.node.position.x=connected.reduce((sum,unit)=>sum+unit.socket.node.position.x-unit.side*halfRack,0)/connected.length
      for(const unit of connected)unit.seatDeflection=unit.socket.node.position.x-rack.node.position.x-unit.side*halfRack
    }
  }
}
