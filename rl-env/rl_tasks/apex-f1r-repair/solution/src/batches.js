import { Group, Matrix4 } from 'three'
import { packBatchedMesh } from '../templates/kit/hs/batch.js'

export function submissions(scene,model,meshes) {
  const buckets=new Map(),group=new Group(),local=new Matrix4(),combined=new Matrix4()
  group.name='Material submissions';group.userData.isHelper=true
  scene.add(group)
  for (const {paint,node,part} of meshes) {
    if (!buckets.has(paint)) buckets.set(paint,[])
    const items=buckets.get(paint)
    for(let index=0;index<(node.isInstancedMesh?node.count:1);index++) {
      items.push({name:`${part.instanceId}:${node.id}:${index}`,geometry:node.geometry,node,index,part})
    }
  }
  const batches=[]
  for(const [paint,items] of buckets) {
    if(items.length<4) continue
    const {mesh,handles}=packBatchedMesh(items,paint)
    mesh.perObjectFrustumCulled=false;mesh.sortObjects=false;mesh.frustumCulled=false
    mesh.name=paint.name;mesh.userData.isHelper=true
    for (const item of items) item.handle=handles.get(item.name).instId
    batches.push({mesh,items,paint});group.add(mesh)
  }
  let active=false
  return (enabled,override)=>{
    group.visible=enabled
    if(!enabled&&!active) return
    model.root.updateMatrixWorld()
    for (const {mesh,items,paint} of batches) {
      mesh.material=override??paint
      for(const item of items) {
        const {node,index,part,handle}=item
        if (enabled!==active) node.layers.set(enabled?1:0)
        if (!enabled) continue
        let owner=node
        while(owner.visible&&owner.parent&&owner!==model.root) owner=owner.parent
        const visible=owner.visible&&part.object.visible
        if(item.visible!==visible){mesh.setVisibleAt(handle,visible);item.visible=visible}
        if (!visible) continue
        if(node.isInstancedMesh) {
          node.getMatrixAt(index,local)
          combined.multiplyMatrices(node.matrixWorld,local)
        }
        const next=node.isInstancedMesh?combined:node.matrixWorld
        if(!item.previous?.equals(next)) {
          mesh.setMatrixAt(handle,next)
          if(!item.previous) item.previous=next.clone();else item.previous.copy(next)
        }
      }
    }
    active=enabled
  }
}
