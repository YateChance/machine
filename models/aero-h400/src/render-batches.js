import { BatchedMesh, Group } from 'three'

export function createBatches(model,scene) {
  const groups=new Map(),layer=new Group(),records=[]
  for (const part of model.parts) for (const mesh of part.frame.children) {
    if (mesh.material.transmission||mesh.material.transparent) continue
    const key=`${mesh.material.uuid}:${mesh.castShadow}`
    if (!groups.has(key)) groups.set(key,[])
    groups.get(key).push({mesh,part})
  }
  for (const entries of groups.values()) {
    if (entries.length<8) continue
    const {material,castShadow}=entries[0].mesh
    const vertices=entries.reduce((total,{mesh})=>total+mesh.geometry.attributes.position.count,0)
    const batch=new BatchedMesh(entries.length,vertices,0,material)
    batch.name=`${material.name} · ${castShadow?'cast':'detail'}`
    batch.frustumCulled=false;batch.sortObjects=false;batch.receiveShadow=true;batch.castShadow=castShadow
    layer.add(batch)
    for (const {mesh,part} of entries) {
      const index=batch.addInstance(batch.addGeometry(mesh.geometry))
      records.push({part,mesh,batch,index})
    }
  }
  const hidden=[]
  return function draw(render) {
    model.root.updateMatrixWorld(true)
    scene.add(layer)
    try {
      for (const {part,mesh,batch,index} of records) {
        const active=model.root.visible&&part.object.visible&&part.frame.visible&&mesh.visible&&mesh.material===batch.material
        batch.setVisibleAt(index,active)
        if (!active) continue
        batch.setMatrixAt(index,mesh.matrixWorld)
        hidden.push(mesh);mesh.visible=false
      }
      render()
    } finally {
      for (const mesh of hidden) mesh.visible=true
      hidden.length=0
      scene.remove(layer)
    }
  }
}
