import * as THREE from 'three'
import {radians,clamp} from './kin.js'
import {displacement} from './model.js'
import {contactPass} from './occlusion.js'

const vector=(...values)=>new THREE.Vector3(...values)
const screen=(width,height)=>{
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  return canvas.getContext('2d')
}
const orientation=(azimuth,elevation)=>vector(Math.sin(radians(azimuth))*Math.cos(radians(elevation)),Math.sin(radians(elevation)),Math.cos(radians(azimuth))*Math.cos(radians(elevation)))
const shell=['outer_chassis','insulation_blanket','enameled_cavity']
function softStudio(renderer) {
  const width=768,height=384,values=new Float32Array(width*height*4)
  const strips=[[-.93,-.18,.63,.28,.48,1.75],[-.94,.18,.31,.11,.7,3.65],[.66,-.14,.91,.22,.33,1.46],
    [.19,.91,.19,.7,.23,2.6],[-.9,.62,-.43,.75,.11,3.45],[.8,.1,-.79,.42,.45,2.45],[.2,-.29,-.96,.12,.62,1.3]]
  const source=vector(),targets=strips.map(([right,top,front])=>vector(right,top,front).normalize())
  for(let row=0;row<height;row++) for(let col=0;col<width;col++) {
    const longitude=(col/width-.5)*2*Math.PI,latitude=(row/height-.5)*Math.PI
    source.set(Math.cos(longitude)*Math.cos(latitude),Math.sin(latitude),Math.sin(longitude)*Math.cos(latitude))
    let energy=.025+.042*(source.y+1)
    for(const [index,target] of targets.entries()) {
      const [, , ,across,vertical,strength]=strips[index]
      if(source.dot(target)<.28)continue
      const deltaY=(source.y-target.y)/vertical,deltaX=Math.hypot(source.x-target.x,source.z-target.z)/across
      energy+=strength*Math.exp(-.72*(deltaX**6+deltaY**6))
    }
    values.set([energy,energy*.99,energy*1.01,1],(row*width+col)*4)
  }
  const texture=new THREE.DataTexture(values,width,height,THREE.RGBAFormat,THREE.FloatType)
  texture.mapping=THREE.EquirectangularReflectionMapping;texture.needsUpdate=true
  const generator=new THREE.PMREMGenerator(renderer),target=generator.fromEquirectangular(texture)
  generator.dispose();texture.dispose();return target.texture
}
export const showcaseHidden=['roof','hatch1','moisture-shield','grip1','roof-bolt0','roof-bolt1','roof-bolt2','roof-bolt3']
export function makeStudio(host,model) {
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
  renderer.setPixelRatio(Math.min(1.65,window.devicePixelRatio))
  renderer.outputColorSpace=THREE.SRGBColorSpace
  renderer.toneMapping=THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure=.92
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=THREE.PCFShadowMap
  renderer.localClippingEnabled=true
  renderer.autoClear=false
  const canvas=renderer.domElement
  host.prepend(canvas)
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(21,1,8,30000)
  scene.add(model.root)
  scene.environment=softStudio(renderer);scene.environmentIntensity=.74
  for (const [key,material] of Object.entries(model.palette)) {
    if (['chrome','enamel','pan','broil','bake','ring','zinc','steel','black','alloy'].includes(key)) {
      material.envMap=scene.environment
      material.envMapIntensity=({chrome:.31,enamel:.22,pan:.22,broil:.32,bake:.32,ring:.48,zinc:.63,steel:.89,black:.41,alloy:.65})[key]
    }
  }
  const contact=contactPass(renderer)
  renderer.info.autoReset=false
  function softbox(color,intensity,position) {
    const light=new THREE.DirectionalLight(color,intensity)
    light.position.set(...position);light.target.position.set(0,228,0)
    scene.add(light,light.target)
    return light
  }
  const key=softbox(0xfff7ee,1.64,[-480,1170,895])
  key.castShadow=true
  key.shadow.mapSize.set(2048,2048)
  Object.assign(key.shadow.camera,{near:40,far:2750,left:-740,right:740,top:770,bottom:-770})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias=.63;key.shadow.bias=-.00012;key.shadow.radius=3.2
  softbox(0xc8d8ff,1.16,[620,530,-460]);softbox(0xecf3ff,.48,[700,245,920])
  const inside=new THREE.PointLight(0xffad58,103000,580,2)
  inside.position.set(117,368,-25);scene.add(inside)
  const warm=new THREE.PointLight(0xffa96a,13600,415,2)
  warm.position.set(-24,403,70);scene.add(warm)
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(5500,5500),new THREE.ShadowMaterial({color:0x000000,opacity:.07,transparent:true,depthWrite:false}))
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground)
  const pad=screen(256,256),gradient=pad.createRadialGradient(128,128,0,128,128,128)
  for (const [offset,opacity] of [[0,1],[.42,.88],[.66,.52],[.85,.12],[1,0]]) gradient.addColorStop(offset,`rgba(0,0,0,${opacity})`)
  pad.fillStyle=gradient;pad.fillRect(0,0,256,256)
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1030,1020),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(pad.canvas),transparent:true,depthWrite:false,opacity:.91}))
  shadow.rotation.x=-Math.PI/2;scene.add(shadow)
  const display=screen(768,182),texture=new THREE.CanvasTexture(display.canvas)
  texture.colorSpace=THREE.SRGBColorSpace
  const glass=new THREE.Mesh(new THREE.PlaneGeometry(228,54),new THREE.MeshBasicMaterial({map:texture,transparent:true,toneMapped:false,depthWrite:false}))
  glass.position.set(0,549,277.64);glass.userData.isHelper=true
  model.registry.get('display').frame.add(glass)
  const view={azimuth:32,elevation:16,height:821,width:1030,zoom:1,target:vector(0,281,54)}
  const cameras=[new THREE.OrthographicCamera(),new THREE.OrthographicCamera(),new THREE.OrthographicCamera(),camera]
  let width=0,height=0,quad=false,displayKey='',currentKin,activeClip=false
  const guides=new THREE.Group();guides.name='Smart explode lines';scene.add(guides)
  const ghost=new THREE.Group();ghost.name='安装位置';ghost.userData.isGhost=true;scene.add(ghost)
  const placeholder=new THREE.MeshBasicMaterial({color:0x6fdab7,transparent:true,opacity:.31,wireframe:true,depthWrite:false})
  function socket(id) {
    ghost.clear()
    if(!id)return
    const part=model.registry.get(id)
    for(const mesh of part.frame.children) {
      if(mesh.userData.isHelper)continue
      const target=new THREE.Mesh(mesh.geometry,placeholder);target.userData.isGhost=true
      target.matrixAutoUpdate=false;target.matrix.copy(mesh.matrixWorld);ghost.add(target)
    }
  }
  const guideMaterial=new THREE.LineBasicMaterial({color:0xffae62,opacity:.24,transparent:true,depthWrite:false})
  for (const part of model.parts) {
    const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([vector(),vector(),vector(),vector()]),guideMaterial)
    line.frustumCulled=false;line.visible=false;guides.add(line)
  }
  function floor(level=0,opacity=1,scale=1) {
    ground.position.y=level-.45;shadow.position.y=level-.28
    shadow.scale.setScalar(scale);shadow.material.opacity=opacity*.87
  }
  function lcd(kin) {
    currentKin=kin
    const value=`${Math.floor(kin.timeSec)}-${kin.targetTempC}-${kin.mode}-${kin.alarms.length}`
    if (displayKey===value) return
    displayKey=value
    display.clearRect(0,0,768,182)
    display.textBaseline='middle';display.fillStyle='#fff3db';display.textAlign='left'
    display.font='500 85px Inter, sans-serif';display.fillText(`${kin.targetTempC}°`,163,95)
    display.fillStyle='#c5c6c9';display.font='400 56px Inter, sans-serif'
    display.fillText(`${String(Math.floor(kin.timeSec/60)).padStart(2,'0')}:${String(Math.floor(kin.timeSec%60)).padStart(2,'0')}`,507,96)
    display.fillStyle='#696868';display.fillRect(450,49,3,84)
    display.strokeStyle='#ffa15f';display.lineWidth=5
    for(let blade=0;blade<4;blade++) {
      display.save();display.translate(69,91);display.rotate(blade*Math.PI/2);display.beginPath();display.moveTo(3,3)
      display.bezierCurveTo(52,10,39,-38,21,-28);display.bezierCurveTo(8,-24,16,-12,3,3);display.stroke();display.restore()
    }
    texture.needsUpdate=true
  }
  function resize() {
    const across=Math.max(1,host.clientWidth),up=Math.max(1,host.clientHeight)
    if (width===across && height===up) return
    width=across;height=up;camera.aspect=width/height
    renderer.setSize(width,height,false);camera.updateProjectionMatrix()
  }
  const orthoDirections=[[0,90],[0,0],[90,0]]
  function orient(cam,index,aspect) {
    const direction=index===3?[view.azimuth,view.elevation]:orthoDirections[index]
    const span=view.height/view.zoom
    const distance=cam.isPerspectiveCamera?span/(2*Math.tan(radians(cam.fov/2))):3600
    if (cam.isPerspectiveCamera) cam.aspect=aspect
    else Object.assign(cam,{near:.1,far:16000,left:-span*aspect/2,right:span*aspect/2,top:span/2,bottom:-span/2})
    cam.position.copy(view.target).addScaledVector(orientation(...direction),distance)
    cam.up.set(...(index===0?[0,0,-1]:[0,1,0]))
    cam.lookAt(view.target);cam.updateProjectionMatrix();cam.updateMatrixWorld()
  }
  const viewport=index=>quad?[index%2*width/2,index<2?height/2:0,width/2,height/2]:[0,0,width,height]
  function draw() {
    resize()
    renderer.info.reset()
    renderer.setRenderTarget(null);renderer.setScissorTest(false);renderer.setViewport(0,0,width,height);renderer.clear()
    renderer.setScissorTest(quad)
    for (const index of quad?[0,1,2,3]:[3]) {
      const rect=viewport(index),cam=cameras[index]
      orient(cam,index,rect[2]/rect[3]);renderer.setViewport(...rect);renderer.setScissor(...rect)
      if(!quad&&studio.ao)contact(scene,cam)
      else renderer.render(scene,cam)
    }
    renderer.setScissorTest(false)
    if (studio.onDraw) studio.onDraw()
  }
  function bounds() {
    const result=new THREE.Box3()
    model.root.updateMatrixWorld(true)
    for (const part of model.parts) if (part.object.visible) result.expandByObject(part.object)
    return result
  }
  function fit(padding=1.13) {
    const selection=bounds();if (selection.isEmpty()) return
    selection.getCenter(view.target);view.zoom=1
    const size=selection.getSize(vector())
    const horizontal=Math.abs(Math.cos(radians(view.azimuth)))*size.x+Math.abs(Math.sin(radians(view.azimuth)))*size.z
    const vertical=size.y+.32*Math.max(size.x,size.z)
    view.height=Math.max(74,vertical,horizontal*1.15/camera.aspect)*padding
    if(quad) view.height=Math.max(view.height,Math.max(size.x,size.y,size.z)*1.18)
    const level=selection.min.y
    floor(level,1,Math.max(size.x,size.z)/563)
    shadow.position.x=view.target.x;shadow.position.z=view.target.z
  }
  function frameVisible(fill=.89,lead=0) {
    const normal=orientation(view.azimuth,view.elevation)
    const right=vector().crossVectors(vector(0,1,0),normal).normalize()
    const up=vector().crossVectors(normal,right)
    const slope=Math.tan(radians(camera.fov/2))*fill,across=slope*camera.aspect
    const corner=vector(),bounds=new THREE.Box3()
    let left=Infinity,edge=-Infinity,low=Infinity,high=-Infinity,near=-Infinity,far=Infinity
    for(const part of model.parts) {
      if(!part.object.visible)continue
      bounds.setFromObject(part.object)
      for(let mask=0;mask<8;mask++) {
        corner.set(mask&1?bounds.max.x:bounds.min.x,mask&2?bounds.max.y:bounds.min.y,mask&4?bounds.max.z:bounds.min.z)
        const horizontal=corner.dot(right),vertical=corner.dot(up),depth=corner.dot(normal)
        left=Math.min(left,horizontal-across*depth);edge=Math.max(edge,horizontal+across*depth)
        low=Math.min(low,vertical-slope*depth);high=Math.max(high,vertical+slope*depth)
        near=Math.max(near,depth);far=Math.min(far,depth)
      }
    }
    if(!Number.isFinite(left))return
    const middle=(near+far)*.5
    const span=(Math.max((edge-left)/across,(high-low)/slope)-2*middle)*Math.tan(radians(camera.fov/2))
    view.target.copy(right).multiplyScalar((left+edge)*.5).addScaledVector(up,(low+high)*.5-lead*span).addScaledVector(normal,middle)
    view.height=span;view.zoom=1
  }
  const ray=new THREE.Raycaster()
  function pick(horizontal,vertical) {
    const index=quad?(horizontal>=width/2?1:0)+(vertical>=height/2?2:0):3
    const rect=viewport(index)
    ray.setFromCamera(new THREE.Vector2((horizontal-rect[0])/rect[2]*2-1,(height-vertical-rect[1])/rect[3]*2-1),cameras[index])
    const hits=ray.intersectObjects(model.parts.filter(part=>part.object.visible).map(part=>part.object),true)
    return hits.find(hit=>!hit.object.userData.isHelper && !hit.object.material.clippingPlanes?.some(plane=>plane.distanceToPoint(hit.point)<0))?.object.userData.id
  }
  const styleCache=new Map()
  function variant(base,key,modify) {
    const name=`${base.uuid}-${key}`
    if (!styleCache.has(name)) {
      const material=base.clone();modify(material);styleCache.set(name,material)
    }
    return styleCache.get(name)
  }
  const cutPlane=new THREE.Plane()
  const exhibitPlane=new THREE.Plane(vector(-1,0,0),223)
  const ductPlane=new THREE.Plane(vector(-1,0,0),71)
  const sectionLines=new THREE.Group();sectionLines.name='截面线';scene.add(sectionLines)
  const hatch=new THREE.LineBasicMaterial({color:0xff994c,transparent:true,opacity:.95})
  function hatchSection() {
    for (const child of sectionLines.children) child.geometry.dispose()
    sectionLines.clear()
    if (!activeClip) return
    const points=[],triangle=[vector(),vector(),vector()],intersection=vector()
    const up=Math.abs(cutPlane.normal.y)>.8?vector(1,0,0):vector(0,1,0)
    const across=vector().crossVectors(up,cutPlane.normal)
    const diagonal=across.clone().add(up).normalize(),normal=vector().crossVectors(diagonal,cutPlane.normal)
    const epsilon=vector().copy(cutPlane.normal).multiplyScalar(-.14)
    for(const part of model.parts) if(part.object.visible) for(const mesh of part.frame.children) {
      if(!mesh.material.clippingPlanes||mesh.userData.isHelper)continue
      const pos=mesh.geometry.attributes.position,rows=new Map()
      for(let index=0;index<pos.count;index+=3) {
        const hits=[]
        triangle.forEach((point,corner)=>point.fromBufferAttribute(pos,index+corner).applyMatrix4(mesh.matrixWorld))
        for(let edge=0;edge<3;edge++) {
          const start=triangle[edge],end=triangle[(edge+1)%3],from=cutPlane.distanceToPoint(start),to=cutPlane.distanceToPoint(end)
          if((from>=0)!==(to>=0)) hits.push(intersection.lerpVectors(start,end,from/(from-to)).clone().add(epsilon))
        }
        if(hits.length!==2)continue
        points.push(...hits)
        const [first,last]=hits.map(point=>point.dot(normal))
        for(let row=Math.ceil(Math.min(first,last)/5);row<Math.max(first,last)/5;row++) {
          if(!rows.has(row))rows.set(row,[])
          rows.get(row).push(intersection.lerpVectors(...hits,(row*5-first)/(last-first)).clone())
        }
      }
      for(const hits of rows.values()) {
        hits.sort((left,right)=>left.dot(diagonal)-right.dot(diagonal))
        for(let index=0;index+1<hits.length;index+=2)points.push(hits[index],hits[index+1])
      }
    }
    if(points.length)sectionLines.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points),hatch))
  }
  function style(state) {
    const {section,selected,renderStyle,projection,blocked,standalone,explode,showGuides}=state
    socket(!state.lab&&!state.clean&&state.removed.includes(selected)?selected:null)
    activeClip=section.enabled
    cutPlane.normal.set(0,0,0)[section.axis.toLowerCase()]=section.flip?1:-1
    cutPlane.constant=(section.flip?-1:1)*section.offset_mm
    const trace=projection==='glass'
    for(const [index,part] of model.parts.entries()) {
      const highlight=selected===part.id||blocked.includes(part.id)
      const envelope=trace&&(shell.includes(part.subassemblyId)||['baffle','door-inner','door-middle','door-outer','tray','grid','fascia','door-frame'].includes(part.id))
      const clip=activeClip&&!(section.excludeFasteners&&/螺|销|垫圈|叶片|加热管|风轮|黄铜/.test(part.name))
      const reveal=projection==='cutaway'&&!explode&&!standalone
      const revealPlane=reveal?(['fascia','shield','pcb'].includes(part.id)?exhibitPlane:['duct-lid','duct-floor','diffuser1'].includes(part.id)?ductPlane:null):null
      for (const mesh of part.frame.children) {
        if (mesh.userData.isHelper) continue
        const base=model.palette[mesh.userData.key]
        const standard=!clip&&!envelope&&!highlight&&!revealPlane&&renderStyle==='solid'
        mesh.material=standard?base:variant(base,[clip,envelope,highlight,renderStyle,revealPlane?.constant].join('-'),material=>{
          if (clip) {material.clippingPlanes=[cutPlane];material.clipShadows=true;material.side=THREE.DoubleSide}
          if (revealPlane) {material.clippingPlanes=[revealPlane];material.clipShadows=true;material.side=THREE.DoubleSide}
          if (renderStyle==='wireframe') material.wireframe=true
          if (renderStyle==='clay') {material.map=null;material.color.set(0xaab2bb);material.metalness=.12;material.roughness=.7}
          if (envelope) {material.transparent=true;material.opacity=.09;material.depthWrite=false}
          if (highlight) {material.emissive.set(0xff721d);material.emissiveIntensity=.68;material.opacity=1;material.transparent=false}
        })
        if(!highlight&&mesh.material!==base)mesh.material.emissiveIntensity=base.emissiveIntensity
        mesh.castShadow=!envelope&&!base.transparent
      }
      const line=guides.children[index]
      line.visible=showGuides&&explode>0&&part.object.visible&&part.object.position.length()>7
      if(line.visible){
        const geometry=line.geometry,origin=vector(...part.datum),point=vector(),path=standalone?part.localPath??part.path:part.path
        geometry.attributes.position.setXYZ(0,...part.datum)
        path.forEach((step,slot)=>{
          displacement(path,Math.min(step[4],standalone?1-(1-explode)**1.25:explode),point)
          geometry.attributes.position.setXYZ(slot+1,...point.add(origin).toArray())
        })
        geometry.setDrawRange(0,path.length+1);geometry.attributes.position.needsUpdate=true
      }
    }
    hatchSection()
    const lamp=model.registry.get('light').object.visible&&!standalone&&!explode
    inside.visible=lamp;warm.visible=lamp
    shadow.visible=ground.visible=!explode&&!quad
    if(!standalone&&!explode){floor(0);shadow.position.x=0;shadow.position.z=0}
  }
  async function thumbnails(systems) {
    const target=new THREE.WebGLRenderTarget(196,118,{samples:4})
    target.texture.colorSpace=THREE.SRGBColorSpace
    const buffer=new Uint8Array(196*118*4),result={}
    const saved=model.parts.map(part=>part.object.visible),snapshot={...view,target:view.target.clone()}
    const cameraCopy=camera.clone(),oldTarget=renderer.getRenderTarget(),previous=renderer.shadowMap.enabled
    const extras=[ground,shadow,sectionLines,guides,inside,warm],visibility=extras.map(item=>item.visible)
    const shadowPosition=shadow.position.clone(),shadowScale=shadow.scale.clone(),oldFloor=ground.position.y
    extras.forEach(item=>item.visible=false);renderer.shadowMap.enabled=false
    renderer.setRenderTarget(target)
    try {
      for (const system of systems) {
        model.parts.forEach(part=>part.object.visible=part.subassemblyId===system.id)
        view.azimuth=system.code==='FN'?153:30;view.elevation=19
        fit(1.1);orient(cameraCopy,3,196/118);renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,cameraCopy)
        renderer.readRenderTargetPixels(target,0,0,196,118,buffer)
        const pixels=screen(196,118),image=pixels.createImageData(196,118)
        for(let row=0;row<118;row++)image.data.set(buffer.subarray((117-row)*784,(118-row)*784),row*784)
        pixels.putImageData(image,0,0);result[system.id]=pixels.canvas.toDataURL()
      }
    } finally {
      renderer.setRenderTarget(oldTarget);target.dispose();renderer.shadowMap.enabled=previous
      Object.assign(view,snapshot);extras.forEach((item,index)=>item.visible=visibility[index])
      shadow.position.copy(shadowPosition);shadow.scale.copy(shadowScale);ground.position.y=oldFloor
      model.parts.forEach((part,index)=>part.object.visible=saved[index]);draw()
    }
    return result
  }
  const studio={renderer,canvas,scene,camera,view,ground,shadow,draw,fit,frameVisible,resize,floor,lcd,pick,style,thumbnails,ao:true,socket,
    setQuad(value){quad=value},get quad(){return quad},get kin(){return currentKin},
    zoom(factor){view.zoom=clamp(factor,.22,8);draw()},
    pan(horizontal,vertical){
      const scale=view.height/height/view.zoom
      view.target.addScaledVector(vector().setFromMatrixColumn(camera.matrixWorld,0),-horizontal*scale)
      view.target.addScaledVector(vector().setFromMatrixColumn(camera.matrixWorld,1),vertical*scale);draw()
    }}
  resize();return studio
}
