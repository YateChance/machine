import { drill, fluted, place, plate, ring, screw, shift, sides, subtract, tau, turned } from './tools.js'

const travel = shift(357,0,0,.215,.506)
const track = distance => [travel,shift(distance,0,0,.58,.93)]

function mill() {
  const end = [], start = [], radius = 3.9
  for (let slice=0; slice<=12; slice++) {
    const angle = slice*Math.PI/24
    end.push([44+Math.sin(angle)*radius,Math.cos(angle)*radius])
    start.unshift([-44-Math.sin(angle)*radius,Math.cos(angle)*radius])
  }
  return turned('x',[...start,...end],40)
}

export async function buildFront(inventory) {
  const add = inventory.add('barrel_muzzle')
  const mount = turned('x',[[0,0],[0,21.3],[.5,21.8],[3.45,21.8],[4.2,21],[4.2,17],[4.85,16.4],[6,16.4],[6.7,15.7],[6.7,0]],112)
  const bolts = Array.from({length:6},(_,index)=>[18.96*Math.cos(tau*index/6),18.96*Math.sin(tau*index/6)])
  const face = await subtract(mount,bolts.map(([height,lateral])=>drill('x',2.06,4,4.8,height,lateral)))
  add('trunnion','Nose plate','blackSteel',face,[676,226,0],[travel])
  const head = await screw(1.98,1.32,'x')
  for(const [index,[height,lateral]] of bolts.entries()) add(`face-bolt-${index}`,'Bezel screw','steel',head,[678.85,226+height,lateral],track(13))
  add('gas-band','Stabilizer band','pewter',ring('x',16.2,2.3,0,.32,112),[683.85,226,0],track(23))
  const blank = turned('x',[[0,0],[0,13.5],[.5,14],[2.6,14],[3.25,13.35],[4.55,13.35],[5.4,12.5],
    [111,12.5],[111.7,12.2],[113,12.2],[113.5,12.5],[115.6,12.5],[116,12.1],[116,0]],144)
  const tool = mill().translate(55,0,14.48)
  const shroud = await subtract(blank,Array.from({length:8},(_,index)=>tool.clone().rotateX(index*tau/8+.08)))
  add('fluted-shroud','Longitudinally fluted shroud','blueSteel',shroud,[685,226,0],track(38),{flutes:8})
  add('compressor','Compression ring','titanium',ring('x',12.7,2,0,.28),[802,226,0],track(48))
  add('indexed-nut','Indexed collar','steel',ring('x',14.6,9,0,.65,10),[807.5,226,0],track(61))
  add('seal','Isolation gasket','rubber',ring('x',12.6,2,0,.28),[813,226,0],track(71))
  const knurl = await subtract(fluted('x',14,5,84,.39,.2),drill('x',8.4,8,0,0,0))
  add('knurled-collar','Serrated ferrule','blackSteel',knurl,[816.5,226,0],track(79))
  add('nose-gasket','End washer','pewter',ring('x',13.1,2,8.25,.24),[820,226,0],track(85))
  const nose = turned('x',[[0,0],[0,12.75],[.45,13.2],[2,13.2],[2.6,13.85],[3.9,13.85],[4.35,13.5],[34.5,13.5],
    [35,13.85],[36.7,13.85],[37.5,13.4],[38.7,12.7],[39,12.15],[39,0]],128)
  const vents = [drill('x',8.25,47,19,0,0),drill('x',9.1,4,39,0,0)]
  for (const station of [12.3,26.4]) {
    for (const up of sides) vents.push(plate(11.3,5.45,35,2.725,0,station,up*4.1,0))
    vents.push(place(plate(11,5.4,14,2.7,0,0,0,0).rotateX(-Math.PI/2),station,11,0))
  }
  add('terminator','Ported end shroud','blueSteel',await subtract(nose,vents),[821,226,0],track(98),{ports:6})
}
