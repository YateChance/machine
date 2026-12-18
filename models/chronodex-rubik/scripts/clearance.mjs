import {buildModel} from '../src/model.js'
import {seek} from '../src/motion.js'
import {vec} from '../src/geometry.js'
import {center} from '../src/cube.js'
import {writeFileSync} from 'node:fs'

const model=buildModel(),gaps={},samples=Number(process.argv[2]??180)
const records=[...model.parts.values()].filter(record=>/^finger_|^palm_/.test(record.meta.subassemblyId))
const points=new Map()
for(const record of records)for(const solid of record.meshes){
  const positions=solid.geometry.attributes.position,check=[]
  for(let index=0;index<positions.count;index+=Math.max(1,Math.floor(positions.count/55)))check.push(vec().fromBufferAttribute(positions,index))
  points.set(solid,check)
}
const temp=vec()
for(let index=0;index<samples;index++){
  seek(model,index/samples,false)
  const inverse=model.wrist.yaw.matrixWorld.clone().invert()
  for(const record of records){
    if(record.id.endsWith('_tendon'))continue
    for(const solid of record.meshes){
      const transform=inverse.clone().multiply(solid.matrixWorld)
      const radius=solid.geometry.boundingSphere.radius+49
      if(temp.copy(solid.geometry.boundingSphere.center).applyMatrix4(transform).distanceToSquared(center)>radius*radius)continue
      for(const sample of points.get(solid)){
        const point=temp.copy(sample).applyMatrix4(transform)
        if(point.distanceToSquared(center)>2450)continue
        const gap=model.cube.distance(point)
        if(gap<(gaps[record.id]?.gap??-.03))gaps[record.id]={gap:+gap.toFixed(3),index}
      }
    }
  }
}
console.log(gaps)
writeFileSync('docs/clearance.json',JSON.stringify({samples,method:'Sampled rigid finger and palm vertices vs rounded cubie envelopes, threshold -0.03 mm',gaps},null,2))
