import { armor, dark, steel, bronze, rubber, rect, circle } from '../geometry.js'
import { sides, tag, DEG } from '../kin.js'

export const shift = (across,up,forward,start=0,end=1) => [[start,end,across,up,forward]]
export const rise = (height,start,end) => shift(0,height,0,start,end)
export const rotary = {rotates:true,datum:'上座圈安装面'}
export const roofLift = rise(3450,.03,.94)
export const turretPlate = {...rotary,envelope:true}
export const port = side => [side*836,2750,-644]
const panel = {envelope:true}
const exterior = {...turretPlate,strip:true}
const mount = (path,options,global) => ({...options,globalPath:[...global,...path]})
const outward = (side,distance,start=.26,end=.81) => shift(side*distance,0,0,start,end)

function cheeks(make,side) {
  const code=tag(side)
  for (const [index,inner,outer] of [[0,460,968],[1,973,1500]]) {
    const across=(inner+outer)/2, width=outer-inner, forward=1245+(1500-across)*.4
    const sweep=-side*.4, origin=[side*across,0,forward]
    const remove=shift(0,0,660,.02,.35).concat(outward(side,440+index*160,.42,1))
    const global=outward(side,1180,.42,1)
    const halves=side<0&&!index ? [[1556,1937,90,557],[2061,2600,627,91]] : [[1556,1997,90,630],[2002,2600,692,91]]
    for(const [level,[bottom,top,start,end]] of halves.entries()) {
      const key=`${code}${index}${level}`, lip=level?1:-1
      const layer=(from,to)=>[[start+from,bottom],[start+to,bottom],[end+to,top],[end+from,top]]
      const path=remove.concat(rise(lip*74,.39,.91))
      const rear=make('wedge-back-'+key,`01${key}`,'箭形楔甲 · 间隙背板',dark,origin,path,
        mount(path,{...exterior,blockedBy:['wedge-nera-'+key]},global))
      rear.sweptPlate([[0,bottom],[start,bottom],[end,top],[0,top]],width,sweep,undefined,armor,5,.84)
      if(!level) {
        const bridge=halves[1][0]-top
        for(const offset of [-207,207]) rear.box([62,bridge+6,80],[offset,top+(bridge-6)/2,153+offset*sweep],dark,7,2)
      }
      const laminate=path.concat(shift(0,0,166,0,.47))
      const stack=make('wedge-nera-'+key,`02${key}`,'NERA · 弹性夹层盒',steel,origin,laminate,
        mount(laminate,{...exterior,blockedBy:['wedge-face-'+key]},global))
      for(const [low,high,family,tone] of [[1.35,17,steel,.68],[17,48,rubber,.71],[48,60,bronze,.72],[60,81,rubber,.76],[81,102.65,steel,.84]])
        stack.sweptPlate(layer(low,high),width-14,sweep,undefined,family,1.6,tone)
      const release=path.concat(shift(0,0,353,0,.47))
      const skin=make('wedge-face-'+key,`03${key}`,'楔形复合装甲 · 外斜面',armor,origin,release,mount(release,exterior,global))
      skin.sweptPlate(layer(104,162),width,sweep,undefined,armor,6,[.91,1.08,.97,.89][index*2+level])
      const slope=(end-start)/(top-bottom)
      for(const margin of [47,top-bottom-47])for(const offset of [-width/2+45,0,width/2-45]) {
        const edge=start+162+margin*slope+offset*sweep
        const rotation=[-Math.atan(slope),-Math.atan(sweep),0,'YXZ']
        skin.cyl('z',16,12,[offset,bottom+margin,edge],dark,0,2,16,.88,rotation)
        skin.cyl('z',10,16,[offset,bottom+margin,edge+4],steel,0,1,6,.95,rotation)
      }
    }
  }
  const sleeve=shift(side*711,0,0,.73,1)
  const shroud=make('mantlet-'+code,'04'+code,'随动防盾 · 分瓣装甲',armor,[0,2240,1309],sleeve,
    mount(sleeve,{envelope:true,elevates:true,separateSolids:true,strip:true,joint:'俯仰 · X',datum:'耳轴中心'},shift(0,0,742,.24,.66).concat(outward(side,620,.73,1))))
  const arc=Array.from({length:31},(_,index)=>Math.PI*(index/30-.5))
  const profile=[[3,-426],[305,-426],[438,-211],[438,172],[336,262],[3,262],...arc.map(angle=>[3+205*Math.cos(angle),-205*Math.sin(angle)])]
  shroud.plate('z',profile.map(([across,up])=>[across*side,up]),261,[0,0,130.5],armor,[],5)
  shroud.plate('z',profile.map(([across,up])=>[across*side*.96,up*.95]),39,[0,0,280.5],dark,[],4)
  shroud.plate('z',profile.map(([across,up])=>[across*side*.92,up*.92]),43,[0,0,321.5],armor,[],4,1.07)
  shroud.plate('x',[[-990,317],[-34,317],[64,262],[224,262],[194,301],[0,368],[-945,368]],366,[side*186,0,0],armor,[],5,.96)
  for(const distance of [-900,-681,-462,-243,-24]) {
    shroud.cyl('y',13,9,[side*321,372.5,distance],steel,0,1,6,.77)
    shroud.cyl('y',13,9,[side*41,372.5,distance],steel,0,1,6,.77)
  }
  shroud.box([224,11,531],[side*181,373.5,-464],dark,16,2,.8)
  for(let index=0;index<7;index++)shroud.box([208,8,37],[side*181,383,-675+index*70],armor,6,2)
  for(const angle of [-1.34,-.89,-.44,0,.44,.89,1.34])shroud.cyl('z',15,13,[side*222*Math.cos(angle),222*Math.sin(angle),349.5],steel,0,2,6,.68)
}

function flanks(make,side) {
  const code=tag(side), drift=outward(side,495,.32,.89), carrier=outward(side,1050,.32,.89)
  const plate=make('turret-wall-'+code,'05'+code,'炮塔承力侧围',armor,[side*1330,2075,-600],drift,mount(drift,turretPlate,carrier))
  plate.plate('x',[[-1870,-377],[-1740,-525],[1592,-525],[1845,-378],[1845,525],[-1550,525],[-1870,352]],300,undefined,armor,
    [rect(1051,562,98,1155,48),rect(616,553,78,198,48)],11,.88)
  plate.box([174,107,729],[-side*237,-535,798],dark,26,6)
  plate.box([174,50,470],[-side*237,-493,340],armor,17,4)
  for(const forward of [-1590,-1120,-649,-175,294,768,1242,1670]) {
    plate.plate('x',rect(345,57,11),17,[side*158.5,-339,forward],dark,[],3,.78)
    for(const distance of [-148,148])plate.cyl('x',13,14,[side*174,-339,forward+distance],steel,0,2,6,.79)
  }
  for(const [index,forward,length] of [[0,-1760,1110],[1,-620,1157],[2,590,1258]]) {
    const path=drift.concat(outward(side,264,.12,.66),shift(0,0,(index-1)*80,.69,1))
    const slab=make(`turret-applique-${code}${index}`,'06'+code+index,'炮塔侧甲 · 折边挂板',armor,[side*1480,2105,forward],path,mount(path,index===0?turretPlate:exterior,carrier))
    slab.plate('z',[[0,-325],[79,-325],[133,-207],[133,332],[53,476],[0,476]].map(([across,up])=>[side*across,up]),length,undefined,armor,[],5,index===1?.86:1)
    for(const direction of sides)for(const up of [-152,269]) {
      const point=[side*139,up,direction*(length/2-56)]
      slab.cyl('x',22,12,point,dark,0,3,20)
      slab.cyl('x',13,18,point,steel,0,2,6)
    }
    if(!index)for(let slot=0;slot<8;slot++)slab.plate('x',rect(59,312,15),10,[side*138,32,(slot-3.5)*99],dark,[rect(37,283,9)],2,.89)
  }
  const rear=drift.concat(shift(0,0,-396,.03,.28))
  const gatePath=drift.concat(shift(0,0,-145,.3,.55),rise(210,.56,.96))
  const gate=make('bustle-gate-'+code,'24'+code,'尾舱后部检修装甲门',armor,[side*596.5,2036,-2442],gatePath,
    mount(gatePath,{...turretPlate,blockedBy:['bustle-basket-'+code]},carrier))
  gate.plate('z',rect(1167,811,43),44,undefined,armor,[],4,.84)
  for(const offset of [-303,0,303])gate.box([1053,18,12],[0,offset,28],dark,4,2)
  gate.plate('z',rect(907,589,45),5,[0,0,-24.5],dark,[rect(858,545,39)],1,.87)
  for(const up of [-344,344])for(let index=0;index<7;index++)gate.cyl('z',13,5,[(index-3)*165,up,-24.5],steel,0,1,6,.72)
  const bin=make('bustle-basket-'+code,'07'+code,'尾舱储物栏 · 折弯框',dark,[side*754,1810,-2470],rear,mount(rear,turretPlate,carrier))
  bin.box([1496,40,411],[0,0,-205.5],armor,28,4)
  for (const offset of [-715,-338,59,436,714]) {
    bin.box([30,470,30],[offset,255,-394],steel,5,2,.7)
    bin.plate('x',[[-381,20],[-381,158],[-258,20]],18,[offset,0,0],dark,[circle(-346,59,22,16)])
  }
  for(const height of [40,188,336,479]) {
    bin.box([1484,26,22],[0,height,-420],armor,6,2)
    bin.box([22,26,421],[side*734,height,-210.5],armor,5,2)
  }
  for(let slot=0;slot<17;slot++)bin.box([9,430,9],[(slot-8)*82,235,-401],dark)
  bin.box([67,475,36],[side*691,228,-18],armor,6,3)
  for(const row of [0,1]) {
    const forward=100,up=2052+row*219, retreat=drift.concat(outward(side,457,.12,.66),rise(row?48:-48,.65,1))
    const bracket=make(`smoke-bracket-${code}${row}`,'08'+code+row,'烟幕管组 · 槽形托座',dark,[side*1613,up,forward],retreat,mount(retreat,exterior,carrier))
    bracket.box([60,130,852],[side*30,0,0],dark,11,4)
    for(const offset of [-380,-195,195,380])bracket.cyl('x',15,18,[side*69,-40,offset],steel,0,2,6)
    for(let column=0;column<4;column++) {
      const offset=(column-1.5)*195, key=code+row+column
      const path=retreat.concat(shift(side*(214+row*62),0,(column-1.5)*16,.01,.45))
      const tube=make('smoke-tube-'+key,'09'+code,'烟幕筒 · 防尘端盖',armor,[side*1673,up,forward+offset],path,mount(path,{...exterior,datum:'烟幕架端面'},carrier))
      tube.cyl('x',60,86,[side*43,0,0],dark,0,4,32)
      const rotation=[0,-side*.39,side*.54,'YZX']
      const along=distance=>[side*(70+distance*Math.cos(.54)*Math.cos(.39)),distance*Math.sin(.54),distance*Math.cos(.54)*Math.sin(.39)]
      tube.cyl('x',64,218,along(109),armor,47,4,32,1.04,rotation)
      for(const distance of [33,191])tube.cyl('x',69,17,along(distance),steel,59,2,32,.61,rotation)
      tube.cyl('x',60,11,along(217),dark,0,3,32,.83,rotation)
      tube.cyl('x',47,4,along(224),rubber,0,1,24,.98,rotation)
    }
  }
}

function topDeck(make,mate) {
  const path=rise(572,.03,.94)
  const deck=make('turret-roof','10','炮塔双舱口顶甲板',armor,[0,2630,0],path,mount(path,{...turretPlate,blockedBy:['hatch-ring-L','hatch-ring-R']},roofLift))
  const plan=[[-1478,-1018],[1478,-1018],[1478,1330],[459,1738],[459,196],[-459,196],[-459,1738],[-1478,1330]]
  deck.plate('y',plan,60,undefined,armor,[...sides.map(side=>circle(side*836,-302,261,72)),rect(860,1022,45,0,-326)],5,1.09)
  for(const side of sides) {
    for(let station=0;station<12;station++)deck.cyl('y',13,9,[side*1435,34.5,-960+station*199],steel,0,2,6,.77)
    for(const forward of [-901,1136]) {
      deck.box([175,17,72],[side*946,38.5,forward],dark,10,3,.78)
      deck.plate('z',rect(119,87,36),25,[side*946,90.5,forward],steel,[circle(0,3,27,28)],2,.69)
    }
    for(const forward of [970,1280])deck.box([610,8,206],[side*898,34,forward],armor,19,2,forward===970?.86:1.16)
    const center=port(side),code=tag(side),ringPath=path.concat(rise(178,.04,.78))
    const coaming=make('hatch-ring-'+code,'11','潜望镜座与舱口围圈',dark,center,ringPath,mount(ringPath,{...turretPlate,blockedBy:['hatch-'+code]},roofLift))
    coaming.cyl('y',309,60,[0,-60,342],armor,261,6,80,1.1)
    coaming.cyl('y',323,18,[0,-81,342],steel,289,3,80,.78)
    coaming.cyl('y',290,9,[0,-34.5,342],rubber,263,1,80)
    coaming.bolts('y',24,301,8,6,[0,-27,342],steel)
    for(const offset of [-122,122]) {
      coaming.box([54,58,74],[offset,-61,0],dark,6,2)
      coaming.cyl('x',32,54,[offset,0,0],steel,13.35,3,48,.61)
    }
    const pinPath=ringPath.concat(outward(side,395,0,.22))
    const pin=make('hatch-pin-'+code,'23'+code,'舱盖横向铰链销',steel,center,pinPath,mount(pinPath,rotary,roofLift))
    pin.journal('x',13,310)
    pin.cyl('x',20,12,[side*161,0,0],steel,0,2,24)
    mate('hatch-ring-'+code,'hatch-pin-'+code,[side,0,0],13,304)
    const lidPath=ringPath.concat(rise(304,.23,.68))
    const lid=make('hatch-'+code,'12'+code,side>0?'车长铰接装甲舱盖':'装填手铰接装甲舱盖',armor,
      kin=>[...center,kin.hatchAngle],lidPath,mount(lidPath,{...turretPlate,separateSolids:true,datum:'舱盖铰链销',joint:'铰接 · X',blockedBy:['hatch-grab-'+code,'hatch-pin-'+code]},roofLift))
    lid.cyl('y',289,60,[0,0,342],armor,0,7,72,.95)
    lid.cyl('y',263,14,[0,37,342],armor,0,4,72,1.12)
    lid.cyl('y',220,4,[0,46,342],dark,212,1,64,.89)
    lid.bolts('y',16,244,10,8,[0,48,342],steel,.1,.8)
    lid.box([145,49,149],[0,0,102],dark,15,4)
    lid.cyl('x',32,174,undefined,armor,13.35,3,48)
  }
  const coverPath=path.concat(rise(324,0,.82))
  const hood=make('turret-dorsal','13','炮尾上方拱形防护罩',armor,[0,2660,0],coverPath,mount(coverPath,{...exterior,separateSolids:true},roofLift))
  hood.plate('x',[[-920,0],[-804,132],[-567,311],[224,311],[224,270],[-555,270],[-778,93],[-850,0]],894,undefined,armor,[],4)
  for(const side of sides) {
    hood.plate('x',[[-850,0],[-778,93],[-555,270],[224,270],[224,0]],25,[side*429,0,0],dark)
    for(let index=0;index<7;index++)hood.cyl('y',12,9,[side*389,315.5,148-index*107],steel,0,1,6,.73)
  }
  hood.box([614,9,501],[0,315.5,-157],armor,17,2,.94)
  hood.plate('z',rect(832,261,16),25,[0,139,211.5],armor,[],4,.8)
  for(const offset of [-342,-171,0,171,342])hood.cyl('z',12,11,[offset,227,229.5],steel,0,1,6)
}

function skirts(make,side) {
  const code=tag(side), carrier=outward(side,2800,.03,.92)
  for(let index=0;index<7;index++) {
    const forward=(index-3)*933-210,key=code+(index+1)
    const trayPath=outward(side,621,.03,.92).concat(shift(0,0,(index-3)*64,.28,.88))
    const ledge=make('fender-rail-'+key,'14'+code,'翼板 · 分段铰链梁',armor,[side*1190,1258,forward],trayPath,mount(trayPath,panel,carrier))
    ledge.box([704,36,926],[side*352,0,0],armor,13,4,index%2?.89:1.06)
    ledge.box([29,56,910],[side*688,3,0],dark,7,3)
    ledge.box([568,12,779],[side*342,24,0],armor,24,3,index%3?.88:1.17)
    for(const across of [93,599])for(const offset of [-350,350])ledge.cyl('y',13,11,[side*across,35.5,offset],steel,0,1,6,.7)
    for(const offset of [-330,330]) {
      ledge.box([62,30,107],[side*734,0,offset],dark,6,3)
      ledge.cyl('z',26,107,[side*765,0,offset],steel,12.4,3,28,.74)
    }
    const hinge=kin=>[side*1955,1258,forward,0,0,side*kin.skirtAngle]
    const path=trayPath.concat(outward(side,260,0,.48))
    const options={...panel,joint:'铰接 · Z',datum:'翼板铰链轴',strip:true}
    const back=make('skirt-liner-'+key,'15'+code,'重型侧裙 · 铰接背衬',dark,hinge,path,mount(path,{...options,blockedBy:['skirt-armor-'+key]},carrier))
    back.box([54,409,921],[0,-259.5,0],dark,17,4)
    back.box([41,111,473],[0,-55.5,0],armor,9,3)
    back.cyl('z',26,520,undefined,armor,0,3,32)
    for(const offset of [-265,265])back.cyl('z',11.9,20,[0,0,offset],steel,0,2,24)
    for(const offset of [-301,0,301])back.box([18,355,54],[-side*36,-246,offset],steel,5,2,.46)
    const skin=path.concat(outward(side,198,.03,.61))
    const tile=make('skirt-armor-'+key,'16'+code+index,'NERA 重型侧裙板',armor,hinge,skin,mount(skin,options,carrier))
    const outline=[[-461,-54],[-434,-27],[432,-27],[461,-66],[461,-444],[421,-489],[-408,-489],[-461,-421]]
    tile.plate('x',outline,21,[side*37.5,0,0],rubber,[],3,.84)
    tile.plate('x',outline,58,[side*77,0,0],armor,[],6,[.92,.82,1.04,1.1,.88,.96,1][index])
    tile.plate('x',rect(817,53,5),9,[side*110.5,-95,0],armor,[],2,.77)
    for(const offset of [-397,397])for(const up of [-94,-407]) {
      tile.cyl('x',18,13,[side*112.5,up,offset],dark,0,2,20,.88)
      tile.cyl('x',11,19,[side*115.5,up,offset],steel,0,2,6,.75)
    }
  }
  for(const end of sides) {
    const path=outward(side,621,.03,.92).concat(shift(0,0,end*378,.08,.77))
    const wing=make('mudguard-'+code+tag(end),'17'+code+tag(end),end>0?'前折弯挡泥板':'后悬挡泥板',armor,[side*1542,1258,-210+end*3262],path,mount(path,panel,carrier))
    wing.plate('x',[[0,18],[445,18],[730,-163],[730,-198],[432,-18],[0,-18]].map(([forward,up])=>[end*forward,up]),704,undefined,armor,[],4)
    for(const offset of [-278,0,278]) {
      wing.box([42,19,419],[offset,27.5,end*222],dark,8,3,.76)
      wing.cyl('y',13,11,[offset,42.5,end*72],steel,0,1,6,.72)
    }
    wing.box([666,192,21],[0,-259,end*720],rubber,7,3)
    wing.box([680,42,16],[0,-202,end*738.5],steel,5,2,.68)
  }
}

function hullTrim(make,side) {
  const code=tag(side),slope=Math.atan2(384,780)
  const face=(across,forward,height)=>[side*across,1310-(forward-3060)*384/780+height*Math.cos(slope),forward+height*Math.sin(slope),slope]
  const eject=shift(0,230,620,0,.47), global=shift(0,294,659,.5,.97)
  const nose=make('glacis-block-'+code,'18'+code,'首上附加复合装甲块',armor,face(211,3422,78),eject,mount(eject,panel,global))
  nose.box([414,20,559],undefined,dark,29,4)
  nose.box([412,56,549],[0,38,0],armor,33,6,.97)
  for(const offset of [-147,147])for(const end of [-197,197])nose.cyl('y',14,10,[offset,71,end],steel,0,2,6,.78)
  const cage=make('lamp-cage-'+code,'19'+code,'头灯折弯护栅',dark,face(805,3355,0),eject,mount(eject,panel,global))
  for(const offset of [-201,201])cage.box([17,199,232],[offset,99.5,0],armor,5,3)
  for(const offset of [-93,93])cage.cyl('x',12,418,[0,199,offset],steel,0,2,24,.73)
  for(const offset of [-134,0,134])cage.box([19,10,218],[offset,202,0],dark,4,2)
  const hookPath=shift(0,-77,528,.08,.75)
  const hook=make('tow-eye-'+code,'20'+code,'前拖曳环与加强耳',steel,[side*811,724,3910],hookPath,mount(hookPath,panel,global))
  hook.plate('x',rect(182,138,52,91,0),57,undefined,steel,[circle(105,0,43,36)],4,.69)
  hook.box([72,66,26],[0,-32,13],dark,7,3)
}

function grilles(make,side) {
  const code=tag(side),path=shift(0,0,-601,0,.4).concat(outward(side,330,.41,.9))
  const global=shift(0,0,-774,0,.4).concat(outward(side,1610,.41,.9))
  const hinge=kin=>[side*508,1332,-3628,kin.grilleAngle]
  const frame=make('grille-'+code,'21'+code,'冷却检修翻盖 · 百叶框',armor,hinge,path,mount(path,{...panel,joint:'铰接 · X',datum:'散热格栅尾轴',strip:true},global))
  frame.plate('y',rect(1010,1118,25,0,559),44,undefined,armor,[rect(907,978,18,0,559)],4)
  for(const offset of [-346,346])frame.cyl('x',22,214,[offset,0,0],dark,8,3,24)
  for(const across of [-479,479])for(let offset=0;offset<7;offset++)frame.cyl('y',11,9,[across,26.5,offset*158+66],steel,0,1,6,.8)
  for(let index=0;index<8;index++) {
    const forward=139+index*120,release=path.concat(rise(95+index*27,.1,.83))
    const blade=make(`grille-vane-${code}${index}`,'22','散热导流百叶',dark,kin=>[side*508,1332-forward*Math.sin(kin.grilleAngle),-3628+forward*Math.cos(kin.grilleAngle),kin.grilleAngle+kin.vaneAngle],release,
      mount(release,{...panel,strip:true,joint:'联动 · X',datum:'百叶框侧轴'},global))
    blade.box([905,17,107],undefined,armor,11,3,.81)
    for(const offset of [-31,31])blade.box([877,9,13],[0,13,offset],dark,4,2)
    for(const offset of [-374,0,374])blade.box([21,7,94],[offset,21,0],steel,4,1,.63)
  }
}

export function shell({make,mate}) {
  for(const side of sides) {
    cheeks(make,side)
    flanks(make,side)
    skirts(make,side)
    hullTrim(make,side)
    grilles(make,side)
  }
  topDeck(make,mate)
}
