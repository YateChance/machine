import { at, polar, ry, tau } from '../kin.js'
import { around, axes, circle, hole, spread, step } from '../geometry.js'

function arch(width,low,high,inset = 0) {
  const half = width-inset, bottom = low+inset, top = high-inset
  const right = [[0,bottom],[.64*half,bottom],[.82*half,bottom+46],[.95*half,bottom+143],[half,bottom+(top-bottom)*.37],[half,bottom+(top-bottom)*.54],[.982*half,bottom+(top-bottom)*.68],[.908*half,bottom+(top-bottom)*.825],[.79*half,top-73],[.58*half,top-18],[.4*half,top],[0,top]]
  return [...right,...right.slice(1,-1).reverse().map(([horizontal,height])=>[-horizontal,height])]
}

export function buildAirframe(model,factory) {
  const part = factory('airframe_keel','AF')
  const frames = [[-2100,765,1510],[-1510,800,1510],[-825,800,1510],[-210,800,1510],[605,800,1940],[1360,800,1970],[2120,800,1850],[2750,727,1560]]
  for (const side of [-1,1]) {
    const keel = part(`keel-${side}`,'碳纤中央龙骨梁','carbon',spread(side*86,-251),at([side*452,450,329]))
    keel.box([85,14,5050],[0,33,0],3,'titanium')
    keel.box([85,14,5050],[0,-33,0],3,'steel')
    keel.plate([[-2525,-29],[2525,-29],[2525,29],[-2525,29]],Array.from({length:31},(_,index)=>hole(-2400+160*index,0,18,14)),22,[0,0,0],'x')
  }
  for (const [order,[depth,width,top]] of frames.entries()) {
    const bulkhead = part(`bulkhead-${order}`,`承力隔框 F${order+1}`,'titanium',[[.64,.99,0,0,(order-3)*124]],at([0,0,depth]))
    const holes = [arch(width,490,top,75)]
    for (const sign of [-1,1]) {
      for (const ratio of [.39,.48,.57,.66]) holes.push(hole(sign*(width-(ratio>.6?48:39)),490+(top-490)*ratio,21,16))
      for (let index=0;index<5;index++) holes.push(hole(sign*(73+index*90),527,20,16))
      for (let index=0;index<3;index++) holes.push(hole(sign*(56+index*100),top-38,17,16))
    }
    bulkhead.plate(arch(width,490,top),holes,28)
    for (const sign of [-1,1]) {
      bulkhead.plate(arch(width,490,top),[arch(width,490,top,11)],6,[0,0,17*sign],'z','steel')
      bulkhead.plate(arch(width,490,top,63),[arch(width,490,top,75)],6,[0,0,17*sign],'z','gold')
    }
  }
  for (const side of [-1,1]) {
    const rail = part(`sill-${side}`,'下舱门纵桁条','steel',spread(side*259,-68),at([side*824.7,989,145]))
    rail.box([46,54,4140],[0,0,0],7)
    rail.box([49,9,4140],[0,19,0],3,'titanium')
    const roof = part(`roof-rail-${side}`,'舱顶防滚纵梁','pearl',[[.43,.63,side*77,167,94],[.64,.99,0,105,542]],at([side*393,0,0]))
    roof.pipe([[0,1986,575],[0,2013,1080],[0,2016,1360],[0,1988,1695],[0,1903,2120],[0,1616,2750],[0,1421,2970],[0,1108,3230],[0,934,3273]],25,'pearl',56,16)
    roof.box([46,69,28],[0,1999,1360],4,'steel')
    roof.box([51,53,26],[0,1961,605],5,'steel')
    roof.box([47,77,23],[0,1883.5,2120],5,'steel')
    roof.box([46,78,30],[0,1589,2750],5,'steel')
    const upright = part(`windshield-post-${side}`,'前风挡承载支柱','steel',spread(0,124,679),at([0,0,0]))
    upright.pipe([[side*393,932.9,3273.3],[side*393,894,3282],[side*392,840,3289],[side*398,816,3291]],21,'steel',18,16)
    const tab = part(`roof-knee-${side}`,'座舱顶梁三角接板','titanium',spread(side*115,262,0),at([side*393,0,0]))
    tab.plate([[-539,1593],[-438,1571],[-481,1719],[-553,1884],[-584,1912],[-584,1870],[-566,1745]], [hole(-516,1696,19),hole(-548,1780,14)],28,[0,0,0],'x')
    const stringer = part(`keel-side-${side}`,'机腹侧纵梁','carbon',spread(side*168,-124),at([side*574,456,316]))
    stringer.box([74,68,4860],[0,0,0],9)
    const outrigger = part(`keel-tie-${side}`,'前部地板横向连接片','titanium',spread(side*116,-164),at([side*515.75,464,1650]))
    outrigger.box([42.5,34,199],[0,0,0],3)
    const longeron = part(`deck-edge-${side}`,'承力甲板边梁','carbon',spread(side*242,275),at([side*508,1570,-942]))
    longeron.box([74,80,2730],[0,0,0],8)
    for (const [order,depth] of [-1865,-1130,-543,170].entries()) {
      const strut = part(`strut-${side}-${order}`,'钛合金甲板斜撑','titanium',spread(side*372,75),at([0,0,depth]))
      strut.rod([side*812,1049,0],[side*522,1487,0],19,'titanium',20,11)
      strut.box([49,43,63],[side*812,1037.5,0],6,'steel')
      strut.box([72,38,63],[side*522,1491,0],6,'steel')
      strut.rod([side*782,1089,0],[side*755,1130,0],23,'gold',20)
    }
  }
  const deck = part('deck','旋翼及发动机承力甲板','titanium',spread(0,209),at([0,1560,-940]))
  const riser = part('fuel-riser','机腹供油立管','gold',spread(-35,32,16),at([-105,1023,460]),{drives:['fuel-manifold']})
  riser.tube(8,5,1243,[0,0,0],'y','gold',16)
  for (const height of [-610,-346,134,603]) riser.tube(13,7,21,[0,height,0],'y','steel',12,1)
  const line = part('fuel-manifold','防火舱供油硬管','gold',spread(-293,299,0),at([0,0,0]),{drives:['engine-fcu']})
  line.pipe([[-105,1644.6,460],[-105,1665,460],[-138,1681,460],[-273,1681,460],[-302,1681,414],[-317,1681,336],[-408,1681,301],[-558,1681,269],[-575,1681,167],[-575,1681,-812],[-575,1729,-900],[-566,1803,-910],[-487,1810,-910],[-320,1810,-910],[-296,1826,-910],[-296,1851.8,-910]],8,'gold',96,12)
  for (const depth of [-710,-282,155]) line.tube(12,7,31,[-575,1681,depth],'z','rubber',16,2)
  line.tube(12,5,21,[-296,1841,-910],'y','titanium',6,1)
  const openings = []
  for (const sign of [-1,1]) for (let row=0;row<6;row++) openings.push(hole(sign*255,-1220+row*302,94,32))
  deck.plate([[-471,-1375],[471,-1375],[471,1375],[-471,1375]],openings,100,[0,0,0],'y')
  for (const sign of [-1,1]) {
    const skid = part(`power-rail-${sign}`,'动力舱防振安装轨','steel',spread(sign*131,285),at([sign*143,1640,-1415]))
    skid.box([61,60,1278],[0,0,0],7)
    for (const depth of [-410,0,410]) skid.box([64,54,86],[0,50,depth],6,'rubber')
  }
  const floorBeam = part('mixer-plinth','混控器安装横梁','steel',spread(0,-93,482),at([0,505,1625]))
  floorBeam.box([974,30,231],[0,0,0],7)
  const bow = part('nose-hoop','机头防撞框','pearl',spread(0,72,665),at([0,0,0]))
  bow.pipe([[-683,802,2778],[-629,796,2960],[-504,787,3214],[-299,782,3384],[0,776,3446],[299,782,3384],[504,787,3214],[629,796,2960],[683,802,2778]],33,'pearl',54,16)
  for (const sign of [-1,1]) bow.box([42,46,31],[sign*696,802,2785.5],4,'steel')
  for (const side of [-1,1]) {
    const arch = part(`nose-spine-${side}`,'机鼻下弦梁','carbon',spread(side*95,-68,572),at([0,0,0]))
    arch.pipe([[side*340,525,2779],[side*334,514,2978],[side*297,560,3155],[side*199,695,3351],[side*157,704,3380]],28,'carbon',26,16)
    arch.box([48,65,35],[side*340,525,2787.5],4,'steel')
  }
  const bulk = part('aft-firewall','尾梁承力防火隔板','steel',[[.65,.99,0,105,-560]],at([0,0,-2330]))
  bulk.plate([[-469,1610],[-462,1310],[-365,920],[-270,844],[270,844],[365,920],[462,1310],[469,1610]], [hole(0,1241,280,56),hole(-337,1491,57),hole(337,1491,57)],30)
  const beamStart = -2362, beamEnd = -7050, slope = 231/4688
  const radiusAt = depth=>368 + slope*(depth-beamStart)
  const boomTop = 1644
  for (let index=0;index<11;index++) {
    const depth = beamStart+(beamEnd-beamStart)*index/10, radius = radiusAt(depth)
    const rib = part(`boom-ring-${index}`,`尾梁环框 B${index+1}`,'titanium',[[.62,.98,0,0,-675-index*87]],at([0,boomTop-radius,depth]))
    rib.tube(radius,radius-28,20,[0,0,0],'z','titanium',48,1)
    rib.tube(radius,radius-9,32,[0,0,0],'z','steel',48,1)
  }
  const spine = part('boom-longeron','尾梁传动脊梁','carbon',spread(0,174,-732),at([0,1652,-4712]))
  spine.box([129,16,4790],[0,0,0],4)
  const lower = part('boom-keel','尾梁下弦抗扭梁','carbon',spread(0,-173,-735),at([0,0,0]))
  lower.rod([0,886.3,-2350],[0,1349.5,-7050],18,'carbon',16)
  for (const side of [-1,1]) {
    const stringer = part(`boom-side-${side}`,'尾梁侧向加强桁','titanium',spread(256*side,0,-728),at([0,0,0]))
    stringer.rod([side*383,1276,-2350],[side*152,1507,-7050],14,'titanium',20)
    const horizontal = part(`stabilizer-${side}`,'水平安定面主梁','pearl',spread(side*654,0,-843),at([0,0,-6110]))
    horizontal.rod([side*214,1454,0],[side*1170,1454,-113],24,'titanium',20)
    horizontal.rod([side*219,1454,121],[side*1120,1454,85],15,'carbon')
    horizontal.box([25,46,192],[side*234,1454,68],5,'steel')
    for (let rib=0;rib<6;rib++) {
      const radial = 313+rib*157
      horizontal.box([13,52,346-rib*19],[side*radial,1454,24-rib*11],6,'pearl')
    }
  }
  const fin = part('fin-spar','垂直安定面翼梁','pearl',spread(-348,208,-1680),at([0,0,0]))
  fin.beam([0,1507,-7194],[0,2870,-7497],50,61,'pearl',6)
  fin.box([75,54,158],[0,1507,-7145],4,'steel')
  fin.box([50,132,67],[0,1572,-7099.5],4,'steel')
  fin.beam([0,1510,-7271],[0,2867,-7651],28,34,'titanium',4)
  for (let rib=0;rib<8;rib++) fin.box([63,14,242-8*rib],[0,1580+rib*177,-7260-rib*44],4,'steel')
  const bumper = part('tail-guard','防尾碰弹性护杆','steel',spread(0,-269,-1581),at([0,0,0]))
  bumper.pipe([[0,1326,-7050],[0,1227,-7120],[0,1069,-7031],[0,1026,-6794],[0,1060,-6625],[0,1260,-6480]],13,'titanium',38,12)
  bumper.box([32,12,26],[0,1324,-7050],3,'steel')
}
