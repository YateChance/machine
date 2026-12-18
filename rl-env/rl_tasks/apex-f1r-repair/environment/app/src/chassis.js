import * as THREE from 'three'
import { machined,mount,step } from './assembly.js'
import { box,beam,circle,curve,cylinder,loftZ,loop,ring,roundedProfile,skin,turn } from './geometry.js'
import { defineSockets } from '../templates/kit/hs/assembly.js'

const sides=[-1,1]
const loft=sections=>loftZ(sections.map(([depth,across,up,width,height,radius])=>[depth,roundedProfile(width,height,radius,across,up)]))
const octagon=(side,width,base,top,inside,lip=30)=>[
  [inside,base],[width-35,base],[width-12,base+20],[width,base+53],[width,top-lip],
  [width-3,top-lip*.54],[width-11,top-lip*.2],[width-23,top],[inside+15,top],[inside+4,top-4],[inside,top-14]
].map(([across,up])=>[across*side,up])
const sectionShell=(spec,profile)=>skin(spec.map(([depth,...values])=>profile(...values).map(([across,up])=>[across,up,depth])))
function nose(model,add) {
  const coordinates=[
    [2176,199,184,535],[2280,192,175,509],[2400,175,159,466],[2520,157,143,412],
    [2660,137,123,345],[2790,120,105,282],[2900,104,88,225],[2970,94,78,196],[3000,84,76,185],[3015,67,78,175],[3020,48,90,159]
  ]
  const front=add('nose','Progressive crush structure',step(0,0,340,.29,.77))
  const divide=(low,high)=>low+(high-low)*.29
  mount(front,loft(coordinates.map(([depth,width,low,high])=>[depth,0,(low+divide(low,high))/2,width*1.96,divide(low,high)-low,29])),'carbon')
  mount(front,loft(coordinates.map(([depth,width,low,high])=>[depth,0,divide(low,high)+5,width*1.97,10,4])),'red')
  mount(front,loft(coordinates.map(([depth,width,low,high])=>[depth,0,(high+divide(low,high)+10)/2,width*2,high-divide(low,high)-10,Math.min(56,width*.45)])),'pearl')
  for (const side of sides) {
    mount(front,curve(coordinates.slice(0,-1).map(([depth,width,low,high])=>[side*(width-1),divide(low,high)+9,depth]),2.1,38,8),'red')
    for (const [depth,width,low,high] of coordinates.slice(1,6)) {
      mount(front,ring(5.6,2.1,1.5,'y',24,.4),'steel',[side*54,high+.2,depth],[-.37,0,0])
      mount(front,cylinder(2.1,1,'y',6),'graphite',[side*54,high+.2,depth],[-.37,0,0])
    }
  }
  const cap=add('front-bulkhead','Carbon front bulkhead',step(0,0,105,.45,.82))
  mount(cap,loft([[2155,0,360,376,327,35],[2175,0,360,376,327,35]]),'graphite')
  for (const side of sides) {
    const spine=add(`crash-rail-${side===1?'L':'R'}`,'Front impact spar',step(-side*58,0,32,.69,1))
    mount(spine,box(21,132,205,7),'carbon',[side*176.5,364,2052])
  }
  for (const high of [false,true]) {
    const part=add(high?'front-cowl':'front-keel',high?'Front monocoque crown':'Twin-skin front keel',[[.6,.89,0,high?39:-32,0],[.9,1,0,0,9]],[0,360,1800])
    mount(part,machined(high?'cowl':'keel'),high?'pearl':'carbon')
    if (high) for (const side of sides) {
      mount(part,box(3,9,605,1.3),'red',[side*201,14,70])
      for (const depth of [-260,260]) mount(part,cylinder(6,2,'y',12),'titanium',[side*119,176.8,depth])
    }
  }
}

function tub(add) {
  const pan=add('tub-base','Survival cell lower laminate',step(0,0,0))
  const widths=[[-515,329,92],[-430,338,92],[-255,341,92],[0,340,92],[225,331,92],[416,309,92],[571,286,92],[820,265,92],[1090,237,92],[1230,219,113],[1424,199,184]]
  mount(pan,loft(widths.map(([depth,width,base])=>[depth,0,base+21,width*2-10,42,17])),'carbon')
  const aft=add('firewall','Rear structural firewall',step(0,200,0,.5,.9))
  mount(aft,loft([[-515,0,378,596,485,45],[-462,0,378,600,485,45]]),'carbon')
  mount(aft,box(384,158,38,10),'graphite',[0,525,-442])
  for (const side of sides) {
    const shell=add(`tub-${side>0?'L':'R'}`,'Sculpted side intrusion cell',step(side*194,6,0,.52,.95))
    const sections=[[-461,336,135,620,207],[-410,339,135,620,207],[-263,341,135,620,207],[-155,342,135,607,211],[40,339,135,574,213],[205,332,135,553,211],[350,319,135,548,201],[465,302,135,550,187],[574,286,135,547,174],[820,265,135,528,163],[1090,237,135,504,151],[1230,219,156,487,143],[1424,199,227,471,132]]
    mount(shell,sectionShell(sections,(width,base,top,inside)=>octagon(side,width,base,top,inside)),'pearl')
    mount(shell,sectionShell(sections,(width,base,top,inside)=>roundedProfile(3.6,14,1.5,side*(width+1.75),base+76,2)),'red')
    mount(shell,sectionShell(sections,(width,base,top,inside)=>roundedProfile(3,36,1.45,side*(width+.8),base+50,2)),'carbon')
    mount(shell,sectionShell(sections.slice(0,9),(width,base,top,inside)=>roundedProfile(11,31,5,side*(inside+.5),top-21,3)),'graphite')
    mount(shell,sectionShell(sections.slice(0,9),(width,base,top,inside)=>roundedProfile(5,top-base-38,2.4,side*(inside-1.9),(top+base-33)/2,3)),'carbon')
    mount(shell,sectionShell(sections.slice(0,8),(width,base,top,inside)=>roundedProfile(5,3,1.4,side*(inside+10),top-1,2)),'red')
    for (const index of [0,2,4,6,8,10]) {
      const [depth,width,base,top,inside]=sections[index]
      mount(shell,cylinder(4.8,2.6,'x',12),'steel',[side*(width+.4),top-64,depth+2])
    }
  }
  const shoulder=add('forward-deck','Cockpit forward coaming',step(0,245,0,.48,.9))
  const canopy=[[433,0,583,353,65,23],[455,0,584,408,67,24],[520,0,582,509,68,27],[575,0,581,532,67,26],[820,0,562,498,66,26],[1090,0,537,454,64,25],[1230,0,520,420,64,26],[1424,0,503,388,64,28]]
  mount(shoulder,loft(canopy),'pearl')
  for (const side of sides) {
    mount(shoulder,curve(canopy.map(([depth,across,up,width])=>[side*(width/2-2),up+8,depth]),3.4,42,8),'red')
    mount(shoulder,cylinder(4,43,'y',12),'steel',[side*42,596,690])
  }
  mount(shoulder,beam([0,602,887],[0,788,904],2.3,12),'graphite')
  mount(shoulder,cylinder(12,8,'y',20),'titanium',[0,590,887])
  const bulkhead=add('pedal-bulkhead','Pedal box bulkhead',step(0,31,0,.75,1))
  mount(bulkhead,box(258,149,28,12),'carbon',[0,286,1380])
  for (const side of sides) {
    const treadle=add(side>0?'throttle':'brake-pedal',side>0?'Throttle pedal':'Brake pedal',step(side*24,0,-119,.51,.93))
    mount(treadle,machined('pedal'),'titanium',[side*65,322,1270],[-.13,0,0])
    mount(treadle,beam([side*65,276,1283],[side*65,247,1362],10),'steel')
    mount(treadle,cylinder(17,45,'x',26),'graphite',[side*65,246,1348])
  }
}

function cockpit(model,add) {
  const seat=add('bucket','Contoured carbon seat',step(0,151,0,.56,.95))
  const spine=[[-418,418,154],[-393,387,171],[-351,341,185],[-305,279,164],[-247,226,159],[-162,174,162],[-70,158,166],[93,160,170],[203,182,158],[314,215,129]]
  mount(seat,sectionShell(spine,(base,width)=>{
    const rim=[[0,0],[width*.62,2],[width*.82,14],[width,62],[width,81],[width-13,81],[width*.76,32],[width*.61,21],[0,18]]
    return [...rim,...rim.slice(1,-1).reverse().map(([across,up])=>[-across,up])].map(([across,up])=>[across,base+up])
  }),'carbon')
  mount(seat,box(210,23,181,9),'black',[0,146.2,-13])
  for (const side of sides) {
    const belt=add(`harness-${side>0?'L':'R'}`,'Shoulder and lap harness',step(side*27,308,9,.38,.9))
    mount(belt,skin(spine.slice(0,7).map(([depth,base],index)=>roundedProfile(43,7,3,side*(index<3?74:74-(index-2)*7),base+25.3,3).map(([across,up])=>[across,up,depth]))),'strap')
    mount(belt,curve([[side*126,223,-40],[side*99,201,-28],[side*36,194,-28]],()=>roundedProfile(38,6,2),14,12,[0,0,1]),'strap')
    mount(belt,box(48,10,21,3),'titanium',[side*74,306,-292],[.76,0,0])
  }
  const buckle=add('buckle','Six-point rotary buckle',step(0,410,0,.28,.72))
  mount(buckle,cylinder(35,14,'y',24),'titanium',[0,193,-44])
  mount(buckle,cylinder(26,9,'y',32),'lockRed',[0,204,-44])
  mount(buckle,box(39,6,10,3),'steel',[0,210,-44])
  const cushion=add('headrest','Impact foam head surround',step(0,352,0,.32,.84))
  mount(cushion,box(349,113,81,26,3),'black',[0,568,-382])
  for (const side of sides) mount(cushion,loft([[-390,side*171,566,60,107,22],[-298,side*171,577,60,91,24],[-202,side*169,578,61,76,23],[-151,side*170,561,52,54,20]]),'black')
  const hoop=add('roll-hoop','Primary rollover arch',step(0,488,-96,.25,.8))
  mount(hoop,curve([[-124,631,-487],[-116,763,-503],[-84,889,-521],[-48,923,-526],[0,928,-526],[48,923,-526],[84,889,-521],[116,763,-503],[124,631,-487]],()=>circle(26,24,32),54,24,[0,0,1]),'titanium')
  for (const sign of sides) {
    mount(hoop,beam([sign*173,632,-488],[sign*49,897,-507],19),'carbon')
    mount(hoop,box(99,14,51,5),'steel',[sign*138,628,-488])
  }
  mount(hoop,beam([-89,857,-516],[89,857,-516],13),'graphite')
}

function halo(model) {
  const add=(suffix,name,path,position)=>model.part(model.root,'halo_assembly',`halo-${suffix}`,name,path,position)
  const crown=add('crown','Titanium halo crown',step(0,735,0,.12,.74))
  const half=[[0,763,552],[109,763,536],[211,760,475],[271,754,372],[289,747,244],[291,738,66],[282,719,-143],[270,701,-264],[266,671,-319]]
  const rail=[...half.slice(1).reverse().map(([across,up,depth])=>[-across,up,depth]),...half]
  mount(crown,curve(rail,index=>circle(23+8*Math.pow(Math.abs(index/88-.5)*2,5),26,29),88,26,[0,1,0]),'weave')
  for (const side of sides) {
    const shoe=skin([[640,74,58,-326],[648,73,58,-326],[661,65,57,-325],[676,59,51,-319],[689,56,37,-309]].map(([up,width,depth,along])=>roundedProfile(width,depth,16,266*side,along,4).map(([across,forward])=>[across,up,forward])))
    mount(crown,shoe,'weave')
  }
  const post=add('pillar','Tapered central halo pillar',step(0,370,0,.28,.77))
  mount(post,skin([[619,482,36,47],[635,493,29,41],[690,518,17,32],[725,536,16,28],[740,547,18,25]].map(([up,depth,width,span])=>circle(width,28,span).map(([across,along])=>[across,up,depth+along]))),'weave')
  mount(post,box(89,5,118,2),'graphite',[0,620,501])
  for (const side of sides) for (const depth of [455,545]) mount(post,cylinder(6.5,4,'y',6),'titanium',[side*35,624,depth])
  for (const side of sides) {
    const id=side===1?'L':'R'
    const flange=add(`foot-${id}`,'Rear halo mounting flange',step(0,195,0,.5,.93),[side*266,627.5,-326])
    mount(flange,machined('haloPad'),'titanium')
    mount(flange,box(77,5,62,2,2),'carbon',[0,9.5,1])
    defineSockets(flange,{seat:{pos:[0,-7,0],normal:[0,-1,0]}})
    for (const sign of sides) {
      const pin=add(`stud-${id}-${sign===1?'F':'R'}`,'Halo sleeve bolt',[[.29,.6,0,224,0],[.6,.87,0,63,sign*73]],[side*266,627.5,-326+sign*44])
      mount(pin,cylinder(8,15.2,'y',24),'steel',[0,.42,0])
      mount(pin,ring(12.2,8.2,3,'y',28,.5),'bronze',[0,8.4,0])
      mount(pin,cylinder(11,8,'y',6),'steel',[0,14,0])
      mount(pin,cylinder(6,1,'y',6),'black',[0,18,0])
    }
  }
}

function steering(model) {
  const add=(suffix,name,path,position,rotation)=>model.part(model.root,'steering_cockpit',suffix,name,path,position,rotation)
  const rack=add('rack','Transverse steering rack',step(0,0,102,.89,1),[0,360,1688])
  mount(rack,ring(22,10.5,362,'x',44),'steel')
  mount(rack,box(91,58,59,9),'graphite',[0,0,-2])
  const bar=add('steer-bar','Steering rack shaft',step(0,0,49,.89,1),[0,360,1688])
  for (const side of sides) {
    mount(bar,cylinder(10,111,'x',28),'titanium',[side*237,0,0])
    mount(bar,cylinder(7.8,19,'x',24),'titanium',[side*300,0,0])
    mount(bar,new THREE.SphereGeometry(10.6,20,12),'bronze',[side*310,0,0])
    const sleeve=add(`boot-${side>0?'L':'R'}`,'Steering rack bellows',step(side*122,0,0,.62,.91),[side*203,360,1688],[0,side>0?0:Math.PI,0])
    mount(sleeve,turn([[0,11],[0,20],...loop(9,index=>[[index*9+1,18],[index*9+3,22],[index*9+5,22],[index*9+8.5,16]]).flat(),[83,15],[83,11]],'x',32),'rubber')
    mount(sleeve,ring(22,16,5,'x',32,.8),'titanium',[3,0,0])
    model.bindings.push(kin=>{sleeve.scale.x=1+side*kin.rack/88})
  }
  const shaft=add('column','Steering column and spline',step(0,28,-40,.63,.98))
  mount(shaft,beam([0,398,1657],[0,467,387],13),'carbon')
  mount(shaft,cylinder(27,66,'z',32),'bronze',[0,464,415])
  mount(shaft,beam([0,360,1637],[0,400,1637],18),'steel')
  const steering=add('butterfly','Carbon butterfly wheel',step(0,145,-156,.29,.77),[0,469,349],[.12,0,0])
  mount(steering,machined('steering'),'weave')
  mount(steering,cylinder(32,19,'z',32),'steel',[0,0,19.7])
  mount(steering,box(118,65,10,5),'graphite',[0,1,-14])
  mount(steering,box(103,53,4,1.9),'glass',[0,1,-20])
  for (const side of sides) {
    mount(steering,curve([[side*131,-65,0],[side*146,-32,-3],[side*143,30,-2],[side*133,58,0]],16,20,14),'rubber')
    mount(steering,box(22,95,7,3),'titanium',[side*83,2,23],[0,side*.28,side*.21])
    for (const [index,material] of ['lockRed','gold','lockBlue','silver'].entries()) {
      const across=side*(69+(index%2)*4),up=42-index*26
      mount(steering,cylinder(9,6,'z',24),'steel',[across,up,-12])
      mount(steering,cylinder(7,8,'z',18),material,[across,up,-17])
    }
    for (const across of [27,54]) mount(steering,cylinder(10,11,'z',12),across===27?'lockBlue':'lockRed',[across*side,-43,-16])
  }
  for (let index=-7;index<=7;index++) mount(steering,box(5.1,4.4,3,1),Math.abs(index)>4?'ledRed':'ledMint',[index*7.5,43,-12])
  model.bindings.push(kin=>{bar.position.x=kin.rack;steering.rotation.z=kin.handwheel})
}

export function chassis(model) {
  const add=(suffix,name,path,position)=>model.part(model.root,'monocoque',suffix,name,path,position)
  nose(model,add);tub(add);cockpit(model,add);halo(model);steering(model)
}
