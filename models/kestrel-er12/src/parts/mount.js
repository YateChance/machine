import { scope } from '../kin.js'
import { contour, deck, drill, place, prism, ring, screw, shift, sides, subtract } from './tools.js'

const lift = [shift(0,77,0,.22,.51),shift(0,42,0,.29,.49)]
const sole = [...lift,shift(0,5,0,.5,.66)]
const bridge = [...sole,shift(0,9,0,.5,.68)]
const cradle = [...bridge,shift(0,12,0,.5,.72)]
export const opticalLift = [...cradle,shift(0,59,0,.5,.74)]
const crown = [...opticalLift,shift(0,29,0,.48,.69)]

async function clamps(add) {
  const key=deck(5.04,2.88,15.4,1,.24,0,0,0)
  const base=deck(102,7.94,22.2,2.4,.68,341.4,269.03,0)
  add('qd-sole','Dovetail shoe','blackSteel',base,[0,0,0],sole)
  for(const [index,station] of scope.slots.entries()) {
    add(`qd-key-${index}`,'Recessed cross key','blueSteel',key,[station,263.55,0],lift)
  }
  const backing = prism(contour([[292,273.04,1],[390,273.04,1],[418,281.2,1.6],[418,284.96,1.2],
    [302,284.96,1.6],[302,281,1.6],[292,278,1.5]]),20,'z',.92,3)
  const window = contour([[327,277.4,1.8],[373,277.4,1.8],[387,281.5,1.7],[328,281.5,1.7]])
  add('cantilever','Ported cantilever bridge','gunmetal',await subtract(backing,prism(window,25)),[0,0,0],bridge,{panel:true})
  const nut=await screw(3.46,2.6,'z',4.6), washer=ring('z',4.24,1.15,2.03,.26,48)
  for(const sign of sides) {
    const jaw=place(prism([[7.39,259.65],[10.73,262.35],[10.73,262.95],[11.17,263.64],[11.17,272.36],[14.7,272.36],
      [15.9,271.16],[15.9,261.35],[13.22,259.2],[8.6,259.2]],98,'x',.16).rotateY(sign>0?Math.PI:0),341.4,0,0)
    const holes=scope.slots.map(station=>drill('z',2.01,9,station,267.76,sign*14))
    const path=[...sole,shift(0,0,sign*12,.19,.285)]
    add(`qd-jaw-${sign}`,'Undercut side cheek','graphite',await subtract(jaw,holes),[0,0,0],path)
    for(const [index,station] of scope.slots.entries()) {
      const id=`qd-${index}-${sign}`
      add(`${id}-seat`,'Lock washer','steel',washer,[station,267.76,sign*16.52],[...path,shift(0,0,sign*5,.26,.41)])
      add(`${id}-nut`,sign>0?'Cam lock head':'Cross lock nut','blackSteel',nut,[station,267.76,sign*17.14],
        [...path,shift(0,0,sign*17,.19,.36)],{flip:sign<0})
    }
  }
}

async function ringSet(add,hardware) {
  const arch = Array.from({length:33},(_,index)=>{
    const angle=Math.PI*(.195+.61*index/32)
    return [Math.cos(angle)*19.15,Math.sin(angle)*19.15]
  })
  const upper = [[-25,.12], [25,.12],[25,6.72],[23.9,7.82],[18.45,7.82],...arch,[-18.45,7.82],[-23.9,7.82],[-25,6.72]]
  const lower = [[-25,-.12],[25,-.12],[25,-6.2],[23.6,-7.6],[18.1,-7.6],[15.2,-12.05],
    [10.65,-16.4],[9.95,-18.4],[9.95,-22.25],[9.2,-23],[-9.2,-23],[-9.95,-22.25],[-9.95,-18.4],
    [-10.65,-16.4],[-15.2,-12.05],[-18.1,-7.6],[-23.6,-7.6],[-25,-6.2]]
  const bore=ring('x',15.09,32,0,0,96), through=[bore], cups=[]
  const locations=sides.flatMap(sign=>sides.map(side=>[side*4.45,sign*20.88]))
  for(const [along,across] of locations) {
    through.push(drill('y',1.64,21,along,0,across))
    cups.push(drill('y',2.91,7,along,8.56,across))
  }
  const crownHalf=await subtract(prism(upper,18,'x',.6,3),[...through,...cups])
  const saddleHalf=await subtract(prism(lower,18,'x',.6,3),through)
  const bolt=await screw(2.8,3.05,'y',11.6)
  for(const [index,station] of scope.rings.entries()) {
    const datum=[station,scope.height,0]
    add(`lower-ring-${index}`,'Split cradle','graphite',saddleHalf,datum,cradle)
    add(`upper-ring-${index}`,'Split crown','graphite',crownHalf,datum,crown)
    for(const [slot,[along,across]] of locations.entries()) {
      const release=shift(0,20,0,.26,.46)
      hardware(`cup-${index}-${slot}`,'Recessed socket screw','blackSteel',bolt,[station+along,scope.height+5.12,across],
        [...crown,release],{followId:`upper-ring-${index}`,isolatedPath:[release],turning:{axis:'y',outer:1.54},
          mate:{host:`upper-ring-${index}`,boreRadius:1.64,insertionDepth:11.54,axisLocal:[0,1,0]}})
    }
  }
}

export async function buildMount(inventory) {
  const add=inventory.add('scope_mount')
  await clamps(add)
  await ringSet(add,inventory.add('micro_hardware'))
}
