import { at, smooth } from '../kin.js'
import { origin } from '../geometry.js'
import { blend, panel } from './skins.js'

const radiusAt=station=>368+(station+2362)*231/4688
const naca=ratio=>5*(.2969*Math.sqrt(ratio)-.126*ratio-.3516*ratio**2+.2843*ratio**3-.1015*ratio**4)

export function buildEmpennage(part) {
  const add=(id,label,material,path,globalPath,options={})=>part(id,label,material,path,at(origin),{globalPath,envelope:true,...options})
  for (const side of [-1,1]) {
    const name=side>0?'left':'right'
    const boom=(id,title,layer,shift,material='pearl')=>add(`${id}-${name}`,title,material,[[.14,.58,side*(508+layer),0,0],[.39,.92,0,0,shift]],[[.075,.226,side*(3450+layer),0,0],[.39,.92,0,0,shift]],{variant:name})
    for (const [index,start,end,lower,upper] of [[0,-4170,-2711,0,1],[1,-5730,-4171,0,1],[2,-6450,-5731,.835,1],[3,-6450,-5731,0,.29],[4,-6933,-6451,0,1]]) {
      const map=(along,up,depth)=>{
        const station=blend(start,end,along),radius=radiusAt(station),outer=radius+50
        const angle=blend(-Math.acos(26/outer),Math.asin((radius+16)/outer),blend(lower,upper,up))
        return [side*(outer*Math.cos(angle)+depth),1644-radius+outer*Math.sin(angle),station]
      }
      const shift=-364-(index===3?2:index)*140
      const skin=boom(`boom-skin-${index}`,'锥形尾梁蒙皮',0,shift)
      skin.mesh(panel(map,14,24,7))
      if (index===2||index===3) {
        skin.mesh(panel((along,up,depth)=>map(along,blend(.1,.9,up),depth-7),6,8,8),origin,undefined,'titanium')
        const fairing=(along,up,depth)=>{
          const [width,height,station]=map(along,index===2?0:1,0)
          return [side*(blend(Math.abs(width),234,up)+depth),blend(height,index===2?1494:1415,up),station]
        }
        skin.mesh(panel(fairing,16,10,6))
        const split=[.59,.94,0,index===2?61:-61,0]
        skin.record.path.push(split);skin.record.globalPath.push(split)
        if (index===2) for (const [start,end] of [[-6450,-6286],[-5890,-5731]]) {
          skin.mesh(panel((along,up,depth)=>[side*(237+depth),1416+78*up,blend(start,end,along)],4,3,4))
        }
        continue
      }
      const station=blend(start,end,.52),radius=radiusAt(station)
      skin.box([13,18,24],[side*(radius+37),1644-radius,station],3,'steel')
      const strap=boom(`boom-band-${index}`,'尾梁搭接箍',128,shift,'titanium')
      strap.mesh(panel((along,up,depth)=>map(.18+along*.017,up,depth+5.2),2,24,4))
    }
    for (const sign of [-1,1]) {
      const title=sign===1?'上':'下'
      const map=(span,ratio,depth)=>{
        const radial=239+974*span,step=smooth((radial-288)/24)
        const leading=-5765-99*span,trailing=-6211-174*step+42*span
        const chord=leading-trailing,thickness=12+.216*chord*naca(ratio)
        return [side*radial,1454+sign*(thickness+depth),leading-ratio*chord]
      }
      const wing=add(`stabilator-${name}-${sign}`,`水平安定面${title}翼壳`,'pearl',[[0,.13,0,sign*240,0],[.14,.61,side*1200,0,0]],[[0,.072,0,sign*370,0],[.075,.226,side*3550,0,0]],{variant:name})
      for (const [from,to] of [[0,.05],[.05,.075],[.075,1]]) wing.mesh(panel((along,up,depth)=>map(blend(from,to,along),up**1.5,depth),4,26,6))
      for (const ratio of [0,1]) wing.mesh(panel((along,up,depth)=>{
        const [horizontal,height,station]=map(along,ratio,0)
        return [horizontal,blend(1454+sign*.5,height,up),station+(ratio?-1:1)*depth]
      },40,2,5))
      wing.box([28,49,38],[side*626,1454+sign*50.5,-6070],4,'carbon')
    }
    const tip=add(`endplate-${name}`,'安定面端板','pearl',[[0,.61,side*1430,0,0]],[[0,.075,side*140,0,0],[.075,.226,side*3820,0,0]],{variant:name})
    tip.plate([[5844,1423],[5866,1473],[6199,1584],[6330,1582],[6355,1532],[6355,1362],[6307,1333],[6025,1350]],[],15,[side*1221.5,0,0],'x','pearl',2)
    tip.box([25,26,82],[side*1233,1454,-5915],10,side>0?'red':'lime')
    const fin=add(`fin-skin-${name}`,'后掠垂尾翼壳','pearl',[[.05,.35,side*315,0,0],[.45,.86,0,10,-619]],[[0,.11,side*85,0,0],[.12,.33,0,0,-2360],[.4,.85,side*355,0,0]],{variant:name})
    fin.mesh(panel((along,up,depth)=>{
      const height=1390+1550*up,station=blend(-7180-248*Math.max(0,(height-1930)/1010),-7475-347*up,along)
      return [side*(51+13*naca(along)+depth),height,station]
    },22,12,8))
    fin.box([20,13,45],[side*41.8,1934,-7374],3,'steel')
    fin.mesh(panel((along,up,depth)=>[side*(.5+51*along),1390+1550*up,-7475-347*up-depth],3,12,6))
    fin.mesh(panel((along,up,depth)=>[side*(.5+51*along),1930+1010*up,-7180-248*up+depth],3,12,5))
    fin.box([51,14,388],[side*26,2945,-7625],5,'steel')
    for (let index=0;index<15;index++) {
      const up=.075+.058*index,station=-7468-347*up,height=1390+1550*up
      fin.beam([side*52,height,station],[side*62,height,station+166+up*52],5,5,'pearl',1)
    }
    const heel=add(`fin-fillet-${name}`,'尾减过渡整流板','pearl',[[0,.32,side*875,0,0],[.32,.83,0,0,-868]],[[0,.11,0,0,-433],[.12,.33,0,0,-2360],[.4,.85,side*766,0,0]],{variant:name})
    heel.mesh(panel((along,up,depth)=>[side*(182+10*Math.sin(Math.PI*up)+depth),blend(1331,1655,up),blend(-7298,-6934,along)],8,12,6))
    heel.box([25,12,27],[side*178,1460,-6948],3,'titanium')
    if (side>0) {
      const beacon=add('fin-beacon','垂尾防撞灯','red',[[0,.48,0,156,0]],[[0,.17,0,206,0]])
      beacon.tube(34,0,18,[0,2961,-7541],'y','steel',32,3)
      beacon.tube(26,0,46,[0,2993,-7541],'y','red',32,7)
    }
  }
  for (const [index,start,end] of [[0,-4020,-2640],[1,-5230,-4021],[2,-6300,-5231],[3,-6880,-6301]]) {
    const make=(id,label,finish,rise,shift=0)=>add(`${id}-${index}`,label,finish,[[0,.45,0,rise,0],[.46,.94,0,0,-127*index+shift]],[[0,.125,0,rise,0],[.46,.94,0,0,-127*index+shift]],{removableCover:true,variant:index})
    const cover=make('shaft-cover','背脊检修盖','pearl',438)
    cover.mesh(panel((across,along,depth)=>{
      const angle=Math.PI*across,station=blend(start,end,along),width=blend(113,149,(station+6880)/4240)
      return [width*Math.cos(angle),1668+233*Math.sin(angle)+depth,station]
    },30,10,7))
    for (const side of [-1,1]) {
      const station=blend(start,end,side>0?.17:.83)
      const latch=make(`shaft-lock-${side}`,'背脊快拆锁扣','titanium',568)
      latch.tube(14,0,10,[side*15,1906,station],'y','titanium',20,1)
      latch.box([16,3,3],[side*15,1912,station],1,'steel')
      cover.record.blockedBy.push(latch.record.id)
      cover.box([91,7,40],[side*104,1664.5,blend(start,end,.43)],2,'steel')
    }
  }
  const shoe=add('tail-bumper','防尾碰耐磨尾撬','titanium',[[0,.72,0,-361,0]],[[0,.225,0,-705,0],[.37,.86,0,0,-1436]])
  shoe.box([35,12,163],[0,1007,-6798],6)
  shoe.box([25,9,116],[0,997,-6798],3,'rubber')
}
