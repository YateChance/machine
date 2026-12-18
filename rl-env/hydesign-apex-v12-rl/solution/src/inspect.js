import * as THREE from 'three'
import {groupIds} from './assembly.js'
import {vec,pi,clamp,smooth} from './geometry.js'

const edgeCache=new WeakMap()
const keep=new Set(['fastener','shaft','pin','link','bearing','piston'])
const directions={hero:[-1,.47,-.51],iso:[-.83,.61,.76],front:[0,.09,1],back:[0,.1,-1],right:[-1,.05,0],left:[1,.06,0],top:[0,1,.00001],macro:[-1,.8,-.58],engine:[-.76,.52,.96],wheel:[.69,.36,.93],aero:[-1,.44,-.56],transmission:[-.73,.55,-1]}
directions.brakes=[-.43,.69,1.4]
const keys=['x','y','z']
const haloMaterial=new THREE.MeshBasicMaterial({color:0x5fe3fe,wireframe:true,transparent:true,opacity:.28,depthWrite:false,side:THREE.DoubleSide})
const markerMaterial=new THREE.LineBasicMaterial({color:0xff642f,transparent:true,opacity:.98,depthTest:false,depthWrite:false})
export class Inspection{
  constructor(model,scene,stage,camera,controls){
    Object.assign(this,{model,scene,stage,camera,controls})
    this.selection=null;this.isolated=null;this.scope='ALL';this.flat=false;this.standalone=null;this.style='pbr_clean';this.preset='hero';this.factor=0
    this.section={enabled:false,axis:'x',offset_mm:0,excludeFasteners:true}
    this.plane=new THREE.Plane();this.variants=new Map();this.blockers=[];this.trayObjects=[]
    this.guides=new THREE.Group();this.ghost=new THREE.Group();this.tray=new THREE.Group();this.markers=new THREE.Group()
    scene.add(this.guides,this.ghost,this.tray,this.markers)
    this.edgeStyle=new THREE.LineBasicMaterial({color:0x101215,transparent:true,opacity:.48})
    this.lineStyle=new THREE.LineDashedMaterial({color:0xabc7d9,transparent:true,opacity:.58,dashSize:15,gapSize:10,depthWrite:false})
    for(const part of model.parts){
      const geo=new THREE.BufferGeometry().setFromPoints([vec([]),vec([])])
      const line=new THREE.Line(geo,this.lineStyle);line.visible=false;line.frustumCulled=false
      this.guides.add(line);part.line=line
    }
  }
  variant(source,style,clip){
    const key=[source.name,style,clip].join('-')
    if(this.variants.has(key))return this.variants.get(key)
    let result=source
    if(style==='clay')result=new THREE.MeshStandardMaterial({color:0xbcc4cc,metalness:.09,roughness:.7,side:THREE.DoubleSide})
    else if(style==='xray')result=new THREE.MeshPhongMaterial({color:0x86c8df,specular:0x68a3b9,shininess:22,opacity:.135,transparent:true,depthWrite:false,side:THREE.FrontSide})
    else if(style==='pbr_edges'||clip){result=source.clone();result.polygonOffset=true;result.polygonOffsetFactor=1;result.polygonOffsetUnits=1}
    if(clip){
      result.clippingPlanes=[this.plane];result.side=THREE.DoubleSide
      result.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`if(!gl_FrontFacing){float stripe=step(.72,fract((gl_FragCoord.x+gl_FragCoord.y)/9.));outgoingLight=mix(vec3(.95,.38,.065),vec3(.28,.105,.01),stripe);}\n#include <opaque_fragment>`)
      }
      result.customProgramCacheKey=()=>key+'-section'
    }
    this.variants.set(key,result);return result
  }
  materials(){
    const {model,section}=this
    this.plane.normal.set(0,0,0);this.plane.normal[section.axis]=this.camera.position[section.axis]>this.controls.target[section.axis]?-1:1
    this.plane.constant=-section.offset_mm*this.plane.normal[section.axis]
    this.edgeStyle.clippingPlanes=section.enabled?[this.plane]:null;this.edgeStyle.needsUpdate=true
    for(const part of model.parts){
      const clip=section.enabled&&!(section.excludeFasteners&&keep.has(part.info.category))
      const style=part.transparent?'xray':this.style
      for(const mesh of part.meshes){
        mesh.material=this.variant(model.palette[mesh.userData.finish],style,clip)
        if(style==='pbr_edges'&&!mesh.edgeOverlay){
          if(!edgeCache.has(mesh.geometry))edgeCache.set(mesh.geometry,new THREE.EdgesGeometry(mesh.geometry,26))
          const edges=new THREE.LineSegments(edgeCache.get(mesh.geometry),this.edgeStyle);mesh.add(edges);mesh.edgeOverlay=edges
        }
        if(mesh.edgeOverlay)mesh.edgeOverlay.visible=style==='pbr_edges'&&!section.enabled
      }
    }
  }
  updateLines(){
    const {model}=this
    for(const part of model.parts){
      const {line,offset,node,center,carrier}=part
      line.visible=carrier.visible&&!this.flat&&offset.lengthSq()>1
      if(!line.visible)continue
      const target=center.clone().applyMatrix4(node.matrixWorld)
      const start=target.clone().sub(offset.clone().applyQuaternion(part.support.getWorldQuaternion(new THREE.Quaternion())))
      const geo=line.geometry,position=geo.attributes.position
      position.setXYZ(0,...start.toArray());position.setXYZ(1,...target.toArray());position.needsUpdate=true
      const lengths=geo.attributes.lineDistance
      if(!lengths)line.computeLineDistances()
      else{lengths.setX(1,start.distanceTo(target));lengths.needsUpdate=true}
    }
  }
  arrange(){
    const {model}=this
    model.root.position.set(0,0,0)
    model.setExplode(this.factor,this.scope,this.standalone)
    for(const part of model.parts){
      if(this.isolated&&this.isolated!==part.id&&this.isolated!==part.info.subassemblyId)part.carrier.visible=false
      if(this.flat)part.carrier.visible=false
    }
    if(this.standalone&&!this.flat){
      const box=model.bounds(),center=box.getCenter(vec([]))
      if(!box.isEmpty())model.root.position.set(-center.x,-box.min.y,-center.z)
    }
    model.root.updateMatrixWorld(true)
    this.updateLines();this.updateTray();this.mark()
    const expanded=this.factor>0||this.flat||this.standalone||this.isolated||this.section.enabled
    for(const child of this.stage.ground.children)child.visible=!expanded||child===this.stage.grid||child===this.stage.floor&&this.standalone&&!this.flat
    this.stage.grid.visible=true
  }
  clone(part,material=null){
    const node=new THREE.Group()
    for(const mesh of part.meshes){
      const replica=new THREE.Mesh(mesh.geometry,material||this.model.palette[mesh.userData.finish]);replica.userData={partId:part.id}
      replica.position.copy(mesh.position);replica.quaternion.copy(mesh.quaternion);replica.scale.copy(mesh.scale);node.add(replica)
    }
    return node
  }
  clearGhost(){this.ghost.clear();this.ghostTarget=null}
  updateTray(){
    const {model,tray}=this
    tray.clear();this.clearGhost();this.trayObjects=[]
    const matches=part=>!this.standalone||part.info.subassemblyId===this.standalone
    const rows=this.flat?groupIds.flatMap(id=>model.parts.filter(part=>part.info.subassemblyId===id&&matches(part))):model.tray.map(id=>model.byId.get(id)).filter(matches)
    if(!rows.length)return
    const box=model.bounds(),size=box.getSize(vec([])),span=this.standalone?Math.max(730,size.x,size.z):4400
    const columns=this.flat?Math.ceil(Math.sqrt(rows.length*1.55)):Math.min(8,rows.length)
    const step=this.flat?358:Math.min(span*.26,span/columns)
    const depth=this.flat?0:(box.isEmpty()?0:box.min.x)-step*.84
    const rowCount=Math.ceil(rows.length/columns)
    rows.forEach((part,index)=>{
      const replica=this.clone(part),horizontal=(index%columns-(columns-1)/2)*step,vertical=(Math.floor(index/columns)-(rowCount-1)*.5)*step
      replica.quaternion.copy(part.node.getWorldQuaternion(new THREE.Quaternion()));replica.scale.copy(part.node.scale)
      replica.updateMatrixWorld(true)
      const bounds=new THREE.Box3().setFromObject(replica),dims=bounds.getSize(vec([])),center=bounds.getCenter(vec([]))
      const scale=step*.77/Math.max(...dims.toArray())
      replica.scale.multiplyScalar(scale);replica.position.copy(center.multiplyScalar(-scale))
      replica.position.add(this.flat?vec([horizontal,step*.39,vertical]):vec([depth-Math.floor(index/columns)*step,step*.4,horizontal]))
      tray.add(replica);this.trayObjects.push({replica,part})
    })
    if(this.flat)return
    const last=rows.findLast(part=>part.id===this.selection&&model.plan(part.id,true).length===1)||rows.findLast(part=>model.plan(part.id,true).length===1)
    if(!last)return
    const ghost=this.clone(last,haloMaterial)
    last.node.matrixWorld.decompose(ghost.position,ghost.quaternion,ghost.scale);this.ghost.add(ghost);this.ghostTarget=last.id
    const origin=last.center.clone().applyMatrix4(last.node.matrixWorld),axis=last.axis.clone().applyQuaternion(last.support.getWorldQuaternion(new THREE.Quaternion()))
    const arrow=new THREE.ArrowHelper(axis.clone().negate(),origin.clone().addScaledVector(axis,span*.13),span*.13,0x71e4ff,span*.034,span*.022)
    this.ghost.add(arrow)
  }
  mark(){
    this.markers.clear()
    for(const id of [...new Set([this.selection,...this.blockers])]){
      const part=this.model.byId.get(id)
      if(!part)continue
      const source=part.carrier.visible?part.node:this.trayObjects.find(item=>item.part===part)?.replica
      if(!source)continue
      const group=new THREE.Group();source.updateWorldMatrix(true,false);source.matrixWorld.decompose(group.position,group.quaternion,group.scale)
      for(const mesh of part.meshes){
        if(!edgeCache.has(mesh.geometry))edgeCache.set(mesh.geometry,new THREE.EdgesGeometry(mesh.geometry,26))
        const line=new THREE.LineSegments(edgeCache.get(mesh.geometry),markerMaterial)
        line.position.copy(mesh.position);line.rotation.copy(mesh.rotation);line.scale.copy(mesh.scale);line.renderOrder=8;group.add(line)
      }
      group.name=id;this.markers.add(group)
    }
  }
  bounds(){
    const bounds=this.model.bounds()
    if(this.tray.children.length)bounds.expandByObject(this.tray)
    if(bounds.isEmpty())bounds.set(vec([-500,0,-500]),vec([500,680,500]))
    return bounds
  }
  fit(preset=this.preset,animate=false,margin=1.18){
    this.preset=preset
    const {camera,controls,model}=this
    const bounds=this.bounds(),center=bounds.getCenter(vec([]))
    let direction=vec(directions[preset]||directions.hero).normalize(),distance=0
    const vertical=Math.tan(camera.fov*pi/360),horizontal=vertical*camera.aspect
    const across=vec([0,1,0]).cross(direction).normalize(),top=direction.clone().cross(across)
    const project=point=>{
      const local=point.sub(center)
      distance=Math.max(distance,local.dot(direction)+Math.max(Math.abs(local.dot(across))/horizontal,Math.abs(local.dot(top))/vertical)*margin)
    }
    const eachCorner=(box,matrix)=>{
      for(let bits=0;bits<8;bits++){
        const point=vec(keys.map((key,index)=>(bits&(1<<index)?box.max:box.min)[key]))
        project(matrix?point.applyMatrix4(matrix):point)
      }
    }
    for(const part of model.parts)if(part.carrier.visible)for(const mesh of part.meshes)eachCorner(mesh.geometry.boundingBox,mesh.matrixWorld)
    if(this.tray.children.length)eachCorner(new THREE.Box3().setFromObject(this.tray))
    if(preset==='macro'&&!this.standalone){center.set(0,687,-1032);distance=3340}
    else if(preset==='wheel'&&!this.standalone){center.set(820,375,-1350);distance=2160}
    else if(!this.standalone&&!this.factor&&!this.flat&&!this.isolated&&!this.tray.children.length&&preset==='hero'){
      center.set(0,this.model.current.rightDoor>.35?643:510,-35);distance=Math.max(6800,13000/camera.aspect)
    }
    if(this.flat){direction=vec([0,1,.00001]).normalize()}
    this.to(center.clone().addScaledVector(direction,Math.max(50,distance)),center,animate)
  }
  to(position,target,animate){
    this.transition=null
    if(animate){this.transition={start:performance.now(),from:this.camera.position.clone(),oldTarget:this.controls.target.clone(),position,target};return}
    this.controls.target.copy(target);this.camera.position.copy(position);this.controls.update()
  }
  tick(now){
    if(this.transition){
      const {start,from,oldTarget,position,target}=this.transition,amount=smooth((now-start)/590)
      this.camera.position.lerpVectors(from,position,amount);this.controls.target.lerpVectors(oldTarget,target,amount);this.controls.update()
      if(amount>=1)this.transition=null
    }
    if(this.blockers.length)markerMaterial.opacity=.55+.44*Math.sin(now*.014)
    else markerMaterial.opacity=.91
  }
}
