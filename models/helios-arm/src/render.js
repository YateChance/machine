import * as THREE from 'three'
import {edges} from './assembly.js'

export function display(model,view,materials,state,section) {
  const changes=new Map(),edgeSets=new Map(),thumbnails=new Map()
  const clay=new THREE.MeshStandardMaterial({color:0xc4c8cb,roughness:.65,metalness:.12})
  const glass=new THREE.MeshPhysicalMaterial({color:0x568697,metalness:.08,roughness:.64,transparent:true,opacity:.135,depthWrite:false})
  function style() {
    const cutting=state.mode==='section'
    const outlines=state.style==='pbr_edges'
    const fading=state.style==='xray'
    const cad=!state.lab||state.flat||view.quad
    view.scene.background=cad?null:view.background
    view.mainLight.castShadow=!cad
    view.scene.environmentIntensity=cad?.84:.68
    for(const item of model.parts) {
      const {instanceId:id}=item.meta
      const slice=cutting&&!(item.exempt&&state.section.excludeFasteners)
      const highlight=state.warning?.includes(id)?'warn':state.selected===id&&(!state.lab||state.mode==='assembly')?'selection':state.hover===id?'hover':''
      for(const mesh of item.meshes) {
        const key=mesh.userData.material
        const material=(item.ghost||fading&&!item.exempt)?glass:state.style==='clay'?clay:materials[key]
        const token=[material.uuid,slice,highlight,outlines].join('/')
        if(!changes.has(token)) {
          const clone=material.clone()
          clone.onBeforeCompile=material.onBeforeCompile
          clone.clippingPlanes=slice?[section.plane]:null
          if(slice)clone.side=THREE.DoubleSide
          if(highlight&&clone.emissive) {
            clone.emissive.set(highlight==='warn'?0xfc610d:0x0864db)
            clone.emissiveIntensity=highlight==='hover'?.22:highlight==='warn'?.85:.4
          }
          if(outlines) {
            clone.polygonOffset=true
            clone.polygonOffsetFactor=1
            clone.polygonOffsetUnits=1
          }
          changes.set(token,clone)
        }
        mesh.material=changes.get(token)
        if(outlines||highlight) {
          const label=highlight+slice
          if(!edgeSets.has(label))edgeSets.set(label,new THREE.LineBasicMaterial({transparent:true,color:highlight==='warn'?0xe87228:highlight?0x1696ff:0x213342,opacity:highlight?.85:.33,clippingPlanes:slice?[section.plane]:null}))
          if(!mesh.edge) {
            mesh.edge=new THREE.LineSegments(edges(mesh.geometry),edgeSets.get(label))
            mesh.add(mesh.edge)
          }
          mesh.edge.material=edgeSets.get(label)
          mesh.edge.visible=true
        } else if(mesh.edge)mesh.edge.visible=false
      }
    }
  }
  const preview=new THREE.Scene()
  preview.environment=view.scene.environment
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,2500)
  const lamp=new THREE.DirectionalLight(0xffffff,2.5)
  lamp.position.set(130,190,260)
  const size=160,bitmap=document.createElement('canvas')
  bitmap.width=bitmap.height=size
  const target=new THREE.WebGLRenderTarget(size,size,{samples:4})
  target.texture.colorSpace=THREE.SRGBColorSpace
  function thumbnail(id) {
    if(thumbnails.has(id))return thumbnails.get(id)
    const item=model.byId.get(id)
    preview.clear();preview.add(lamp)
    for(const source of item.meshes) {
      const mesh=new THREE.Mesh(source.geometry,materials[source.userData.material])
      mesh.position.copy(source.position).sub(item.center)
      mesh.quaternion.copy(source.quaternion)
      preview.add(mesh)
    }
    const length=Math.max(...item.meta.dimensions_mm)*.64
    camera.position.set(790,625,1020);camera.lookAt(0,0,0)
    camera.zoom=1/length;camera.updateProjectionMatrix()
    const buffer=new Uint8Array(size*size*4)
    const {renderer}=view
    renderer.setRenderTarget(target)
    renderer.render(preview,camera)
    renderer.readRenderTargetPixels(target,0,0,size,size,buffer)
    renderer.setRenderTarget(null)
    const output=new ImageData(size,size)
    for(let row=0;row<size;row++)output.data.set(buffer.subarray(row*size*4,(row+1)*size*4),(size-row-1)*size*4)
    bitmap.getContext('2d').putImageData(output,0,0)
    const url=bitmap.toDataURL()
    thumbnails.set(id,url)
    return url
  }
  return {style,thumbnail}
}
