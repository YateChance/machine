import * as THREE from 'three'
import {frame} from './assembly.js'
import {ring,pin,ball,plate,fastener,slab,lathe,combine,pipe,rod,rad,tau,pi,vec,add,up,forward} from './geometry.js'

export const throwRadius=42,rodLength=149,bankAngle=32.5*rad
export const crankPhases=[0,120,240,240,120,0].map(value=>value*rad)
export const crankDatum=[0,315,-973]
const bay=index=>257.5-index*103
export function gear(teeth,radius,thickness,bore=12,twist=.045){
  const points=[]
  for(let tooth=0;tooth<teeth;tooth++)for(const [fraction,scale] of [[0,-.46],[.19,-.46],[.33,.50],[.64,.50],[.79,-.46]]){
    const angle=(tooth+fraction)*tau/teeth,distance=radius+radius*2.03/teeth*scale
    points.push([distance*Math.cos(angle),distance*Math.sin(angle)])
  }
  const geometry=plate(points,thickness,.22,'z',[[0,0,bore]])
  const pos=geometry.attributes.position
  for(let index=0;index<pos.count;index++){
    const angle=twist*pos.getZ(index)/thickness,horiz=pos.getX(index),vert=pos.getY(index)
    pos.setXY(index,horiz*Math.cos(angle)-vert*Math.sin(angle),vert*Math.cos(angle)+horiz*Math.sin(angle))
  }
  geometry.computeVertexNormals();return geometry
}
export function solveSlider(angle,radius=throwRadius,length=rodLength){
  const lateral=-radius*Math.sin(angle),axial=radius*Math.cos(angle),rise=Math.sqrt(Math.max(0,length*length-lateral*lateral))
  return {lateral,axial,height:axial+rise,tilt:Math.atan2(lateral,rise)}
}
function buildCrank(model,make,datum){
  const pivot=model.pivot(datum,'crankshaft-axis',[0,0,0],forward),pins=[],weights=[]
  const crank=make('crankshaft','锻造曲轴主轴颈|Forged crankshaft mains','steel',null,[0,0,0],[0,-660,0],{parent:pivot,local:[0,-211,0],stage:5,mate:'Revolute',category:'shaft',blockedBy:['flywheel','sump','timing-drive']})
  for(let index=0;index<7;index++){
    const station=bay(index)+51.5
    crank.add(pin(29,38),'steel',[0,0,station]);crank.add(ring(30,29,4),'bright',[0,0,station+10])
  }
  crank.add(pin(19,51),'steel',[0,0,341]);crank.add(pin(31,42),'steel',[0,0,-339])
  for(const [index,phase] of crankPhases.entries()){
    const center=[-throwRadius*Math.sin(phase),throwRadius*Math.cos(phase),bay(index)]
    const crankPin=make('crank-pin-'+index,'曲柄共用连杆轴颈|Shared crank pin','bright',pin(18,48),center,[0,0,(index<3?1:-1)*(515-index%3*70)],{parent:pivot,stage:5,category:'pin',mount:'crankshaft',local:[0,0,(index<3?1:-1)*(216-index%3*46)]})
    const webShape=[[-24,49],[-28,0],[-44,-41],[-26,-60],[0,-65],[26,-60],[44,-41],[28,0],[24,49],[0,65]]
    const web=make('weight-'+index,'曲柄臂与平衡配重|Crank counterweights','dark',null,[0,0,bay(index)],[0,-472,index<3?290:-290],{parent:pivot,stage:5,local:[0,-129,index<3?74:-74],mount:'crankshaft'})
    for(const side of [-1,1])web.add(plate(webShape,13,2.5,'z',[[0,42,17],[0,0,16]]).rotateZ(phase),'steel',[0,0,side*28])
    pins.push(crankPin);weights.push(web)
  }
  const flywheel=make('flywheel','飞轮起动齿圈|Starter ring flywheel','silver',gear(78,124,16,32,0),[0,0,-349],[0,0,-702],{parent:pivot,stage:5,category:'shaft',local:[0,0,-245],mount:'crankshaft'})
  flywheel.add(ring(117,94,24),'steel');flywheel.add(ring(48,22,29),'bright')
  for(let index=0;index<9;index++)flywheel.add(fastener(6).rotateY(pi),'dark',[39*Math.cos(tau*index/9),39*Math.sin(tau*index/9),-16])
  const timing=make('timing-drive','曲轴正时主动轮|Timing drive sprocket','gold',gear(18,20,23,11,0),[0,0,352],[0,0,624],{parent:pivot,category:'shaft',local:[0,0,227],blockedBy:['belt']})
  timing.add(lathe([[-23,19],[-23,62],[-12,68],[-9,57],[-3,57],[-2,19],[-23,19]],56,'z'),'dark')
  return {pivot,pins,weights,crank}
}
function connectingRod(){
  return combine([ring(25,18.3,17),ring(15,10.2,17).translate(0,rodLength,0),
    plate([[-17,17],[-10,52],[-9,118],[-11,139],[11,139],[9,118],[10,52],[17,17]],8,1.2),
    ...[-1,1].map(side=>plate([[side*15,17],[side*9,53],[side*8,116],[side*9,137],[side*6,134],[side*5,53],[side*12,17]],15,.7))])
}
function cylinders(model,make,bank,side,key){
  const items=[],rodGeo=connectingRod()
  for(let index=0;index<6;index++){
    const serial=key+(index+1),station=bay(index)+side*11
    const pistonFrame=frame(bank,'slide-'+serial,[0,0,station])
    const tilt=model.pivot(bank,'rod-axis-'+serial,[0,0,station],forward,[-.31,.31])
    const stack=['sleeve-'+serial,'piston-'+serial,'wrist-'+serial,'rod-'+serial]
    const sleeve=make(stack[0],'离心铸造湿缸套|Wet cylinder liner','steel',ring(47.2,44.25,135,'y'),[0,155,station],[0,609,0],{parent:bank,stage:5,local:[0,286,0],category:'bearing',blockedBy:['head-'+key]})
    sleeve.add(ring(48.2,44.25,4,'y'),'bright',[0,65,0])
    const piston=make(stack[1],'锻铝活塞|Forged piston','silver',lathe([[-23,35],[-23,42],[-19,44],[21,44],[26,42],[27,34],[25,30],[25,0],[15,0],[15,35],[-23,35]],48,'y'),[0,0,0],[0,402,0],{parent:pistonFrame,local:[0,175,0],stage:5,mate:'Prismatic',category:'piston',blockedBy:[stack[2]]})
    const rings=make('rings-'+serial,'压缩环与油环|Piston ring pack','dark',combine([8,14,20].map(height=>ring(44.14,43.3,2,'y',48,.22).translate(0,height,0))),[0,0,0],[0,496,0],{parent:pistonFrame,local:[0,216,0],stage:5,blockedBy:[stack[0]]})
    const wrist=make(stack[2],'全浮式活塞销|Floating wrist pin','bright',ring(10,5,84),[0,0,0],[0,0,side*341],{parent:pistonFrame,local:[0,0,side*61],category:'pin',stage:5,blockedBy:['rings-'+serial]})
    const rodPart=make(stack[3],'钛合金工字连杆|Titanium connecting rod','silver',rodGeo,[0,0,0],[0,203,0],{parent:tilt,local:[0,68,0],mate:'Revolute',stage:5,category:'link',blockedBy:[stack[1]]})
    model.byId.get('crank-pin-'+index).info.blockedBy.push(stack[3])
    model.byId.get('crankshaft').info.blockedBy.push('crank-pin-'+index)
    items.push({serial,side,index,station,pistonFrame,tilt,sleeve,piston,rings,wrist,rodPart,bank,phase:crankPhases[index]+side*bankAngle})
  }
  return items
}

function headGear(model,make,bank,side,key,engine){
  const boreHoles=Array.from({length:6},(_,index)=>[0,bay(index)+side*11,47.7])
  const block=make('block-'+key,'铝合金气缸体|CNC cylinder bank','silver',plate([[-59,-325],[59,-325],[59,325],[-59,325]],125,1,'y',boreHoles),[0,154,0],[0,-331,0],{stage:5,parent:bank,local:[0,-104,0],blockedBy:boreHoles.map((_,index)=>'sleeve-'+key+(index+1))})
  for(let index=0;index<7;index++)for(const sign of [-1,1])block.add(slab(10,130,11,4,1),'silver',[sign*62,0,bay(index)+51.5])
  const head=make('head-'+key,'双顶置凸轮轴缸盖|DOHC cylinder head','silver',slab(164,649,43,17,3,'y'),[0,248,0],[0,880,0],{parent:bank,local:[0,395,0],blockedBy:['cam-'+key+'-1','cam-'+key+'-2']})
  head.add(slab(162,646,3,16,1,'y'),'dark',[0,-23,0])
  const cover=make('cover-'+key,'气门室盖|Anodized cam cover','gold',slab(175,666,30,28,5,'y'),[0,339,0],[0,1350,0],{parent:bank,local:[0,673,0]})
  cover.add(slab(176,667,6,17,2,'y'),'dark',[0,-17,0]);cover.add(slab(115,611,12,24,4,'y'),'gold',[0,15,0])
  for(const offset of [-44,-32,32,44])cover.add(slab(5,548,5,2,1,'y'),'bright',[offset,23,0])
  cover.add(slab(39,332,5,8,1,'y'),'black',[0,23,0])
  for(let index=0;index<7;index++)for(const offset of [-1,1]){
    const id='cam-stud-'+key+'-'+index+'-'+offset
    make(id,'气门盖内六角螺钉|Cam cover cap screw','steel',fastener(7,'y'),[offset*73,357,bay(index)+51.5],[0,1540,0],{parent:bank,category:'fastener',mate:'Screw',mount:'cover-'+key,local:[0,788,0]})
    cover.info.blockedBy.push(id)
  }
  for(const offset of [-1,1]){
    const tag=key+'-'+(offset<0?1:2),point=[offset*43,296,0]
    const axis=model.pivot(bank,'cam-axis-'+tag,point,forward)
    const cam=make('cam-'+tag,offset<0?'进气凸轮轴|Intake camshaft':'排气凸轮轴|Exhaust camshaft','steel',pin(11,678),[0,0,0],[0,1080+offset*46,0],{parent:axis,local:[0,515+offset*39,0],mate:'Revolute',category:'shaft',blockedBy:['cover-'+key,'sprocket-'+tag]})
    const sprocket=make('sprocket-'+tag,'正时从动齿轮|Cam timing sprocket','gold',gear(36,40,19,11,0),[0,0,352],[0,0,584+offset*90],{parent:axis,local:[0,0,169+offset*52],blockedBy:['belt']})
    sprocket.add(ring(32,19,21),'dark');sprocket.add(fastener(12),'bright',[0,0,12])
    engine.cams.push({cam,axis,sprocket,bank,point,side,offset})
    for(let index=0;index<6;index++){
      const station=bay(index)+side*11,phase=crankPhases[index]/2+side*bankAngle/2+offset*1.2+(index>2?pi:0)
      cam.add(pin(16,15).translate(0,-5,0).rotateZ(-phase),'bright',[0,0,station])
      cam.add(ring(13,11,13),'silver',[0,0,station+24])
      const valve=make('valve-'+tag+'-'+index,offset<0?'进气门|Inlet valve':'排气门|Exhaust valve','bright',pin(3.4,46,'y'),[offset*43,253,station],[0,971,0],{parent:bank,local:[0,453,0],mate:'Prismatic',category:'shaft',blockedBy:['cam-'+tag]})
      valve.add(pin(13,3.5,'y'),'steel',[0,-23,0]);valve.add(pin(8,5,'y'),'dark',[0,22,0])
      const coil=Array.from({length:55},(_,step)=>[8*Math.cos(step*tau/9),step*.42-2,8*Math.sin(step*tau/9)])
      const spring=make('valve-spring-'+tag+'-'+index,'气门回位弹簧|Valve spring','steel',pipe(coil,1.5,54,5),[offset*43,254,station],[0,1012,0],{parent:bank,local:[0,488,0],blockedBy:[valve.id]})
      engine.valves.push({valve,spring,phase,axis})
    }
  }
}

function tunedPrimary(side,index,station){
  const height=57+index*43,angle=(index+2)*pi/3
  const path=run=>{
    const peak=station+run
    return [[210,166,station],[266,186,station+5],[315,height,station+16],[330,height,peak],[405,height,peak+25],[473,height,peak-45],[474,height,-196+index*18],[402+39*Math.cos(angle),188+39*Math.sin(angle),-307]].map(([across,vertical,depth])=>[side*across,vertical,depth])
  }
  let low=24,high=505
  for(let iteration=0;iteration<21;iteration++){
    const run=(low+high)/2,curve=new THREE.CatmullRomCurve3(path(run).map(vec))
    const samples=curve.getSpacedPoints(96)
    let length=0
    for(let sample=1;sample<samples.length;sample++)length+=samples[sample].distanceTo(samples[sample-1])
    if(length<1100)low=run
    else high=run
  }
  return path((low+high)/2)
}
function manifolds(make,side,key,datum){
  const airbox=make('airbox-'+key,'碳纤维进气集气箱|Carbon plenum','carbon',slab(126,621,62,42,12,'y'),[side*78,360,0],[side*210,1560,0],{parent:datum,local:[side*98,836,0]})
  airbox.add(slab(76,404,7,26,3,'y'),'dark',[0,35,0])
  for(let index=0;index<6;index++)airbox.add(slab(56,6,3,2,1,'y'),'silver',[0,39,110-index*42])
  const collector=make('collector-'+key,'六合一排气汇流段|Six-way collector','heat',null,[0,0,0],[side*904,204,-423],{parent:datum,local:[side*531,15,-184]})
  collector.add(pipe([[side*402,188,-307],[side*368,152,-415],[side*303,128,-563],[side*175,147,-723],[side*135,167,-835],[side*135,167,-1090]],52,56,20),'heat')
  for(const station of [-850,-894,-980,-1050])collector.add(ring(55,49,11),'bright',[side*135,167,station])
  const exhaust=make('outlet-'+key,'双层排气尾喉|Inconel tailpipe','heat',ring(71,61,194,'z',64,4),[side*135,167,-1184],[side*510,81,-912],{parent:datum,local:[0,0,-291]})
  exhaust.add(ring(60,52,181),'black');exhaust.add(ring(74,64,11),'bright',[0,0,-93]);exhaust.add(pin(53,6),'black',[0,0,36])
  for(let index=0;index<6;index++){
    const station=bay(index)+side*11,tag=key+(index+1)
    const throttle=make('throttle-'+tag,'独立节气门喉管|Individual throttle body','silver',lathe([[-53,26],[-53,32],[12,32],[38,38],[43,41],[45,37],[35,33],[20,26],[-53,26]],32,'y'),[side*74,288,station],[side*137,1160,0],{parent:datum,local:[side*56,598,0],blockedBy:['airbox-'+key]})
    throttle.add(ring(35,31,11,'y'),'gold',[0,-19,0]);throttle.add(pin(26,2,'y'),'gold',[0,5,0],[.48,0,0])
    const path=tunedPrimary(side,index,station),entry=path[0]
    const primary=make('header-'+tag,'等长排气歧管支管|Exhaust primary','heat',pipe(path,18,96,14),[0,0,0],[side*(807+index*77),319,-63],{parent:datum,local:[side*(324+index*39),55,0],blockedBy:['collector-'+key]})
    primary.add(ring(25,17,12,'x',24),'steel',entry);primary.add(ring(21,18,6,'x',24),'gold',[side*241,176,station+6])
  }
}
export function buildEngine(model){
  const datum=frame(model.datums.powertrain_v12,'crank datum',crankDatum)
  const make=model.factory('powertrain_v12',4,datum)
  const engine={...buildCrank(model,make,datum),datum,cylinders:[],cams:[],valves:[]};model.engine=engine
  const sump=make('sump','干式油底壳|Dry sump','dark',slab(281,656,64,46,7,'y'),[0,-109,0],[0,-810,0],{stage:5,local:[0,-356,0]})
  for(let rib=-4;rib<=4;rib++)sump.add(slab(9,544,14,4,2,'y'),'steel',[rib*26,-35,0])
  const casework=make('bedplate','曲轴箱下座|Crankcase bedplate','silver',null,[0,0,0],[0,-488,0],{stage:5,local:[0,-163,0],blockedBy:['sump']})
  for(const side of [-1,1]){
    const key=side>0?'L':'R'
    casework.add(slab(38,645,137,10,4,'y'),'silver',[side*100,-4,0])
    const bank=frame(datum,'bank-'+key);bank.rotation.z=-side*bankAngle
    engine.cylinders.push(...cylinders(model,make,bank,side,key));headGear(model,make,bank,side,key,engine);manifolds(make,side,key,datum)
    for(let index=0;index<7;index++)casework.add(fastener(8,'y'),'steel',[side*98,68,bay(index)+51.5])
  }
  const beltPath=[[-20,0],[-231,208],[-224,237],[-142,290],[-110,291],[0,184],[110,291],[142,290],[224,237],[231,208],[20,0],[0,-22]]
  const belt=make('belt','正时齿形皮带|Toothed timing belt','rubber',pipe(beltPath.map(([across,height])=>[across,height,0]),5,142,8,true).scale(1,1,2.1),[0,0,352],[0,0,816],{local:[0,0,296]})
  belt.add(ring(37,12,22),'steel',[0,205,0]);belt.add(fastener(12),'bright',[0,205,14])
  engine.update=angle=>{
    if(!model.chain(['crankshaft']))return
    engine.pivot.turn(angle)
    for(const cyl of engine.cylinders){
      if(!model.chain(['crank-pin-'+cyl.index,cyl.rodPart.id,cyl.wrist.id,cyl.piston.id]))continue
      const {lateral,axial,height,tilt}=solveSlider(angle+cyl.phase)
      cyl.pistonFrame.position.y=height;cyl.tilt.position.set(lateral,axial,cyl.station);cyl.tilt.turn(tilt)
    }
    if(!model.chain(['timing-drive','belt']))return
    for(const cam of engine.cams)if(model.chain([cam.sprocket.id,cam.cam.id]))cam.axis.turn(angle*.5)
    for(const {valve,spring,axis,phase} of engine.valves){
      const lift=Math.max(0,(Math.cos(axis.rotation.z-phase)-.59)/.41)**2*7.8
      valve.node.position.y=253-lift;spring.node.scale.y=1-lift/25
    }
  }
}
