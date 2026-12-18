import { at, rad, rz, tau } from '../kin.js'
import { around, axes, circle, coaxial, hole, loft, spread, step } from '../geometry.js'

const point = (radius,angle,depth)=>[radius*Math.cos(angle),radius*Math.sin(angle),depth]
function fans(part,count,root,tip,chord,skew,finish) {
  around(count,angle=>{
    const sections = [0,.48,1].map(ratio=>{
      const radius = root + (tip-root)*ratio
      const twist = skew*(1.15-.55*ratio)
      return [[-.47,0],[-.31,-.078],[.1,-.075],[.47,0],[.13,.041],[-.22,.058]].map(([span,thickness])=>{
        const sweep = (thickness+span*twist+span**2*.25)*chord
        return point(radius,angle+sweep/radius+skew*ratio*.081,span*chord)
      })
    })
    part.mesh(loft(sections,true),[0,0,0],undefined,finish,axes.z)
  })
}

function arc(outer,inner,side,steps = 40) {
  const points = []
  for (const radius of [outer,inner]) for (let index=0;index<=steps;index++) {
    const angle = Math.PI*(radius===outer?index:steps-index)/steps
    points.push([radius*Math.cos(angle),side*radius*Math.sin(angle)])
  }
  return points
}

export function buildEngine(model,factory) {
  const part = factory('turboshaft_engine','TS')
  const stage = (id,name,finish,depth,offset,rotation,options={})=>part(id,name,finish,typeof offset==='number'?[[.62,1,0,0,offset]]:offset,state=>at([0,1910,-depth],rz(rotation?state[rotation]:0)),{station:depth,...options})
  const shaftPath = (advance,park)=>[[.305,.595,0,0,advance],[.6,.72,-395,0,0],[.74,1,0,0,park-advance]]
  const output = stage('engine-coupling','动力输出花键联轴器','titanium',515,shaftPath(1640,637),'n2Angle',{drives:['freewheel-bell']})
  output.tube(61,12,100,[0,0,0],'z','titanium',40,4)
  around(16,angle=>output.box([14,9,68],point(64,angle,0),2,'steel',rz(angle)))
  const disc = stage('engine-flex','输出膜片联轴节','steel',596,shaftPath(1590,580),'n2Angle')
  disc.tube(68,18,62,[0,0,0],'z','steel',32,4)
  for (const depth of [-23,0,23]) disc.tube(73,60,7,[0,0,depth],'z','gold',32,1)
  const shaft = stage('engine-n2','N2 自由动力轴','titanium',1243.5,shaftPath(1520,452),'n2Angle',{drives:['engine-flex']})
  const journal = shaft.tube(26,15,1233,[0,0,0],'z','titanium',64,1)
  const inlet = stage('inlet-lip','环形进气唇口','pearl',691,829,null,{envelope:true})
  inlet.lathe([[181,-39],[214,-39],[232,-15],[236,11],[229,27],[214,34],[201,29],[190,11]],[0,0,0],'z','pearl',64)
  const strainer = stage('particle-separator','粒子分离器旋流栅','steel',765,739)
  strainer.tube(199.55,183,70,[0,0,0],'z','steel',80,3)
  strainer.tube(82,26.45,70,[0,0,0],'z','steel',64,5)
  fans(strainer,18,76,188,58,.76,'titanium')
  coaxial(model,strainer.record.id,shaft.record.id,journal,26.45,26,1130,axes.z)
  const compressor = [[835,70,90,186,20],[963,70,99,180,22],[1091,70,109,178,24]]
  compressor.forEach(([depth,width,radius,tip,count],index)=>{
    const rotor = stage(`n1-compressor-${index}`,`轴流压气机第 ${index+1} 级整体叶盘`,'titanium',depth,642-index*156,'n1Angle')
    const hubLength = index===0?width:128
    rotor.tube(53,26.45,hubLength,[0,0,(hubLength-width)/2],'z','steel',64,2)
    rotor.tube(radius,48,width,[0,0,0],'z','titanium',48,6)
    fans(rotor,count,radius-4,tip,55,.73,'titanium')
    const stator = stage(`stator-${index}`,`第 ${index+1} 级固定导向静子`,'steel',depth+64,562-index*156,null,{fixed:true})
    stator.tube(199.5,188,58,[0,0,0],'z','steel',80,2)
    stator.tube(radius,82,48,[0,0,0],'z','gold',40,2)
    fans(stator,count+3,radius-4,192,47,-.62,'gold')
  })
  const impeller = stage('n1-impeller','离心式压气叶轮','titanium',1242,149,'n1Angle')
  impeller.tube(52,26.45,174,[0,0,29],'z','steel',64)
  impeller.lathe([[48,-58],[181,-58],[183,-46],[137,-36],[101,-15],[82,32],[76,56],[48,56]],[0,0,0],'z')
  around(19,angle=>{
    impeller.mesh(loft([[74,45,53],[96,5,47],[132,-32,23],[184,-51,-12]].map(([radius,back,front],index)=>[[back,-.022],[back,.022],[front,.022],[front,-.022]].map(([depth,offset])=>point(radius,angle+offset+index*.133,depth)))))
  })
  const diffuser = stage('combustor-diffuser','环形扩压器','gold',1335,54)
  diffuser.tube(199.5,177,70,[0,0,0],'z','gold',80,3)
  fans(diffuser,26,83,180,62,-.68,'steel')
  const liner = stage('flame-tube','环形燃烧室火焰筒','heat',1470,-75,null,{envelope:true})
  liner.lathe([[74,-100],[164,-100],[171,-77],[173,67],[164,92],[145,100],[87,100],[74,87],[74,75],[88,75],[92,82],[146,82],[155,65],[155,-86],[90,-86],[90,-79],[74,-79]],[0,0,0],'z','heat',64)
  for (let index=0;index<6;index++) liner.tube(178,168,6,[0,0,-68+index*24],'z','steel',48,1)
  liner.tube(182.65,162,14,[0,0,80],'z','heat',80,2)
  const inner = stage('engine-n1','N1 空心燃气发生器轴','steel',1475,42,'n1Angle')
  inner.tube(52,26.45,350,[0,0,0],'z','steel',64,2)
  const rail = stage('fuel-rail','环形喷油总管','gold',1390,-12)
  rail.tube(199.5,184,40,[0,0,0],'z','gold',80,3)
  around(10,(angle,index)=>{
    const jet = stage(`injector-${index}`,'雾化燃油喷嘴','titanium',1441,[[.56,.615,...point(62,angle,0)],[.62,1,0,0,-35]])
    jet.tube(8,2,62,point(191,angle,0),'z','titanium',12,1)
    jet.tube(8,3,17,point(191,angle,21),'z','gold',6)
  })
  for (const [index,depth] of [1610,1750].entries()) {
    const guide = stage(`turbine-stator-${index}`,index?'自由涡轮固定导叶':'高压涡轮固定导叶','heat',depth,-189-index*178,null,{fixed:true})
    guide.tube(199.4,186,80,[0,0,0],'z','steel',80,3)
    guide.tube(98,73,69,[0,0,0],'z','heat',40,3)
    fans(guide,23,94,189,70,-.75,'heat')
    const rotor = stage(index?'n2-turbine':'n1-turbine',index?'独立自由动力涡轮':'燃气发生器高压涡轮','heat',depth+70,-275-index*182,index?'n2Angle':'n1Angle')
    rotor.tube(109,26.45,60,[0,0,0],'z','steel',64,4)
    fans(rotor,index?31:25,105,184,55,.72,'heat')
  }
  const rear = stage('exhaust-frame','后轴承辐条支架','steel',1890,-554)
  rear.tube(199.45,184,80,[0,0,0],'z','steel',80,4)
  rear.tube(64,26.45,80,[0,0,0],'z','steel',64,3)
  fans(rear,8,58,187,64,-.25,'titanium')
  const tailCone = stage('turbine-cone','排气尾锥','heat',2000,-667)
  tailCone.lathe([[0,-70],[17,-65],[50,10],[64,70],[0,70]],[0,0,0],'z')
  const exhaust = stage('exhaust-stack','热变色钛合金喷管','heat',2180,-884,null,{envelope:true})
  exhaust.lathe([[169,-210],[181,-210],[187,-197],[185,-185],[183,-120],[189,-34],[209,125],[224,213],[228,250],[207,250],[191,156],[177,40],[165,-103]],[0,0,0],'z','heat',72)
  for (const depth of [-186,167,218]) exhaust.tube(depth<0?190:depth>200?230:222,depth<0?181:208,9,[0,0,depth],'z','steel',64,2)
  const sections = [[730,1184,'压气段'],[1184,1570,'燃烧段'],[1570,1930,'涡轮段']]
  for (const [index,[front,back,name]] of sections.entries()) for (const side of [-1,1]) {
    const size = back-front, depth = (front+back)/2, displacement = 500-index*516
    const shroud = stage(`engine-case-${index}-${side}`,`${name}${side>0?'上':'下'}半机匣`,index===1?'heat':'titanium',depth,[[.32,.61,0,side*408,0],[.62,1,0,0,displacement]],null,{envelope:true})
    shroud.plate(arc(215,200,side),[],size)
    for (const sign of [-1,1]) {
      shroud.plate(arc(239,200,side),[],17,[0,0,sign*(size/2-8.5)],'z','steel')
      shroud.box([38,13,size],[sign*225,side*6.5,0],3,'steel')
    }
    for (let rib=0;rib<5;rib++) shroud.plate(arc(221,214,side),[],7,[0,0,(rib-2)*size*.15],'z',index===1?'gold':'steel')
    around(5,(angle,order)=>{
      const horizontal = (order+.5)*Math.PI/5
      const bolt = stage(`engine-stud-${index}-${side}-${order}`,'分体法兰压紧螺钉','gold',front+24,[[.32,.61,0,side*408,0],[.62,1,0,side*89,displacement]],null,{envelope:true})
      bolt.tube(7,0,14,point(228,side*horizontal,0),'z','gold',6,1)
    })
  }
  for (const [index,depth] of [910,1340,1780].entries()) {
    const device = stage(['engine-fcu','engine-igniter','engine-meter'][index],['燃油调节器 FCU','点火激励盒','燃油计量阀'][index],'steel',depth,[[.305,.56,-284,0,0],[.62,1,0,0,500-index*516]])
    device.box([91,116,167],[-289.5,0,0],12)
    device.box([13,101,143],[-339,0,0],4,'titanium')
    for (const height of [-32,32]) device.tube(14,5,18,[-352,height,-36],'x','gold',8,2)
  }
  for (const [index,side] of [-1,1].entries()) {
    const conduit = stage(`engine-fuel-line-${index}`,index?'点火屏蔽线':'计量硬管',index?'rubber':'gold',0,[[.305,.56,-442,0,0],[.62,1,0,side*72,0]])
    conduit.pipe([[-362,side*32,-946],[-388,side*32,-946],[-402,side*32,-987],[-420,side*32,-1345],[-404,side*32,-1772],[-388,side*32,-1816],[-362,side*32,-1816]],6,index?'rubber':'gold',42)
  }
}
