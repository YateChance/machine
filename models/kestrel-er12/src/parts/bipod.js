import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { axes, solveKinematics } from '../kin.js'
import { lowerRailOut } from './guard.js'
import { contour, deck, drill, fluted, plate, prism, ring, screw, shift, sides, subtract, tau, turned } from './tools.js'

const carriage = [lowerRailOut,shift(0,-62,0,.31,.56)]

function helix(length) {
  class Winding extends THREE.Curve {
    getPoint(value, point = new THREE.Vector3()) {
      const along = value*length, distance = Math.min(along,length-along)
      const radius = 2.73*THREE.MathUtils.smootherstep(distance,1.7,6.1)
      const angle = tau*33*THREE.MathUtils.clamp((along-2)/(length-4),0,1)
      return point.set(along,radius*Math.cos(angle),radius*Math.sin(angle))
    }
  }
  const curve = new Winding()
  curve.arcLengthDivisions = 2400
  const tube = new THREE.TubeGeometry(curve,924,.68,12,false)
  const surface = tube.toNonIndexed()
  const points = tube.attributes.position, caps = []
  for(const end of [0,1]) {
    const start = end*924*13
    for(let index=0; index<12; index++) {
      const corner = start+index
      caps.push(end*length,0,0)
      for(const vertex of end ? [corner+1,corner] : [corner,corner+1]) caps.push(points.getX(vertex),points.getY(vertex),points.getZ(vertex))
    }
  }
  const faces = new THREE.BufferGeometry()
  faces.setAttribute('position',new THREE.Float32BufferAttribute(caps,3))
  surface.deleteAttribute('normal'); surface.deleteAttribute('uv')
  return mergeGeometries([surface,faces])
}

function stud(length) {
  return turned('z',[[0,0],[0,2.95],[.25,3.2],[1.4,3.2],[1.8,2.3],[length-2.35,2.3],[length-2.1,1.64],[length-.16,1.64],[length,1.46],[length,0]],48)
}

export async function buildBipod(inventory) {
  const add = inventory.add('bipod')
  const shoe = deck(57,13,33,3.7,.9,626,180.5,0)
  add('qd-block','Quick release bridge','gunmetal',shoe,[0,0,0],carriage,{panel:true})
  const body = prism(contour([[603,174,3],[637,174,2],[637,154,3],[631,149,4],[620,149,4],[603,160,3]]),19.8,'z',.95)
  const hanger = await subtract(body,drill('z',4.09,24,626,161,0))
  const yoke = [...carriage,shift(0,-15,0,.55,.8)]
  add('pivot-block','Hinge clevis','blackSteel',hanger,[0,0,0],yoke)
  const jaw = plate(49,3.7,4.7,1,.5,0,0,0)
  const knob = fluted('z',6,5,45,.4,.17), lock = await screw(3.6,1.8)
  const ear = await subtract(prism(contour([[-10.5,4,4],[-6,10.4,4],[16,9.2,2],[16,-9.2,2],[-5,-10.4,5],[-10.5,-4,3]]),16,'z',1.1),drill('z',4.09,19,0,0,0))
  const pin = ring('z',4,26.2,0,.23,64), nut = await screw(5.55,2.4)
  const outer = turned('x',[[0,0],[0,8.35],[.55,8.9],[3.4,8.9],[3.9,8.4],[5.3,8.4],[5.75,8.92],[9,8.92],[9.5,8.45],[10,7.5],
    [46,7.5],[46.5,8],[47,8.2],[50,8.2],[50.4,7.85],[51.9,7.85],[52.2,8.15],[54.4,8.15],[55,7.55],[55,0]])
  const collar = plate(14,17,16,2,.8,0,0,0)
  const barrel = [[0,0],[0,6.7]]
  for(let index=0;index<7;index++) {
    const start = 2+index*3.6
    barrel.push([start,6.7],[start+.35,6.28],[start+1.1,6.28],[start+1.45,6.7])
  }
  const inner = turned('x',[...barrel,[28,6.7],[28,0]])
  const cuff = fluted('x',8.55,6,46,.52,.22)
  const boot = turned('x',[[0,0],[0,8.2],[.85,9.15],[8.8,9.15],[9.4,9.75],[10.4,10.1],[11.1,10.1],[11.65,9.3],[11.65,8.3],
    [12.4,8.3],[12.4,8.85],[13,8.85],[13.75,8.05],[13.75,6.7],[14.4,6.7],[14.4,7.25],[15,7.25],[15.75,6.45],[15.75,5.2],
    [16.3,5.2],[16.3,5.7],[16.9,5.7],[17.7,4.5],[18,3.8],[18,0]],96)
  const eye = ring('z',3.1,1.45,1.73,.22,56), cap = await screw(2.65,1.4)
  const span = solveKinematics().spring.length-6.3, spring = helix(span)
  const rear = stud(25.85), forward = stud(9.75)
  for(const sign of sides) {
    const rearEye = [...axes.anchor], frontEye = [704,161]
    const out = (distance,start=.3,end=.6) => shift(0,0,sign*distance,start,end)
    const orient = { flip:sign<0 }, motion = { motion:'leg' }
    const part = (id,...args) => add(`${id}-${sign}`,...args)
    part('claw','Rail jaw','blackSteel',jaw,[626,188.91,sign*13.05],[...carriage,out(24)])
    part('clamp-wheel','Knurled thumbscrew','steel',knob,[610,180.5,sign*19.06],[...carriage,out(45)])
    part('clamp-cap','Lock screw','blackSteel',lock,[610,180.5,sign*21.62],[...carriage,out(65)],orient)
    part('clamp-pin','Tension screw','steel',lock,[643,180.5,sign*16.55],[...carriage,out(28)],orient)
    const leg = [...yoke,out(48,.62,.81)]
    const extend = distance => [...leg,shift(distance,0,0,.815,1)]
    part('fork','Hinge ear','gunmetal',ear,[626,161,sign*18],leg,motion)
    part('hinge','Pivot shaft','pewter',pin,[626,161,sign*13.17],[...yoke,out(89,.395,.62)],
      {turning:{axis:'z',outer:4},mate:{host:'pivot-block',boreRadius:4.09,insertionDepth:9.83,withdrawalSign:sign}})
    part('hinge-bolt','Pivot cap','blackSteel',nut,[626,161,sign*26.32],[...yoke,out(104,.395,.62)],orient)
    part('outer-leg','Fixed leg tube','blueSteel',outer,[642,161,sign*18],extend(11),motion)
    part('leg-band','Spring yoke','gunmetal',collar,[704,161,sign*18],extend(21),motion)
    part('inner-leg','Grooved telescopic section','steel',inner,[711,161,sign*18],extend(34),motion)
    part('leg-cuff','Bite collar','blackSteel',cuff,[745,161,sign*18],extend(44),motion)
    part('foot-socket','Foot socket','gunmetal',ring('x',7.4,3,0,.3),[740.5,161,sign*18],extend(39),motion)
    part('foot','Ribbed rubber foot','rubber',boot,[748,161,sign*18],extend(54),motion)
    part('root-post','Fixed spring post','steel',rear,[...rearEye,sign*9.94],[...yoke,out(86,.4,.62)],orient)
    part('leg-post','Return post','steel',forward,[...frontEye,sign*26.05],[...yoke,out(90,.4,.62)],{...orient,...motion})
    for(const [index,anchor] of [rearEye,frontEye].entries()) {
      const follows = index ? motion : {}
      part(`eye-${index}`,'Spring eye','steel',eye,[...anchor,sign*34.5],[...yoke,out(127,.225,.395)],follows)
      part(`eye-cap-${index}`,'Post cap','blackSteel',cap,[...anchor,sign*35.86],[...yoke,out(145,.22,.39)],{...orient,...follows})
    }
    part('return-spring','Helical return spring','spring',spring,[0,0,sign*34.5],[...yoke,out(127,.225,.395),shift(0,20,0,.45,.72)],{motion:'spring',springSpan:span})
  }
}
