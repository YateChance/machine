import { group,mount,step } from './assembly.js'
import { beam,box,circle,curve,cylinder,loftZ,loop,ring,roundedProfile,route,skin,tau,turn,vec } from './geometry.js'

const sides=[-1,1]
const form=sections=>loftZ(sections.map(([depth,width,low,high,radius,offset=0])=>[depth,roundedProfile(width,high-low,radius,offset,(high+low)/2,6)]))
function transaxle(add) {
  const housing=add('transaxle','Structural carbon transaxle',step(0,-8,-68,.46,1))
  const sections=[[-2110,237,232,464,53],[-2053,335,213,509,43],[-2039,340,211,519,37],[-1840,340,211,540,40],[-1620,340,211,521,37],[-1533,340,211,505,37],[-1460,305,212,480,46],[-1351,304,203,473,48]]
  mount(housing,form(sections),'carbon')
  for (const [index,depth] of [-1999,-1925,-1851,-1777,-1703,-1629].entries()) {
    const height=539-Math.abs(index-2)*7
    mount(housing,box(243,19,10,4),'graphite',[0,height,depth])
    for (const side of sides) mount(housing,cylinder(5.4,7,'y',6),'titanium',[side*102,height+11,depth])
  }
  for (const side of sides) {
    mount(housing,box(12,229,18,5),'graphite',[side*164,367,-1933])
    mount(housing,box(12,199,18,5),'graphite',[side*164,365,-1604])
    mount(housing,box(20,55,123,4),'titanium',[side*144,221,-1800])
    mount(housing,box(19,10,454,4),'titanium',[side*129,524,-1810])
    mount(housing,box(9,7,452,3),'bronze',[side*129,529,-1810])
    mount(housing,curve([[side*137,512,-1991],[side*109,543,-1940],[side*107,556,-1796],[side*112,550,-1664],[side*88,532,-1528],[side*84,484,-1407]],6,32,12),'hose')
    for (const depth of [-1910,-1836,-1762,-1688]) mount(housing,box(29,11,9,3),'titanium',[side*113,552,depth])
  }
  mount(housing,box(148,21,250,10,2),'carbon',[0,549,-1800])
  for (let index=-6;index<=6;index++) mount(housing,box(126,10,7,2),'graphite',[0,561,-1800+index*17],[.26,0,0])
  const bell=add('bellhousing','Ribbed clutch bellhousing',step(0,0,-30,.48,.97))
  mount(bell,form([[-1350,298,206,475,64],[-1310,351,170,489,79],[-1260,383,144,487,74],[-1231,386,144,487,76]]),'titanium')
  for (const side of sides) for (const depth of [-1320,-1285,-1249]) mount(bell,box(16,181,11,4),'steel',[side*(194-(Math.abs(depth)-1249)*.23),308,depth])
}
function engine(add) {
  const crankcase=add('crankcase','90 degree V6 crankcase',step(0,91,-12,.49,.96))
  mount(crankcase,form([[-1230,366,118,355,45],[-1175,383,106,363,43],[-660,383,106,363,43],[-516,375,106,359,33]]),'graphite')
  mount(crankcase,box(285,18,637,7),'bronze',[0,101,-874])
  for (const side of sides) {
    const label=side>0?'L':'R'
    const bank=group(crankcase,`Bank ${label}`,[side*130,278,-865],[0,0,-side*Math.PI/4])
    mount(bank,box(166,155,626,23,2),'titanium')
    for (const depth of [-224,-15,194]) {
      mount(bank,cylinder(70,168,'y',36),'graphite',[0,0,depth])
      for (const height of [-33,-17,-1,15,31]) mount(bank,cylinder(78,6,'y',36),'steel',[0,height,depth])
    }
    for (let index=0;index<8;index++) mount(crankcase,box(17,138,10,4),'titanium',[side*192,221,-1151+index*80])
    const head=add(`head-${label}`,'Ribbed magnesium cylinder head',step(side*52,176,0,.47,.86))
    mount(head,box(103,164,620,17,2),'graphite',[side*211,449,-870])
    mount(head,box(113,24,604,11,2),'bronze',[side*211,525,-870])
    mount(head,box(89,15,563,6),'carbon',[side*211,542,-870])
    for (let index=0;index<6;index++) {
      const depth=[-1140,-1006,-930,-802,-736,-604][index]
      mount(head,box(9,129,12,3),'titanium',[side*263,449,depth])
      for (const across of [185,237]) mount(head,cylinder(6,6,'y',6),'steel',[side*across,550,depth])
    }
    mount(crankcase,box(58,38,572,5),'titanium',[side*199,347.3,-869])
    const rail=add(`injection-${label}`,'High-pressure rail',step(side*73,257,0,.42,.83))
    mount(rail,cylinder(9,519,'z',24),'bronze',[side*242,573,-878])
    for (const depth of [-665,-875,-1085]) {
      mount(rail,cylinder(13,24,'y',16),'steel',[side*242,562,depth])
      mount(rail,cylinder(10,16,'z',8),'lockBlue',[side*242,573,depth+19])
      mount(rail,box(28,18,37,5),'black',[side*201,559,depth])
      mount(rail,box(20,11,21,3),'steel',[side*201,572,depth])
      mount(rail,curve([[side*201,576,depth],[side*196,588,depth-12],[side*178,590,depth-12],[side*169,576,depth+18]],4.5,16,10),'hose')
      mount(rail,cylinder(8,8,'y',8),'lockRed',[side*201,579,depth])
    }
    mount(rail,cylinder(6.5,551,'z',18),'graphite',[side*169,576,-870])
    for (const depth of [-976,-765]) mount(rail,box(86,7,15,3),'steel',[side*205,582,depth])
  }
  const inlet=add('plenum','Composite intake plenum',step(0,420,-122,.38,.87))
  mount(inlet,form([[-1178,149,479,599,50],[-1132,231,474,639,62],[-981,284,473,676,72],[-749,276,475,693,76],[-618,207,487,673,67],[-558,169,508,635,42]]),'weave')
  for (const depth of [-665,-875,-1085]) for (const side of sides) mount(inlet,cylinder(29,134,'y',36),'graphite',[side*54,431,depth])
  mount(inlet,form([[-1010,129,617,687,29],[-930,155,634,725,39],[-792,211,646,806,64],[-692,219,658,836,70],[-572,206,686,848,73]]),'pearl')
  const lip=roundedProfile(207,162,71,0,766,9),inner=roundedProfile(184,141,60,0,766,9)
  mount(inlet,skin([[-577,lip],[-556,lip],[-556,inner],[-577,inner]].map(([depth,row])=>row.map(([across,up])=>[across,up,depth])),true),'graphite')
  mount(inlet,loftZ([[-576,inner],[-570,inner]]),'black')
  mount(inlet,box(6,151,16,2),'graphite',[0,766,-565])
  for (const side of sides) {
    const seam=[[side*81,569,-575],[side*126,568,-728],[side*142,563,-939],[side*117,550,-1120],[side*75,549,-1178]]
    mount(inlet,curve(seam,4,37,10),'graphite')
    mount(inlet,curve([[side*96,761,-578],[side*109,749,-687],[side*104,725,-789],[side*77,685,-930],[side*57,668,-990]],4,38,12),'red')
    for (const depth of [-711,-822,-933,-1044]) mount(inlet,cylinder(5,7,'x',6),'titanium',[side*(depth< -800?140:135),562,depth])
  }
}
function turbo(add) {
  const housing=add('turbo','Twin-entry turbine scroll',step(0,258,-198,.4,.83))
  const scroll=loop(58,index=>{
    const ratio=index/57,angle=ratio*tau*1.03+1.95, radius=60+25*ratio
    return circle(24+22*ratio,23).map(([out,behind])=>[(radius+out)*Math.cos(angle),647+(radius+out)*Math.sin(angle),-1310+behind])
  })
  mount(housing,skin(scroll),'heat')
  mount(housing,cylinder(72,125,'z',64),'graphite',[0,647,-1305])
  for (const depth of [-1361,-1253]) {
    mount(housing,ring(82,63,9,'z',64,2),'bronze',[0,647,depth])
    loop(12,(index,angle)=>mount(housing,cylinder(4.6,14,'z',6),'titanium',[73*Math.cos(angle),647+73*Math.sin(angle),depth]))
  }
  mount(housing,box(65,46,86,9),'steel',[0,513,-1283])
  mount(housing,box(53,73,52,9),'graphite',[0,548,-1283])
  const outlet=add('tail-pipe','Thin-wall waste heat outlet',step(0,254,-459,.29,.74))
  mount(outlet,turn([[-2185,60],[-2124,60],[-1810,49],[-1610,50],[-1412,53],[-1368,60],[-1368,56],[-1412,49],[-1610,46],[-1810,45],[-2124,56],[-2185,56]],'z',64),'heat',[0,647,0])
  for (const depth of [-2183,-2101,-1944,-1796,-1602,-1460,-1383]) {
    const radius=depth<-2099?61:depth<-1750?53:depth<-1430?52:59
    mount(outlet,ring(radius+2,radius-2,6,'z',56,1),'bronze',[0,647,depth])
  }
  for (let index=0;index<12;index++) mount(outlet,ring(57,50,4.5,'z',56,1.8),'titanium',[0,647,-1560+index*7])
  for (const depth of [-2065,-1618]) {
    mount(outlet,ring(63,50,17,'z',56,1.5),'graphite',[0,647,depth])
    mount(outlet,ring(64,61,12,'z',56,.6),'steel',[0,647,depth])
    mount(outlet,box(21,21,18,4),'bronze',[58,667,depth])
    mount(outlet,cylinder(5,29,'y',6),'steel',[59,668,depth])
  }
  for (const side of sides) {
    const label=side>0?'L':'R'
    const collector=add(`collector-${label}`,'Three into one exhaust collector',step(side*128,256,-111,.4,.87))
    mount(collector,form([[-1364,42,388,510,18,side*236],[-1350,52,367,528,23,side*236],[-1290,52,367,528,23,side*236],[-1276,42,388,510,18,side*236]]),'heat')
    mount(collector,curve([[side*222,506,-1320],[side*219,565,-1315],[side*165,624,-1316],[side*(side>0?134:110),648,-1312]],28,31,24),'heat')
    for (let index=0;index<3;index++) {
      const header=add(`header-${label}-${index+1}`,'Equal-length exhaust primary',[[.22,.55,side*(195+index*96),0,0],[.55,.96,0,137+index*35,-73]])
      const up=396+index*50,depth=-650-index*210,lead=184+index*105
      const port=[side*269,up,depth],entrance=[side*269,up,-1320]
      const direction=vec([side,-.3,.1]).normalize()
      const shape=route([port,direction.toArray()],[entrance,direction.toArray()],[],16,lead,70)
      mount(header,shape,'heat')
      for (const end of [port,entrance]) {
        mount(header,ring(20.5,12.3,10,'x',32,1.5),'bronze',[side*268,end[1],end[2]])
        for (const length of [14,43,lead-83]) {
          const onAxis=distance=>vec(end).addScaledVector(direction,distance).toArray()
          mount(header,beam(onAxis(length-2),onAxis(length+2),length===14?19:17.4,28),length===14?'bronze':'steel')
        }
      }
      const vertex=vec(port).addScaledVector(direction,lead)
      for (const station of [vertex.z-91,-1224+direction.z*lead]) mount(header,ring(17.3,15.8,3,'z',28,.6),'titanium',[vertex.x,vertex.y,station])
    }
  }
}

export function power(model) {
  const add=(id,name,steps,position)=>model.part(model.root,'powerunit_gearbox',id,name,steps,position)
  transaxle(add);engine(add);turbo(add)
}
