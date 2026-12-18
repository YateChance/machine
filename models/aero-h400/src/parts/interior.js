import { at, add } from '../kin.js'
import { origin, around, spread } from '../geometry.js'
import { breadth } from './cowlings.js'
import { panel, surround } from './skins.js'

export function buildInterior(model,factory) {
  const part=factory('cockpit_interior','CI')
  for (const side of [-1,1]) {
    const name=side>0?'left':'right'
    for (const front of [false,true]) {
      const row=front?'pilot':'passenger',base=[side*421,0,front?1050:123],height=front?1440:1300
      const seat=(id,label,finish,vertical=0,axial=0,lateral=0)=>{
        const spread=[.5,.97,side*lateral,vertical,axial]
        return part(`${row}-${id}-${name}`,label,finish,[[.05,.44,side*(front?246:344),0,front?148:-159],spread],at(base),{
          globalPath:[[.207,.312,side*(front?1320:1480),0,0],spread],variant:row})
      }
      const rail=seat('tracks','吸能座椅滑轨','steel',-278)
      rail.box([307,16,456],[0,498,0],5)
      for (const sign of [-1,1]) {
        rail.box([39,25,467],[sign*130,518.5,0],6,'titanium')
        rail.box([14,8,443],[sign*130,529,0],2,'rubber')
      }
      const frame=seat('cradle','座椅抗坠支架','titanium',-159)
      frame.box([378,21,431],[0,719.5,0],8,'carbon')
      for (const sign of [-1,1]) {
        frame.box([54,12,397],[sign*130,539,0],4,'steel')
        for (const end of [-1,1]) {
          frame.rod([sign*130,545,end*158],[sign*145,710,end*127],17,'steel')
          frame.rod([sign*130,545,end*158],[sign*138,635,end*141],22,'gold')
        }
        frame.beam([sign*132,545,-161],[sign*132,710,147],10,14,'titanium',3)
      }
      const cushion=seat('cushion','座椅防滑软垫','leather',-38,21)
      cushion.box([420,108,378],[0,784,32],45)
      cushion.box([284,19,328],[0,830,34],9,'fabric')
      for (const sign of [-1,1]) {
        cushion.box([60,78,353],[sign*178,804,37],27)
        cushion.pipe([[sign*148,839,-110],[sign*148,842,39],[sign*148,838,186]],3,'webbing',10,8)
      }
      const back=seat('backrest','高背吸能靠垫','leather',21,-133)
      back.box([393,height-769,95],[0,(height+769)/2,-205],40)
      back.box([379,height-786,25],[0,(height+764)/2,-246],11,'carbon')
      back.box([255,height-867,26],[0,(height+835)/2,-161],12,'fabric')
      for (let row=0;row<6;row++) back.box([239,6,6],[0,881+row*(height-977)/5,-149],2,'leather')
      for (const sign of [-1,1]) {
        back.box([62,height-828,80],[sign*164,(height+796)/2,-178],25)
        back.box([42,35,61],[sign*149,747,-191],9,'steel')
        back.tube(18,4,22,[sign*169,756,-193],'x','gold',24,2)
      }
      const head=seat('headrest','可调头枕','leather',202,-133)
      head.box([281,148,109],[0,height+103,-192],39)
      head.box([205,98,28],[0,height+105,-146],13,'fabric')
      for (const sign of [-1,1]) head.tube(10,0,36,[sign*70,height+18,-204],'y','chrome',16)
      for (const sign of [-1,1]) {
        const strap=seat(`harness-${sign}`,'肩带与肩部锚点','webbing',105,104,side*sign*76)
        strap.box([65,29,15],[sign*89,height-77,-140.5],5,'steel')
        strap.mesh(panel((across,up,depth)=>[sign*(32+57*up)+39*(across-.5),899+(height-981)*up,-15-113*Math.sin(up*Math.PI/2)+depth],2,12,5))
        strap.box([42,30,8],[sign*74,height-246,-119],3,'titanium')
        const lap=seat(`lap-${sign}`,'腰带与侧锚点','webbing',95,152,side*sign*76)
        lap.box([30,17,45],[sign*183,851.5,54],4,'titanium')
        lap.mesh(panel((across,up,depth)=>[sign*(25+157*across),875-16*across+depth,16+16*across+38*up],8,1,5))
      }
      const lock=seat('buckle','四点式快卸锁扣','steel',66,273)
      lock.tube(36,0,29,[0,854,19],'y','steel',28,4)
      lock.tube(23,0,7,[0,872,19],'y','red',28,2)
      lock.box([65,31,37],[0,883,-10],6,'steel')
    }
    for (const [index,id] of ['door-liner','door-pull'].entries()) {
      const door=`pilot-door-${name}`,parent=model.registry.get(door),path=[[.04,.46,side*(index?532:717),0,0],[.53,.93,0,0,245]]
      const fitting=part(`${id}-${name}`,index?'舱门内把手':'驾驶舱门内饰板',index?'titanium':'leather',path,at(origin),{
        followId:door,globalPath:[...parent.globalPath,[.55,.98,-side*(index?305:141),0,0]],variant:name})
      if (index) {
        fitting.box([16,21,143],[side*913,992,1320],6)
        for (const sign of [-1,1]) fitting.box([11,19,20],[side*920,992,1320+sign*60],4,'steel')
      } else {
        for (const [low,high] of [[627,967],[1024,1746]]) {
          fitting.mesh(surround((across,up,depth)=>{
            const height=low+(high-low)*up
            return [side*(breadth(height)-15+depth),height,1166+1039*across]
          },[0,0,1,1],[.044,.047,.956,.955,.16],9,3,22))
        }
        fitting.mesh(panel((across,up,depth)=>{
          const height=967+57*up
          return [side*(breadth(height)-10.6+depth),height,1170+1025*across]
        },10,4,12))
        fitting.box([12,24,241],[side*921,993,1690],5,'fabric')
      }
    }
  }
  buildAvionics(part)
}

function buildAvionics(part) {
  const device=(id,label,material,base,shift,delta,options={})=>part(id,label,material,[[.02,.41,0,0,Math.sign(shift)*422],...spread(...delta)],at(base),{
    globalPath:[[.21,.316,shift,0,0],...spread(...delta)],...options})
  const dash=(id,label,material,delta,options)=>device(id,label,material,[0,0,2370],1720,delta,options)
  const beam=dash('panel-carrier','仪表台承力管架','titanium',[0,-207,90])
  for (const side of [-1,1]) {
    beam.box([77,17,179],[side*452,498.5,0],5,'steel')
    beam.rod([side*452,507,0],[side*434,1038,0],22,'titanium',20,15)
    beam.rod([side*452,544,63],[side*434,979,6],12,'steel')
    beam.rod([side*452,610,0],[side*109,1027,0],15,'steel')
  }
  beam.box([1098,30,137],[0,1053,0],10,'steel')
  const panelBody=dash('instrument-panel','玻璃驾驶舱仪表台','carbon',[0,0,107])
  panelBody.plate([[-538,1074],[538,1074],[616,1189],[571,1351],[502,1380],[-502,1380],[-571,1351],[-616,1189]],[],145,[0,0,0],'z','carbon',6)
  const glare=dash('glare-shield','仪表遮光檐','rubber',[0,185,31])
  glare.box([1064,19,285],[0,1395.5,-43],9)
  for (const side of [-1,1]) glare.box([139,19,285],[side*586,1395.5,-43],8,'leather')
  for (const [index,position] of [-309,0,309].entries()) {
    const offset=(index-1)*78
    const unit=dash(`mfd-${index}`,'多功能显示单元','steel',[offset,0,-84])
    unit.box([295,237,43],[position,1234,-94],12,'rubber')
    for (const sign of [-1,1]) {
      for (let order=0;order<6;order++) unit.box([13,13,5],[position+sign*136,1165+order*28,-118],2,'steel')
      unit.tube(12,0,17,[position+sign*128,1136,-122],'z','titanium',20,2)
    }
    for (let order=0;order<9;order++) unit.box([17,9,6],[position-96+order*24,1129,-118],2,'titanium')
    const screen=dash(`mfd-glass-${index}`,'防反射航电屏',[ 'pfd','navigation','engineDisplay'][index],[offset,0,-199],{variant:index})
    const face=screen.box([248,183,6],[position,1241,-118.5],2)
    const {position:points,normal,uv}=face.geometry.attributes
    for (let vertex=0;vertex<points.count;vertex++) if (normal.getZ(vertex)<-.99) uv.setXY(vertex,.5-points.getX(vertex)/248,.5+points.getY(vertex)/183)
  }
  for (const sign of [-1,1]) {
    const dial=dash(`standby-${sign}`,'备用飞行仪表','titanium',[sign*206,0,-155])
    dial.tube(57,0,43,[sign*529,1230,-94],'z','steel',48,4)
    dial.tube(48,0,3,[sign*529,1230,-117],'z','rubber',48)
    around(24,(angle,index)=>dial.rod([sign*529+Math.sin(angle)*39,1230+Math.cos(angle)*39,-120],[sign*529+Math.sin(angle)*45,1230+Math.cos(angle)*45,-120],index%3?1.1:2,'pearl',6))
    dial.rod([sign*529,1230,-122],[sign*501,1250,-122],2,'amber')
  }
  const pedestal=(id,name,finish,delta)=>device(id,name,finish,[0,0,1916],-1520,delta)
  const arch=pedestal('console-bridge','中央航电支架','steel',[0,-182,-51])
  for (const side of [-1,1]) {
    arch.box([47,14,143],[side*452,497,0],4)
    arch.beam([side*452,504,86],[side*251,786,86],30,47,'titanium',5)
  }
  arch.box([537,22,109],[0,797,61],6)
  const radio=pedestal('center-console','中央航电控制台','carbon',[0,-66,0])
  radio.box([309,131,351],[0,873.5,0],18)
  radio.box([287,16,321],[0,942,0],6,'steel')
  for (const [index,depth] of [-101,0,101].entries()) {
    const face=pedestal(`radio-${index}`,'通信与导航控制板','rubber',[0,92,(index-1)*47])
    face.box([276,10,92],[0,955,depth],4)
    face.box([144,3,23],[0,961,depth+22],1,'blue')
    for (const side of [-1,1]) face.tube(16,0,23,[side*108,970,depth+14],'y','titanium',20,2)
    for (let order=0;order<7;order++) face.box([21,6,18],[-87+order*29,963,depth-17],2,'steel')
  }
  const overhead=(id,label,finish,delta)=>device(id,label,finish,[0,0,1090],-1230,delta)
  const canopy=overhead('overhead-console','顶置开关控制台','carbon',[0,188,0])
  canopy.box([356,72,500],[0,1900,0],16)
  for (const side of [-1,1]) {
    const breakers=overhead(`circuit-bank-${side}`,'顶置断路器组','steel',[side*91,53,0])
    breakers.box([155,11,443],[side*85,1858.5,0],5)
    for (let row=0;row<8;row++) for (let column=0;column<3;column++) {
      const position=[side*(41+column*44),1841,row*51-178]
      breakers.tube(11,0,24,position,'y',row===0?'red':'rubber',12,2)
      breakers.box([12,4,5],add(position,[0,-13,0]),1,'pearl')
    }
  }
}
