import * as THREE from 'three'

export function instancePass(scene,model) {
  const groups=new Map(), batches=[]
  for(const part of model.parts) {
    const key=`${part.geometry}:${part.material}`
    if(!groups.has(key)) groups.set(key,[])
    groups.get(key).push(part)
  }
  for(const parts of groups.values()) {
    if(parts.length<3) continue
    const {geometry,material}=parts[0].mesh
    const batch=new THREE.InstancedMesh(geometry,material,parts.length)
    batch.castShadow=batch.receiveShadow=true
    batch.frustumCulled=batch.visible=false
    batch.userData.instances=[]
    scene.add(batch)
    batches.push({batch,parts})
  }
  const hidden=[]
  return render=>{
    model.root.updateMatrixWorld(true)
    try {
      for(const {batch,parts} of batches) {
        batch.count=0
        batch.material=parts[0].mesh.material
        const ids=batch.userData.instances
        ids.length=0
        for(const {object,mesh,instanceId} of parts) {
          if(!model.root.visible || !object.visible || !mesh.visible || batch.material!==mesh.material) continue
          batch.setMatrixAt(batch.count++,mesh.matrixWorld)
          ids.push(instanceId)
          mesh.visible=false
          hidden.push(mesh)
        }
        batch.instanceMatrix.needsUpdate=true
        batch.visible=batch.count>0
      }
      return render()
    } finally {
      for(const mesh of hidden) mesh.visible=true
      for(const {batch} of batches) batch.visible=false
      hidden.length=0
    }
  }
}
