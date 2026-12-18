import * as THREE from 'three'
import { mayCut } from './section.js'

const edgeCache = new WeakMap()
export class Finish {
  selected = ''
  hover = ''
  isolated = ''
  blocked = []
  variants = new Map()
  constructor(view) {
    this.view=view
    this.edges = new THREE.LineBasicMaterial({color:0x172537,transparent:true,opacity:.37,depthWrite:false})
    this.highlight = new THREE.LineBasicMaterial({color:0xff5b1d,transparent:true,opacity:.98,depthWrite:false})
    this.ghost = new THREE.MeshStandardMaterial({color:0x8ebabf,roughness:.45,metalness:.27,transparent:true,opacity:.12,depthWrite:false})
    this.clay = new THREE.MeshStandardMaterial({color:0xc3c9d0,roughness:.63,metalness:.2})
    this.raycaster=new THREE.Raycaster()
    this.meshes=[]
    for (const part of view.model.bom.parts.values()) {
      part.surfaces=[]
      part.object.traverse(mesh=>{
        if(!mesh.isMesh) return
        part.surfaces.push(mesh)
        mesh.userData.original=mesh.material
        mesh.userData.partId=part.id
        this.meshes.push(mesh)
      })
    }
  }
  variant(material,cut,style,highlight) {
    if(!cut && !highlight && style!=='pbr_edges') return material
    const key=[material.uuid,cut,style,highlight].join(':')
    if(!this.variants.has(key)) {
      const copy=material.clone()
      if(cut) {
        copy.clippingPlanes=[this.view.section.plane]
        copy.side=THREE.DoubleSide
        copy.clipShadows=true
      }
      if(style==='pbr_edges') {
        copy.polygonOffset=true
        copy.polygonOffsetFactor=1
        copy.polygonOffsetUnits=1
      }
      if(highlight && copy.emissive) copy.emissive.set(highlight===2?0xff3704:0x9c3105).multiplyScalar(.64)
      this.variants.set(key,copy)
    }
    return this.variants.get(key)
  }
  refresh(part) {
    if(!part) return
    const {style,section,clean,model}=this.view
    const cut=mayCut(part,section.config)
    const active=!clean && (this.selected===part.id || this.hover===part.id)
    const highlight=this.blocked.includes(part.id) ? 2:active?1:0
    const transparent=part.xray || (style==='xray' && ['housing','frame','pad','cubie'].includes(part.meta.category))
    part.object.visible=part.installed && !part.hidden && (!this.isolated || part.id===this.isolated || part.sub===this.isolated)
    if (model.study.holding===false && part.sub==='rubiks_cube' && !this.view.flat) part.object.visible=false
    for (const body of part.surfaces) {
      const original = transparent?this.ghost:style==='clay'?this.clay:body.userData.original
      body.material=this.variant(original,cut,style,highlight)
      body.castShadow=!transparent
      const drawEdges= (active || (style==='pbr_edges' && !transparent)) && !body.userData.curve && !clean
      if(drawEdges && !body.userData.outline) {
        if(!edgeCache.has(body.geometry)) edgeCache.set(body.geometry,body.geometry.featureEdges || new THREE.EdgesGeometry(body.geometry,28))
        const edges=new THREE.LineSegments(edgeCache.get(body.geometry),this.edges)
        body.userData.outline=edges
        body.add(edges)
      }
      const outline=body.userData.outline
      if(outline) {
        outline.visible=drawEdges
        outline.material=this.variant(active?this.highlight:this.edges,cut,'',0)
      }
    }
    this.view.dirty=true
  }
  all() {
    for (const part of this.view.model.bom.parts.values()) this.refresh(part)
    this.view.model.cube.root.visible=this.view.model.study.holding || this.view.flat
  }
  mark(key,id) {
    const previous=this[key]
    if(previous===id) return
    this[key]=id
    const {parts}=this.view.model.bom
    this.refresh(parts.get(previous))
    this.refresh(parts.get(id))
  }
  pick(event) {
    const {renderer,camera,quad,ortho,section,model}=this.view
    const bounds=renderer.domElement.getBoundingClientRect()
    let px=(event.clientX-bounds.left)/bounds.width, py=(event.clientY-bounds.top)/bounds.height
    let current=camera
    if (quad) {
      current=py<.5 ? (px<.5 ? ortho.top:camera) : (px<.5 ? ortho.front:ortho.right)
      px=px*2%1; py=py*2%1
    }
    this.raycaster.setFromCamera(new THREE.Vector2(px*2-1,1-py*2),current)
    for(const match of this.raycaster.intersectObjects(this.meshes,false)) {
      const part=model.bom.parts.get(match.object.userData.partId)
      if (!part.object.visible || (!model.cube.root.visible && part.sub==='rubiks_cube')) continue
      if (mayCut(part,section.config) && section.plane.distanceToPoint(match.point)<0) continue
      return part.id
    }
    return ''
  }
}
