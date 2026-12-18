import * as THREE from 'three'
import {curve,mix,smooth,clamp,vec,add,mul,pi,tau,rad,rod,ring,plate,slab,pipe,grid,shell,combine,pin,ball,fastener,surfaceFrame} from './geometry.js'
import {frame} from './assembly.js'

const sections=[
  [-2220,865,655,639,563,520],[-2110,925,706,674,597,508],[-1900,970,763,707,638,455],
  [-1640,991,802,748,707,460],[-1360,997,822,782,764,480],[-1130,991,821,814,728,519],
  [-900,966,809,849,686,558],[-680,937,794,851,671,625],[-545,917,779,788,660,720],
  [-200,891,755,769,650,744],[300,878,732,745,640,749],[700,901,737,713,655,735],
  [820,921,752,688,668,710],[1000,945,778,666,686,593],[1220,962,794,643,738,507],
  [1370,971,794,614,744,476],[1520,974,776,577,710,465],[1740,967,729,519,641,470],
  [1930,949,641,468,516,490],[2100,901,530,429,405,468],[2200,826,451,396,344,451],[2240,770,403,383,315,435]
]
export const crossAt=station=>curve(sections,station)
const arch=(station,front)=>{
  const center=front?1350:-1350,radius=front?388:387,hub=front?346:357
  const span=Math.abs(station-center)
  if(span>radius)return 164+23*smooth((Math.abs(station)-1700)/400)
  return hub+Math.sqrt(Math.max(0,radius*radius-span*span))
}
function contour(side,station,amount){
  const [width,peak,center,lip,inner]=crossAt(station)
  const rise=peak-center
  const [across,height]=curve([[0,inner,center],[.23,mix(inner,width,.38),center+rise*.61+6],[.51,mix(inner,width,.70),peak-3],[.68,mix(inner,width,.84),peak],[.84,width-10,peak-(peak-lip)*.28],[1,width,lip]],amount)
  return [side*across,height,station]
}
function sidePanel(side,station,amount){
  const [width,,,lip]=crossAt(station),bottom=arch(station,station>0)
  const flow=smooth((station+1000)/485)*(1-smooth((station-350)/520))
  const duct=flow*(1-smooth((station+435)/880))
  const bowed=Math.sin(amount*pi)
  const archWeight=smooth((bottom-189)/183)
  const inset=(amount*amount*24+4*amount-16*bowed)*(1-archWeight*.83)+flow*bowed*(58+21*Math.sin(station*.004))+duct*98*amount
  return [side*(width-inset),mix(lip,bottom,amount),station]
}
function stations(low,high){
  const keys=[low,high]
  for(const hub of [-1350,1350]){
    const radius=hub<0?387:388
    for(let index=0;index<=60;index++){
      const coord=hub-radius*Math.cos(pi*index/60)
      if(coord>low&&coord<high)keys.push(coord)
    }
    for(const delta of [-radius-3,radius+3])if(hub+delta>low&&hub+delta<high)keys.push(hub+delta)
  }
  for(let coord=low+30;coord<high;coord+=30)keys.push(coord)
  keys.sort((first,last)=>first-last)
  return keys.filter((value,index)=>!index||value-keys[index-1]>.05)
}
function panel(side,low,high){
  const keys=stations(low,high),count=keys.length-1
  const station=ratio=>keys[Math.round(ratio*count)]
  const shoulder=shell(22,count,(across,along)=>contour(side,station(along),across),4,side>0)
  const outer=shell(14,count,(across,along)=>sidePanel(side,station(along),across),4,side>0)
  return combine([shoulder,outer])
}
function middle(station,across){
  const [,,center,,inner]=crossAt(station)
  const distance=Math.abs(across)
  return [across*(inner-3),center+(1-distance**2)*((station>0?17:9)-smooth((station-1200)/580)*24),station]
}
function ridge(start,end,func,steps=32){return Array.from({length:steps+1},(_,index)=>func(mix(start,end,index/steps)))}
function glazing(make,model){
  const roofPoint=(width,depth)=>{
    const station=mix(-525,267,depth)-width**2*43
    return [width*(552+20*Math.sin(pi*depth)),1104-33*width**2-39*(depth-.47)**2*4,station]
  }
  const roof=make('roof','复合材料车顶|Canopy roof','white',shell(48,36,(across,along)=>roofPoint(across*2-1,along),12,true),[0,0,0],[0,1320,0],{blockedBy:['scoop']})
  const frontPoint=(width,depth)=>{
    const start=roofPoint(width,1),station=1135-315*Math.pow(width,2),end=middle(station,width)
    end[0]=width*710
    end[1]=mix(crossAt(station)[2]+14,crossAt(station)[2],width**2)
    const amount=depth
    return [mix(start[0],end[0],amount)+width*Math.sin(pi*amount)*28,mix(start[1]-5,end[1],amount)+Math.sin(amount*pi)*52,mix(start[2]+4,station,amount)+Math.sin(amount*pi)*24]
  }
  const windshield=make('windshield','曲面前风挡|Laminated windscreen','glass',shell(64,22,(across,along)=>frontPoint(across*2-1,along),4,true),[0,0,0],[0,853,494])
  for(const edge of [0,1])windshield.add(pipe(ridge(-1,1,amount=>frontPoint(amount,edge)),edge?17:12),'black')
  const hoodPoint=(width,depth)=>{
    const start=frontPoint(width,1),station=mix(start[2]+4,2238,depth)
    const point=middle(station,width)
    point[0]=mix(start[0],point[0],smooth(depth*3))
    point[1]+=6*Math.sin(width*pi*2)**2*Math.sin(depth*pi)
    return point
  }
  const hood=make('hood','前蚌式机盖|Clamshell bonnet','white',shell(58,48,(across,along)=>hoodPoint(across*2-1,along),6,true),[0,0,0],[0,1170,243],{blockedBy:['hood-pin-L','hood-pin-R']})
  for(const side of [-1,1]){
    const edge=side>0?'L':'R'
    const aPillar=ridge(0,1,along=>frontPoint(side,along))
    roof.add(pipe(aPillar,26,48,14),'white');roof.add(pipe(aPillar.map(([across,height,station])=>[across-side*12,height-9,station]),28),'black')
    hood.add(pipe(ridge(0,1,along=>hoodPoint(side,along)),2.4),'dark')
    const mount=surfaceFrame(hood.meshes[0].geometry,hoodPoint(side*.86,.09),[0,1,.5])
    const screw=make('hood-pin-'+edge,'机盖快拆锁销|Bonnet quarter-turn stud','steel',fastener(11),mount.origin.addScaledVector(mount.outward,4.6).toArray(),mul(mount.outward.toArray(),1530),{category:'fastener',mate:'Screw',sequence:[0,.75]})
    screw.node.quaternion.copy(mount.rotation)
    const pillarPoint=(along,across)=>{
      const top=roofPoint(side,-.001),station=mix(top[2],-1320,along)
      const base=contour(side,station,0),outer=contour(side,mix(-548,-1320,along),.35)
      const step=smooth(along)
      return [mix(mix(top[0],base[0],along),outer[0],across),mix(mix(top[1],base[1],along)+Math.sin(pi*along)*20,outer[1],across**1.65),station]
    }
    const buttress=make('buttress-'+edge,'后飞扶壁|Flying buttress','white',shell(28,14,pillarPoint,6,side<0),[0,0,0],[side*541,860,-230])
    buttress.add(pipe(ridge(0,1,along=>pillarPoint(along,0)),6),'black')
  }
  const rearPoint=(width,along)=>{
    const start=roofPoint(width,0),station=mix(start[2]-4,-1870+67*width**4,along),base=middle(station,width)
    const rearSlope=1-(1-clamp(along/0.61))**1.5
    return [mix(start[0],base[0],smooth(along*2.2)),mix(start[1]-6,base[1]+8,rearSlope),station]
  }
  const canopy=make('rear-glass','透明百叶机舱罩|Louvered engine canopy','smoke',shell(46,42,(across,along)=>rearPoint(across*2-1,along),4),[0,0,0],[0,1175,-390])
  for(const side of [-1,1])canopy.add(pipe(ridge(0,1,along=>rearPoint(side,along)),14),'carbon')
  for(const edge of [0,1])canopy.add(pipe(ridge(-1,1,width=>rearPoint(width,edge)),16),'black')
  for(let index=0;index<6;index++)for(const side of [-1,1]){
    const along=.24+index*.112
    const lamella=(across,depth)=>add(rearPoint(side*mix(.70,.98,across),along+.064*depth),[0,8+23*depth,0])
    canopy.add(shell(12,5,lamella,5,side<0),'carbon')
  }
  const tail=make('rear-deck','后机盖尾段|Rear deck bridge','white',shell(56,16,(across,along)=>{
    const width=across*2-1
    return middle(mix(-2220,rearPoint(width,1)[2]-5,along),width)
  },5,true),[0,0,0],[0,760,-615])
  for(let index=0;index<4;index++)tail.add(slab(680-index*32,29,10,12,3,'y'),'carbon',[0,691+index*7,-2020+index*39],[-.13,0,0])
  const scoopPoint=(across,depth)=>{
    const width=across*2-1,station=mix(-1002,64,depth),height=station<-525?rearPoint(0,(-525-station)/1345)[1]:roofPoint(0,(station+525)/792)[1]
    return [width*mix(114,159,depth),height+6+(1-width**4)*(29+13*depth),station]
  }
  const scoop=make('scoop','车顶进气勺|Roof induction scoop','carbon',shell(24,32,scoopPoint,7,true),[0,0,0],[0,1590,0])
  scoop.add(grid(22,3,(across,depth)=>add(scoopPoint(across,1),[0,-(1-(across*2-1)**4)*depth*52,0])),'black')
}

function doors(model,make,side,key){
  const hingePoint=[side*827,674,766],hingeAxis=[.92,-side*.29,-.245*side]
  const pivot=model.pivot(model.datums.aero_bodywork,'scissor-'+key,hingePoint,hingeAxis,[0,1.23])
  const support=frame(pivot,'door datum '+key,mul(hingePoint,-1))
  const windowPoint=(along,depth)=>{
    const station=mix(-548,812,along),base=contour(side,station,0)
    const alongTop=mix(-545,215,along),end=[side*(550+20*Math.sin(along*pi)),1059+37*Math.sin(along*pi),alongTop]
    const point=base.map((value,index)=>mix(value,end[index],depth))
    point[0]+=side*Math.sin(depth*pi)*25
    point[2]+=Math.sin(depth*pi)*(along*51-8)
    point[1]+=Math.sin(depth*pi)*along*43
    return point
  }
  const glass=make('window-'+key,'剪刀门侧窗|Side glazing','glass',shell(38,16,windowPoint,4,side>0),[0,0,0],[side*1445,580,0],{parent:support})
  const metal=make('door-'+key,'剪刀门外板|Scissor door skin','white',panel(side,-547,813),[0,0,0],[side*1310,50,0],{parent:support,blockedBy:['mirror-'+key,'window-'+key]})
  const inner=make('door-inner-'+key,'碳纤门内框|Door inner frame','carbon',shell(32,10,(along,depth)=>{
    const station=mix(-542,808,along),edge=sidePanel(side,station,depth)
    return [side*(Math.abs(edge[0])-80+Math.sin(pi*depth)*15),edge[1]+72*(1-depth),edge[2]]
  },8,side>0),[0,0,0],[side*980,0,0],{parent:support,blockedBy:['door-'+key]})
  for(const depth of [0,1])inner.add(pipe(ridge(0,1,along=>windowPoint(along,depth)),depth?16:11),'black')
  for(const along of [0,1])inner.add(pipe(ridge(0,1,depth=>windowPoint(along,depth)),along?14:23),'carbon')
  for(const station of [-544,810]){
    const seam=[...ridge(0,1,ratio=>contour(side,station,ratio)),...ridge(.01,1,ratio=>sidePanel(side,station,ratio))]
    metal.add(pipe(seam,2.4,70,6),'black')
  }
  metal.add(pipe([[-341,634],[-284,641],[-220,644]].map(([station,height])=>[side*906,height,station]),8),'dark')
  const mirror=make('mirror-'+key,'流线外后视镜|Aerodynamic mirror','carbon',pipe([[side*828,752,621],[side*913,782,610],[side*972,826,573]],14,16),[0,0,0],[side*1610,190,0],{parent:support})
  mirror.add(ball(78,36,69),'white',[side*970,826,560]);mirror.add(ball(71,30,15),'steel',[side*970,827,508])
  const shaft=make('door-pin-'+key,'剪刀门铰链销|Door hinge pin','steel',pin(17,106,'x'),hingePoint,mul(vec(hingeAxis).normalize().toArray(),890*side),{category:'pin',mate:'Revolute',blockedBy:['door-inner-'+key]})
  shaft.node.quaternion.setFromUnitVectors(vec([1,0,0]),vec(hingeAxis).normalize())
  for(const offset of [-36,36])shaft.add(ring(34,18,20,'x'),'gold',[offset,0,0])
  const foot=[side*743,241,575],tip=[side*792,649,409]
  const ram=make('door-ram-'+key,'气撑缸筒|Gas strut barrel','dark',pin(13,260,'y'),foot,[side*905,0,0],{mate:'Prismatic'})
  const piston=make('door-rod-'+key,'气撑活塞杆|Gas strut rod','bright',pin(7,1,'y'),tip,[side*1030,380,0],{mate:'Prismatic',category:'shaft'})
  const unit=vec(hingeAxis).normalize(),offset=vec(tip).sub(vec(hingePoint))
  model.doors[key]={pivot,update(angle){
    if(model.chain(['door-pin-'+key,'door-ram-'+key,'door-rod-'+key]))pivot.turn(angle)
    const head=offset.clone().applyQuaternion(pivot.quaternion).add(vec(hingePoint)),direction=head.clone().sub(vec(foot)),length=direction.length()
    direction.normalize();const orientation=new THREE.Quaternion().setFromUnitVectors(vec([0,1,0]),direction)
    ram.node.position.copy(vec(foot)).addScaledVector(direction,130);ram.node.quaternion.copy(orientation)
    piston.node.position.copy(head).addScaledVector(direction,-(length-245)*.5);piston.node.quaternion.copy(orientation);piston.node.scale.y=length-245
  }}
}

function aero(model,make){
  const support=model.datums.aero_bodywork
  const pivot=model.pivot(support,'wing-pitch',[0,840,-2060],[1,0,0],[0,26*rad])
  const wingPoint=(across,depth)=>{
    const width=across*2-1
    return [width*919,23*width**2+15*Math.sin(pi*depth)-depth*12,mix(-130,101,depth)+width**2*49]
  }
  const wing=make('wing','主动碳纤尾翼|Active rear wing','carbon',shell(42,16,wingPoint,14,true),[0,0,0],[0,1280,-526],{parent:pivot,mate:'Revolute',blockedBy:['endplate-L','endplate-R']})
  wing.add(pipe(ridge(0,1,along=>wingPoint(along,0)),5),'dark')
  for(const side of [-1,1]){
    const key=side>0?'L':'R'
    make('endplate-'+key,'尾翼端板|Wing end fence','carbon',plate([[-102,-17],[-92,39],[104,34],[154,12],[119,-18]],8,3,'x'),[side*917,22,0],[side*566,1280,-526],{parent:pivot})
    const post=make('post-'+key,'翼面液压立柱|Wing pylon','carbon',plate([[-135,0],[-50,136],[48,156],[69,131],[38,121],[-1,0]],21,4,'x'),[side*477,685,-2073],[side*150,960,-421],{blockedBy:['wing']})
    post.add(ring(20,8,27,'x'),'silver',[0,155,13])
    const base=vec([side*447,689,-1990]),tip=vec([side*447,-12,-79])
    const ram=make('wing-actuator-'+key,'尾翼调角作动器|Wing pitch ram','steel',pin(11,1,'y'),base.toArray(),[side*280,760,-414],{mate:'Prismatic'})
    ram.add(pin(16,.55,'y'),'dark',[0,-.225,0]);model.wingRams.push({ram,base,tip})
  }
  model.wing=pivot
}

function fascia(make){
  const rear=make('tail','后保险杠骨架|Rear fascia','white',null,[0,0,0],[0,126,-970])
  const front=make('nose','前保险杠|Front fascia','white',null,[0,0,0],[0,143,1040])
  const frontLip=make('splitter','碳纤维前唇|Carbon splitter','carbon',shell(64,10,(across,depth)=>{
    const width=across*2-1
    return [width*936,145+width**4*23+18*(1-depth),mix(1920,2300-124*width**2-93*width**10,depth)]
  },22,true),[0,0,0],[0,-268,831])
  const rearSurface=(width,depth)=>{
    const top=Math.abs(width)*865,point=top<520?middle(-2220,width*865/520):contour(Math.sign(width),-2220,Math.min(1,(top-520)/345))
    return [point[0],mix(point[1],544+width**2*6,depth),-2220-14*Math.sin(pi*depth)+68*width**6*depth]
  }
  rear.add(shell(64,6,(across,depth)=>rearSurface(across*2-1,depth),5))
  rear.add(slab(1645,293,27,72,5),'mesh',[0,425,-2156])
  rear.add(pipe(ridge(-1,1,width=>[width*801,308+97*width**4,-2214+65*width**4]),32),'white')
  rear.add(pipe(ridge(-1,1,width=>[width*740,547-18*width**2,-2228+78*width**4]),27),'carbon')
  const nosePoint=(width,depth)=>{
    const angle=Math.abs(width),point=angle*770<435?middle(2240,width*770/435):contour(Math.sign(width),2240,(angle*770-435)/335)
    return [mix(point[0],width*842,depth),mix(point[1],276+Math.sin(angle*pi)*42,depth),2240+18*Math.sin(pi*depth)-depth*108*angle**3]
  }
  front.add(shell(62,6,(across,depth)=>nosePoint(across*2-1,depth),5))
  front.add(slab(1618,168,25,68,5),'mesh',[0,242,2151])
  front.add(pipe(ridge(-1,1,width=>[width*784,169+54*width**4,2230-80*width**4]),21),'white')
  front.add(plate([[-26,0],[0,-42],[26,0],[0,9]],6,2),'gold',[0,410,2138],[-1.25,0,0])
  for(const side of [-1,1]){
    const key=side>0?'L':'R'
    const grille=make('led-'+key,'光导尾灯|Rear light blade','red',pipe(ridge(.24,.94,width=>[side*width*865,549-17*width**2,-2252+89*width**5]),7),[0,0,0],[side*370,80,-1240])
    grille.add(pipe(ridge(.39,.91,width=>[side*width*865,527-12*width**2,-2246+90*width**5]),3.2),'red')
    rear.add(shell(16,18,(across,depth)=>{
    const edge=sidePanel(side,-2220,depth)
      return [mix(edge[0],side*(706-149*Math.sin(pi*depth)),across),mix(edge[1],535-308*depth,across),mix(-2220,-2198,across)-32*Math.sin(pi*across)]
    },6,side<0))
    rear.add(pipe([[side*797,548,-2187],[side*704,469,-2222],[side*749,273,-2219],[side*812,216,-2150]],23),'white')
    front.add(shell(14,14,(across,depth)=>{
      const edge=sidePanel(side,2240,depth)
      return [mix(edge[0],side*(713-86*Math.sin(pi*depth)),across),mix(edge[1],354-155*depth,across),mix(2240,2155,across)+18*Math.sin(pi*across)]
    },5,side>0))
    front.add(pipe([[side*431,330,2220],[side*458,294,2234],[side*505,175,2220]],23),'white')
    frontLip.add(shell(22,5,(along,depth)=>[side*mix(787,913,depth),mix(286,185,along)+depth*43,1960+210*along-62*depth],8),'carbon')
    const lampPoint=(along,across)=>{
      const station=mix(1825,2151,along),width=.39+.14*along+across*.225*Math.sin(Math.PI*along)**.62
      const point=contour(side,station,width)
      point[1]+=7;return point
    }
    const lamp=make('lamp-'+key,'矩阵式前大灯|Matrix headlamp','black',shell(34,14,(along,across)=>lampPoint(along,across*2-1),4,side<0),[0,0,0],[side*518,535,730])
    for(const line of [-.69,.62])lamp.add(pipe(ridge(.1,.94,along=>add(lampPoint(along,line),[0,5,0])),4.6),'lamp')
    for(let index=0;index<4;index++)lamp.add(pipe(ridge(-.33,.33,width=>add(lampPoint(.27+index*.13,width),[0,6,0]),6),5,8),'bright')
  }
}

export function buildBody(model){
  const make=model.factory('aero_bodywork',1)
  model.doors={};model.wingRams=[]
  for(const side of [-1,1]){
    const key=side>0?'L':'R'
    for(const front of [true,false]){
      const station=front?1350:-1350,radius=front?388:387,hub=front?346:357
      const geo=front?panel(side,818,2240):panel(side,-2220,-552)
      const fender=make((front?'fender-':'quarter-')+key,front?'前轮拱翼子板|Front fender':'后宽体翼子板|Rear quarter','white',geo,[0,0,0],[side*763,620,front?349:-457])
      const archEdge=(along,depth)=>{
        const angle=pi*along,coord=station+radius*Math.cos(angle),point=sidePanel(side,coord,1)
        return [point[0]-side*depth*47,hub+(radius+depth*7)*Math.sin(angle),coord+depth*7*Math.cos(angle)]
      }
      fender.add(shell(80,4,archEdge,3,side>0),'carbon')
      fender.add(pipe(ridge(0,1,amount=>archEdge(amount,0),75),4.2,80),'white')
      const liner=make((front?'front-liner-':'rear-liner-')+key,'轮罩衬板|Wheel arch liner','rubber',grid(48,6,(along,depth)=>{
        const angle=along*pi,clearance=radius+(front?14:9)
        return [side*mix(front?763:663,918,depth),hub+Math.sin(angle)*(front?392:clearance),station+Math.cos(angle)*clearance]
      }),[0,0,0],[side*574,432,front?218:-215])
      for(const end of [-1,1])liner.add(slab(305,189,8,7,3),'black',[side*752,254,station+end*(radius+11)])
      const lining=Array.from({length:49},(_,index)=>[(radius+8)*Math.cos(pi*index/48),hub+Math.sin(pi*index/48)*(radius+8)])
      if(!front)liner.add(plate([...lining,[-radius-8,192],[radius+8,192]],6,1,'x',[[0,hub,201]]),'rubber',[side*642,0,station])
      else liner.add(plate([[-389,190],[-389,522],[-142,581],[155,515],[389,407],[389,190]],6,1,'x',[[0,hub,128]]),'rubber',[side*528,0,station])
    }
    const sill=make('sill-'+key,'碳纤维侧裙|Carbon side blade','carbon',shell(39,7,(along,depth)=>{
      const station=mix(-954,950,along)
      return [side*(701+depth*(235-32*Math.sin(along*pi))),152+19*(1-depth)+37*Math.sin(along*pi)**4+91*(1-smooth(along*4))*depth,station]
    },24,side<0),[0,0,0],[side*782,-261,0])
    sill.add(pipe(ridge(-920,876,station=>[side*(936-36*Math.cos(station*.0016)),154,station]),9),'dark')
    const intake=make('intake-'+key,'侧进气导流片|Side air blade','carbon',shell(24,8,(along,depth)=>{
      const station=mix(-918,-271,along),position=sidePanel(side,station,.42+depth*.57)
      return [side*(mix(930,803,smooth(along))+depth*25),mix(342-157*along,176,depth),station]
    },6,side<0),[0,0,0],[side*1008,-58,-81])
    intake.add(plate([[-927,209],[-814,337],[-590,278],[-331,184]],15,7,'x'),'mesh',[side*805,0,0])
    doors(model,make,side,key)
  }
  glazing(make,model);aero(model,make);fascia(make)
}
