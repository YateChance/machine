import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { lightTent,palette } from './materials.js'
import { vec } from './geometry.js'
import { rad } from './kin.js'
import { occlusion } from './occlusion.js'
import { sectionCap } from './section.js'
import { submissions } from './batches.js'

function contactShadow() {
  const canvas=document.createElement('canvas')
  canvas.width=1536;canvas.height=2400
  const context=canvas.getContext('2d')
  function falloff(across,depth,width,length,alpha,plateau) {
    context.save();context.translate(768+across/3,1200+depth/3);context.scale(width/3,length/3)
    const gradient=context.createRadialGradient(0,0,0,0,0,1)
    for (const [radius,opacity] of [[0,1],[plateau,.88],[plateau+.25*(1-plateau),.53],[plateau+.6*(1-plateau),.11],[1,0]]) gradient.addColorStop(radius,`rgba(0,0,0,${alpha*opacity})`)
    context.fillStyle=gradient;context.fillRect(-1,-1,2,2);context.restore()
  }
  falloff(0,-250,1420,2860,.71,.48)
  falloff(0,-259,1010,2240,.78,.6)
  falloff(0,1670,532,1363,.56,.49)
  falloff(0,2628,313,644,.55,.43)
  for (const sign of [-1,1]) for (const front of [false,true]) {
    const across=sign*(front?810:790),depth=front?1800:-1800
    falloff(across,depth,front?383:453,562,.62,.25)
    falloff(across,depth,front?217:260,197,.93,.32)
    falloff(across,depth,front?169:216,72,.97,.45)
  }
  const texture=new THREE.CanvasTexture(canvas)
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(4608,7200),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
  mesh.rotation.x=-Math.PI/2;mesh.position.y=.5
  return mesh
}

export async function createStudio(canvas,model) {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,stencil:true,preserveDrawingBuffer:false,powerPreference:'high-performance'})
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.65))
  renderer.info.autoReset=false
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap
  renderer.localClippingEnabled=true
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(25,1,12,120000)
  const controls=new OrbitControls(camera,canvas)
  controls.minDistance=65;controls.maxDistance=40000;controls.enableDamping=false;controls.zoomToCursor=true
  controls.rotateSpeed=.62;controls.zoomSpeed=.75;controls.panSpeed=.72
  const {materials,styles}=await palette()
  scene.environment=lightTent(renderer);scene.environmentIntensity=1.05
  scene.add(model.root)
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(110000,110000),new THREE.MeshStandardMaterial({color:0x191a1b,roughness:1,metalness:0,envMapIntensity:.1}))
  const lightMode={value:0},kitMode={value:0}
  ground.material.onBeforeCompile=shader=>{
    shader.uniforms.lightMode=lightMode
    shader.uniforms.kitMode=kitMode
    shader.vertexShader='varying vec2 stagePosition;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nstagePosition=position.xy;')
    shader.fragmentShader=`uniform float lightMode,kitMode; varying vec2 stagePosition;
      float guide(float pitch,float thickness){
        vec2 pixels=max(fwidth(stagePosition),vec2(.01));
        vec2 distance=abs(fract(stagePosition/pitch+.5)-.5)*pitch;
        vec2 ink=(1.-smoothstep(vec2(thickness),vec2(thickness)+pixels,distance))*(1.-smoothstep(vec2(pitch*.31),vec2(pitch*.64),pixels));
        return max(ink.x,ink.y);
      }\n`+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 stageUV=(stagePosition-vec2(-240.,-100.))/vec2(3000.,4400.);
      float illumination=exp(-dot(stageUV,stageUV)*1.38);
      float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5;
      vec3 pool=outgoingLight*(.11+illumination*.85)*vec3(.93,.97,1.01)+.002+grain*.0026;
      outgoingLight=mix(pool,outgoingLight,lightMode);
      float grid=.009*guide(10.,.35)+.012*guide(50.,.6)+.016*guide(250.,1.25);
      vec3 mat=vec3(.023,.029,.033)+grid+grain*.0012;
      mat*=.45+.6*clamp(outgoingLight.r*40.,0.,1.);
      outgoingLight=mix(outgoingLight,mat,kitMode);
      #include <opaque_fragment>`)
  }
  ground.rotation.x=-Math.PI/2;ground.position.y=-1;ground.receiveShadow=true
  const shadow=contactShadow()
  scene.add(ground,shadow)
  const key=new THREE.DirectionalLight(0xfff8ef,1.8)
  key.position.set(1150,5900,4250);key.castShadow=true
  Object.assign(key.shadow.camera,{left:-3700,right:3700,top:3550,bottom:-3550,near:500,far:14600})
  key.shadow.mapSize.set(2048,2048);key.shadow.radius=4;key.shadow.bias=-.00013;key.shadow.normalBias=1.4
  const edge=new THREE.DirectionalLight(0xe2ebff,.98)
  edge.position.set(-3750,2380,-3890)
  const warm=new THREE.DirectionalLight(0xffcf9e,.68);warm.position.set(2900,1050,-3300)
  scene.add(key,edge,warm)
  const spotlight=new THREE.SpotLight(0xfff0df,22700000,13500,1.1,1,2)
  spotlight.position.set(-1200,3350,-820);scene.add(spotlight)
  const view={target:controls.target,azimuth:51,elevation:21,height:3470,zoom:1}
  const baseColor=new THREE.Color(0x131416)
  scene.background=baseColor;scene.fog=new THREE.FogExp2(0x121315,.000075)
  let style='pbr_clean',section='off',selection=null,theme='dark_lab',clipped=[]
  const clip=new THREE.Plane(vec([-1,0,0]),0)
  const showSection=sectionCap(scene,clip)
  const focusMaterial=new THREE.MeshStandardMaterial({color:0xff4827,emissive:0x601301,roughness:.36,metalness:.5})
  const cutSystems=new Set(['monocoque','wheel_hubs_base','venturi_floor','powerunit_gearbox','cooling_cores','bodywork_aero'])
  const meshes=[]
  for (const part of model.parts) part.object.traverse(node=>{
    if (!node.isMesh) return
    node.userData.id=part.instanceId
    const paint=materials[node.userData.finish]
    if (!paint) throw Error(`Unknown material ${node.userData.finish}`)
    meshes.push({node,part,paint})
    node.material=paint
  })
  const submit=submissions(scene,model,meshes)
  let opacity=1
  function refreshMaterials() {
    for (const item of clipped) item.dispose()
    clipped=[]
    const masks=new Map(),transparent=new Map()
    for (const {node,part,paint} of meshes) {
      let applied=part.instanceId===selection?focusMaterial:styles[style]??paint
      if (section!=='off'&&cutSystems.has(part.subassemblyId)&&part.instanceId!==selection) {
        if (!masks.has(applied)) {
          const instance=applied.clone()
          if (section==='glass') {
            instance.transparent=true;instance.opacity=.18;instance.depthWrite=false
            if (instance.uniforms?.opacity) instance.uniforms.opacity.value=.18
          }
          else {instance.clippingPlanes=[clip];instance.side=THREE.DoubleSide;instance.clipShadows=true}
          masks.set(applied,instance);clipped.push(instance)
        }
        applied=masks.get(applied)
      }
      if(part.subassemblyId==='bodywork_aero'&&opacity>0&&opacity<1) {
        if(!transparent.has(applied)) {
          const paint=applied.clone();paint.transparent=true;paint.opacity=opacity;paint.depthWrite=false
          if(paint.uniforms?.opacity) paint.uniforms.opacity.value=opacity
          transparent.set(applied,paint);clipped.push(paint)
        }
        applied=transparent.get(applied)
      }
      node.material=applied
    }
  }
  let request=0,quad=false,handleCamera=()=>{},quadHeight=1
  const quadOrigin=new THREE.Vector3()
  const orthos=Array.from({length:3},()=>new THREE.OrthographicCamera(-1,1,1,-1,1,90000))
  const rectangle=()=>[canvas.clientWidth,canvas.clientHeight]
  const shaded=occlusion(renderer,camera)
  function visibleBounds(precise=false) {
    const bounds=new THREE.Box3()
    for (const item of model.parts) if (item.object.visible) bounds.expandByObject(item.object,precise)
    return bounds
  }
  function alignOrthos() {
    const box=visibleBounds()
    if (box.isEmpty()) return
    const size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3()).add(view.target).sub(quadOrigin)
    const scale=camera.position.distanceTo(view.target)*2*Math.tan(camera.fov*rad/2)/quadHeight
    const views=[[size.z,size.x,[0,12000,0],[-1,0,0]],[size.x,size.y,[0,0,12000],[0,1,0]],[size.z,size.y,[12000,0,0],[0,1,0]]]
    for (const [index,lens] of orthos.entries()) {
      const [across,up,direction,vertical]=views[index]
      const half=Math.max(across/camera.aspect,up,1)*.59*scale
      Object.assign(lens,{left:-half*camera.aspect,right:half*camera.aspect,top:half,bottom:-half})
      lens.position.copy(center).add(vec(direction));lens.up.fromArray(vertical);lens.lookAt(center);lens.updateProjectionMatrix()
    }
  }
  function setQuad(enabled) {
    quad=enabled;quadOrigin.copy(view.target)
    quadHeight=camera.position.distanceTo(view.target)*2*Math.tan(camera.fov*rad/2)
    invalidate()
  }
  function render() {
    if (request) cancelAnimationFrame(request)
    request=0
    const [width,height]=rectangle();renderer.info.reset()
    submit((style==='pbr_clean'||style==='clay')&&!selection&&section==='off'&&(opacity===1||opacity===0),styles[style])
    showSection(section!=='off'&&section!=='glass',meshes)
    if (quad) {
      alignOrthos()
      renderer.setScissorTest(true)
      const halfWidth=Math.floor(width/2),halfHeight=Math.floor(height/2)
      for (const [index,lens] of [camera,...orthos].entries()) {
        const left=index%2*halfWidth,top=index<2?halfHeight:0
        renderer.setViewport(left,top,halfWidth,halfHeight);renderer.setScissor(left,top,halfWidth,halfHeight)
        renderer.render(scene,lens)
      }
      renderer.setScissorTest(false);renderer.setViewport(0,0,width,height)
    } else if ((style==='pbr_clean'||style==='clay')&&!dynamic) shaded(scene,camera.position.distanceTo(view.target),style)
    else renderer.render(scene,camera)
    handleCamera(camera,controls.target)
  }
  function invalidate() { if (!request) request=requestAnimationFrame(render) }
  function resize() {
    const [width,height]=rectangle()
    renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();invalidate()
  }
  controls.addEventListener('change',()=>{
    const delta=camera.position.clone().sub(view.target)
    view.azimuth=Math.atan2(delta.x,delta.z)/rad;view.elevation=Math.asin(delta.y/delta.length())/rad
    view.height=2*delta.length()*Math.tan(camera.fov*rad/2);view.zoom=1
    invalidate()
  })
  function draw() {
    const pitch=view.elevation*rad,yaw=view.azimuth*rad
    const distance=view.height/(2*Math.tan(camera.fov*rad/2)*view.zoom)
    camera.position.set(Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch),Math.cos(pitch)*Math.cos(yaw)).multiplyScalar(distance).add(view.target)
    camera.near=Math.max(.65,Math.min(40,distance*.0035));camera.updateProjectionMatrix()
    camera.lookAt(view.target);controls.update();render()
  }
  function setTheme(name) {
    if (!['light_study','dark_lab'].includes(name)) return false
    theme=name
    const light=name==='light_study'
    lightMode.value=light?1:0
    scene.background.setHex(light?0xd1d4d8:0x121315);scene.fog.color.copy(scene.background)
    ground.material.color.setHex(light?0xbdbfc2:0x1a1a1c)
    scene.fog.density=light?.000062:.000032
    scene.environmentIntensity=light?1.03:.79
    renderer.toneMappingExposure=light?1.01:1.05
    document.body.classList.toggle('light',light);invalidate();return name
  }
  function setRenderStyle(name) {
    if (name!=='pbr_clean'&&!Object.hasOwn(styles,name)) return false
    style=name;refreshMaterials();invalidate();return name
  }
  function setSection(name,offset=0) {
    if (!['off','glass','cut','x','y','z'].includes(name)) return false
    section=name;clip.normal.set(name==='z'||name==='y'?0:-1,name==='y'?-1:0,name==='z'?-1:0);clip.constant=offset
    refreshMaterials();invalidate();return name
  }
  function setCamera(options={}) {
    if (options.fov) {camera.fov=options.fov;camera.updateProjectionMatrix()}
    if (options.target) view.target.fromArray(options.target)
    if (options.position) {
      camera.position.fromArray(options.position);controls.update();render()
    } else {
      for (const key of ['azimuth','elevation','height','zoom']) if (Number.isFinite(options[key])) view[key]=options[key]
      if (options.distance) view.height=2*options.distance*Math.tan(camera.fov*rad/2)
      draw()
    }
    return {position:camera.position.toArray(),target:view.target.toArray(),fov:camera.fov}
  }
  function frameAssembly({azimuth,elevation,fov,margin=.885}) {
    const yaw=azimuth*rad,pitch=elevation*rad
    const horizontal=vec([Math.cos(yaw),0,-Math.sin(yaw)])
    const aim=vec([Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)])
    const vertical=aim.clone().cross(horizontal),point=new THREE.Vector3()
    const slope=Math.tan(fov*rad/2),up=slope*margin,across=up*camera.aspect
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity,near=-Infinity,far=Infinity
    const transform=new THREE.Matrix4(),instance=new THREE.Matrix4()
    for(const {node,part} of meshes) {
      if(!part.object.visible) continue
      if(!node.geometry.boundingBox) node.geometry.computeBoundingBox()
      const {min,max}=node.geometry.boundingBox
      for(let index=0;index<(node.isInstancedMesh?node.count:1);index++) {
        transform.copy(node.matrixWorld)
        if(node.isInstancedMesh){node.getMatrixAt(index,instance);transform.multiply(instance)}
        for(let vertex=0;vertex<8;vertex++) {
          point.set(vertex&1?max.x:min.x,vertex&2?max.y:min.y,vertex&4?max.z:min.z).applyMatrix4(transform)
          const lateral=point.dot(horizontal),height=point.dot(vertical),depth=point.dot(aim)
          left=Math.min(left,lateral-across*depth);right=Math.max(right,lateral+across*depth)
          bottom=Math.min(bottom,height-up*depth);top=Math.max(top,height+up*depth)
          near=Math.max(near,depth);far=Math.min(far,depth)
        }
      }
    }
    const centerDepth=(near+far)/2
    const target=horizontal.multiplyScalar((left+right)/2).addScaledVector(vertical,(top+bottom)/2).addScaledVector(aim,centerDepth)
    const distance=Math.max((right-left)/(2*across),(top-bottom)/(2*up))-centerDepth
    return setCamera({azimuth,elevation,fov,target:target.toArray(),height:2*slope*distance,zoom:1})
  }
  function setCameraPreset(name,explode=0,motion=false) {
    const fit=(span,minHeight)=>Math.max(span/camera.aspect,minHeight)
    const narrow=camera.aspect<.84
    const presets={
      hero:narrow?[18,38,fit(3720+3000*explode,5400),[0,300,233]]:[51,20,fit(6450+3660*explode,3610+2350*explode),[0,310+explode*276,584-320*explode]],
      side:[90,3,fit(6410,2250),[0,423,230]],front:[0,7,fit(2880,2300),[0,394,500]],
      top:[0,89.99,fit(3210,6450),[0,230,213]],rear:[-128,22,fit(5790,3180),[0,387,35]],
      cockpit:[141,46,fit(1700,1160),[0,540,40]],suspension:[26,42,fit(1680,910),[470,399,1742]],
      power:[112,32,fit(2730,1760),[0,380,-1138]]
    }
    if (!Object.hasOwn(presets,name)) return false
    const [azimuth,elevation,height,target]=presets[name]
    const inset=motion&&name==='hero'&&!narrow?Math.min(.29,315/canvas.clientWidth):0
    const span=height/(1-inset),shift=inset*span*camera.aspect/2
    target[0]+=Math.cos(azimuth*rad)*shift;target[2]-=Math.sin(azimuth*rad)*shift
    const result=setCamera({azimuth,elevation,height:span,target,zoom:1,fov:25})
    if (quad) setQuad(true)
    return result
  }
  function fitVisible() {
    const box=visibleBounds(true)
    if (box.isEmpty()) return false
    const size=box.getSize(new THREE.Vector3())
    const result=setCamera({target:box.getCenter(new THREE.Vector3()).toArray(),height:Math.max(size.y*1.5,size.length()*.68,size.length()*1.16/camera.aspect),zoom:1})
    if (quad) setQuad(true)
    return result
  }
  function pick(event) {
    const bounds=canvas.getBoundingClientRect()
    const across=(event.clientX-bounds.left)/bounds.width,up=(event.clientY-bounds.top)/bounds.height
    const ray=new THREE.Raycaster()
    ray.layers.enable(1)
    const lens=quad?[camera,...orthos][Math.floor(up*2)*2+Math.floor(across*2)]:camera
    ray.setFromCamera({x:(quad?across*2%1:across)*2-1,y:1-(quad?up*2%1:up)*2},lens)
    return ray.intersectObjects(model.parts.filter(item=>item.object.visible).map(part=>part.object),true).find(hit=>!hit.object.material.clippingPlanes||clip.distanceToPoint(hit.point)>=0)?.object.userData.id??null
  }
  function floor(level,visible=1) {ground.position.y=level-1;shadow.position.y=level+.5;ground.visible=!!visible}
  let dynamic=false,shadowFrame=0
  resize();setTheme(theme);setCameraPreset('hero')
  await renderer.compileAsync(scene,camera)
  return {scene,camera,renderer,ground,shadow,controls,view,draw,render,invalidate,resize,fitVisible,visibleBounds,orthos,pick,floor,setTheme,setRenderStyle,setCamera,setCameraPreset,setSection,setQuad,frameAssembly,
    bodywork(value){if(opacity!==value){opacity=value;refreshMaterials()}},
    stage(kit,rain,moving){
      dynamic=moving
      kitMode.value=kit;materials.rain.emissiveIntensity=.4+rain*4.5
      renderer.shadowMap.autoUpdate=!moving
      renderer.shadowMap.needsUpdate=!moving||++shadowFrame%3===0
    },
    onCamera(fn){handleCamera=fn},select(id){selection=id;refreshMaterials();invalidate()},
    getState:()=>({style,section,selection,theme,quad})}
}
