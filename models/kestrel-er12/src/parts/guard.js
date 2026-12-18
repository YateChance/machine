import * as THREE from 'three'
import { drill, place, prism, rounded, screw, shift, sides, subtract } from './tools.js'

const guardOut = [shift(306,0,0,.51,.75),shift(0,99,0,.75,.87)]
export const lowerRailOut = shift(0,-34,0,.29,.51)
const stations = [599,663]

function aperture(width, height, radius, chamfer) {
  const points = [], indices = []
  const slices = [[-10,0],[-chamfer,0],[.15,chamfer+.15],[3,chamfer+.15]]
  let count
  for(const [index,[depth,delta]] of slices.entries()) {
    const flat = rounded(width+2*delta,height+2*delta,radius+delta,12)
    count = flat.length
    for (const [px,py] of flat) points.push(px,py,depth)
    for(let corner=0;corner<count;corner++) {
      const first = index*count+corner, next = index*count+(corner+1)%count
      if(index) indices.push(first-count,next-count,first,next-count,next,first)
      if(corner>0 && corner<count-1) {
        if(index===0) indices.push(0,next,first)
        if(index===slices.length-1) indices.push(index*count,first,next)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3))
  geometry.setIndex(indices)
  return geometry
}

async function buildShield(add) {
  const outer = [[-11,-30],[11,-30],[24,-13],[24,13],[11,30],[-11,30],[-24,13],[-24,-13]]
  const inner = [[-9,-26],[9,-26],[20,-11.6],[20,11.6],[9,26],[-9,26],[-20,11.6],[-20,-11.6]]
  const stock = place(prism(outer,270,'x',1.15),541,226,0)
  const cuts = [place(prism(inner,276,'x'),541,226,0)]
  const vents = aperture(24.7,8.3,4.15,.67), window = aperture(155,21,4.2,.85)
  const locks = [[414.5,219.6],[414.5,232.4],[425,226]]
  for (const sign of sides) {
    const back = sign<0 ? Math.PI : 0
    cuts.push(place(window.clone().rotateY(back),511.5,226,sign*24))
    for(const up of sides) for(let index=0;index<7;index++) {
      const tool = vents.clone().rotateX(-up*Math.atan2(13,17)).rotateY(back)
      cuts.push(place(tool,455+index*32.35,226+up*21.5,sign*17.5))
    }
    for(const [station,height] of locks) cuts.push(drill('z',4.15,6,station,height,sign*24.3))
    for(const station of stations) cuts.push(drill('z',2.34,7,station,226,sign*22))
  }
  const shield = await subtract(stock,cuts)
  add('shield','Windowed octagonal sleeve','graphite',shield,[0,0,0],guardOut,{panel:true})
  const bolt = await screw(4.04,2.55)
  for(const sign of sides) for(const [index,[station,height]] of locks.entries()) {
    add(`clamp-${sign}-${index}`,'Sleeve lock','blackSteel',bolt,[station,height,sign*21.38],
      [shift(0,0,sign*47,.22,.48),...guardOut],{flip:sign<0})
  }
}

async function rail(length, count, holes = []) {
  const profile = [[-9,0],[9,0],[9,1.2],[7.25,2.95],[7.25,3.65],[10.6,6.35],[10.6,6.95],[8.55,9],[-8.55,9],[-10.6,6.95],[-10.6,6.35],[-7.25,3.65],[-7.25,2.95],[-9,1.2]]
  const blank = prism(profile,length,'x',.42)
  const cuts = []
  for (let index = 0; index<count; index++) {
    const station = (index-(count-1)/2)*10.01
    const slot = prism([[-2.615,6],[2.615,6],[2.615,8.68],[2.935,9],[2.935,12],[-2.935,12],[-2.935,9],[-2.615,8.68]],26)
    cuts.push(place(slot,station,0,0))
  }
  for (const station of holes) cuts.push(drill('y',2.34,14,station,4,0),drill('y',4.15,5,station,8.65,0))
  return subtract(blank,cuts)
}

export async function buildGuard(inventory) {
  await buildShield(inventory.add('handguard'))
  const add = inventory.add('picatinny_rails')
  const upper = await rail(465,45)
  add('dorsal-rail','Continuous dovetail','steel',upper,[441.5,256,0],[shift(0,77,0,.22,.51)],{slotCount:45})
  const lateral = await rail(82,5,[-32,32]), fastener = await screw(4.05,2.7,'z',9.6)
  for (const sign of sides) {
    const side = shift(0,0,sign*61,.32,.52)
    const slab = lateral.clone().rotateX(sign*Math.PI/2)
    slab.userData = lateral.userData
    add(`flank-rail-${sign}`,'Short dovetail','gunmetal',slab,[631,226,sign*24],[side,...guardOut],{slotCount:5})
    for (const station of stations) {
      add(`rail-bolt-${station}-${sign}`,'Rail anchor','blackSteel',fastener,[station,226,sign*30.21],
        [shift(0,0,sign*36,.19,.32),side,...guardOut],{flip:sign<0})
    }
  }
  const lower = await rail(83,7)
  add('ventral-rail','Support rail','blackSteel',lower.rotateX(Math.PI),[626,196,0],[lowerRailOut],{slotCount:7})
}
