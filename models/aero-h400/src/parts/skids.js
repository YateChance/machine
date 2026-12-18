import { at, rx, rz } from '../kin.js'
import { around, axes, hole, spread, step } from '../geometry.js'

export function buildSkids(model,factory) {
  const part = factory('landing_skids_fuel','LG')
  const stations = [-1160,1150]
  for (const side of [-1,1]) {
    const position = at([side*1092,54,0])
    const skid = part(`skid-${side}`,'铝合金弯管滑撬','titanium',spread(side*335,-370),position)
    skid.tube(42,35,3440,[0,0,-50],'z','titanium',36)
    skid.pipe([[0,0,1670],[0,0,1790],[0,14,1904],[0,69,2040],[0,159,2184],[0,221,2268]],42,'titanium',32,24)
    skid.tube(43,0,14,[0,0,-1777],'z','rubber',36,2)
    skid.rod([0,221,2268],[0,230,2280],42,'rubber',24)
    for (const [index,depth] of [-1375,-535,320,1180].entries()) {
      const shoe = part(`wear-shoe-${side}-${index}`,'淬硬钢耐磨鞋','steel',spread(side*335,-515,(index-1.5)*80),at([1092*side,6,depth]))
      shoe.box([66,12,663],[0,0,0],4)
      for (const distance of [-275,275]) shoe.box([77,10,41],[0,0,distance],3,'titanium')
    }
    const stepBar = part(`boarding-rail-${side}`,'防滑登机踏板','steel',spread(side*526,-90),at([side*1184,206,481]))
    stepBar.box([20,39,2760],[0,0,0],6)
    stepBar.box([59,9,2760],[-side*20,24,0],3,'titanium')
    for (let strip=0;strip<31;strip++) stepBar.box([48,3,29],[-side*19,29,1290-strip*85],1,'rubber')
    for (const [order,depth] of [-783,1635].entries()) {
      const bracket = part(`step-bracket-${side}-${order}`,'登机踏板弯折支撑','titanium',spread(side*335,-222),at([1092*side,96,depth]))
      bracket.box([35,90.5,46],[0,45.25,0],4)
      bracket.box([112,12,46],[side*38,84.5,0],3)
    }
    for (const [index,depth] of stations.entries()) {
      const foot = part(`skid-saddle-${side}-${index}`,'滑撬夹座','gold',spread(side*259,-276),at([side*1092,96,depth]))
      foot.box([78,27,141],[0,13.5,0],6)
      foot.box([50,18,87],[0,33,0],4,'steel')
      for (const sign of [-1,1]) foot.tube(10,0,8,[0,31,sign*57],'y','titanium',6,1)
      const block = part(`damper-mount-${side}-${index}`,'横管橡胶阻尼座','rubber',spread(side*54,-43),at([side*452,395,depth]))
      block.box([149,30,123],[0,0,0],8)
      block.box([155,8,129],[0,-10,0],3,'steel')
      for (const sign of [-1,1]) {
        const bolt = part(`mount-pin-${side}-${index}-${sign}`,'机腹挂耳螺栓','titanium',spread(side*92,-34,sign*102),at([side*452,395,depth+sign*77]))
        bolt.tube(10,0,25,[0,0,0],'z','titanium',6,1)
      }
    }
  }
  for (const [index,depth] of stations.entries()) {
    const crossbar = part(`cross-tube-${index}`,'弧形承力横管','titanium',spread(0,-152),at([0,0,depth]))
    const points = [[-1092,138,0],[-1092,179,0],[-1061,243,0],[-972,289,0],[-770,327,0],[-604,339,0],[-451,340,0],[0,340,0],[451,340,0],[604,339,0],[770,327,0],[972,289,0],[1061,243,0],[1092,179,0],[1092,138,0]]
    crossbar.pipe(points,40,'titanium',84,24)
  }
  const tank = part('fuel-cell','防撞燃油囊','carbon',spread(0,-183),at([0,280,-343]))
  tank.box([696,244,1190],[0,0,0],47)
  for (const height of [-87,0,87]) tank.box([702,13,1113],[0,height,0],5,'rubber')
  for (const [index,depth] of [-785,101].entries()) {
    const foot = part(`fuel-retainer-${index}`,'油囊下箍带','steel',spread(0,-306),at([0,151,depth]))
    foot.box([732,14,60],[0,0,0],3)
    for (const side of [-1,1]) {
      const strap = part(`fuel-band-${index}-${side}`,'油囊悬挂箍带','gold',spread(side*115,-105),at([side*361,279,depth]))
      strap.box([14,242,60],[0,0,0],4)
      strap.box([89,20,60],[side*39,121,0],3,'steel')
    }
  }
  const flange = part('fuel-flange','浸入泵安装法兰','titanium',spread(0,-144,71),at([0,280,268]))
  flange.tube(92,15,32,[0,0,0],'z','titanium',36,2)
  around(8,angle=>flange.tube(7,0,8,[78*Math.cos(angle),78*Math.sin(angle),20],'z','gold',6))
  const pump = part('fuel-pump','低压输油泵','steel',spread(0,-117,127),at([0,280,349]))
  pump.tube(48,12,130,[0,0,0],'z','steel',32,4)
  pump.tube(25,6,18,[0,0,74],'z','red',16,2)
  const tray = part('battery-tray','防振电池托盘','titanium',spread(0,-281,180),at([0,175,773]))
  tray.box([727,18,438],[0,0,0],6)
  for (const side of [-1,1]) {
    tray.box([13,228,416],[side*357,112,0],3)
    tray.box([126,11,110],[side*417,229.5,0],4)
  }
  for (const [index,horizontal] of [-237,0,237].entries()) {
    const device = part(['hyd-reservoir','avionics','battery'][index],['主液压储油箱','航电控制盒','锂电池组'][index],index===0?'gold':'steel',spread(0,-95,74),at([horizontal,281,773]))
    device.box([209,194,378],[0,0,0],15)
    for (const distance of [-134,122]) device.box([211,198,25],[0,2,distance],6,'titanium')
    for (let row=0;row<5;row++) device.box([175,9,18],[0,98,row*31-63],3,'rubber')
    if (index!==0) for (const sign of [-1,1]) device.tube(16,6,21,[sign*61,33,-194],'z',sign===1?'red':'blue',12)
  }
  const hydraulic = part('hyd-pump','液压齿轮泵','titanium',spread(0,-85,38),at([-237,281,523]))
  hydraulic.tube(65,0,122,[0,0,0],'z','titanium',36,4)
  hydraulic.tube(32,9,22,[0,0,-72],'z','gold',12,2)
  const cable = part('bus-harness','航电主线束','rubber',spread(0,-175,45),at([0,0,0]))
  cable.pipe([[61,314,567],[61,314,508],[96,314,475],[147,314,475],[176,314,505],[176,314,567]],9)
  const hose = part('fuel-feed','供油软管与接头','gold',spread(0,-131,150),at([0,0,0]))
  hose.pipe([[0,280,433],[0,280,462],[-45,280,493],[-81,280,477],[-105,319,460],[-105,401,460]],8)
}
