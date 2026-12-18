import { at, attach, gear, polar, rx, ry, rz, tau } from '../kin.js'
import { around, axes, circle, coaxial, hole, loft, spread, step } from '../geometry.js'

function toothPath(count, radius, inward = false, phase = 0) {
  const module = 2*radius/count, sign = inward?-1:1
  return around(count,angle=>[[-.5,-1.08],[-.314,-1.08],[-.276,-.53],[-.224,-.02],[-.129,.76],[.129,.76],[.224,-.02],[.276,-.53],[.314,-1.08]].map(([offset,amount])=>{
    const current = angle+offset*tau/count+phase
    return [(radius+module*amount*sign)*Math.cos(current),(radius+module*amount*sign)*Math.sin(current)]
  })).flat()
}

export function bevel(builder, count, small, large, bore, start, end, axis, finish, twist = .09) {
  const point = (axial,radial,angle)=>axis==='y'?[radial*Math.cos(angle),axial,-radial*Math.sin(angle)]:axis==='z'?[radial*Math.cos(angle),radial*Math.sin(angle),axial]:[axial,radial*Math.cos(angle),radial*Math.sin(angle)]
  const width = Math.abs(end-start)
  const center = axis==='y'?[0,(start+end)/2,0]:axis==='z'?[0,0,(start+end)/2]:[(start+end)/2,0,0]
  const core = Math.min(small,large)*.97
  builder.tube(core,bore,width,center,axis,finish,48,1)
  around(count,angle=>{
    const stations = [0,.5,1].map(fraction=>{
      const outer = small+(large-small)*fraction, axial = start+(end-start)*fraction
      return [[core*.96,-.42],[outer,-.19],[outer,.19],[core*.96,.42]].map(([radius,offset])=>point(axial,radius,angle+offset*tau/count+fraction*twist))
    })
    builder.mesh(loft(stations,end<start),[0,0,0],undefined,finish)
  })
}

function splitRing(outer,inner,opening) {
  const outline = []
  for (const radius of [outer,inner]) for (let index=0;index<=56;index++) {
    const angle = opening+(radius===outer?index:56-index)*(tau-2*opening)/56
    outline.push([radius*Math.sin(angle),radius*Math.cos(angle)])
  }
  return outline
}

export function buildGearbox(model,factory) {
  const part = factory('main_gearbox','GB')
  const layer = (id,name,material,center,shift,spin,options={})=>part(id,name,material,spread(0,shift),state=>at([0,center,0],ry(spin?state[spin]:0)),options)
  const shell = {envelope:true}
  const pan = layer('mgb-sump','润滑油集油盘','steel',1635,-450,null,shell)
  pan.lathe([[0,-25],[284,-25],[309,-17],[337,8],[337,25],[0,25]])
  around(8,angle=>pan.tube(39,12,50,polar(325,angle),'y','steel',24,3))
  const lower = layer('mgb-lower','下部镁铝铸壳','gold',1740,-352,null,shell)
  lower.lathe([[249,-80],[338,-80],[338,-65],[302,-59],[299,60],[334,66],[334,80],[249,80]])
  around(24,angle=>lower.box([41,132,9],polar(310,angle),3,'gold',ry(angle)))
  const pump = part('mgb-oil-pump','主减润滑油泵','steel',spread(-280,-298),at([-405,1734,0]))
  pump.tube(63,0,134,[0,0,0],'x','steel',32,6)
  for (const distance of [-55,-30,8,53]) pump.tube(68,60,9,[distance,0,0],'x','gold',32,2)
  pump.tube(27,7,34,[-84,0,0],'x','titanium',12,3)
  const pto = part('mgb-tail-output','尾传动力输出法兰','steel',spread(264,-311),at([380,1790,0]),{drives:['tail-shaft-0']})
  pto.box([84,113,194],[0,-8,-42],10)
  pto.box([14,10,32],[-39,22,0],1)
  pto.tube(39,19,313,[0,0,-295.5],'z','titanium',32,3)
  pto.tube(54,18,13,[0,0,-458.5],'z','gold',32,2)
  const lowerSeat = layer('bevel-seat','伞齿轮下轴承座','titanium',1680,-296)
  lowerSeat.tube(99,30,40,[0,0,0],'y','titanium',48,5)
  const tower = layer('mgb-layshaft','中间传动轴','steel',1760,-234,'sunAngle')
  tower.tube(44,21,120,[0,0,0],'y','steel',40,3)
  tower.tube(75,40,13,[0,48,0],'y','gold')
  const wheel = layer('bevel-wheel','主减螺旋伞齿轮','titanium',1820,-161,'sunAngle')
  bevel(wheel,48,182,122,32,0,35,'y','titanium',.072)
  const spindle = layer('sun-spindle','太阳轮驱动轴','steel',1922.5,-104,'sunAngle')
  spindle.tube(45,22,135,[0,0,0],'y','steel',32,3)
  const middle = layer('mgb-midcase','输入级开口铸壳','gold',1905,-169,null,shell)
  middle.plate(splitRing(297,255,.39),[],170,[0,0,0],'y')
  for (const sign of [-1,1]) middle.plate(splitRing(335,255,.39),[],13,[0,sign*78.5,0],'y','steel')
  around(24,angle=>{
    if (Math.sin(angle)<.90) middle.box([34,151,10],polar(310,angle),3,'gold',ry(angle))
  },Math.PI/2)
  const input = (id,name,material,center,depth,rotation=false,options={})=>part(id,name,material,[[.301,.43,0,0,-505],...spread(0,-80,depth)],state=>at([0,1910,center],rz(rotation?state.inputAngle:0)),options)
  const nose = input('bevel-pinion','水平螺旋伞齿轴','steel',-122,221,true)
  bevel(nose,16,43,54,14,0,-56,'z','steel',-.14)
  nose.tube(30,14,22,[0,0,-67],'z','steel')
  const free = input('freewheel-core','超越离合内轴','titanium',-254,-75,true)
  free.tube(37,13,108,[0,0,0],'z','titanium',32,3)
  const sprags = input('freewheel-sprags','单向楔块保持圈','gold',-319,-130,true)
  sprags.tube(51,28,22,[0,0,0],'z','gold',36,2)
  around(10,angle=>sprags.tube(5,0,18,[46*Math.cos(angle),46*Math.sin(angle),0],'z','chrome',12))
  const coupling = input('freewheel-bell','超越离合外鼓','steel',-385,-200,true)
  coupling.tube(58,29,110,[0,0,0],'z','steel',40,3)
  coupling.tube(72,19,25,[0,0,-67.5],'z','gold',36,3)
  const bell = input('input-casing','输入法兰轴承壳','gold',-310,95,false,shell)
  bell.tube(80,61,240,[0,0,0],'z','gold',48,5)
  bell.tube(83,61,12,[0,0,-102],'z','steel',48,2)
  const bush = input('freewheel-bush','输入滚针轴套','gold',-234,177)
  bush.tube(60.7,37.27,36,[0,0,0],'z','gold',48,2)
  const web = layer('planet-partition','中隔板轴承桥','steel',2005,-46,null,shell)
  web.tube(334,29,30,[0,0,0],'y','steel',72,3)
  const annulus = layer('ring-gear','固定内齿圈 Z96','steel',2056,0)
  annulus.plate(circle(279,96),[toothPath(96,240,true)],72,[0,0,0],'y')
  const sun = layer('sun-gear','太阳轮 Z24','gold',2056,-6,'sunAngle',{drives:['planet-0','planet-1','planet-2','planet-3']})
  sun.plate(toothPath(24,60),[circle(22,32)],72,[0,0,0],'y')
  const jacket = layer('mgb-crown','行星级外缘加强壳','gold',2056,160,null,shell)
  jacket.tube(308,280,72,[0,0,0],'y','gold',80,2)
  around(24,angle=>jacket.box([32,72,12],polar(321,angle),3,'gold',ry(angle)))
  around(4,(angle,index)=>{
    const planetPose = state=>at(polar(150,angle+state.planetOrbit,2056),ry(state.planetSpin))
    const planet = part(`planet-${index}`,'行星齿轮 Z36','titanium',spread(0,93),planetPose)
    planet.plate(toothPath(36,90,false,Math.PI/36),[circle(22.2,32),...around(6,offset=>hole(56*Math.cos(offset),56*Math.sin(offset),13))],72,[0,0,0],'y')
    const pivot = part(`planet-journal-${index}`,'行星轮销轴','steel',spread(0,211),state=>at(polar(150,angle+state.planetOrbit,2056),ry(state.planetOrbit)))
    const pin = pivot.tube(22,9,72,[0,0,0],'y','steel',32,1)
    coaxial(model,planet.record.id,pivot.record.id,pin,22.2,22,72,axes.y)
  })
  const carrier = layer('planet-carrier','四臂行星架','titanium',2112,276,'planetOrbit',{drives:['mast']})
  carrier.plate(circle(232,72),[circle(37,36),...around(4,angle=>hole(149*Math.cos(angle),149*Math.sin(angle),50,32),Math.PI/4)],40,[0,0,0],'y')
  const output = layer('carrier-sleeve','行星架输出套','steel',2173,306,'planetOrbit')
  output.tube(54.6,32,82,[0,0,0],'y','steel',72,2)
  around(12,(angle,index)=>{
    const roller = part(`thrust-roller-${index}`,'输出轴承滚柱','chrome',spread(0,401),state=>at(polar(66.8,angle+state.planetOrbit*.5,2173),ry(-state.planetOrbit*2.3)))
    roller.tube(12,0,66,[0,0,0],'y','chrome',20,2)
  })
  const cover = layer('mgb-top','放射筋主减顶盖','gold',2173,499,null,shell)
  cover.lathe([[79,-41],[328,-41],[328,-28],[278,28],[247,41],[79,41]],[0,0,0],'y','gold',72)
  around(32,angle=>{
    const bracket = [[136,-33],[328,-33],[328,-23],[266,41],[136,41]]
    cover.plate(bracket,[],9,[0,0,0],ry(angle),'gold')
  })
  const cap = layer('mgb-bearing-seat','主轴顶盖止推轴承座','steel',2237,573,null,shell)
  cap.lathe([[31,-23],[269,-23],[291,-15],[291,8],[285,13],[263,13],[258,23],[212,23],[205,8],[121,8],[105,23],[31,23]],[0,0,0],'y','steel',96)
  cap.tube(91,48.1,13,[0,17,0],'y','gold',64,2)
  cap.tube(79,48.1,12,[0,18,0],'y','titanium',64,2)
  cap.tube(192,185,8,[0,12,0],'y','gold',72,1)
  cap.tube(198,196,6,[0,11,0],'y','titanium',72)
  cap.box([30,15,42],[0,15.5,-155],3,'titanium')
  around(12,(angle,index)=>{
    const pose = at(polar(228,angle,2260),ry(angle))
    const stud = part(`bearing-seat-bolt-${index}`,'止推座法兰螺栓','titanium',spread(0,628),pose)
    stud.tube(13,0,3,[0,1.5,0],'y','gold',20,.5)
    stud.tube(10,4,12,[0,9,0],'y','titanium',6,1)
  },Math.PI/12)
  around(12,(angle,index)=>{
    const pose = at(polar(307,angle,2132),ry(angle))
    const bolt = part(`case-bolt-${index}`,'顶盖外缘锁紧螺栓','titanium',spread(0,249),pose)
    bolt.tube(10,0,40,[0,-20,0],'y','titanium',16,1)
    bolt.tube(14,0,9,[0,-35,0],'y','steel',6,1)
  },Math.PI/24)
  around(8,(angle,index)=>{
    const seal = part(`case-plug-${index}`,'下壳磁屑检查塞','titanium',[step(.43,.94,polar(105,angle,-352))],at(polar(311,angle,1812),ry(angle)))
    seal.tube(7,0,16,[31,0,0],'x','titanium',6,1)
    seal.tube(6,0,5,[40,0,0],'x','red',12)
  },Math.PI/8)
}
