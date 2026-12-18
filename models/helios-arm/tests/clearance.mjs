import {Box3,Matrix4} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {trajectory} from '../src/rig.js'

export function scanClearance(model,times,includeFixture=false) {
  const {parts,rig}=model
  const stators=parts.filter(({meta})=>/^(stator$|end_stop$|land|v_jaw)/.test(meta.instanceId))
  const moving=parts.filter(({meta})=>/^(contact$|cartridge$|lug_|o_ring$|bayonet_ring$|palm$|roll_flange$|finger_|sector_|spring_)/.test(meta.instanceId))
  const fixed=stators.filter(item=>includeFixture||item.meta.subassemblyId==='gyro_core').flatMap(item=>item.meshes)
  const movers=moving.flatMap(item=>item.meshes)
  const hits=new Map(),transform=new Matrix4(),box=new Box3()
  const bounded=fixed.map(mesh=>({mesh,bounds:mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld),inverse:mesh.matrixWorld.clone().invert()}))
  let pairs=0
  for(const time of times) {
    rig.update(trajectory(time),time*20)
    for(const source of movers) {
      box.copy(source.geometry.boundingBox).applyMatrix4(source.matrixWorld)
      for(const {mesh,bounds,inverse} of bounded) {
        if(!box.intersectsBox(bounds))continue
        const pair=source.userData.id+' / '+mesh.userData.id
        if(hits.has(pair))continue
        for(const geometry of [mesh.geometry,source.geometry])geometry.boundsTree??=new MeshBVH(geometry,{indirect:true})
        transform.multiplyMatrices(inverse,source.matrixWorld)
        pairs++
        if(mesh.geometry.boundsTree.intersectsGeometry(source.geometry,transform))hits.set(pair,time)
      }
    }
  }
  return {pairs,hits:Object.fromEntries(hits)}
}
