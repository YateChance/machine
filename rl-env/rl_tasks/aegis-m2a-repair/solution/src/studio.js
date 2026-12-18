import * as THREE from 'three'
import { DEG, clamp } from './kin.js'
import { families, channels } from './finish.js'

function transientBatches(scene,model) {
  const bins=new Map(), buckets=[]
  const same=(first,second)=>Object.keys(first.attributes).every(name=>{
    const left=first.attributes[name].array,right=second.attributes[name].array
    if(left.length!==right.length)return false
    for(let index=0;index<left.length;index++)if(left[index]!==right[index])return false
    return true
  })
  for(const part of model.parts) for(const [index,mesh] of part.frame.children.entries()) {
    const key=`${part.partNumber}/${mesh.material.name}/${index}`
    if(!bins.has(key))bins.set(key,[])
    const variants=bins.get(key)
    let group=variants.find(items=>same(items[0].mesh.geometry,mesh.geometry))
    if(!group){group=[];variants.push(group)}
    group.push({part,mesh})
  }
  for(const variants of bins.values())for(const items of variants) {
    if(items.length<3)continue
    const {mesh}=items[0],batch=new THREE.InstancedMesh(mesh.geometry,mesh.material,items.length)
    batch.castShadow=batch.receiveShadow=true
    batch.frustumCulled=false
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    batch.userData.instanceIds=[]
    buckets.push({items,batch})
  }
  return draw=>{
    const suppressed=[]
    try {
      for(const {items,batch} of buckets) {
        batch.count=0
        for(const {part,mesh} of items) {
          if(!part.object.visible||!part.frame.visible||!mesh.visible||mesh.material!==batch.material)continue
          batch.userData.instanceIds[batch.count]=part.id
          batch.setMatrixAt(batch.count++,mesh.matrixWorld)
          mesh.visible=false
          suppressed.push(mesh)
        }
        if(batch.count){batch.instanceMatrix.needsUpdate=true;scene.add(batch)}
      }
      draw()
    } finally {
      for (const mesh of suppressed)mesh.visible=true
      for (const {batch} of buckets)batch.removeFromParent()
    }
  }
}

async function bindMaps(surfaces, textures) {
  const loader = new THREE.TextureLoader()
  const keys = ['map','normalMap','roughnessMap','metalnessMap','bumpMap','aoMap']
  await Promise.all(surfaces.map(async (material, index) => {
    await Promise.all(channels.map(async (channel, slot) => {
      const texture = await loader.loadAsync(textures[families[index]][channel])
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping
      texture.anisotropy = 4
      texture.colorSpace = slot === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace
      texture.name = `${material.name} / ${channel}`
      material[keys[slot]] = texture
    }))
    material.bumpScale = .025
    material.aoMapIntensity = .75
    material.needsUpdate = true
  }))
}

function environment(renderer) {
  const width=512, height=256, pixels=new Float32Array(width*height*4)
  const boxes=[[-.96,.77,.49,.32,3.9],[.5,.67,-1.2,.24,4.8],[.84,.39,.63,.18,1.8],[-.12,.94,.49,.43,1.15]]
  for (let row=0;row<height;row++) for (let column=0;column<width;column++) {
    const azimuth = (column/width-.5)*Math.PI*2, elevation = (row/height-.5)*Math.PI
    const vertical=Math.sin(elevation), across=Math.cos(azimuth)*Math.cos(elevation), forward=Math.sin(azimuth)*Math.cos(elevation)
    let light=.096+.07*Math.max(0,vertical)+.08*Math.exp(-Math.abs(vertical)*16)
    for (const [normalX,normalY,normalZ,spread,power] of boxes) {
      const intensity = (normalX*across+normalY*vertical+normalZ*forward)/Math.hypot(normalX,normalY,normalZ)
      light += power*clamp((intensity-1+spread*spread)/.018)
    }
    pixels.set([light,light*.994,light*1.016,1],(row*width+column)*4)
  }
  const image=new THREE.DataTexture(pixels,width,height,THREE.RGBAFormat,THREE.FloatType)
  image.mapping=THREE.EquirectangularReflectionMapping
  image.needsUpdate=true
  const bake=new THREE.PMREMGenerator(renderer), map=bake.fromEquirectangular(image)
  image.dispose()
  bake.dispose()
  return map.texture
}

function shadeFloor() {
  const group=new THREE.Group()
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(60000,60000),new THREE.ShadowMaterial({ color:0x000000,opacity:.35,depthWrite:false }))
  shadow.rotation.x=-Math.PI/2
  shadow.receiveShadow=true
  group.add(shadow)
  const textureCanvas=document.createElement('canvas')
  textureCanvas.width=256
  textureCanvas.height=512
  const context=textureCanvas.getContext('2d')
  context.scale(1,2)
  const gradient=context.createRadialGradient(128,128,5,128,128,128)
  gradient.addColorStop(0,'#000f')
  gradient.addColorStop(.55,'#000c')
  gradient.addColorStop(1,'#0000')
  context.fillStyle=gradient
  context.fillRect(0,0,256,256)
  const map = new THREE.CanvasTexture(textureCanvas)
  for (const [across,width,length,opacity] of [[0,6380,10650,.87],[-1550,1500,8810,.93],[1550,1500,8810,.93]]) {
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(width,length),new THREE.MeshBasicMaterial({map,transparent:true,opacity,depthWrite:false}))
    plane.rotation.x=-Math.PI/2
    plane.position.set(across,.25,0)
    group.add(plane)
  }
  return group
}

function screenPass(renderer) {
  const target = new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4,depthTexture:new THREE.DepthTexture(1,1,THREE.UnsignedIntType)})
  const scene=new THREE.Scene(), camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms = { frame:{value:target.texture}, depthMap:{value:target.depthTexture}, nearFar:{value:new THREE.Vector2()},
    resolution:{value:new THREE.Vector2()}, lightRoom:{value:0}, occlusion:{value:1} }
  const material=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 screenUV;
      void main(){screenUV=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 screenUV;
      uniform sampler2D frame,depthMap;
      uniform vec2 nearFar,resolution;
      uniform float lightRoom,occlusion;
      float distanceAt(vec2 loc){
        float raw=texture2D(depthMap,loc).x;
        return nearFar.x*nearFar.y/(nearFar.y-raw*(nearFar.y-nearFar.x));
      }
      float grain(vec2 point){return fract(52.982*fract(dot(point,vec2(.06711056,.00583715))));}
      void main(){
        vec4 color=texture2D(frame,screenUV);
        float noise=grain(gl_FragCoord.xy);
        float dist=distanceAt(screenUV);
        float shade=0.;
        if(dist<nearFar.y*.98 && occlusion>.5){
          vec2 delta=vec2(1./resolution.x,1./resolution.y);
          float unit=dist*.35/resolution.y;
          float seed=noise*6.283;
          for(int index=0;index<12;index++){
            float angle=float(index)*2.39996 + seed;
            float radius=1.35+float(index*index)*.155;
            vec2 ray=vec2(cos(angle),sin(angle))*radius*delta;
            float front=dist-distanceAt(screenUV+ray);
            float back=dist-distanceAt(screenUV-ray);
            float scale=radius*unit;
            float cavity=clamp((front+back)*.5/max(scale,.01),0.,1.);
            float edge=smoothstep(.22,1.9,front/scale)*(1.-smoothstep(90.,410.,abs(front)));
            shade+=edge*(.32+.68*cavity);
          }
        }
        vec2 coord=screenUV-vec2(.54,.48);
        float falloff=1.-smoothstep(.08,.77,length(coord*vec2(1.,.98)));
        vec3 darkBg=mix(vec3(.016,.018,.021),vec3(.076,.078,.081),falloff*falloff);
        vec3 lightBg=mix(vec3(.53,.56,.57),vec3(.91,.94,.95),falloff);
        vec3 ground=mix(darkBg,lightBg,lightRoom);
        vec3 finalRGB=color.rgb*max(.31,1.-shade*.156)+ground*(1.-color.a);
        gl_FragColor=vec4(finalRGB,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(noise-.5)/274.;
      }`})
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material)
  plane.frustumCulled=false
  scene.add(plane)
  return { target, uniforms, finish(source,theme) {
    uniforms.nearFar.value.set(source.near,source.far)
    uniforms.resolution.value.set(target.width,target.height)
    uniforms.lightRoom.value=Number(theme==='light_study')
    renderer.setRenderTarget(null)
    renderer.render(scene,camera)
  } }
}

export async function makeStudio(canvas,model,textures) {
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:true})
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(19,1,30,135000)
  const view={ target:new THREE.Vector3(0,1230,760),azimuth:56,elevation:21.5,height:5320,zoom:1,width:10000 }
  renderer.setClearColor(0x000000,0)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=THREE.PCFShadowMap
  renderer.localClippingEnabled=true
  renderer.info.autoReset=false
  renderer.toneMapping=THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.05
  const pending=bindMaps(model.surfaces,textures)
  scene.environment=environment(renderer)
  scene.environmentIntensity=.81
  const hemi=new THREE.HemisphereLight(0xf5f7ff,0x98938a,.48)
  scene.add(hemi,model.root)
  const sun = new THREE.DirectionalLight(0xfff2dc,1.93)
  sun.position.set(5050,10300,4650)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-6020,right:6020,top:6500,bottom:-6400,near:300,far:24100})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(3072,3072)
  sun.shadow.normalBias=3.2
  sun.shadow.bias=-.000065
  sun.shadow.radius=8
  const rim = new THREE.DirectionalLight(0xdce9ff,1.55)
  rim.position.set(-4000,4200,-6400)
  const kicker=new THREE.DirectionalLight(0xffe5c0,.62)
  kicker.position.set(-3200,1400,1200)
  const ground=shadeFloor()
  scene.add(sun,rim,kicker,ground)
  const pass=screenPass(renderer), compass=new THREE.Vector3(), selection=new THREE.Raycaster(), ndc=new THREE.Vector2()
  const drawBatched=transientBatches(scene,model)
  const cardCache=new Map(),cardGroups=model.systems.map(system=>model.parts.filter(part=>part.subassemblyId===system.id))
  const panes = [[0,1,0],[0,0,1],[1,0,0]].map(direction=>({camera:new THREE.OrthographicCamera(),direction}))
  const state={width:1,height:1,quad:false,theme:'dark_lab',offsetX:0,offsetY:0,views:[],orthoSize:new THREE.Vector3(),orthoCenter:new THREE.Vector3()}
  const studio = { scene,camera,renderer,view,ground,state,sun,
    floor(floor,visible) { ground.position.y=floor-.35; ground.visible=Boolean(visible) },
    resize() {
      const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight)
      renderer.setSize(width,height,false)
      Object.assign(state,{width,height})
      pass.target.setSize(canvas.width,canvas.height)
      camera.aspect=width/height
      camera.updateProjectionMatrix()
    },
    focus(bounds,margin=1.14) {
      const size=bounds.getSize(new THREE.Vector3())
      bounds.getCenter(view.target)
      view.height=margin*Math.max((size.z*.92+size.x*.52)/camera.aspect,size.y+Math.hypot(size.z,size.x)*.34)
      view.zoom=1
    },
    basis() {
      const azimuth=view.azimuth*DEG,elevation=view.elevation*DEG
      return compass.set(Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),Math.cos(azimuth)*Math.cos(elevation))
    },
    orient(camera,aspect,offsetX=0,offsetY=0) {
      const distance=view.height/(2*Math.tan(camera.fov*DEG/2)*view.zoom)
      camera.position.copy(view.target).addScaledVector(studio.basis(),distance)
      camera.lookAt(view.target)
      camera.near=Math.max(8,distance-17500,distance*.025)
      camera.far=distance+37500
      camera.clearViewOffset()
      camera.aspect=aspect
      if (offsetX||offsetY) camera.setViewOffset(state.width,state.height,-offsetX,-offsetY,state.width,state.height)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    },
    draw() {
      model.root.updateMatrixWorld(true)
      drawBatched(()=>studio.drawViews())
      studio.afterDraw?.()
    },
    drawViews() {
      const {width,height,quad}=state
      renderer.info.reset()
      renderer.setScissorTest(false)
      renderer.setViewport(0,0,width,height)
      studio.orient(camera,width/height,quad?0:state.offsetX,quad?0:state.offsetY)
      state.views=[]
      if (!quad) {
        state.views.push({camera,left:0,top:0,width,height})
        renderer.setRenderTarget(pass.target)
        renderer.render(scene,camera)
        pass.finish(camera,state.theme)
      } else {
        renderer.setRenderTarget(null)
        renderer.setScissorTest(true)
        for(let index=0;index<4;index++) {
          const left=index%2*width/2,top=Math.floor(index/2)*height/2
          let active=camera
          if (index!==3) {
            const pane=panes[index],size=state.orthoSize
            const half=.585*Math.max(index===0?size.z:size.y,(index===2?size.z:size.x)*height/width)/view.zoom
            active=pane.camera
            active.up.set(0,index===0?0:1,index===0?-1:0)
            active.position.set(...pane.direction).multiplyScalar(28000).add(state.orthoCenter)
            active.lookAt(state.orthoCenter)
            Object.assign(active,{ top:half,bottom:-half,left:-half*width/height,right:half*width/height,near:30,far:65000 })
            active.updateProjectionMatrix()
            active.updateMatrixWorld()
          }
          renderer.setScissor(left,height/2-top,width/2,height/2)
          renderer.setViewport(left,height/2-top,width/2,height/2)
          renderer.render(scene,active)
          state.views.push({camera:active,left,top,width:width/2,height:height/2})
        }
        renderer.setScissorTest(false)
        renderer.setViewport(0,0,width,height)
      }
    },
    pick(clientX,clientY) {
      const box=canvas.getBoundingClientRect(), across=clientX-box.left, down=clientY-box.top
      const pane=state.views.find(rect=>across>=rect.left&&down>=rect.top&&across<rect.left+rect.width&&down<rect.top+rect.height)
      if(!pane) return null
      ndc.set((across-pane.left)/pane.width*2-1,1-(down-pane.top)/pane.height*2)
      selection.setFromCamera(ndc,pane.camera)
      const hits=selection.intersectObjects(model.parts.filter(part=>part.object.visible).map(part=>part.frame),true)
      return hits.find(hit=>!hit.object.material.clippingPlanes?.some(plane=>plane.distanceToPoint(hit.point)<0))?.object.userData.instanceId
    },
    thumbnails() {
      const result=new Map(),dirty=[]
      model.root.updateMatrixWorld(true)
      for(const {id,index} of model.systems) {
        const stamp=[state.theme,state.width,state.height,...cardGroups[index].map(part=>part.frame.matrixWorld.elements.join(','))].join(';')
        if(cardCache.get(id)!==stamp)dirty.push({id,index,stamp})
      }
      if(!dirty.length)return result
      const width=344,height=148,target=new THREE.WebGLRenderTarget(width,height,{samples:4,colorSpace:THREE.SRGBColorSpace})
      const visible=model.parts.map(part=>part.object.visible),floor=ground.visible,shadow=sun.castShadow
      const old={...view,target:view.target.clone()}, mini=camera.clone(),prior=renderer.getRenderTarget()
      const viewport=renderer.getViewport(new THREE.Vector4()),scissor=renderer.getScissor(new THREE.Vector4()),test=renderer.getScissorTest()
      const overrides=[],helpers=scene.children.filter(item=>item.userData.isGhost&&item.visible)
      const intensity=scene.environmentIntensity
      const thumb=document.createElement('canvas'), pixels=new Uint8Array(width*height*4)
      thumb.width=width
      thumb.height=height
      const context=thumb.getContext('2d')
      ground.visible=false
      sun.castShadow=false
      try {
        for(const helper of helpers)helper.visible=false
        scene.environmentIntensity=state.theme==='light_study'?.66:.98
        for(const part of model.parts)for(const mesh of part.frame.children) {
          const original=model.surfaces[mesh.material.userData.family]
          if(original!==mesh.material){overrides.push([mesh,mesh.material]);mesh.material=original}
        }
        for(const {id,index,stamp} of dirty) {
          const box=new THREE.Box3()
          for(const part of model.parts) {
            part.object.visible=part.subassemblyId===id
            if(part.object.visible) box.expandByObject(part.frame,true)
          }
          const size=box.getSize(new THREE.Vector3())
          box.getCenter(view.target)
          view.azimuth=[52,56,51,31,53,56,44,48,48][index]
          view.elevation=[25,25,19,30,20,28,20,24,18][index]
          view.zoom=1
          view.height=1.11*Math.max((size.z*.84+size.x*.68)*height/width,size.y*.87+(.66*size.z+.8*size.x)*Math.sin(view.elevation*DEG))
          studio.orient(mini,width/height)
          renderer.setRenderTarget(target)
          drawBatched(()=>renderer.render(scene,mini))
          renderer.readRenderTargetPixels(target,0,0,width,height,pixels)
          const image=context.createImageData(width,height)
          for(let row=0;row<height;row++) image.data.set(pixels.subarray(row*width*4,(row+1)*width*4),(height-1-row)*width*4)
          context.putImageData(image,0,0)
          result.set(index,thumb.toDataURL())
          cardCache.set(id,stamp)
        }
      } finally {
        Object.assign(view,old)
        model.parts.forEach((part,index)=>part.object.visible=visible[index])
        for(const [mesh,material] of overrides)mesh.material=material
        for(const helper of helpers)helper.visible=true
        scene.environmentIntensity=intensity
        ground.visible=floor
        sun.castShadow=shadow
        target.dispose()
        renderer.setRenderTarget(prior)
        renderer.setViewport(viewport)
        renderer.setScissor(scissor)
        renderer.setScissorTest(test)
      }
      return result
    }
  }
  studio.resize()
  await pending
  studio.orient(camera,camera.aspect)
  await renderer.compileAsync(scene,camera)
  return studio
}
