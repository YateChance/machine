import { armor, dark, steel, bronze, hot, rubber, rect, circle, teeth } from '../geometry.js'
import { datum, sides, tag, roadZ, rollerZ, rollerY, radius, pitch, links, TAU } from '../kin.js'

const stations = Array.from({ length:7 }, (_,index) => index)
const move = (across, up, forward, start = 0, end = 1) => [[start,end,across,up,forward]]
const getTrack = (kin,side) => kin.tracks[side === 1 ? 0 : 1]
const stationName = (side,index) => `${tag(side)}${index+1}`
export function hull({make}) {
  const floor = make('hull-keel','01','双层承力底板',armor,[0,285,-285],move(0,-355,0,.22,.93),{envelope:true})
  floor.box([2280,50,6830],undefined,armor,42,4)
  for (const across of [-1010,-665,0,665,1010]) floor.box([86,28,6480],[across,-39,0],dark,12,3)
  for (const side of sides) {
    const code = tag(side)
    const sidePlate = make('hull-wall-'+code,'02'+code,'侧甲 · 摆臂孔列',armor,[side*1165,0,0],move(side*218,0,0,.5,.97),{envelope:true})
    const holes = stations.map(index => circle(roadZ(side,index)+210,565,39.35,64))
    sidePlate.plate('x',[[-3700,310],[3130,310],[3800,818],[3800,870],[3060,1240],[-3700,1240]],50,undefined,armor,holes)
    for (let index=0;index<11;index++) {
      const forward=-3380+index*610
      sidePlate.plate('x',rect(604,120,12),27,[side*38.5,1175,forward],index===3||index===7?dark:armor,[],3,index%2?.84:1.04)
      sidePlate.plate('x',rect(565,18,5),8,[side*56,1209,forward],dark,[],1,.73)
      for (const offset of sides) {
        sidePlate.cyl('x',18,11,[side*57.5,1149,forward+offset*252],dark,0,2,16)
        sidePlate.cyl('x',12,13,[side*65,1149,forward+offset*252],steel,0,1.6,6,.72)
      }
      if(index%3!==1 && index!==9) sidePlate.plate('x',rect(73,220,11),15,[side*32.5,983,forward+250],armor,[circle(0,60,18,18),circle(0,-60,18,18)],2,.87)
    }
    const step=make('hull-step-'+code,'14'+code,'舷侧分段检修踏板',armor,[side*1165,0,0],
      [[0,.05,side*38,0,0],[.05,.23,side*78,390,0],[.52,1,side*398,115,0]],{early:true,envelope:true})
    step.box([25,18,6708],[side*65,1184,-330],dark,4,2)
    for (let index=0;index<11;index++) {
      const forward=-3380+index*610
      const flange = [0,1,9,10].includes(index)?319:198
      step.box([flange,34,603],[side*(flange/2+63),1188,forward],armor,22,3,index%2?.85:1)
      step.box([26,58,603],[side*(flange+51),1176,forward],dark,5,2,.94)
      for (const end of sides) {
        step.cyl('y',14,11,[side*(flange+43),1210,forward+end*256],steel,0,2,6,.65)
        step.box([flange-27,12,25],[side*(flange/2+64),1211,forward+end*211],steel,5,2,.57)
      }
      if ([0,1,9,10].includes(index)) {
        for(let slot=0;slot<8;slot++) step.box([flange-61,18,21],[side*(flange/2+56),1214,forward+(slot-3.5)*49],dark,4,2,1.3)
      }
    }
    for (const index of stations) {
      const id = stationName(side,index), pivot = roadZ(side,index) + 210
      const anchor = make('anchor-'+id,'03'+code,'扭杆对侧锚座',dark,[-side*1098,565,pivot],move(-side*46,0,0,.63,1))
      anchor.plate('x',[[-66,-255],[66,-255],[61,37],[34,73],[-34,73],[-61,37]],84,undefined,dark,[circle(0,0,39.35,64)])
      anchor.cyl('x',58,8,[side*46,0,0],steel,39.35,2,64)
      anchor.bolts('x',6,49,5,6,[side*53,0,0],dark)
      const rib = make('keel-rib-'+id,'04','底板帽形横筋',dark,[side*527,337,pivot-92],move(0,-170,0,.28,1))
      rib.plate('z',[[-519,-27],[519,-27],[480,27],[-480,27]],46)
    }
    for (const [index,forward] of [-3080,-1910,-670,560,1810,2830].entries()) {
      const beam = make(`hull-flank-${code}${index}`,'05'+code,'舷侧加强梁',armor,[side*1110,951,forward],move(-side*70,0,0,.25,.78))
      beam.plate('x',rect(136,578,16),60,undefined,armor,[-168,0,168].map(offset => circle(0,offset,41,24)))
    }
    const rail = make(`hull-bed-${code}`,'06'+code,'动力包承重托梁',dark,[side*810,642,-2310],move(-side*58,0,0,.48,1))
    rail.box([100,32,2420],undefined,dark,8,2)
    for (const forward of [-1230,1190]) rail.box([94,32,60],[0,0,forward],steel,4,2)
  }
  const deck = make('hull-deck','07','双检修口顶甲板',armor,[0,1275,0],move(0,380,0,.08,.7),{ envelope:true,blockedBy:['hull-access'] })
  deck.plate('y',rect(2380,6760,34,0,-320),70,undefined,armor,[circle(0,240,1008,128),rect(2080,2460,24,0,-2320),rect(376,620,61,0,2090)])
  for (const side of sides) {
    for (let index = 0; index < 24; index++) deck.cyl('y',11,8,[side*1173,39,index*273-3480],steel,0,1.2,6,.6)
    for (const forward of [1660,2180,2700]) {
      deck.box([845,12,502],[side*670,41,forward],armor,23,3,.85)
      for (const across of [300,1040]) for (const offset of [-210,210]) deck.cyl('y',13,8,[side*across,51,forward+offset],dark,0,1,6)
      for (const across of [406,908]) {
        deck.box([108,12,32],[side*across,53,forward-226],dark,4,2)
        deck.cyl('x',12,103,[side*across,62,forward-226],steel,0,1,18,.7)
      }
      if(forward===2700) {
        deck.box([532,9,296],[side*683,51.5,forward],dark,14,2)
        for(let index=0;index<15;index++)deck.box([18,10,267],[side*683+(index-7)*33,61,forward],armor,4,1,.85)
        for(const offset of sides)deck.box([550,11,13],[side*683,69,forward+offset*84],steel,3,1,.63)
      } else {
        deck.box([191,8,96],[side*676,51,forward],armor,18,2,1.16)
        deck.hose([[side*621,56,forward],[side*624,76,forward],[side*677,79,forward],[side*729,76,forward],[side*732,56,forward]],7,dark,1,14)
      }
    }
    deck.box([79,21,456],[side*1132,46,-2705],dark,8,3)
    deck.hose([[side*1132,53,-2910],[side*1132,106,-2881],[side*1132,107,-2515],[side*1132,55,-2496]],13,steel,.67)
    for(const forward of [-3490,-1990,-1250,1300,2380,2990]) {
      deck.box([85,26,152],[side*1125,48,forward],dark,12,4)
      deck.plate('x',rect(117,71,24),28,[side*1125,83,forward],steel,[circle(0,3,22,24)],2,.8)
    }
  }
  const hatch = make('hull-access','08','驾驶席舱口与滑轨',dark,[0,1325,2090],move(0,505,0,0,.56),{envelope:true,blockedBy:['hatch-driver']})
  hatch.plate('y',rect(465,795,64),30,undefined,dark,[rect(376,620,61)],3)
  for (const side of sides) {
    hatch.box([31,30,670],[side*211,0,688],steel,6,3,.7)
    hatch.box([15,18,1310],[side*227,24,316],armor,6,2)
    for(const offset of [-267,-171,-80,14,256,467,729,962]) hatch.cyl('y',6,7,[side*227,36,offset],steel,0,1,6)
  }
  for (const [id,forward] of [['firewall',-1070],['driver',1450]]) {
    const wall = make('hull-'+id,id==='driver'?'09':'10',id==='driver'?'驾驶舱隔墙':'动力防火隔板',dark,[0,932,forward],move(0,10,forward>0?155:100,.35,1))
    wall.box([2120,616,40],undefined,dark,9,3)
    for (const across of [-920,-440,0,440,920]) wall.box([52,552,18],[across,0,forward>0?29:-29],armor,5,2)
  }
  const tail = make('hull-transom','11','尾部装甲横梁',armor,[0,800,-3740],move(0,0,-435))
  tail.box([2380,960,80],undefined,armor,12,5)
  for (const side of sides) {
    tail.box([917,536,34],[side*540,85,-57],dark,14,4)
    for (let index = 0; index < 14; index++) tail.box([884,18,48],[side*540,-155+index*36,-93],armor,6,3,.9,[-.27,0,0])
  }
  const front = make('hull-glacis','12','首上斜甲基体',armor,[0,0,0],move(0,130,350,.15,.9),{envelope:true})
  front.plate('x',[[3060,1240],[3800,870],[3840,926],[3060,1310]],2280)
  const slope=Math.atan2(384,780)
  const face=(across,forward,lift)=>[across,1310-(forward-3060)*384/780+lift*Math.cos(slope),forward+lift*Math.sin(slope)]
  front.box([853,31,486],face(0,3422,15.5),dark,24,5,.98,[slope,0,0])
  front.box([801,13,443],face(0,3422,37.5),armor,16,3,.8,[slope,0,0])
  for(const across of [-354,-189,0,189,354]) {
    front.box([41,15,400],face(across,3422,51),dark,4,1,.96,[slope,0,0])
    for(const forward of [3273,3580])front.cyl('y',13,10,face(across,forward,63),steel,0,1,6,.73,[slope,0,0])
  }
  for(const forward of [3111,3739]) for(let index=0;index<17;index++)front.cyl('y',13,9,face((index-8)*127,forward,4.5),steel,0,1,6,.8,[slope,0,0])
  for (const side of sides) {
    for (let index=0;index<5;index++) front.cyl('y',14,12,face(side*1080,3133+index*146,6),steel,0,1.5,6,.8,[slope,0,0])
    front.box([385,38,292],face(side*805,3355,19),dark,24,5,1,[slope,0,0])
    for (const index of [-1,1]) {
      const across = side*805+index*84
      front.cyl('z',72,137,face(across,3355,88),armor,0,6,36,.9,[slope,0,0])
      front.cyl('z',61,29,face(across,3419,88),dark,0,4,32,1,[slope,0,0])
      front.cyl('z',52,18,face(across,3439,88),steel,0,6,32,[.8,.83,.72],[slope,0,0])
      front.hose([face(across-73,3392,26),face(across-72,3392,158),face(across+72,3392,158),face(across+73,3392,26)],10,dark)
    }
    front.box([155,26,216],face(side*517,3470,13),steel,12,3,.61,[slope,0,0])
    front.plate('x',rect(148,130,47),64,face(side*517,3470,85),dark,[circle(0,10,39,32)],5,.9,[slope,0,0])
    front.cyl('x',23,157,face(side*517,3470,92),steel,0,3)
    front.box([368,26,99],face(side*831,3647,13),dark,6,3,.85,[slope,0,0])
    for(let index=0;index<9;index++)front.box([14,14,79],face(side*831+(index-4)*37,3647,33),steel,2,2,.65,[slope,0,0])
  }
  const chin = make('hull-chin','13','首下抗冲击基体',armor,[0,0,0],move(0,-90,350,.15,.9))
  chin.plate('x',[[3130,310],[3130,258],[3840,795],[3840,925],[3800,869],[3800,818]],2280)
  for (const side of sides) {
    chin.plate('x',rect(230,170,30),68,[side*811,761,3795],dark,[circle(40,0,42)])
    chin.cyl('x',32,144,[side*811,761,3835],steel,0,3)
    chin.box([1070,62,44],[side*558,843,3844],dark,9,3)
    for (let index=0;index<6;index++)chin.cyl('z',19,19,[side*(89+index*157),843,3875],steel,0,2,6)
  }
}

function wheels(body,side,sign,rim,wide,paint=armor) {
  const half = wide/2, face = sign * half
  body.cyl('x',rim,wide,undefined,rubber,rim-52,9,64,.82)
  body.turn('x',[[96,-half],[rim-66,-half],[rim-52,-half+8],[rim-52,half-8],[rim-64,half],[rim-79,half],[rim-85,half-16],[rim-118,15],[112,15],[96,30]],undefined,paint,64)
  body.cyl('x',rim-52,8,[face-sign*6,0,0],steel,rim-62,2,64,.83)
  body.cyl('x',122,wide,[0,0,0],dark,0,6,48)
  body.cyl('x',107,12,[face+sign*6,0,0],paint,0,3,48)
  body.cyl('x',rim-57,10,[face-sign*13,0,0],dark,rim-69,1,64)
  body.cyl('x',193,17,[sign*19,0,0],paint,178,3,48,.91)
  body.bolts('x',10,145,13,15,[sign*24,0,0],steel,.09,.75)
  if (sign === side) body.bolts('x',8,87,11,12,[face+sign*18,0,0],steel,.04)
}

export function suspension({make,mate}) {
  for (const side of sides) {
    const code = tag(side)
    for (const index of stations) {
      const id = stationName(side,index), pivot = roadZ(side,index)+210, shock = ![3,4].includes(index)
      const armState = kin => getTrack(kin,side).arms[index]
      const joint = { joint:'转动 · X', datum:'侧甲轴孔 '+id }
      const bar = make('bar-'+id,'01'+code,'横贯花键扭杆',steel,kin => [0,565,pivot,armState(kin).twist],move(side*140,0,0,.46,.82),joint)
      bar.journal('x',39,2330,[side*25,0,0],dark,64)
      bar.cyl('x',41,1940,undefined,steel,0,3,32,.54)
      mate('anchor-'+id,'bar-'+id,[side,0,0],39,92)
      if (shock) {
        const damper = make('shock-'+id,'02'+code,'旋转液压减振器',dark,[side*1214,565,pivot],move(side*338,0,0,.26,.76),joint)
        damper.cyl('x',105,48,undefined,dark,0,6,40)
        damper.cyl('x',85,14,[side*16,0,0],bronze,0,3,32)
        damper.bolts('x',8,76,11,6,[side*20,0,0],steel)
        damper.box([43,78,66],[0,82,-64],bronze,7,3)
        const stop = make('stop-'+id,'03','橡胶限位块',rubber,[side*1215,790,pivot-162],move(side*325,85,0,.4,.95))
        stop.box([50,58,130],undefined,dark,5,3)
        stop.box([48,72,107],[0,-65,0],rubber,8,5)
      } else {
        const hub=make('sleeve-'+id,'04','摆臂止推座',steel,[side*1214,565,pivot],move(side*338,0,0,.26,.76))
        hub.cyl('x',73,48,undefined,steel,0,5)
      }
      const arm = make('arm-'+id,'05'+code,'后拖式摆臂',steel,kin=>[side*1269,565,pivot,armState(kin).angle],move(side*435,0,0,.17,.68),joint)
      arm.plate('x',[[-260,-98],[-230,-201],[-158,-202],[42,-58],[64,12],[8,71],[-59,55]],52,undefined,steel,[circle(-107,-70,31,20)],3,.72)
      for (const [forward,height] of [[0,0],[-210,-148]]) {
        arm.cyl('x',76,62,[0,height,forward],dark,0,5)
        arm.bolts('x',6,56,8,7,[side*27,height,forward],steel)
      }
      const rolling = (across) => kin=>[side*across,armState(kin).y,armState(kin).z,getTrack(kin,side).road]
      const wheel = { joint:'滚动 · X', datum:'摆臂端轴 '+id }
      const inner = make('road-inner-'+id,'06','负重轮 · 内轮缘',armor,rolling(1382),move(side*587,0,0,.1,.62),wheel)
      wheels(inner,side,-side,333,140)
      inner.cyl('x',91,196,[side*168,0,0],steel,0,3)
      const outer = make('road-outer-'+id,'07','负重轮 · 外轮缘',armor,rolling(1718),move(side*750,0,0,.05,.61),{...wheel,blockedBy:['road-cap-'+id]})
      wheels(outer,side,side,333,140)
      const cap = make('road-cap-'+id,'08','轮毂防尘盖',dark,rolling(1816),move(side*868,0,0,0,.57),wheel)
      cap.cyl('x',65,32,undefined,armor,0,7)
      cap.cyl('x',36,12,[side*22,0,0],steel,0,4)
      cap.cyl('x',17,9,[side*32.5,0,0],hot,0,2,6)
    }
    for (let index=0;index<4;index++) {
      const forward = rollerZ(index), id = code+(index+1)
      const bracket = make('roller-axle-'+id,'09'+code,'托带轮轴座',dark,[side*1325,rollerY,forward],move(side*406,0,0,.21,.84))
      bracket.cyl('x',42,190,[-side*40,0,0],steel,0,3)
      bracket.cyl('x',79,36,[-side*117,0,0],dark,0,5)
      const roller=make('roller-'+id,'10','双缘托带轮',dark,kin=>[side*1550,rollerY,forward,getTrack(kin,side).roller],move(side*618,75,0,.11,.7),{joint:'滚动 · X'})
      roller.cyl('x',34,180,undefined,dark,0,2)
      for (const offset of [-1,1]) {
        roller.cyl('x',110,80,[offset*130,0,0],rubber,74,6,40)
        roller.cyl('x',74,80,[offset*130,0,0],armor,0,4,40)
        roller.bolts('x',6,51,8,8,[offset*174,0,0])
      }
    }
  }
}

function linkMotion(side,index,type) {
  return kin => {
    const link = getTrack(kin,side).shoes[index]
    const radial = type === 'pad' ? 109 : 0
    return [
      [0,.26,type === 'pin' ? side*634 : 0,0,0],
      [.27,.55,0,(link.y-datum.centerY)*.29 - radial*Math.cos(link.pitch),link.z*.055-radial*Math.sin(link.pitch)],
      [.55,.84,side*1910,0,0],
      [.84,1,0,(link.y-datum.centerY)*.12,link.z*.12]
    ]
  }
}

export function tracks({make,mate}) {
  for (const side of sides) {
    const code=tag(side), center=side*datum.trackX
    for (let index=0;index<links;index++) {
      const id=code+String(index+1).padStart(2,'0'), key='shoe-'+id
      const position = kin => {
        const link = getTrack(kin,side).shoes[index]
        return [center,link.y,link.z,link.pitch]
      }
      const joint = {joint:'闭合链 · 双销铰接',datum:`${code} · ${index+1} / ${links}`}
      const shoe=make(key,'01','铸钢履带板与诱导齿',dark,position,linkMotion(side,index,'shoe'),
        {...joint,blockedBy:['pin-'+id,'pin-'+code+String((index+links-1)%links+1).padStart(2,'0')]})
      shoe.box([486,45,226],[0,-.5,0],dark,14,3,1.21)
      for(const offset of sides) {
        shoe.box([26,4,206],[offset*48,19.6,0],steel,6,1,.47)
        shoe.box([132,3,212],[offset*168,20.5,0],dark,8,1,.8)
      }
      shoe.plate('x',[[-58,22],[58,22],[30,78],[19,86],[-26,86]],47,undefined,steel,[circle(0,49,12,12)],1.5,.56)
      const bore = circle(0,0,14.35,32)
      shoe.plate('x',[[-46,-21],[12,-21],[22,-10],[22,11],[11,21],[-46,21]],288,[0,0,153],steel,[bore],0,.58)
      for (const offset of [-1,1]) {
        shoe.plate('x',[[-22,-10],[-12,-21],[92,-21],[100,13],[71,21],[-12,21],[-22,11]],104,[offset*231,0,-153],steel,[bore],0,.64)
        shoe.box([66,39,146],[offset*249,-2,31],dark,8,3,1.25)
        shoe.cyl('x',22,9,[offset*287.5,0,-92],steel,0,2,16,.8)
        shoe.cyl('x',12,9,[offset*288,0,-92],dark,0,1,8)
        shoe.cyl('x',19,9,[offset*287.5,0,-153],dark,14.35,1,32)
        shoe.box([25,13,136],[offset*278,-14,28],steel,7,2,.56)
      }
      const pad = make('pad-'+id,'02','可换双块硫化胶垫',rubber,position,linkMotion(side,index,'pad'),joint)
      pad.box([470,9,213],[0,-27.5,0],dark,14,2)
      for (const offset of [-1,1]) {
        pad.box([221,30,202],[offset*117,-47,0],rubber,18,6,1.04)
        pad.box([179,21,25],[offset*117,-36,105],dark,7,3)
      }
      const pin = make('pin-'+id,'03'+code,'履带连接轴销',steel,position,linkMotion(side,index,'pin'),joint)
      pin.journal('x',14,591,[side*.5,0,153],steel,32)
      pin.cyl('x',21,12,[side*298.5,0,153],dark,0,2,20)
      pin.cyl('x',12,5,[side*307,0,153],steel,0,1,8)
      mate(key,'pin-'+id,[side,0,0],14,586)
    }
    for (const drive of [true,false]) {
      const position = (across,spin) => kin => {
        const track = getTrack(kin,side)
        return [side*across,datum.centerY,datum.rear+(drive ? 0 : track.span),spin ? drive ? track.sprocket : track.idler : 0]
      }
      const support=make((drive?'drive-hub-':'idler-yoke-')+code,(drive?'04':'05')+code,drive?'侧减速器法兰壳':'偏心张紧曲臂',dark,position(1250,false),move(side*485,0,0,.86,1))
      support.cyl('x',drive?202:139,120,undefined,dark,0,9,48)
      support.bolts('x',12,drive?170:112,13,16,[side*47,0,0],steel)
      if (!drive) {
        support.plate('x',[[-69,-91],[66,-43],[56,119],[-182,219],[-244,172],[-234,80]],53,[-side*28,0,0],armor,[circle(-161,134,37,24)],3)
        support.cyl('z',47,222,[0,146,-324],bronze,0,5)
        support.cyl('z',29,134,[0,146,-196],steel,0,4)
      }
      const hub = make((drive?'drive-sprocket-':'idler-')+code,drive?'06':'07',drive?'双片齿廓主动轮':'双辐诱导轮',armor,position(1550,true),
        move(side*760,0,0,.85,1),{joint:'转动 · X',datum:drive?'后终传':'张紧曲臂'})
      hub.cyl('x',154,480,undefined,dark,0,9,48)
      for (const offset of [-1,1]) {
        const holes = Array.from({length:10},(_,index) => {
          const angle = (index+.5)*TAU/10
          return circle(284*Math.cos(angle),284*Math.sin(angle),61,16)
        })
        const rim = drive ? teeth(10,439,479,Math.PI/2,.143) : circle(0,0,datum.idlerR,80)
        hub.plate('x',rim,drive?28:82,[offset*161,0,0],armor,[circle(0,0,152,48),...holes],2)
        hub.cyl('x',404,20,[offset*(drive?185:212),0,0],steel,360,4,64,.68)
        hub.cyl('x',213,46,[offset*(drive?198:205),0,0],armor,114,6,48)
        hub.cyl('x',349,9,[offset*(drive?180:206),0,0],dark,341,2,64,.98)
        hub.cyl('x',220,14,[offset*(drive?214:221),0,0],steel,209,2,64,.62)
        hub.bolts('x',16,382,12,13,[offset*(drive?201:228.5),0,0],steel)
        hub.bolts('x',12,178,15,16,[offset*(drive?229:236),0,0],steel)
      }
      const end=make((drive?'drive-cover-':'idler-cover-')+code,drive?'08':'09',drive?'终传检修盖':'张紧轮轴盖',dark,position(1807,true),move(side*921,0,0,.84,1))
      end.cyl('x',137,34,undefined,dark,0,6)
      end.cyl('x',94,22,[side*28,0,0],armor,0,5)
      end.cyl('x',64,11,[side*44.5,0,0],dark,0,3,36)
      end.cyl('x',27,15,[side*57.5,0,0],steel,0,4,8,.71)
      end.bolts('x',6,49,8,9,[side*54.5,0,0],steel)
      end.bolts('x',10,109,10,11,[side*22.5,0,0])
    }
  }
}
