import { mount } from './assembly.js'
import { beam, box, circle, curve, cylinder, loftZ, roundedProfile, skin } from './geometry.js'
import { addTo, hand, level, panel, samples, sides, spline, stud } from './aero.js'

const raised=(path,up,across=0,depth=0,start=.28,end=.8)=>[...path,[start,end,across,up,depth]]
const tube=(rows,form)=>skin(rows.map(([depth,...values])=>form(...values).map(([across,up])=>[across,up,depth])))
const oval=(across,up,width,height,exponent=.76)=>circle(1,56).map(([horizontal,vertical])=>[
  across+width*Math.sign(horizontal)*Math.abs(horizontal)**exponent,up+height*Math.sign(vertical)*Math.abs(vertical)**exponent])
const shellStock=(rows,side,thickness)=>panel(rows.map(row=>row.map(([lateral,up,depth])=>[lateral*side,up,depth])),side*thickness)
function fasteners(add,panelMesh,id,path,points) {
  for (const [index,[across,depth]] of points.entries()) {
    const at=(delta,along)=>level(panelMesh,across+delta,depth+along)
    const normal=[at(-2,0)-at(2,0),4,at(0,-2)-at(0,2)]
    const seat=add(`${id}-latch-${index+1}`,'Quarter-turn panel fastener',raised(path,67),[across,at(0,0)+1.37,depth])
    const axis=seat.up.clone().set(...normal).normalize()
    seat.quaternion.setFromUnitVectors(seat.up,axis)
    stud(seat,'y',5.7)
  }
}

function bonnet(model,add) {
  const path=[[0,.18,0,920,0]]
  const cover=add('vanity','Suspension bridge / service cover',path)
  const stations=[[1098,266,604,493],[1220,254,594,492],[1400,254,590,497],[1550,273,613,503],[1658,300,630,516],[1762,332,641,562],[1820,333,640,573],[1900,316,630,530],[2040,267,606,501],[2174,238,579,485]]
  const section=([depth,width,up,low])=>spline([[0,up],[width*.37,up-2],[width*.68,up-8],[width*.83,up-17],[width*.935,up-(up-low)*.38],[width*.99,up-(up-low)*.68],[width,low]],5).map(([across,height])=>[across,height,depth])
  const form=rows=>rows.map(row=>{
    const half=section(row)
    return [...half.slice(1).reverse().map(([across,up,depth])=>[-across,up,depth]),...half]
  })
  const bonnetSurface=mount(cover,panel(form(spline(stations,6)),4.2),'pearl')
  for (const side of sides) {
    for (const depth of [1480,2112]) {
      const low=level(model.registry.get('front-cowl').frame,side*94,depth)
      const high=level(bonnetSurface,side*94,depth,false)
      mount(cover,cylinder(10,high-low,'y',22,13),'carbon',[side*94,(high+low)*.5+.55,depth])
    }
  }
  const latches=sides.flatMap(side=>[1228,1480,2112].map(depth=>[side*94,depth]))
  fasteners(add,bonnetSurface,'vanity',path,latches)
  const fairing=model.parts.filter(item=>item.instanceId.startsWith('vanity'))
  model.bindings.push(kin=>{
    for (const item of fairing) item.frame.position.y=item.datum[1]+kin.vanityOpen*460
  })
  const nosePath=[[0,.18,0,673,0],[.2,.66,0,0,395]]
  const cone=add('ogive','Silver nose fairing',nosePath)
  const noseStations=[[2177,237,578,383],[2260,224,550,342],[2410,202,492,280],[2560,178,424,235],[2720,153,345,192],[2840,134,285,159],[2944,116,232,133],[2995,103,208,124],[3021,81,192,119],[3036,49,173,118],[3041,19,151,121]]
  const noseRows=spline(noseStations,6)
  const noseShape=form(noseRows)
  const face=mount(cone,panel(noseShape,3.8),'pearl')
  for (const side of sides) {
    const rail=noseRows.map(([depth,width,up,low])=>[side*width,low,depth])
    mount(cone,curve(rail,()=>roundedProfile(5,11,2),76,12,[1,0,0]),'red')
    mount(cone,curve(rail.map(([across,up,depth])=>[across-side*3,up-10,depth]),()=>roundedProfile(8,13,3),76,12,[1,0,0]),'carbon')
    for (const depth of [2270,2730,2950]) {
      const across=side*52,low=level(model.registry.get('nose').frame,across,depth)
      const high=level(face,across,depth,false)
      mount(cone,cylinder(8,high-low-7,'y',20),'graphite',[across,(high+low)/2+.1,depth])
    }
  }
  fasteners(add,face,'ogive',nosePath,sides.flatMap(side=>[2270,2730].map(depth=>[side*52,depth])))
  const top=level(bonnetSurface,0,1310)
  const pitot=add('pitot','Pitot-static probe',raised(path,119),[0,top,1310])
  mount(pitot,cylinder(8,5,'y',22,6),'steel',[0,3.35,0])
  mount(pitot,beam([0,4,0],[0,82,-16],2.7),'graphite')
  mount(pitot,cylinder(3.7,44,'z',18,2.6),'titanium',[0,82,1])
  mount(pitot,cylinder(2,15,'z',16),'steel',[0,82,29])
}

function mirror(add,side,mesh,path) {
  const label=hand(side),across=side*437,depth=501,base=level(mesh,across,depth)
  const supportPath=raised(path,140)
  const post=add(`mirror-${label}-stay`,'Hollow mirror stay',supportPath)
  mount(post,curve([[across,base+12,depth],[side*462,base+39,depth+2],[side*523,base+56,depth+4],[side*622,base+61,depth+10]],()=>roundedProfile(15,24,7),28,14,[0,0,1]),'weave')
  mount(post,box(32,9,28,4),'carbon',[across,base+5.65,depth],[.103,0,-side*.069])
  const headPath=raised(supportPath,56,side*81,0,.5,.94)
  const housing=add(`mirror-${label}`,'Mirror aero housing',headPath,[side*635,base+95,depth+9])
  mount(housing,loftZ([[-32,185,44],[-20,190,48],[3,187,43],[21,158,28],[32,98,9]].map(([along,width,height])=>[along,roundedProfile(width,height,12,0,0,6)])),'weave')
  const mirror=add(`mirror-${label}-glass`,'Convex mirror insert',raised(headPath,0,0,-82,.65,1),[side*635,base+95,depth-25])
  mount(mirror,box(172,34,2.6,1.2),'mirror')
  const fin=add(`mirror-${label}-wing`,'Mirror edge vane',raised(headPath,0,side*59,0,.63,1),[side*733,base+92,depth+5])
  mount(fin,box(5,57,69,2.4),'carbon')
}

function sidepod(model,add,side) {
  const label=hand(side),id=`pod-${label}`
  const path=[[0,.04,0,26,0],[.04,.17,side*644,0,0],[.17,.32,side*127,334,0]]
  const shell=add(id,'Undercut sidepod / downwash surface',path)
  const rows=spline([
    [-1425,353,432,555,353,381,7],[-1360,350,607,579,334,525,17],[-1270,350,707,600,304,646,28],[-1160,350,742,612,274,682,39],
    [-940,345,773,603,228,641,49],[-722,345,798,603,199,675,45],[-529,349,816,611,179,732,42],[-360,350,831,620,167,746,36],
    [-80,350,846,631,171,751,29],[187,350,849,638,180,747,20],[287,350,844,635,210,741,18],
    [393,349,838,629,295,689,15],[508,346,826,619,357,630,10],[594,343,814,607,384,595,7],[639,339,791,593,410,579,4]
  ],5)
  const form=([depth,inner,outer,top,low,heel,dip])=>{
    const span=outer-inner,drop=top-low
    return spline([[inner,top],[inner+span*.17,top-5],[inner+span*.45,top-dip],[inner+span*.66,top-dip*.52],[inner+span*.8,top-6],[inner+span*.915,top-drop*.056],[outer-9,top-drop*.166],[outer,top-drop*.32],[outer-(outer-heel)*.09,top-drop*.55],[outer-(outer-heel)*.43,top-drop*.81],[heel,low]],4).map(([across,height])=>[across,height,depth])
  }
  const contours=rows.map(form)
  const mesh=mount(shell,shellStock(contours,side,4.2),'pearl')
  const sill=rows.map(([depth,inner,outer,top,low,heel],index)=>[side*heel,low,index===rows.length-1?626:Math.min(depth,625)])
  mount(shell,curve(sill,()=>roundedProfile(8,16,3),88,12,[1,0,0]),'red')
  mount(shell,curve(sill.map(([across,up,depth])=>[across-side*7,up-10,depth]),()=>roundedProfile(14,13,4),88,12,[1,0,0]),'weave')
  const pickup=level(mesh,side*469,0,false)
  const foot=level(model.registry.get(`${label}-header-tank`).frame,side*469,0)
  mount(shell,cylinder(8,pickup-foot-2.4,'y',18),'graphite',[side*469,(pickup+foot)/2+1.2,0])
  const profile=(width,height,up,across=548)=>oval(side*across,up,width,height,.8).map(([lateral,vertical])=>[lateral+side*(vertical-up)*.205,vertical])
  const intake=add(`${id}-inlet`,'Rolled intake lip and diffuser',raised(path,0,0,234),[0,0,0])
  const throat=[[640,223,98,492],[662,214,93,492],[675,194,78,492],[676,184,69,492],[667,176,63,492],[640,169,61,492],[640,176,75,492],[640,221,97,492]]
  mount(intake,skin(throat.map(([depth,...parameters])=>profile(...parameters).map(([across,up])=>[across,up,depth])),true),'pearl')
  const duct=add(`${id}-duct`,'Intake carbon throat',raised(path,0,0,-63,.45,.88))
  const rings=[[467,159,55,479],[565,164,60,490],[639,169,61,492],[639,164,56,492],[565,159,55,490],[467,154,50,479]]
  mount(duct,skin(rings.map(([depth,...parameters])=>profile(...parameters).map(([across,up])=>[across,up,depth])),true),'black')
  const screen=add(`${id}-screen`,'Stone guard cassette',raised(path,0,0,-142,.45,.97))
  mount(screen,tube([[458,158,54,479],[466,158,54,479]],profile),'intake')
  for (let index=-9;index<=9;index++) {
    const station=side*(548+index*15),height=80*Math.sqrt(1-(Math.abs(index)/10)**2.6)
    const post=add(`${id}-fin-${index+10}`,'Intake flow straightener',raised(path,0,0,-95,.45,.9))
    mount(post,box(3.8,height,27,1.6),'black',[station,479,480.1],[0,0,-side*.16])
  }
  fasteners(add,mesh,id,path,[-1120,-848,-603,-311,25,265,502].map(depth=>[side*369,depth]))
  mirror(add,side,mesh,path)
}

function engineCover(model,add) {
  const path=[[0,.19,0,1130,0]]
  const lid=add('engine-cover','Power unit spine and engine cover',path)
  const rows=spline([[-2090,170,761,551],[-1910,189,775,558],[-1670,232,806,572],[-1510,296,832,564],[-1426,325,848,557],[-1340,340,864,584],[-1150,341,900,613],[-951,341,937,605],[-755,341,977,603],[-592,341,1000,611],[-502,341,1003,615],[-435,341,979,617]],6)
  const contours=rows.map(([depth,width,top,low])=>{
    const rise=top-low
    const half=spline([[0,top],[.155*width,top-rise*.013],[.294*width,top-rise*.065],[.4*width,top-rise*.179],[.487*width,top-rise*.38],[.57*width,top-rise*.59],[.676*width,top-rise*.78],[.814*width,top-rise*.923],[width,low]],6)
    return [...half.slice(1).reverse().map(([across,up])=>[-across,up]),...half].map(([across,up])=>[across,up,depth])
  })
  const mesh=mount(lid,panel(contours,4),'pearl')
  const pole=level(model.registry.get('roll-hoop').frame,0,-525)
  const underside=level(mesh,0,-525,false)
  mount(lid,cylinder(12,underside-pole,'y',24,13),'graphite',[0,(pole+underside)/2+1,-525])
  const spine=add('shark-fin','Stabiliser fin',raised(path,215))
  const keel=samples(44,ratio=>{
    const depth=-1962+1290*ratio,low=level(mesh,0,depth)+.8
    const high=low+9+Math.sin(ratio*Math.PI)**.85*(152-82*ratio)
    return [depth,low,high]
  })
  mount(spine,skin(keel.map(([depth,low,high])=>[[-4,low],[-2.1,high],[2.1,high],[4,low]].map(([across,up])=>[across,up,depth]))),'pearl')
  mount(spine,curve(keel.map(([depth,low,high])=>[0,high,depth]),()=>roundedProfile(5.5,10,2),64,12,[1,0,0]),'red')
  for (const side of sides) {
    const label=hand(side)
    const region=(depth,offset)=>samples(20,fraction=>{
      const across=side*(199+122*fraction)
      return [Math.abs(across),level(mesh,across,depth)+offset,depth]
    })
    const framePath=raised(path,96,side*104,0,.26,.62)
    const frame=add(`vent-${label}`,'Recessed carbon louvre surround',framePath)
    const laminate=(sections,wall)=>panel(sections.map(row=>row.map(([across,up,depth])=>[across*side,up,depth])),wall,true)
    const opening=samples(60,index=>region(-1220+598*index,3.2))
    mount(frame,laminate(opening,1.9),'graphite')
    for(let index=0;index<10;index++) {
      const depth=-1205+58*index
      const blade=add(`vent-${label}-vane-${index+1}`,'Scarf-cut cooling louvre',raised(framePath,97,side*73,0,.62,1))
      const sections=samples(6,ratio=>region(depth+ratio*48,23-16.45*ratio+4*Math.sin(Math.PI*ratio)))
      mount(blade,laminate(sections,2.2),'weave')
    }
    fasteners(add,mesh,`engine-${label}`,path,[-1350,-1037,-735,-558].map(depth=>[side*330,depth]))
  }
  const airPath=raised(path,0,0,243)
  const boxFrame=add('airbox','Roll structure intake fairing',airPath)
  const mouth=[[-434,170,136,841],[-400,160,123,851],[-351,149,108,860],[-326,137,99,863],[-324,124,86,862],[-340,118,81,862],[-404,110,74,863],[-434,110,75,863]]
  mount(boxFrame,skin(mouth.map(([depth,width,height,up])=>oval(0,up,width,height,.88).map(([across,vertical])=>[across,vertical,depth])),true),'pearl')
  mount(boxFrame,skin([[-352,114,77],[-324,120,85],[-320,117,81],[-325,110,74],[-352,106,71]].map(([depth,width,height])=>oval(0,862,width,height,.88).map(([across,up])=>[across,up,depth])),true),'weave')
  mount(boxFrame,tube([[-430,110,73],[-419,110,73]],(width,height)=>oval(0,863,width,height)),'intake')
  mount(boxFrame,box(7,153,89,3),'carbon',[0,862,-376])
  const camPath=raised(path,268,0,0,.32,.71)
  const camera=add('t-cam','Twin-wing onboard camera',camPath)
  const height=level(mesh,0,-527)
  mount(camera,skin([[height+1,95,88],[height+16,74,69],[height+53,48,63],[height+72,75,67]].map(([up,width,length])=>roundedProfile(width,length,13,0,-527).map(([across,depth])=>[across,up,depth]))),'weave')
  mount(camera,box(128,34,79,13,3),'graphite',[0,height+77,-527])
  for(const side of sides) {
    const section=add(`t-cam-${hand(side)}`,'Aerial outrigger',raised(camPath,0,side*132,0,.72,1))
    mount(section,skin([[64.7,28,74],[107,27,69],[154,23,63],[171,15,49]].map(([across,span,length])=>roundedProfile(span,length,7,height+77,-527).map(([up,depth])=>[side*across,up,depth]))),'carbon')
    mount(section,cylinder(4,12,'y',16),'steel',[side*118,height+94,-527])
  }
  mount(camera,cylinder(11,12,'z',28),'steel',[0,height+77,-484])
  mount(camera,cylinder(8,9,'z',28),'glass',[0,height+77,-480])
}
export function bodywork(model) {
  const add=addTo(model,'bodywork_aero')
  bonnet(model,add)
  for(const side of sides) sidepod(model,add,side)
  engineCover(model,add)
}
