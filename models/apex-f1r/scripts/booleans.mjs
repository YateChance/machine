import { mkdirSync, writeFileSync } from 'node:fs'
import { manifoldSubtract } from '../templates/kit/hs/wasm-manifold.js'
import { checkGeometryIntegrity } from '../templates/kit/qa/verifier.js'
import { signedVolume } from '../templates/kit/hs/normals.js'
import { box, cylinder, extrude, loop, ring, units, loftZ, roundedProfile, machinedCrease } from '../src/geometry.js'

const results = {}
const stats = {}
async function mill(id,base,tools) {
  const geometry=await manifoldSubtract(base,tools,{...units,creaseDeg:machinedCrease(id)})
  const report=checkGeometryIntegrity(geometry,{...units,flatPanelDistortionMaxDeg:1})
  if (report.status!=='PASS'||report.metrics.flatPanelMaxPullDeg>=1) throw Error(`${id}: ${JSON.stringify(report.metrics)}`)
  const vertices=[],indices=[],lookup=new Map()
  const positions=geometry.attributes.position.array
  for (let start=0;start<positions.length;start+=3) {
    const point=positions.subarray(start,start+3), key=point.join(',')
    if (!lookup.has(key)) { lookup.set(key,lookup.size); vertices.push(...point) }
    indices.push(lookup.get(key))
  }
  const encode = array => Buffer.from(array.buffer).toString('base64')
  results[id]=[encode(new Float32Array(vertices)),encode(new Uint16Array(indices))]
  stats[id]={...geometry.userData.manifoldStats,...report.metrics,signedVolume:signedVolume(geometry),tools:tools.length}
  console.log(id,stats[id].triangles,stats[id].signedVolume.toFixed(2))
}
const boltCircle = (count, pitch, radius, phase=0) => loop(count,(index,angle)=>cylinder(radius,60,'x',28).translate(0,pitch*Math.cos(angle+phase),pitch*Math.sin(angle+phase)))
const pins=boltCircle(10,106,6.35)
const vents=loop(20,(index,angle)=>cylinder(3.2,76,'y',10).translate(0,136,0).rotateX(angle+.067))
await mill('rotor',ring(165,98,32,'x',240,1.4),[...pins,...boltCircle(20,122,4.1),...boltCircle(20,140,4.4,.087),...boltCircle(20,155,4.2,.173),...vents])
stats.rotor.faceDrillings=60
stats.rotor.radialVents=vents.length
await mill('bell',ring(114,38.35,17,'x',100,1.5),[...pins,...boltCircle(10,78,12,.314),...boltCircle(10,53,4.5)])
const plate = (points,depth) => extrude(points,depth,2).rotateY(Math.PI/2)
await mill('carrier',plate([[-47,-112],[-35,-139],[30,-139],[47,-124],[51,-81],[90,-54],[87,-25],[64,-10],[67,51],[38,86],[32,135],[13,143],[-32,138],[-45,86],[-72,52],[-76,-53],[-50,-88]],28),[
  cylinder(38.35,64,'x',64),...[[78,0,21],[-78,1,21],[42,39,12],[-42,39,12],[25,-46,9],[-26,-46,9],[122,1,8],[-121,1,8]].map(([height,depth,radius])=>cylinder(radius,60,'x',24).translate(0,height,depth))])
await mill('steering',extrude([[-148,-58],[-155,-24],[-151,40],[-137,68],[-90,65],[-64,52],[64,52],[90,65],[137,68],[151,40],[155,-24],[148,-58],[123,-74],[82,-66],[59,-55],[-59,-55],[-82,-66],[-123,-74]],21,3),[-1,1].map(side=>box(42,93,55,11,3).translate(106*side,0,0)))
await mill('pedal',box(58,114,11,4,2),[-1,1].flatMap(side=>[-34,-11,12,35].map(height=>cylinder(7,26,'z',16).translate(12*side,height,0))))
await mill('lug',box(53,9,46,2),[cylinder(6.35,28,'y',24).translate(8,0,0)])
await mill('haloPad',box(95,14,126,4,2),[-1,1].map(side=>cylinder(8.35,40,'y',24).translate(0,0,side*44)))
await mill('driveFlange',ring(70,38.35,33,'x',224,2),boltCircle(10,55,6))
await mill('damperFork',extrude([[-10,1],[-8,-15],[-4,-20],[4,-20],[8,-15],[8,3],[4,7],[-6,7]],4.2,.7),[cylinder(3.65,9,'z',24).translate(0,-14,0)])
const rockerShape=[[-11,-6],[-5,-11],[7,-12],[31,1],[54,12],[59,16],[61,22],[60,26],[55,31],[48,32],[28,28],[15,27],[8,34],[6,39],[-8,38],[-13,12]]
for (const side of [-1,1]) {
  const blank=extrude(rockerShape.map(([across,up])=>[across,up*side]),19,1)
  await mill(side===1?'frontRocker':'rearRocker',blank,[cylinder(6.35,29,'z',32),cylinder(5.35,29,'z',32).translate(52,22*side,0),cylinder(3.65,29,'z',24).translate(0,33*side,0),
    extrude([[6,10],[12,6],[33,17],[33,21],[14,20],[7,24]].map(([across,up])=>[across,up*side]),30,1)])
}
for (const sign of [-1,1]) {
  const contour=(width,height,radius,end)=>loftZ([-end,end].map(depth=>[depth,roundedProfile(width,height,radius)]))
  await mill(sign>0?'cowl':'keel',contour(400,352,46,375),[contour(378,330,35,384),
    box(500,300,800).translate(0,-sign*149.6,0),cylinder(25,480,'x',48).translate(0,0,-112)])
}
mkdirSync('src/baked',{recursive:true})
writeFileSync('src/baked/solids.json',JSON.stringify(results))
writeFileSync('src/baked/manifold.json',JSON.stringify(stats,null,2))
