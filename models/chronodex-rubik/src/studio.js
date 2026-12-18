import * as THREE from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {mesh,node,vec,rad,PI,axis,unit,rounded,ring} from './geometry.js'
import {exclusions} from './assembly.js'
import {contactPass} from './contact.js'
import {Section} from './section.js'

export async function loadFinishes(model){
  const loader=new THREE.TextureLoader(),assets=window.__ASSETS__
  const channels={basecolor:'map',roughness:'roughnessMap',metallic:'metalnessMap',ao:'aoMap',normal:'normalMap',height:'bumpMap'}
  await Promise.all(Object.entries(model.materials).map(async([key,mat])=>{
    if(!assets[key])return
    await Promise.all(Object.entries(assets[key]).map(async([name,source])=>{
      const texture=await loader.loadAsync('data:image/png;base64,'+source)
      texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=8
      if(name==='basecolor')texture.colorSpace=THREE.SRGBColorSpace
      mat[channels[name]]=texture
    }))
    mat.color.set(0xffffff);mat.roughness=1;mat.metalness=1
    mat.normalScale.setScalar(key==='rubber'?.85:1.18);mat.bumpScale=.003
    mat.aoMapIntensity=.8;mat.needsUpdate=true
  }))
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=160
  const ctx=canvas.getContext('2d')
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 97px inter, sans-serif';ctx.fillStyle='#131a1b'
  ctx.fillText('CHRONO-DEX V5',512,80)
  const ink=new THREE.CanvasTexture(canvas);ink.colorSpace=THREE.SRGBColorSpace
  const label=mesh(model.badge,new THREE.PlaneGeometry(33,5.6),new THREE.MeshBasicMaterial({map:ink,transparent:true,depthWrite:false}),[0,0,.715])
  label.userData.decor=true;label.castShadow=false
}

function setupEnvironment(scene,renderer){
  const room=new RoomEnvironment()
  const pmrem=new THREE.PMREMGenerator(renderer)
  scene.environment=pmrem.fromScene(room,.016).texture;scene.environmentIntensity=.62
  room.dispose();pmrem.dispose()
  const sun=new THREE.DirectionalLight(0xfff6eb,1.48);sun.position.set(-100,300,194);sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-265,right:265,top:190,bottom:-190,near:20,far:760})
  sun.shadow.normalBias=.13;sun.shadow.bias=-.00011;sun.shadow.radius=3
  const rim=new THREE.DirectionalLight(0xe1f3ff,1.86);rim.position.set(75,106,-135)
  const fill=new THREE.DirectionalLight(0xfffaf4,.49);fill.position.set(220,30,140)
  scene.add(sun,rim,fill,new THREE.HemisphereLight(0xe7efff,0xe1d6c9,.16))
}

function tableStudio(scene,model){
  const stage=node(scene)
  const board=model.parts.get('breadboard').meshes[0]
  const finish=new THREE.MeshStandardMaterial({color:0xaba8a5,roughness:.49,metalness:.52})
  board.material=finish;board.userData.original=finish
  const surround=mesh(stage,new THREE.PlaneGeometry(1750,480),finish,[0,-90.1,71],axis.y)
  surround.castShadow=false
  const under=mesh(stage,new THREE.PlaneGeometry(509,309),new THREE.MeshStandardMaterial({color:0x16181a,metalness:.21,roughness:.7}),[-10,-81.4,0],axis.y)
  under.castShadow=false
  const textureCanvas=document.createElement('canvas');textureCanvas.width=textureCanvas.height=256
  const ctx=textureCanvas.getContext('2d'),grad=ctx.createRadialGradient(128,128,0,128,128,128)
  grad.addColorStop(0,'#000b');grad.addColorStop(.45,'#0006');grad.addColorStop(1,'#0000')
  ctx.fillStyle=grad;ctx.fillRect(0,0,256,256)
  const map=new THREE.CanvasTexture(textureCanvas)
  for(const [along,across,width,depth,opacity] of [[-173,2,147,164,.66],[-50,-9,390,141,.29],[94,0,223,150,.28]]){
    const shadow=mesh(stage,new THREE.PlaneGeometry(width,depth),new THREE.MeshBasicMaterial({map,transparent:true,opacity,depthWrite:false}),[along,-79.89,across],axis.y)
    shadow.castShadow=false
  }
  return stage
}

export class Studio {
  constructor(model,canvas){
    this.canvas=canvas;this.model=model;this.scene=new THREE.Scene();this.scene.add(model.root)
    const renderer=this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,stencil:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.7));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.91;renderer.localClippingEnabled=true
    renderer.setClearColor(0xeeeeee,0)
    setupEnvironment(this.scene,renderer);this.stage=tableStudio(this.scene,model)
    this.camera=new THREE.PerspectiveCamera(25,1,.8,4800);this.camera.name='perspective'
    this.ortho=new THREE.OrthographicCamera(-200,200,160,-160,.5,5000)
    this.controls=new OrbitControls(this.camera,canvas);this.controls.enableDamping=false;this.controls.minDistance=40;this.controls.maxDistance=2200
    this.controls.zoomToCursor=true;this.controls.screenSpacePanning=true
    this.view=this.camera;this.lab=true;this.quad=false
    this.planes=[];this.activePlane=new THREE.Plane(vec(0,0,-1),0)
    this.style='pbr';this.selected='index_yoke';this.hover=null;this.isolate=null
    this.styles=new Map();this.edges=new Map();this.guides=node(this.scene)
    this.grid=new THREE.GridHelper(800,80,0x8fa4ad,0xb2c5cd);this.grid.position.y=-81;this.grid.material.transparent=true;this.grid.material.opacity=.38;this.scene.add(this.grid)
    this.section=new Section(this);this.contact=contactPass(renderer);this.resize();this.preset('hero')
  }
  resize(){
    const {clientWidth:width,clientHeight:height}=this.canvas
    this.width=Math.max(width,1);this.height=Math.max(height,1);this.renderer.setSize(this.width,this.height,false)
    this.camera.aspect=this.width/this.height;this.camera.updateProjectionMatrix()
    this.ortho.left=-this.ortho.top*this.camera.aspect;this.ortho.right=-this.ortho.left;this.ortho.updateProjectionMatrix()
  }
  preset(name,factor=1){
    this.presetName=name
    const angle={hero:[.48,.32,1],iso:[.55,.41,1],macro:[.41,.36,1],hand:[.78,.47,1],gear:[.46,.38,1],front:[0,0,1],back:[0,0,-1],top:[0,1,.000001],bottom:[0,-1,.000001],left:[-1,0,0],right:[1,0,0],catalog:[0,.01,1]}
    const aims={hero:[-8,-8,0],iso:[-13,-5,0],hand:[91,8,0],macro:[92,-1,21],gear:[0,0,1],catalog:[0,0,0]}
    const widths={hero:391,iso:437,hand:213,macro:118,gear:110,catalog:874}
    const target=vec(...(aims[name]??aims.iso)),span=(widths[name]??445)*factor
    const direction=vec(...(angle[name]??angle.iso)).normalize()
    const ortho=['front','back','top','bottom','right','left','catalog'].includes(name)
    const frustum=Math.max(span/this.camera.aspect,span*(name==='hero'?.51:.59))
    this.view=ortho?this.ortho:this.camera
    if(ortho){
      Object.assign(this.ortho,{top:frustum/2,bottom:-frustum/2,left:-frustum*this.camera.aspect/2,right:frustum*this.camera.aspect/2,zoom:1})
      this.ortho.updateProjectionMatrix()
    }
    this.controls.object=this.view
    const distance=ortho?800:frustum/(2*Math.tan(this.camera.fov*rad/2))
    this.view.position.copy(target).addScaledVector(direction,distance);this.controls.target.copy(target);this.controls.update()
    this.view.updateMatrixWorld(true)
  }
  focus(record){
    this.controls.object=this.view=this.camera
    const target=record.localCenter.clone().applyMatrix4(record.item.matrixWorld)
    const direction=this.camera.position.clone().sub(this.controls.target).normalize()
    this.camera.position.copy(target).addScaledVector(direction,Math.max(61,Math.max(...record.meta.dimensions_mm)*3.2))
    this.controls.target.copy(target);this.controls.update()
  }
  project(point){
    const ndc=point.clone().project(this.view)
    return {x:(ndc.x+1)*this.width/2,y:(1-ndc.y)*this.height/2}
  }
  material(original,style,cut){
    const key=original.uuid+style+cut
    if(style==='pbr'&&!cut)return original
    if(!this.styles.has(key)){
      let mat=original.clone()
      if(style==='clay')mat=new THREE.MeshStandardMaterial({color:0xc2c8c9,metalness:.18,roughness:.65,side:THREE.DoubleSide})
      if(style==='ghost')Object.assign(mat,{transparent:true,opacity:.14,depthWrite:false,side:THREE.FrontSide})
      if(style==='highlight'||style==='hover'||style==='warning'){
        mat.emissive.set(style==='warning'?0xef5a14:0x00b6b2);mat.emissiveIntensity=style==='hover'?.21:.47
      }
      if(style==='edge'){mat.polygonOffset=true;mat.polygonOffsetFactor=1;mat.polygonOffsetUnits=1}
      if(cut)mat.clippingPlanes=[this.activePlane]
      this.styles.set(key,mat)
    }
    return this.styles.get(key)
  }
  sync(state){
    this.lab=state.lab;this.quad=state.mode==='quad';this.controls.enabled=!this.quad
    this.renderer.shadowMap.enabled=this.lab
    for(const record of this.model.parts.values()){
      const {meta,id,item,meshes}=record,main=id===state.selected
      const enabled=(!state.isolate||id===state.isolate||meta.subassemblyId===state.isolate)&&!record.hidden
      const tray=record.state==='tray'&&state.mode==='disassembly'
      const deck=id==='breadboard'
      item.visible=enabled&&(record.state==='installed'||tray||state.flat)&&(this.lab||!deck||state.flat||tray||state.isolate===id)
      if(!item.visible)continue
      const cut=state.mode==='section'&&(!state.section.exclude||!exclusions.has(meta.category))
      let style=state.style
      if(style==='xray')style=exclusions.has(meta.category)||['slider','motor'].includes(meta.category)?'pbr':'ghost'
      if(this.lab)style='pbr'
      if(record.ghost)style='ghost'
      if(!this.lab&&!state.flat){
        if(main&&state.mode!=='quad')style='highlight'
        else if(id===this.hover)style='hover'
        if(state.blocked?.includes(id))style='warning'
      }
      for(const solid of meshes){
        solid.material=this.material(solid.userData.original,style,cut)
        const visible=!this.lab&&(state.style==='edge'||(main&&state.mode!=='quad'&&!state.flat)||id===this.hover)
        if(visible&&!solid.userData.outline){
          if(!this.edges.has(solid.geometry))this.edges.set(solid.geometry,new THREE.EdgesGeometry(solid.geometry,28))
          const edge=new THREE.LineSegments(this.edges.get(solid.geometry),new THREE.LineBasicMaterial({transparent:true,depthWrite:false}))
          edge.raycast=()=>{};solid.add(edge);solid.userData.outline=edge
        }
        const edge=solid.userData.outline
        if(edge){
          edge.visible=visible;edge.material.color.set(main?0x008484:0x182c34);edge.material.opacity=main?.84:.35
          edge.material.clippingPlanes=cut?[this.activePlane]:[]
        }
      }
    }
    this.section.apply(state)
  }
  pick(event){
    const rect=this.canvas.getBoundingClientRect(),pointer=new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2)
    const ray=new THREE.Raycaster()
    let camera=this.view
    if(this.quad){
      const col=pointer.x>=0?1:0,row=pointer.y>=0?0:1
      camera=this.quadCameras[row*2+col]
      pointer.set(pointer.x*2+(col?-1:1),pointer.y*2+(row?1:-1))
    }
    ray.setFromCamera(pointer,camera)
    const hit=ray.intersectObjects(this.model.meshes,false).find(({object,point})=>{
      const record=this.model.parts.get(object.userData.id)
      return record.item.visible&&(record.meta.subassemblyId!=='rubiks_speedcube'||this.model.cube.root.visible)&&(!object.material.clippingPlanes?.length||this.activePlane.distanceToPoint(point)>=0)
    })
    return hit?.object.userData.id??null
  }
  renderQuad(){
    const {renderer,scene,width,height}=this,wide=Math.floor(width/2),high=Math.floor(height/2),aspect=wide/high
    const aim=vec(-15,-7,0)
    if(!this.quadCameras)this.quadCameras=[new THREE.OrthographicCamera(),new THREE.PerspectiveCamera(29,aspect,1,3000),new THREE.OrthographicCamera(),new THREE.OrthographicCamera()]
    renderer.setScissorTest(true)
    this.quadCameras.forEach((camera,index)=>{
      const direction=vec(...[[0,1,0],[.62,.5,1],[0,0,1],[1,0,0]][index]).normalize()
      const span=index===3?230:Math.max(435/aspect,226)
      if(camera.isOrthographicCamera)Object.assign(camera,{left:-span*aspect/2,right:span*aspect/2,top:span/2,bottom:-span/2,near:1,far:3000})
      else camera.aspect=aspect
      camera.up.set(0,index===0?0:1,index===0?-1:0)
      camera.position.copy(aim).addScaledVector(direction,camera.isOrthographicCamera?750:span*1.96)
      camera.lookAt(aim);camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
      const left=index%2*wide,bottom=index<2?high:0
      renderer.setScissor(left,bottom,wide,high);renderer.setViewport(left,bottom,wide,high)
      renderer.render(scene,camera)
    })
    renderer.setScissorTest(false);renderer.setViewport(0,0,width,height)
  }
  thumbnail(record,canvas){
    if(!record||!canvas)return
    const {renderer,scene}=this
    if(!this.preview){
      const tray=this.preview=new THREE.Scene();tray.environment=scene.environment;tray.environmentIntensity=.78
      const light=new THREE.DirectionalLight(0xfff6ea,1.6);light.position.set(-2,4,3);tray.add(light)
      this.product=node(tray);this.previewCam=new THREE.PerspectiveCamera(29,2.45,.1,4000)
    }
    const {preview,product,previewCam}=this
    product.clear();record.item.updateWorldMatrix(true,true)
    const relative=record.item.matrixWorld.clone().invert()
    for(const solid of record.meshes){
      const clone=new THREE.Mesh(solid.geometry,solid.userData.original)
      clone.matrixAutoUpdate=false;clone.matrix.multiplyMatrices(relative,solid.matrixWorld);product.add(clone)
    }
    const reach=Math.max(...record.meta.dimensions_mm)
    product.position.copy(record.localCenter).negate()
    previewCam.position.copy(vec(.67,.61,1).normalize()).multiplyScalar(reach*2.38)
    previewCam.lookAt(0,0,0);previewCam.aspect=canvas.width/canvas.height;previewCam.updateProjectionMatrix()
    const wide=Math.min(canvas.width,this.width),high=Math.min(canvas.height,this.height)
    renderer.setViewport(0,0,wide,high);renderer.setScissor(0,0,wide,high);renderer.setScissorTest(true)
    renderer.render(preview,previewCam)
    const ctx=canvas.getContext('2d'),ratio=renderer.getPixelRatio()
    ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(this.canvas,0,this.canvas.height-high*ratio,wide*ratio,high*ratio,0,0,canvas.width,canvas.height)
    renderer.setScissorTest(false);renderer.setViewport(0,0,this.width,this.height)
  }
  render(){
    const {renderer,scene,view,width,height}=this
    this.stage.visible=this.lab;this.grid.visible=!this.lab&&!this.quad&&this.presetName!=='catalog'
    renderer.setViewport(0,0,width,height);renderer.setScissorTest(false);renderer.clear()
    if(!this.quad){
      if(this.lab&&view.isPerspectiveCamera)this.contact(scene,view)
      else renderer.render(scene,view)
      return
    }
    this.renderQuad()
  }
}
