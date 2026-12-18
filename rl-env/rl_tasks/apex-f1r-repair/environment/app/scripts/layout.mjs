import { exportAuditScene } from '../src/model.js'
import { auditSpatial,worldParts } from '../templates/spatial-audit.mjs'
const model=exportAuditScene(),options={profile:'ground-vehicle',supportMode:'multi_root'}
for(const fraction of (process.argv[2]==='sweep'?Array.from({length:101},(_,index)=>index/100):(process.argv[2]??'0,1').split(',').map(Number))) {
  model.pose({kit:fraction})
  const result=auditSpatial(model.parts,{...options,assembled:!fraction||fraction===1})
  console.log(fraction,JSON.stringify(result.overlapPairs),result.roots.length,JSON.stringify(result.islands.map(group=>[group.length,...group.slice(0,5)])))
  if(fraction===1) {
    const solids=worldParts(model.parts,options)
    for (const slot of model.kitSlots) {
      const subset=solids.filter(item=>model.registry.get(item.id).kit.slot===slot.id)
      const box=subset.reduce((box,item)=>box.union(item.box),subset[0].box.clone())
      console.log(slot.id,slot.parts.length,[...box.min,...box.max].map(Math.round).join(','))
    }
  }
}
