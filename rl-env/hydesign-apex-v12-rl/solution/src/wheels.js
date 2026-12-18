import * as THREE from 'three'
import {frame} from './assembly.js'
import {lathe,ring,plate,pipe,pin,combine,fastener,rad,tau,pi,right,slab} from './geometry.js'

export const corners=['FL','FR','RL','RR']
export const wheelSpec=key=>({side:key[1]==='L'?1:-1,front:key[0]==='F',track:key[0]==='F'?830:820,station:key[0]==='F'?1350:-1350,radius:key[0]==='F'?346:357,half:key[0]==='F'?130:158})

function tyre(radius,half){
  const section=[[0,radius],[half-33,radius],[half-22,radius-1],[half-13,radius-5],[half-7,radius-12],[half-2,radius-24],[half,radius-46],[half-1,289],[half-5,279],[half-11,275],[half-21,274],[half-25,279],[half-28,radius-31],[half-35,radius-24],[0,radius-24]]
  const pieces=[lathe([...section,...section.slice(1,-1).reverse().map(([axial,diam])=>[-axial,diam]),section[0]],112)]
  for(const side of [-1,1])for(const diam of [283,289,radius-31,radius-39])pieces.push(lathe([[side*(half-4),diam-1],[side*(half+.4),diam],[side*(half-3),diam+1]],96))
  return combine(pieces)
}
function tread(radius,half){
  const pieces=[]
  for(const scale of [-.53,-.18,.18,.53]){
    const offset=half*scale
    pieces.push(lathe([[offset-3,radius-.1],[offset-2,radius+.2],[offset+2,radius+.2],[offset+3,radius-.1]],104))
  }
  for(let index=0;index<52;index++)for(const side of [-1,1]){
    const angle=tau*(index+(side>0?.35:0))/52
    const coords=[[half-2,-22,0],[half-9,-9,.012],[half-20,-1,.027],[half-35,.1,.05],[half*.63,.1,.063]].map(([offset,drift,delta])=>[offset*side,(radius+drift)*Math.cos(angle+delta),(radius+drift)*Math.sin(angle+delta)])
    pieces.push(pipe(coords,1.7,8,4).scale(1,.9955,.9955))
  }
  return combine(pieces)
}
function forgedFace(){
  const pieces=[]
  const contour=[[-20,40],[-16,83],[-31,122],[-68,202],[-89,242],[-75,249],[-46,207],[-14,146],[0,133],[14,146],[46,207],[75,249],[89,242],[68,202],[31,122],[16,83],[20,40]]
  const spoke=plate(contour,16,3,'x'),position=spoke.attributes.position
  for(let index=0;index<position.count;index++){
    const distance=position.getY(index)
    position.setX(index,position.getX(index)-31*Math.pow((distance-200)/170,2)+5)
  }
  spoke.computeVertexNormals()
  for(let index=0;index<7;index++)pieces.push(spoke.clone().rotateX(tau*index/7+.1))
  return combine([...pieces,lathe([[-43,35],[-43,58],[-22,68],[-12,62],[-7,51],[-7,35],[-43,35]],80)])
}
function drilledRotor(){
  const profile=new THREE.Shape();profile.absarc(0,0,200,0,tau,false)
  const holes=[[0,0,104]]
  for(let row=0;row<5;row++)for(let index=0;index<24;index++){
    const angle=tau*index/24+row*.061,radius=126+row*15
    holes.push([Math.cos(angle)*radius,Math.sin(angle)*radius,3.25])
  }
  const face=plate(profile,8,0,'x',holes),vents=[]
  for(let index=0;index<44;index++)vents.push(plate([[0,113],[5,113],[31,195],[25,195]],18,0,'x').rotateX(index*tau/44))
  return combine([face,face.clone().translate(-26,0,0),...vents.map(piece=>piece.translate(-13,0,0))])
}
export function buildWheels(model){
  const make=model.factory('wheels_brakes',2),rimSpokes=forgedFace(),rotor=drilledRotor()
  const wheels={};model.wheels=wheels
  const tires=new Map(),grooves=new Map()
  for(const key of corners){
    const {side,front,track,station,radius,half}=wheelSpec(key)
    const hub=frame(model.datums.wheels_brakes,key+'-hub',[track*side,radius,station])
    const steer=model.pivot(hub,key+'-steer',[0,0,0],[0,1,0],[-.51,.51])
    const spin=model.pivot(steer,key+'-spin',[0,0,0],right)
    const rotorFrame=frame(spin,key+'-rimMount'),fixed=frame(steer,key+'-caliperMount')
    if(side<0){rotorFrame.rotation.y=pi;fixed.rotation.y=pi}
    const extraction={lock:1920,tire:1200,rim:830,spokes:1450,disc:445,hat:316,bearing:175,axle:35,'pad-in':395,'pad-out':544}
    const create=(id,names,finish,geometry,axial,distance,blockedBy=[],options={})=>make(`${key}-${id}`,names,finish,geometry,[axial,0,0],[distance,0,0],{parent:rotorFrame,local:[extraction[id]??distance,0,0],blockedBy:blockedBy.map(name=>key+'-'+name),...options})
    const face=half-19
    if(!tires.has(radius)){tires.set(radius,tyre(radius,half));grooves.set(radius,tread(radius,half))}
    const tire=create('tire',front?'前半热熔胎|Front semi-slick':'后半热熔胎|Rear semi-slick','rubber',tires.get(radius),0,1060,['lock'],{sequence:[.18,.92]})
    tire.add(grooves.get(radius),'black')
    const rim=create('rim',front?'前锻造轮辋|Front forged barrel':'后锻造轮辋|Rear forged barrel','silver',lathe([[-face,255],[-face,277],[-face+6,279],[-face+19,268],[face-19,268],[face-10,277],[face,278],[face+3,274],[face+3,262],[face-9,258],[face-27,249],[-face+12,249],[-face,255]],104),0,750,['tire'],{sequence:[.24,1]})
    rim.add(ring(271,265,4,'x',104),'bright',[face+3,0,0]);rim.add(ring(256,249,8,'x',96),'dark',[face-7,0,0])
    const spokes=create('spokes','七组 Y 型锻造轮辐|Split Y spoke centre','bright',rimSpokes,face-2,810,['lock'],{sequence:[.24,1]})
    spokes.add(ring(55,43,7,'x',48),'dark',[-6,0,0]);spokes.add(ring(67,63,3,'x',56),'silver',[-13,0,0])
    const lock=create('lock','中央锁止螺母|Centre-lock nut','gold',ring(43,29,22,'x',12,2),face+1,1430,[],{category:'fastener',sequence:[0,.7],mate:'Screw'})
    lock.add(pin(28,12,'x',48),'black',[6,0,0]);lock.add(ring(26,24,2,'x',48),'bright',[12,0,0]);lock.add(plate([[-15,-8],[0,15],[15,-8],[8,-8],[0,4],[-8,-8]],2,.5,'x'),'gold',[13,0,0])
    const disc=create('disc','打孔通风碳陶盘|Cross-drilled carbon ceramic rotor','brake',rotor,face-65,433,['rim','caliper'],{sequence:[.48,1]})
    for(const diam of [109,116,193,197])disc.add(ring(diam,diam-.8,1,'x',84,.15),'steel',[4,0,0])
    const hat=create('hat','合金浮动盘帽|Floating bell','dark',lathe([[-30,50],[-30,111],[-22,116],[-16,116],[-11,88],[7,79],[12,73],[12,50],[-30,50]]),face-55,326,['disc'],{sequence:[.5,1]})
    for(let index=0;index<10;index++){
      const angle=tau*index/10
      hat.add(fastener(6,'x'),'bright',[-10,99*Math.cos(angle),99*Math.sin(angle)])
    }
    const caliper=create('caliper','六活塞固定卡钳|Six-piston fixed caliper','gold',null,face-72,565,['spokes'],{parent:fixed,sequence:[.34,1],local:[497,0,(front?-1:1)*side*251]})
    const caliperSign=(front?-1:1)*side
    const jaw=[[-110,170],[-99,204],[-62,222],[0,230],[62,222],[99,204],[110,170],[88,140],[32,154],[-32,154],[-88,140]]
    const caliperGeo=plate(jaw,26,5,'x').rotateX(caliperSign*pi/2)
    for(const offset of [-42,33])caliper.add(caliperGeo,'gold',[offset,0,0])
    for(const offset of [-60,60])caliper.add(slab(20,38,75,5,3,'x'),'gold',[-5,offset,caliperSign*213])
    for(const offset of [-63,0,63]){
      caliper.add(pin(20,4,'x',24),'gold',[47,offset,caliperSign*(188-Math.abs(offset)*.12)])
      caliper.add(fastener(5,'x'),'steel',[50,offset,caliperSign*(188-Math.abs(offset)*.12)])
    }
    for(const outside of [true,false]){
      const pad=create(outside?'pad-out':'pad-in',outside?'外侧制动片|Outboard pad':'内侧制动片|Inboard pad','black',plate([[-85,125],[-70,182],[70,182],[85,125],[0,151]],5,1,'x').rotateX(caliperSign*pi/2),face+(outside?-57:-99),outside?490:356,['caliper'],{parent:fixed,sequence:[.47,1]})
      pad.info.mountFace=outside?'outboard':'inboard'
    }
    create('bearing','轮毂法兰轴承|Flange bearing','steel',ring(68,36,58,'x'),face-124,222,['hat'],{category:'bearing',mate:'Revolute',sequence:[.58,1]})
    create('axle','轮端轴头|Stub axle','silver',pin(32,138,'x'),face-95,118,['bearing'],{category:'shaft',mate:'Revolute',sequence:[.6,1]})
    wheels[key]={hub,steer,spin,caliper,tire,disc,rotorFrame,rim,side,front,radius,station,track}
  }
}
