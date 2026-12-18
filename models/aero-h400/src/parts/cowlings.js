import { at, cabin, smooth, add } from '../kin.js'
import { origin } from '../geometry.js'
import { blend, panel, patch, surround, windowSet } from './skins.js'
import { buildEmpennage } from './empennage.js'

export const breadth = height=>952-67*(Math.max(0,1100-height)/490)**2-125*(Math.max(0,height-1100)/660)**2
export const shellPath = (side,layer=0,rise=0,shift=0)=>[[0,.145,side*3160,0,0],[.39,.92,side*layer,rise,shift]]
const fixed = at(origin)

function seam(body,map) {
  body.mesh(surround((across,up,depth)=>map(across,up,depth+2.7),[.003,.002,.997,.998,.037],[.011,.01,.989,.99,.033],2.8,1,30),origin,undefined,'rubber')
  for (const along of [.029,.971]) for (const height of [.046,.4,.91]) {
    body.tube(5.7,0,3.4,map(along,height,1.6),'x','titanium',12,.7)
  }
}

export function buildCowlings(model,factory) {
  const skin=factory('fuselage_cowlings','FC')
  for (const side of [-1,1]) {
    const name=side>0?'left':'right',door=state=>state.doors[name],slide=state=>state.doors.slide
    const make=(id,label,material,layer=0,rise=0,shift=0,pose=fixed,options={})=>{
      const globalPath=shellPath(side,layer,rise,shift)
      const path=[[.01,.4,side*535,0,0],globalPath[1]]
      return skin(`${id}-${name}`,label,material,path,pose,{globalPath,envelope:true,variant:name,...options})
    }
    const curve=(start,end,bottom,top,offset=0)=>(along,up,depth)=>{
      const height=blend(bottom,top,up)
      return [side*(breadth(height)+depth+offset),height,blend(start,end,along)]
    }
    const pilot = make('pilot-door','前铰式驾驶舱门','pearl',55,0,65,door,{mates:[{type:'Revolute',axis:[0,1,0],pivot:[side*cabin.hingeX,0,cabin.hingeZ],travel:[0,-side*cabin.swing]}],blockedBy:[`latch-${name}`]})
    for (const [id,title,low,high,opening] of [['quarter','下视窗',614,1010,[.108,.13,.92,.87,.32]],['pilot','驾驶侧窗',1010,1758,[.067,.059,.932,.916,.18]]]) {
      const seal=make(`${id}-gasket`,`${title}压条`,'rubber',160,0,65,door)
      const glass=make(`${id}-glass`,`${title}夹层玻璃`,'glazing',315,0,65,door)
      windowSet(pilot,seal,glass,curve(1151,2220,low,high),opening,[.016,low===614?.04:.023])
    }
    const latch=make('latch','驾驶舱外拉手','steel',446,0,65,door)
    seam(pilot,curve(1151,2220,614,1758))
    latch.box([26,28,61],[side*(breadth(985)+13),985,1224],7)
    latch.box([19,19,155],[side*984,985,1280],8,'chrome')
    for (const [index,height] of [791,1450].entries()) {
      const barrel=make(`hinge-${index}`,'驾驶舱门铰链','titanium',396,0,65,door)
      const width=breadth(height)
      barrel.tube(14,6,84,[side*cabin.hingeX,height,cabin.hingeZ],'y','steel',24,2)
      barrel.box([959-width,11,46],[side*(width+967)/2,height,2190],3)
      barrel.box([16,19,25],[side*962,height,2203],3,'steel')
      const pin=make(`hinge-pivot-${index}`,'铰链枢轴销','chrome',396,126,65)
      pin.tube(5.8,0,91,[side*cabin.hingeX,height,cabin.hingeZ],'y','chrome',20)
      pin.tube(11,0,6,[side*cabin.hingeX,height+45,cabin.hingeZ],'y','gold',16,1)
      const anchor=index?939:954
      pin.box([964-anchor,7,46],[side*(964+anchor)/2,height+47,2245],2,'steel')
    }
    const cabinDoor=make('sliding-door','后滑客舱门','pearl',0,0,-35,slide,{mates:[{type:'Prismatic',axis:[0,0,-1],travel:[0,cabin.slide]}]})
    const upper=curve(-24,1110,944,1584)
    cabinDoor.mesh(panel(curve(-24,1110,614,944),6,10,10))
    seam(cabinDoor,curve(-24,1110,614,1584))
    windowSet(cabinDoor,make('cabin-seal','客舱窗密封条','rubber',154,0,-35,slide),make('cabin-glass','客舱侧窗','glazing',290,0,-35,slide),upper,[.09,.13,.893,.915,.21],[.018,.031])
    const handle=make('slider-lock','滑门内扣把手','steel',380,0,-35,slide)
    handle.box([23,37,153],[side*(breadth(920)+12),920,973],11)
    handle.box([25,17,126],[side*(breadth(920)+26),921,970],6,'titanium')
    for (const [order,height] of [604,1594].entries()) {
      const width=breadth(order?1584:614)
      const track=make(`slider-rail-${order}`,'客舱门滑移导轨','titanium',100,order?100:-106,-103)
      track.box([33,18,2222],[side*(width-5),height,0],5)
      track.box([12,9,2218],[side*(width+12),height,0],4,'steel')
      for (const station of [77,1020]) cabinDoor.box([15,5,68],[side*(width-7),order?1582:616,station],2,'steel')
    }
    const post=make('door-post','碳纤加强门框','pearl',-64,0,2)
    post.mesh(panel(curve(1111,1147,614,1758),2,30,32))
    post.box([74,48,30],[side*886,990,1131],6,'titanium')
    post.mesh(panel(curve(1117,1144,635,1740,-32),2,22,16),origin,undefined,'carbon')
    const rocker=make('rocker','机腹侧缘整流板','carbon',-110,-293,14)
    rocker.mesh(panel((along,up,depth)=>[side*(600+282*(1-(1-up)**3.4)+depth),405+189*up,blend(-1940,2228,along)],12,16,8))
    rocker.box([37,16,2094],[side*604,413,454],5,'titanium')
    for (const [start,end] of [[-1938,-1250],[-1060,1050],[1250,2220]]) {
      rocker.mesh(panel((along,up,depth)=>[side*(531+127*up+depth),248+176*up,blend(start,end-(end===2220?165*(1-up):0),along)],5,6,9))
    }
    for (let station=-1880;station<2228;station+=142) {
      rocker.tube(6.4,0,4,[side*877,529,station],'x','titanium',12,1)
      if ((station+1880)%426===0) rocker.box([8,18,59],[side*869,505,station],3,'steel')
    }
    const threshold=make('threshold','舱门门槛包边','pearl',-132,-153,25)
    threshold.mesh(panel(curve(-24,2228,594,613,-27),8,2,24))
    threshold.box([31,18,1097],[side*876,604,1679],4)
    const shoulder=make('shoulder','座舱上缘加强骨','pearl',63,203,0)
    shoulder.mesh(panel(curve(-24,1110,1604,1758),10,8,15))
    shoulder.mesh(panel(curve(-24,2228,1759,1764),12,2,15))
    const roof=(along,up,depth)=>{
      const station=blend(544,2228,up),crown=2092-132*(Math.max(0,station-1330)/898)**2
      return [side*(.5+820*along),blend(crown,1775,along**3.8)+depth,station]
    }
    const crown=make('canopy','座舱顶盖','pearl',-174,338,40)
    crown.mesh(panel(patch(roof,0,0,1,.42),20,8,10))
    windowSet(crown,make('skylight-seal','天窗压圈','rubber',-174,444,40),make('skylight','防晒天窗','glazing',-174,572,40),patch(roof,0,.42,1,1),[.106,.133,.87,.87,.29],[.023,.022])
    const back=make('dorsal-fillet','座舱后肩过渡罩','pearl',-56,258,-54)
    back.mesh(panel((across,up,depth)=>{
      const horizontal=blend(698,805,up)
      return [side*(horizontal+depth),blend(1611,1757,up),blend(-24,543,across)]
    },8,6))
    back.mesh(panel((across,up,depth)=>[side*(.5+820*across),blend(1926-158*across**6,2092-317*across**3.8,up),543+depth],20,6,6))
    buildBow(make,side)
    buildBody(make,side)
    buildPowerShell(make,side)
  }
  buildEmpennage(skin)
}

function buildBow(make,side) {
  const nose=(across,up,depth)=>{
    const angle=across*Math.PI/2,cosine=Math.cos(angle),sine=Math.sin(angle)
    const radius=1-.20*(1-up)**3+.018*Math.sin(Math.PI*up)
    return [side*(.5+sine*(941*radius+depth)),blend(397,909,up),2229+cosine*(1320*radius+depth)]
  }
  const bow=make('nose-fairing','复合曲面机鼻罩','pearl',88,-81,409)
  windowSet(bow,make('brow-seal','机鼻窗弹性压条','rubber',180,-81,509),make('chin-glass','机鼻下视观察窗','glazing',296,-81,642),nose,[.272,.198,.887,.886,.34],[.017,.038],32)
  const pan=make('nose-pan','头部下颌防磨罩','carbon',36,-316,381)
  for (let index=0;index<12;index++) {
    const across=.035+index*.081
    bow.ball(5.7,nose(across,.955,0),'chrome',10)
  }
  bow.mesh(surround((across,up,depth)=>nose(across,up,depth+3),[.022,.55,.141,.812,.16],[.032,.57,.131,.793,.16],4,1,12),origin,undefined,'titanium')
  bow.mesh(surround((across,up,depth)=>nose(across,up,depth+1),[.032,.57,.131,.793,.16],null,3,4,12),origin,undefined,'steel')
  pan.mesh(panel((across,up,depth)=>[side*(.5+752*Math.sin(across*Math.PI/2)),396+depth,2229+(1+1055*Math.cos(across*Math.PI/2))*up],24,6,8))
  pan.box([73,13,190],[side*451,402.5,2610],4,'steel')
  const wind=(across,up,depth)=>{
    const angle=across*Math.PI/2,cosine=Math.cos(angle),sine=Math.sin(angle)
    const width=blend(941,820,up**2.6)+18*Math.sin(Math.PI*up)
    const station=2229+cosine*(1320*(1-up**1.7)+112*Math.sin(Math.PI*up)+depth*(1-up))
    return [side*(.5+width*blend(sine,across,up**1.8)+depth*sine),blend(910,1960-185*across**3.8,up)+depth*up,station]
  }
  const glazing=make('windscreen','全景气泡风挡','glazing',353,278,835)
  windowSet(make('windscreen-rim','风挡承力窗框','pearl',100,159,274),make('windscreen-seal','风挡胶条','rubber',205,217,548),glazing,wind,[.015,.029,.973,.957,.091],[.015,.024],32)
  const wiper=make('wiper','双臂风挡雨刮器','steel',488,283,1065)
  const hub=wind(.185,.016,0)
  wiper.tube(12,0,42,add(hub,[0,0,26]),'z','titanium',24,3)
  wiper.tube(11,0,11,add(hub,[0,0,47]),'z','steel',8,1)
  const sweep=Array.from({length:10},(_,index)=>wind(.31+index*.011,.105+index*.068,29))
  wiper.pipe([add(hub,[0,0,48]),wind(.25,.113,60),wind(.31,.26,45),sweep[5]],8,'steel',26)
  wiper.pipe(sweep,8,'rubber',32)
  wiper.pipe(sweep.map(point=>add(point,[side*6,2,5])),5,'steel',32)
}

function buildBody(make,side) {
  const map=(along,up,depth)=>{
    const station=blend(-2710,-25,along),amount=smooth((station+2710)/605)
    const angle=blend(-1.51,1.163,up),width=blend(401*Math.cos(angle),breadth(594+up*1017)-48,amount)
    return [side*(width+depth),blend(1293+401*Math.sin(angle),594+1017*up,amount),station]
  }
  const flank=make('fuselage-side','后舱侧蒙皮','pearl',-120,0,-250)
  flank.mesh(panel(map,48,28,9))
  const inset=(across,up,depth)=>map(across,up,depth+4)
  flank.mesh(surround(inset,[.329,.09,.614,.823,.143],[.332,.098,.611,.815,.139],6,1,28),origin,undefined,'steel')
  flank.mesh(surround(inset,[.66,.231,.815,.67,.13],[.663,.239,.812,.662,.13],5,1,24),origin,undefined,'steel')
  flank.mesh(panel(patch(inset,.646,.076,.994,.091),12,2,6),origin,undefined,'titanium')
  for (const along of [.356,.589,.781]) {
    const [horizontal,height,station]=map(along,.685,0)
    flank.box([10,30,64],[horizontal+side*3,height,station],4,'titanium')
    flank.box([9,13,40],[horizontal+side*10,height,station],4,'rubber')
  }
  for (const along of [.324,.618,.84]) for (let index=0;index<10;index++) flank.ball(4.5,map(along,.11+index*.085,0),'titanium',8)
  const cap=map(.722,.47,0)
  flank.tube(54,0,9,add(cap,[side*4,0,0]),'x','titanium',40,3)
  flank.tube(43,0,6,add(cap,[side*10,0,0]),'x','steel',40,2)
  flank.box([8,12,49],add(cap,[side*15,0,0]),3,'chrome')
  for (let index=0;index<5;index++) flank.box([12,102,14],map(.852+index*.011,.32,2),3,'rubber')
  for (const station of [-1835,-820,-240]) {
    const rib=make(`skin-rib${station}`,'侧蒙皮内肋','carbon',-298,0,-250)
    const location=(station+2710)/2685
    rib.mesh(panel((along,up,depth)=>map(location+(along-.5)*.009,.14+.78*up,depth-10),2,22,22))
    rib.box([25,34,24],[side*861.8,985,station],3,'titanium')
  }
  const waist=make('aft-chine','后舱碳纤腹板','carbon',-70,-210,-258)
  waist.mesh(panel((along,up,depth)=>{
    const station=blend(-2709,-1941,along),amount=smooth((station+2710)/540),lip=map((station+2710)/2685,0,0)
    return [side*(blend(12,643+194*Math.sin(up*1.44),amount)+depth),lip[1]-7-(1-up)*(1+181*amount),station]
  },42,12,8))
  const flankCap=make('aft-cap','后舱肩部整流片','pearl',-87,149,-250)
  flankCap.mesh(panel((along,up,depth)=>{
    const [width,height,station]=map(.077+.923*along,1,0)
    return [side*blend(Math.abs(width)-10,Math.min(Math.abs(width)-26,689),up),height+depth+9+26*Math.sin(Math.PI*up),station]
  },44,10,7))
  flankCap.box([17,10,42],[side*802,1616,-1160],2,'steel')
  waist.box([22,11,65],[side*827,588.5,-2004],2,'steel')
  const underside=make('belly-keel','锻造碳腹部护板','carbon',0,0,0,fixed,{path:[[.12,.9,side*176,-540,0]],globalPath:[[0,.32,0,-1770,0],[.48,.93,side*180,-240,0]]})
  underside.mesh(panel((across,along,depth)=>[side*(.5+403*across),126+9*across**3-depth,blend(-1040,1020,along)],12,14,8))
  for (const station of [-785,101]) underside.box([60,9,60],[side*162,139.5,station],3,'steel')
}

function buildPowerShell(make,side) {
  const options={removableCover:true},cover=(id,title,finish,layer,rise=0,shift=0)=>make(id,title,finish,layer,rise,shift,fixed,options)
  for (const [group,start,end] of [['engine',-2020,-399],['mgb',-398,428]]) {
    const engine=group==='engine'
    const map=(along,up,depth)=>{
      const station=blend(start,end,along),amount=engine?along:1
      const width=blend(541,637,amount)+24*Math.sin(Math.PI*up)-95*up**3
      return [side*(width+depth),blend(1611,blend(2122,2190,amount),up),station]
    }
    const shell=cover(`${group}-cowl`,engine?'涡轴检修整流罩':'主减速器整流罩','pearl',-390,0,engine?-122:41)
    const vent=cover(`${group}-intake`,engine?'发动机进气格栅':'主减散热百叶','steel',-283,0,engine?-122:41)
    const bezel=cover(`${group}-rim`,'进气口防磨唇边','titanium',-188,0,engine?-122:41)
    windowSet(shell,bezel,vent,map,engine?[.26,.257,.922,.807,.19]:[.095,.235,.86,.688,.21],[.02,.045],20,true)
    const hood=cover(`${group}-hood`,engine?'涡轴上检修盖':'桅杆避让上盖','pearl',-398,223,engine?-122:41)
    hood.mesh(panel((along,up,depth)=>{
      const [width,height,station]=map(along,1,0),inner=engine?.5:370
      return [side*blend(Math.abs(width)-1,inner,up),height+9+depth+80*Math.sin(up*Math.PI/2),station]
    },16,12,8))
    if (!engine) {
      hood.mesh(panel((along,up,depth)=>{
        const station=blend(-398,428,along),edge=Math.sqrt(Math.max(0,350**2-station**2))
        return [side*blend(375,Math.max(.5,edge),up),2279+depth+8*up,station]
      },48,6,8))
      shell.mesh(panel((across,up,depth)=>[side*(.5+across*(641-100*up**3)),blend(1735,2190,up),429+depth+61*(1-across**3)*Math.sin(Math.PI*up)],18,14,7))
      hood.mesh(panel((across,up,depth)=>[side*(.5+across*541),blend(2199,2287-80*across**4,up),428+depth],16,4,7))
    }
    for (let index=0;index<9;index++) shell.ball(4.5,map(.067+index*.108,.94,0),'chrome',8)
    for (const [index,along] of [.075,.94].entries()) {
      const bolt=cover(`${group}-dzus-${index}`,'四分之一转快拆锁','titanium',-142,0,engine?-122:41)
      const center=map(along,.117,2)
      bolt.tube(17,0,8,add(center,[side*4,0,0]),'x','steel',24,1)
      bolt.tube(12,0,6,add(center,[side*10,0,0]),'x','chrome',24,1)
      bolt.box([2,3,15],add(center,[side*13,0,0]),1,'rubber')
      shell.record.blockedBy.push(bolt.record.id)
    }
    const vanes=cover(`${group}-vanes`,engine?'斜流分离导叶':'排气导流片','carbon',-74,0,engine?-122:41)
    for (let index=0;index<(engine?13:8);index++) {
      const along=(engine?.329:.187)+index*(engine?.042:.077)
      const low=engine?.349:.333,high=engine?.714:.587
      vanes.mesh(panel((across,up,depth)=>map(along+across*.012+.016*up,blend(low,high,up),17+depth+across*11),1,6,17))
    }
    shell.box([Math.abs(map(.5,0,0)[0])-518,16,66],[side*(Math.abs(map(.5,0,0)[0])+518)/2,1619,blend(start,end,.5)],4,'steel')
  }
}
