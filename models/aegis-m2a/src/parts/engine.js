import { armor, dark, steel, bronze, hot, rubber, rect, circle, teeth } from '../geometry.js'
import { sides, tag, TAU } from '../kin.js'

const drift = (across,up,forward,start=0,end=1) => [[start,end,across,up,forward]]
const bankZ = -1840, coolerZ = -2965
const mount = {datum:'动力包快拆托架'}
const rotation = {datum:'曲轴主轴颈',joint:'转动 · Z'}

export function powerpack({make,mate}) {
  const tray=make('engine-tray','01','动力包整体托架',dark,[0,680,-2310],drift(0,-305,0,.28,1),{...mount,envelope:true})
  tray.plate('y',rect(1984,2340,57),44,undefined,dark,[-1,1].flatMap(side=>[-795,-228,339,906].map(forward=>rect(347,304,35,side*514,forward))),4)
  for(const side of sides) for(const forward of [-1070,1070]) tray.bolts('y',4,33,10,13,[side*573,28.5,forward],steel)
  const block=make('engine-block','02','V12 柴油机筋板缸体',dark,[0,0,bankZ],[],{...mount,envelope:true,blockedBy:['engine-crank']})
  block.plate('z',[[-312,702],[312,702],[386,741],[142,985],[-142,985],[-386,741]],1030,undefined,dark,[circle(0,840,48.35,64)])
  for(let index=0;index<13;index++) block.box([660,29,22],[0,723,index*81-486],steel,4,2,.53)
  for(const forward of [-1,1]) {
    block.cyl('z',112,16,[0,840,forward*523],steel,48.35,3,64)
    block.bolts('z',12,86,9,10,[0,840,forward*536],dark)
  }
  const crank=make('engine-crank','03','曲轴与主轴颈',steel,kin=>[0,840,bankZ,0,0,kin.crank],drift(0,0,1208,.27,.9),{...rotation,blockedBy:['engine-flywheel'],drives:['engine-flywheel']})
  crank.journal('z',48,1110,undefined,steel,64)
  mate('engine-block','engine-crank',[0,0,1],48,1086)
  const flywheel=make('engine-flywheel','04','曲轴飞轮齿圈',dark,kin=>[0,840,-1237,0,0,kin.crank],drift(0,0,1480,.17,.82),rotation)
  flywheel.plate('z',teeth(46,117,127,0,.29),66,[0,0,-15],steel,[circle(0,0,51,32)])
  flywheel.cyl('z',78,71,[0,0,-12.5],dark,0,5)
  flywheel.cyl('z',43,26,[0,0,36],steel,0,4)
  flywheel.bolts('z',8,62,8,9,[0,0,27.5])
  const intake=make('engine-intake','05','中央进气稳压箱',armor,[0,1051,bankZ],drift(0,365,25,.34,.96),mount)
  intake.box([266,132,1010],undefined,armor,39,9)
  for(let index=0;index<15;index++) intake.box([234,15,26],[0,73.5,-422+index*60],dark,7,2)
  const feed=make('engine-feed','06','燃油分配歧管',bronze,[0,1150,bankZ],drift(0,595,66,.1,.83),{...mount,drives:['engine-crank']})
  feed.box([111,36,877],undefined,dark,12,4)
  for(const side of sides) feed.cyl('z',15,944,[side*55,14,0],bronze,0,2)
  for (const side of sides) {
    const code=tag(side), roll = -side*Math.PI/4
    const bank = (normal,forward=0,tangent=0)=>[side*(253+(normal+tangent)*Math.SQRT1_2),874+(normal-tangent)*Math.SQRT1_2,bankZ+forward,0,0,roll]
    const remove = (normal,start,end) => drift(side*normal*.707,normal*.707,0,start,end)
    const cylinders = make('engine-bank-'+code,'07'+code,'六缸水套与铸造筋',steel,bank(58),remove(177,.51,1),mount)
    cylinders.box([272,116,1020],undefined,steel,21,6,.64)
    for(let index=0;index<6;index++) {
      cylinders.cyl('x',55,17,[side*144.5,0,index*164-410],dark,0,5,28)
      cylinders.cyl('x',43,11,[side*158.5,0,index*164-410],hot,0,3,24)
    }
    const head=make('engine-head-'+code,'08'+code,'柴油机气缸盖',armor,bank(155),remove(332,.36,.93),mount)
    head.box([272,78,1020],undefined,armor,28,6)
    for(let index=0;index<12;index++) head.box([276,11,21],[0,33.5,-451+index*82],steel,4,2,.65)
    const cover = make('engine-valves-'+code,'09'+code,'气门室盖',dark,bank(221),remove(493,.24,.92),{...mount,envelope:true})
    cover.box([224,54,998],undefined,dark,24,7)
    for(const offset of [-88,-64,64,88]) cover.box([12,11,930],[offset,32.5,0],steel,3,2,.74)
    for(let index=0;index<6;index++) {
      const nozzle = make(`engine-injector-${code}${index+1}`,'10','高压喷油器',steel,bank(291,index*160-400),remove(655,.06,.81),mount)
      nozzle.cyl('y',32,86,undefined,steel,0,5,24)
      nozzle.cyl('y',42,25,[0,-21,0],bronze,0,3,6)
      nozzle.cyl('y',22,28,[0,57,0],dark,0,4,12)
    }
    const tank=make('engine-tank-'+code,'11'+code,'侧置燃油储箱',armor,[side*817,904,-1522],drift(side*720,15,198,.27,.92),mount)
    tank.box([312,404,536],undefined,armor,42,12)
    tank.cyl('y',94,23,[0,213.5,0],dark,0,5)
    tank.cyl('y',59,27,[0,238.5,0],steel,0,4,10)
    tank.bolts('y',8,78,9,10,[0,230,0],steel)
    for (const [index,offset] of [-184,184].entries()) {
      const strap=make(`engine-band-${code}${index}`,'12','储箱压带',steel,[side*817,1117,-1522+offset],drift(side*720,280,198,.19,.87),mount)
      strap.box([318,22,45],undefined,steel,6,3,.75)
    }
    const turboBed=make('engine-turbo-bed-'+code,'13'+code,'废气涡轮托座',dark,[side*778,753,-2160],drift(side*419,-65,0,.29,.94),mount)
    turboBed.box([324,102,370],undefined,dark,31,6)
    const turbo=make('engine-turbo-'+code,'14'+code,'双涡轮增压器',hot,[side*778,977,-2160],drift(side*607,74,0,.19,.86),mount)
    turbo.turn('z',[[38,-167],[114,-167],[143,-140],[173,-111],[173,-66],[133,-24],[91,-14],[91,9],[163,37],[173,74],[161,118],[114,148],[68,156],[38,156]],undefined,hot,56)
    turbo.cyl('z',132,42,[0,0,-16],steel,85,6,48)
    turbo.cyl('z',102,98,[0,0,160],steel,54,5)
    turbo.bolts('z',10,84,9,12,[0,0,215],dark)
    turbo.cyl('y',79,96,[0,142,-70],hot,47,4,32)
    const exhaust=make('engine-exhaust-'+code,'15'+code,'热变色排气弯管',hot,[side*778,1167.7,-2230],drift(side*782,325,0,.03,.8),mount)
    exhaust.hose([[0,0,0],[0,64,0],[side*44,96,0],[side*180,96,0]],50,hot)
    exhaust.cyl('x',68,32,[side*185,96,0],steel,39,4)
    exhaust.cyl('x',52,40,[side*213,96,0],dark,41,3)
    const elbow=make('engine-manifold-'+code,'16'+code,'排气汇集总管',hot,[side*552,816,-1792],drift(side*260,-36,0,.39,.91),mount)
    elbow.cyl('z',49,848,undefined,hot,0,4)
    for(let index=0;index<6;index++) elbow.cyl('x',29,110,[-side*55,0,index*153-394],hot,0,4,24)
    elbow.box([64,75,180],[0,-76.5,-65],dark,9,3)
  }
  const caseMotion = drift(0,0,-336,.48,1)
  const gearbox = make('drive-transmission','17','横置液力变速转向箱',steel,[0,0,coolerZ],caseMotion,mount)
  gearbox.plate('x',[[-301,702],[288,702],[357,764],[357,927],[227,1021],[-172,1021],[-346,940],[-374,821]],1140,undefined,steel,[],10,.61)
  for(let index=0;index<13;index++) gearbox.plate('x',[[-322,726],[279,726],[365,770],[365,927],[227,1036],[-176,1036],[-356,945],[-385,821]],19,[-498+83*index,0,0],dark,[],3)
  for(const forward of [-290,-212,-134,-56,22,100,178,256]) gearbox.box([1060,12,24],[0,1019,forward],dark,4,2)
  const coupling=make('drive-bell','18','分动钟罩与联轴器',steel,[0,840,-2487],drift(0,0,-83,.59,1),mount)
  coupling.turn('z',[[0,-113],[132,-113],[136,-90],[98,-42],[98,89],[68,89],[68,92],[0,92]],undefined,steel,48,.79)
  coupling.bolts('z',12,98,10,12,[0,0,-64],dark)
  for (const side of sides) {
    const code=tag(side), across=side*498
    const rows = [
      ['planet','19','行星分动齿轮',608,76,137,steel,210],['out','20','终传输出轴',699,106,86,dark,406],
      ['brake','21','通风制动盘',778,52,134,steel,583],['flange','22','输出快拆法兰',852,96,98,armor,778]
    ]
    for(const [id,number,name,center,depth,outer,family,offset] of rows) {
      const part = make('drive-'+id+'-'+code,number,name,family,kin=>[side*center,850,coolerZ,kin.tracks[side===1?0:1].sprocket],
        caseMotion.concat(drift(side*offset,0,0,.17,.88)),{joint:'转动 · X',datum:'横置输出轴'})
      if(id==='planet') part.plate('x',teeth(26,122,outer),depth,undefined,steel,[circle(0,0,39)])
      else part.cyl('x',outer,depth,undefined,family,0,5)
      if(id==='flange') {
        part.bolts('x',10,76,11,12,[side*54,0,0],steel)
        part.cyl('x',47,44,[side*70,0,0],dark,0,4)
      }
      if(id==='brake') part.cyl('x',135,11,undefined,dark,94,1,48)
    }
    const base=make('cooler-foot-'+code,'23'+code,'散热器弹性支脚',rubber,[across,1057,coolerZ],drift(side*52,105,-209,.43,1),mount)
    base.box([137,42,662],undefined,rubber,17,5)
    const rad=make('cooler-core-'+code,'24'+code,'水平散热水箱',dark,[across,1123,coolerZ],drift(side*145,264,-174,.34,.97),{...mount,envelope:true})
    rad.box([925,90,914],undefined,dark,39,7)
    for(let index=0;index<48;index++) rad.box([9,10,805],[index*17-399.5,50,0],steel,2,1,.63)
    for(const offset of sides) rad.box([45,65,810],[offset*436,22,0],hot,7,4)
    const shroud = make('cooler-duct-'+code,'25'+code,'轴流导风罩',armor,[across,1228,coolerZ],drift(side*198,478,-151,.15,.88),{...mount,envelope:true})
    shroud.plate('y',rect(928,918,51),100,undefined,armor,[circle(0,0,397,96)],6)
    shroud.cyl('y',421,18,[0,41,0],steel,397,3,96,.65)
    shroud.bolts('y',20,435,11,8,[0,54,0],steel)
    const rotor=make('cooler-fan-'+code,'26'+code,'多叶轴流风扇',steel,kin=>[across,1212,coolerZ,0,kin.fans[side===1?0:1]],
      drift(0,226,0,0,.21).concat(drift(side*198,535,-151,.21,.81)),{joint:'转动 · Y',datum:'风扇轴承座'})
    rotor.cyl('y',91,68,undefined,dark,0,7,48)
    rotor.cyl('y',61,19,[0,43.5,0],steel,0,5)
    rotor.bolts('y',8,74,9,9,[0,38.5,0],steel)
    for(let index=0;index<13;index++) rotor.plate('y',[[72,-13],[236,-47],[372,-30],[376,26],[330,78],[219,44],[69,12]],16,undefined,steel,[],3,index%2?.63:.72,[.26,TAU*index/13,0,'YXZ'])
    const hose=make('cooler-hose-'+code,'27'+code,'冷却液回流管',rubber,[side*930,1120,-2508],drift(side*630,495,0,.03,.53).concat(drift(0,0,-254,.53,.87)),mount)
    hose.hose([[0,0,0],[0,0,51],[0,4,100],[-side*175,4,140],[-side*385,-52,184]],23,rubber)
    hose.cyl('z',34,37,[0,0,18.5],bronze,0,3)
  }
}
