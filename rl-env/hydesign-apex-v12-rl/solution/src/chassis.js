import {plate,slab,rod,pipe,pin,ring,shell,fastener,rad,pi,tau,mix,ball} from './geometry.js'
import {frame} from './assembly.js'

export function buildChassis(model){
  const make=model.factory('monocoque_chassis',5)
  const tub=make('tub','碳纤维单体壳浴盆|Carbon survival cell','carbon',plate([[-643,-517],[-722,-234],[-684,588],[-526,932],[526,932],[684,588],[722,-234],[643,-517]],46,10,'y'),[0,197,0],[0,-177,0],{local:[0,-89,0],blockedBy:['bulkhead','floor','frame-front','frame-rear']})
  for(const side of [-1,1]){
    const key=side>0?'L':'R'
    tub.add(plate([[-521,19],[-518,426],[-451,313],[-364,125],[-231,81],[539,78],[746,221],[819,237],[818,20]],77,14,'x'),'carbon',[side*680,0,0])
    const rail=make('longeron-'+key,'碳纤维纵梁|Carbon longitudinal','carbon',slab(88,115,2580,22,5),[side*496,231,0],[side*458,-470,0],{local:[side*322,-252,0]})
    rail.add(slab(60,28,2274,8,4),'dark',[0,69,0])
    const crash=make('crash-'+key,'前吸能盒|Front crush structure','silver',slab(186,134,381,21,5),[side*405,290,1775],[side*324,-325,728],{local:[side*223,0,437]})
    for(let index=0;index<6;index++)crash.add(slab(193,140,9,21,2),'steel',[0,0,-150+index*59])
  }
  const bulkhead=make('bulkhead','隔热防火墙|Rear firewall','carbon',plate([[-716,190],[-701,751],[-510,996],[510,996],[701,751],[716,190]],42,8),[0,0,-536],[0,419,-372],{local:[0,298,-217]})
  bulkhead.add(slab(864,184,13,42,5),'glass',[0,836,28])
  for(const side of [-1,1]){
    const cowl=make('bay-'+side,'机舱碳纤维护围|Engine bay shroud','carbon',plate([[-2010,253],[-1960,606],[-1640,691],[-1360,739],[-1068,768],[-564,787],[-562,277]],18,5,'x'),[side*484,0,0],[side*598,384,-151],{local:[side*461,199,-102]})
    cowl.add(plate([[-1991,414],[-1821,669],[-936,796],[-601,773],[-564,644],[-564,419]],111,4,'x'),'black',[side*59,0,0])
    for(let index=0;index<7;index++)cowl.add(slab(111,55,10,13,3,'y'),'steel',[side*53,689+index*17,-1726+index*128],[-.20,0,0])
    cowl.add(pipe([[0,696,-1625],[-side*94,729,-1429],[-side*122,720,-992],[-side*71,766,-611]],20,40),'silver')
    for(let index=0;index<7;index++)cowl.add(fastener(9,'y'),'bright',[0,695+index*13,-1640+index*152])
  }
  const floor=make('floor','平整底板|Flat undertray','carbon',plate([[-565,-1709],[-590,-995],[-859,-901],[-867,878],[-552,953],[-522,1693],[-780,1821],[-753,2082],[753,2082],[780,1821],[522,1693],[552,953],[867,878],[859,-901],[590,-995],[565,-1709]],29,5,'y'),[0,135,0],[0,-915,0],{local:[0,-534,0]})
  for(const side of [-1,1])for(let index=0;index<8;index++){
    const id=`floor-lock-${index}-${side}`
    make(id,'底板沉头紧固件|Undertray screw','steel',fastener(8,'y').rotateX(pi),[side*473,118,1470-index*420],[0,-1050,0],{category:'fastener',mate:'Screw',local:[0,-690,0]})
    floor.info.blockedBy.push(id)
  }
  for(const front of [true,false]){
    const key=front?'front':'rear',station=front?1350:-1350
    const subframe=make('frame-'+key,front?'前悬架副车架|Forward subframe':'动力副车架|Rear subframe','silver',null,[0,0,station],[0,-389,front?698:-698],{local:[0,-188,front?599:-599]})
    for(const side of [-1,1]){
      for(const longitudinal of [-1,1]){
        subframe.add(rod([side*292,230,longitudinal*190],[side*361,463,longitudinal*130],28,12),'silver')
        subframe.add(rod([side*358,463,longitudinal*130],[side*392,515,0],23,12),'steel')
      }
      subframe.add(rod([side*296,228,-289],[side*296,228,289],30,12),'silver')
      const tower=make('tower-'+key+side,'摇臂塔座|Suspension turret','dark',plate([[-127,-35],[127,-35],[77,56],[-47,56]],65,5,'x',[[0,17,23]]),[side*373,front?509:481,station],[side*373,547,front?334:-334],{local:[side*234,304,front?297:-297]})
      tower.add(ring(25,12,73,'x'),'gold',[0,17,0])
    }
    for(const sign of [-1,1])subframe.add(slab(759,46,57,11,4),'dark',[0,214,sign*279])
  }
  make('front-crash','前防撞横梁|Front impact beam','dark',pipe([[-692,254,1854],[-427,266,1961],[0,263,2003],[427,266,1961],[692,254,1854]],47,32,10),[0,0,0],[0,-248,813])
  make('rear-crash','后防撞横梁|Rear impact beam','dark',slab(1450,90,75,18,6),[0,317,-1996],[0,-425,-648])
  const diffuser=make('diffuser','文丘里扩散器|Venturi diffuser','carbon',shell(44,21,(across,depth)=>{
    const width=across*2-1
    return [width*mix(535,872,depth),144+depth**1.7*(131-57*width**2)+12*Math.sin(width*pi*3),mix(-1645,-2259+78*width**4,depth)]
  },16),[0,0,0],[0,-546,-845],{stage:1,local:[0,-371,-491]})
  for(let fin=-3;fin<=3;fin++)diffuser.add(plate([[-2249,141],[-2244,252-Math.abs(fin)*10],[-1748,144],[-1778,128]],15,4,'x'),'carbon',[fin*223,0,fin**2*7])
}

export function buildCockpit(model){
  const make=model.factory('cockpit_interior',4)
  for(const side of [-1,1]){
    const key=side>0?'L':'R',center=side*363
    const bucket=make('bucket-'+key,'碳纤维桶椅|Carbon racing bucket','carbon',shell(26,30,(across,along)=>{
      const width=across*2-1,shoulder=Math.sin(along*pi)
      return [width*(148+108*shoulder**1.6),along*617+45,160*width**2*shoulder-along*174]
    },19),[center,254,-194],[side*416,1112,-37],{local:[side*343,478,0],blockedBy:['seat-pad-'+key,'seat-back-'+key]})
    bucket.add(slab(440,519,67,112,14,'y'),'carbon',[0,26,234])
    const pad=make('seat-pad-'+key,'座椅坐垫|Seat cushion','leather',slab(358,451,84,92,19,'y'),[center,342,47],[side*685,1185,251],{local:[side*435,693,162]})
    const back=make('seat-back-'+key,'座椅靠背|Seat backrest','leather',slab(345,444,87,106,18),[center,551,-227],[side*663,1445,-152],{local:[side*455,782,-130]})
    back.node.rotation.x=-.27
    back.add(slab(267,180,89,65,18),'leather',[0,246,-8])
    for(const sign of [-1,1]){
      pad.add(ball(49,62,213),'rubber',[sign*168,29,2]);back.add(ball(58,210,70),'rubber',[sign*165,0,36])
      back.add(slab(95,29,18,12,4),'black',[sign*81,149,44]);back.add(slab(84,19,20,9,3),'dark',[sign*81,149,46])
      back.add(pipe([[sign*123,-165,56],[sign*104,1,59],[sign*104,105,58]],3),'gold')
      const rail=make('seat-rail-'+key+sign,'座椅滑轨|Seat slider','silver',slab(33,24,531,5,2),[center+sign*156,236,0],[side*262,495,sign*177],{local:[side*172,206,sign*97],mate:'Prismatic',blockedBy:[bucket.id]})
      for(const offset of [-212,212])rail.add(fastener(9,'y'),'steel',[0,15,offset])
    }
  }
  const dash=make('dash','全液晶仪表台罩|Instrument binnacle','rubber',slab(1280,245,134,89,22,'y'),[0,597,767],[0,1036,706],{local:[0,559,429]})
  dash.add(slab(414,201,121,42,12),'carbon',[338,37,-109]);dash.add(slab(381,158,14,32,5),'screen',[338,37,-176])
  for(let index=0;index<20;index++)dash.add(slab(8,16+index*1.7,5,3,1),index>15?'accent':'silver',[496-index*16,54,-185])
  for(const offset of [-506,-103,543])dash.add(ring(42,34,65),'silver',[offset,-25,-124])
  const tunnel=make('console','碳纤维中央通道|Centre console','carbon',slab(197,1127,219,58,12,'y'),[0,331,129],[0,747,244],{local:[0,374,215]})
  tunnel.add(slab(149,438,15,53,4,'y'),'dark',[0,117,58])
  for(let index=0;index<6;index++)tunnel.add(pin(14,14,'y'),index?'bright':'accent',[0,128,-78+index*48])
  const lever=make('shift','换挡选择器|Drive selector','steel',pin(12,109,'y'),[0,479,336],[0,1030,118],{local:[0,612,28]})
  lever.add(ball(41,42,49),'gold',[0,57,0])
  const columnBase=frame(model.datums.cockpit_interior,'column angle',[348,609,396]);columnBase.rotation.x=.39
  const pivot=model.pivot(columnBase,'steering-column-axis',[0,0,0],[0,0,1],[-6,6]);model.steeringWheel=pivot
  make('column','转向柱|Steering column','steel',pin(23,395),[0,0,196],[0,0,-494],{parent:pivot,mate:'Revolute',category:'shaft',local:[0,0,-278]})
  const rim=Array.from({length:40},(_,index)=>[Math.sin(index*tau/40)*165,Math.max(-131,158*Math.cos(index*tau/40)),0])
  const wheel=make('steering-wheel','平底赛车方向盘|Flat-bottom steering wheel','carbon',pipe(rim,18,90,14,true),[0,0,0],[0,0,-804],{parent:pivot,local:[0,0,-438],mate:'Revolute'})
  wheel.add(plate([[-149,14],[-80,30],[80,30],[149,14],[143,-19],[63,-31],[20,-129],[-20,-129],[-63,-31],[-143,-19]],27,4),'dark')
  wheel.add(pin(46,34),'black');wheel.add(pin(22,5),'gold',[0,0,-19]);wheel.add(slab(22,14,37,4,2),'gold',[0,156,0])
  for(const side of [-1,1]){
    make('paddle-'+side,'换挡拨片|Shift paddle','silver',slab(28,151,7,12,2),[side*112,18,36],[side*166,0,-661],{parent:pivot,local:[side*115,0,-344]})
    for(const coord of [0,1,2])wheel.add(pin(8,7),coord?'steel':'accent',[side*(61+coord*19),4,-18])
  }
  for(let index=0;index<3;index++){
    const pedal=make('pedal-'+index,['离合踏板|Clutch pedal','制动踏板|Brake pedal','油门踏板|Accelerator pedal'][index],'silver',slab(67,124,14,15,3),[451-110*index,329,861],[(1-index)*282,450,642],{local:[(1-index)*141,207,327]})
    pedal.node.rotation.x=.32;pedal.add(rod([0,0,9],[0,144,96],12),'steel')
    for(let cut=-2;cut<=2;cut++)pedal.add(slab(47,7,3,3,1),'rubber',[0,cut*19,-9])
  }
}
