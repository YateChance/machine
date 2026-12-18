import {box,plate,disk,torus,turn,tube,bend,loop,repeat,tau,fastener,alongX,alongY,alongZ,stage} from '../geometry.js'
import {rotation} from '../model.js'

const feedPoints=[[-195,429],[195,429],[-186,46],[186,46]]
export const ringTips=[126,141].flatMap((radius,index)=>[-1,1].map(sign=>[sign*(index?34:15),256-Math.sqrt(radius**2-(index?34:15)**2)]))
export const rearHoles=[...feedPoints,...ringTips]
export const wallHoles=[[0,256,6.3],[203,365,17.3],[-199,400,5.5],...rearHoles.map(([right,top])=>[right,top,7.25])]
export function chamber(add) {
  const front=alongZ(365,.34,.83)
  add('back','后壁拉深穿孔板','enamel',alongZ(-95,.6,1),[
    plate([0,248,-178],[470,420,4],12,wallHoles.map(([right,top,radius])=>[right,top-248,radius])),
    tube(loop(355,357,32).map(([right,up])=>[right,256+up,-176]),2.25,'enamel',10,true),
    ...[-1,1].map(side=>plate([side*205,249,-175],[33,174,2],13))
  ],{blockedBy:['fan-shaft','probe','light-socket','broil','bake','ring-0','ring-1']})
  add('ceiling','蒸汽孔顶衬','enamel',alongY(69,.64,1),[
    plate([0,456.5,20],[470,392,3],2,[[155,10,14.3]],'y'),
    tube(loop(414,355,23).map(([right,front])=>[right,455,front+20]),2.3,'enamel',10,true)
  ],{blockedBy:['vent-stack','wool-top']})
  add('floor','内胆底部接油板','enamel',alongY(-52,.69,1),[
    plate([0,55.5,20],[470,392,3],2,[],'y'),
    tube(loop(418,348,27).map(([right,front])=>[right,57,front+20]),2.4,'enamel',10,true)
  ],{blockedBy:['wool-bottom','bake']})
  for (const sign of [-1,1]) {
    const side=sign<0?'左':'右'
    add(`liner${sign}`,`${side}侧压筋衬板`,'enamel',alongX(sign*68,.61,.99),[
      plate([sign*233.5,256,20],[392,398,3],3,[],'x'),
      ...[84,162,216,304,376,410].map(top=>plate([sign*231,top,18],[336,8,2],4,[],'x')),
      ...[70,442].map(top=>plate([sign*230.5,top,19],[374,16,3],7,[],'x'))
    ],{blockedBy:[`wool-side${sign}`,`ladder${sign}`]})
    for (const [index,top] of [113,190,269,342,395].entries()) {
      add(`boss${sign}-${index}`,'侧壁搁架压座','enamel',alongX(sign*55,.62,1),
        [plate([sign*229.5,top,31],[300,9,5],4,[],'x'),plate([sign*226.5,top,31],[293,4,1],2,[],'x','chrome')])
    }
  }
  const screwPts=[-1,1].flatMap(sign=>[36,476].map(top=>[sign*251,top]))
  add('mouth','圆角炉口压框','pan',front,[
    plate([0,256,218.5],[528,466,5],17,[[0,0,461,391,29],...screwPts.map(([right,up])=>[right,up-256,2.5])]),
    tube(loop(466,396,29).map(([right,up])=>[right,up+256,221]),1.9,'motor',10,true)
  ],{blockedBy:['seal',...screwPts.map((_,index)=>`mouth-screw${index}`)]})
  add('seal','编织玻纤连续门封','cord',alongZ(386,.34,.83),tube(loop(484,414,31).map(([right,top])=>[right,top+256,226.5]),5.5,'cord',16,true),{blockedBy:['door-inner']})
  for (const [index,[right,top]] of screwPts.entries()) {
    add(`mouth-screw${index}`,'门框沉头螺钉','motor',alongZ(407,.34,.83),[disk([right,top,218.5],2.25,5),fastener([right,top,221],'z',4,1,'motor')])
    const side=Math.sign(right),end=Math.sign(top-256)
    add(`seal-hook${index}`,'门封弹簧挂钩','steel',alongZ(405,.34,.83),
      tube(bend([[side*246,256+end*207,221.9],[side*245,256+end*207,225],[side*245,256+end*196,225],[side*242,256+end*196,225]],2),.86))
  }
  const slots=repeat(23,index=>[(index-11)*20,0,16,6,2])
  add('exhaust-grid','炉口排风百叶框','graphite',alongZ(350,.34,.83),plate([0,496,219],[522,14,6],2,slots))
  for (const side of [-1,1]) {
    add(`register${side}`,'排风支耳','zinc',alongZ(377,.34,.83),box([side*246,496,224],[21,13,4],1))
    add(`register-bolt${side}`,'排风支耳螺栓','motor',alongZ(393,.34,.83),fastener([side*246,496,226],'z',3))
  }
  add('lock-base','门锁支座','zinc',alongZ(375,.34,.83),plate([0,481,222.5],[66,13,3],3,[[0,0,2.5]]))
  add('lock','热解安全锁钩','steel',alongZ(387,.34,.83),[plate([9,481,225.5],[27,7,3],3,[[-9,0,2.4]]),box([19,478,225.5],[6,7,3],1)],
    {motion:rotation([0,481,0],'z',kin=>kin.lockAngle),mate:'Z 轴旋锁',blockedBy:['lock-pin']})
  add('lock-pin','门锁肩轴','brass',alongZ(407,.34,.83),[disk([0,481,224],2.16,6),disk([0,481,228],4,2)])
  add('switch','锁止微动开关','rubber',alongZ(396,.34,.83),[box([-19,481,227],[21,9,6],1),box([-7,481,227],[3,3,3],.5,'brass')])
}
function coil(front,top,count,half,back) {
  const points=[[-half,top,-215]]
  for (let index=0;index<count;index++) {
    const across=-half+index*2*half/(count-1)
    const position=index%2?back:front
    if (index) points.push([across,top,index%2?front:back])
    points.push([across,top,index===count-1?-215:position])
  }
  return tube(bend(points,28,10),4.3,null,12)
}
export function heaters(add) {
  const broilPath=[alongZ(53,.35,.61),alongY(40,.74,.99)]
  add('broil','顶部双回路烧烤管','broil',broilPath,coil(178,429,8,195,-104),{blockedBy:['lug0','lug1'],mate:'后端双插座'})
  add('bake','下置蛇形烘焙管','bake',[alongZ(52,.35,.61),alongY(-74,.63,1)],coil(185,46,8,186,-123),{blockedBy:['lug2','lug3']})
  add('bake-plate','隐藏式导热压板','zinc',alongY(-89,.58,1),plate([0,40.5,17],[429,367,2],16,[],'y'))
  for (const [index,front] of [-61,111].entries()) {
    add(`hanger${index}`,'烧烤管吊架','steel',[alongY(64,.65,1)],
      [box([0,434.5,front],[421,2,8],.8),...[-1,1].map(sign=>box([sign*200,445.25,front],[3,19.5,8],.7))])
    add(`bake-strap${index}`,'烘焙管顶压片','steel',alongY(-63,.66,1),box([0,52.15,front],[406,3.5,9],.9))
  }
  for (const [index,[right,up]] of rearHoles.entries()) {
    add(`ferrule${index}`,'陶瓷穿墙绝缘管','ceramic',alongZ(-176,.47,.93),[
      disk([right,up,-193],7,34,'z',null,28,4.6),disk([right,up,-211.5],8.4,3,'z',null,28,4.6)
    ],{blockedBy:[`lug${index}`],type:'heat-grommet'})
    add(`lug${index}`,'加热器插片端子','brass',alongZ(-207,.38,.79),[box([right,up,-222],[6,1.8,14],.5),disk([right,up,-216],4.5,2)],{type:'heat-lug'})
  }
  for (const [index,radius] of [126,141].entries()) {
    const [left,right]=ringTips.slice(2*index,2*index+2),start=Math.asin(right[0]/radius)
    const points=repeat(97,step=>{
      const angle=start+(tau-2*start)*step/96
      return [radius*Math.sin(angle),256-radius*Math.cos(angle),-149]
    })
    points.unshift([...right,-215]);points.push([...left,-215])
    add(`ring-${index}`,index?'外匝对流加热管':'内匝对流加热管','ring',alongZ(index?92:71,.4,.86),tube(bend(points.slice(0,3),9,5).slice(0,-1).concat(points.slice(2,-2),bend(points.slice(-3),9,5).slice(1)),4.3,null,14),
      {blockedBy:repeat(4,slot=>`ring-clip${slot}`)})
  }
  for (let index=0;index<4;index++) {
    const angle=(index+.5)*Math.PI/2,right=133.5*Math.cos(angle),up=256+133.5*Math.sin(angle)
    add(`standoff${index}`,'环管陶瓷支柱','ceramic',alongZ(19,.58,.98),disk([right,up,-164.7],14.5,22.6,'z',null,32,2.4))
    add(`ring-clip${index}`,'双环固定压片','steel',alongZ(110,.38,.86),turn(plate([right,up,-143.5],[32,11,2.3],4,[[0,0,2.45]]),2,angle),{blockedBy:[`ring-bolt${index}`]})
    add(`ring-bolt${index}`,'压片肩螺钉','chrome',alongZ(145,.36,.84),[disk([right,up,-156.25],2.15,27.5),fastener([right,up,-142.35],'z',4)])
  }
}
