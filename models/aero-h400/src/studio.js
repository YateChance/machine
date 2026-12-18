import * as THREE from 'three'
import { clamp, rad } from './kin.js'
import { displayNames, displaySurface } from './flight-displays.js'
import { createBatches } from './render-batches.js'

export async function createMaterials() {
  const loader = new THREE.TextureLoader(), materials = {}
  await Promise.all(Object.entries(PBR_ASSETS).map(async ([name,files])=>{
    const maps = {}
    await Promise.all(Object.entries(files).map(async ([channel,url])=>{
      const texture = await loader.loadAsync(url)
      texture.name = `${name}:${channel}`
      texture.wrapS = THREE.RepeatWrapping
      texture.wrapT = THREE.RepeatWrapping
      texture.anisotropy = 4
      if (channel==='basecolor') texture.colorSpace = THREE.SRGBColorSpace
      maps[channel] = texture
    }))
    const settings = {name,map:maps.basecolor,normalMap:maps.normal,roughnessMap:maps.roughness,metalnessMap:maps.metallic,aoMap:maps.ao,
      bumpMap:maps.height,bumpScale:.008,normalScale:new THREE.Vector2(.33,.33),metalness:1,roughness:1.02,side:THREE.DoubleSide}
    if (name==='pearl') materials[name] = new THREE.MeshPhysicalMaterial({...settings,clearcoat:.79,clearcoatRoughness:.21})
    else materials[name] = new THREE.MeshStandardMaterial({...settings,envMapIntensity:name==='carbon'?.53:1})
  }))
  for (const [name,color,metalness,roughness] of [['steel',0x677587,.83,.33],['chrome',0xd8e2e7,.93,.19],['amber',0xff8a18,.35,.31],['red',0xd44131,.39,.32],['blue',0x4086b6,.39,.29],['lime',0xa7c664,.33,.32]]) {
    materials[name] = new THREE.MeshStandardMaterial({name,color,metalness,roughness,side:THREE.DoubleSide})
  }
  materials.glazing=new THREE.MeshPhysicalMaterial({name:'glazing',color:0x6c818e,roughness:.045,ior:1.49,transmission:.92,thickness:6,attenuationColor:0x7c8c98,attenuationDistance:22,clearcoat:.55,clearcoatRoughness:.09,envMapIntensity:.49})
  for (const [name,color,roughness] of [['leather',0x493e35,.5],['webbing',0xb88c55,.73],['fabric',0x292a2c,.89]]) {
    materials[name]=new THREE.MeshStandardMaterial({name,color,normalMap:materials.rubber.normalMap,normalScale:new THREE.Vector2(.53,.53),roughness,side:THREE.DoubleSide})
  }
  for (const name of displayNames) materials[name]=displaySurface(name)
  return materials
}

function softboxes(renderer) {
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(.13,.15,.18)
  const panels = [
    [[1,6,-2],[7,1.65],[2.3,2.4,2.5]], [[0,4,6],[8,1.1],[4.7,4.2,3.8]],
    [[6,1,-2],[1.5,6.4],[3.8,3.9,4]], [[-5,1,2],[2,5],[1.9,2.1,2.35]],
    [[-1,2,-6],[9,.85],[6.3,6.1,5.7]], [[4,-4,1],[7,1.1],[1.4,1.26,1.04]],
    [[-4,-2,-5],[7,1.5],[.93,1.19,1.55]], [[-6,3,-1],[1,7],[5.3,5.1,4.65]]
  ]
  for (const [position,extent,tint] of panels) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(...extent),new THREE.MeshBasicMaterial({color:new THREE.Color(...tint),side:THREE.DoubleSide}))
    panel.position.fromArray(position)
    panel.lookAt(0,0,0)
    studio.add(panel)
  }
  const generator = new THREE.PMREMGenerator(renderer)
  const target = generator.fromScene(studio,.018,.1,25,{size:256})
  generator.dispose()
  for (const panel of studio.children) {panel.geometry.dispose();panel.material.dispose()}
  return target.texture
}

function contactTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 1024
  const context = canvas.getContext('2d')
  function shadow(horizontal,depth,width,height,opacity) {
    context.save()
    context.translate(horizontal,depth)
    context.scale(width,height)
    const gradient = context.createRadialGradient(0,0,0,0,0,1)
    gradient.addColorStop(0,`rgba(0,0,0,${opacity})`)
    gradient.addColorStop(.51,`rgba(0,0,0,${opacity*.62})`)
    gradient.addColorStop(1,'rgba(0,0,0,0)')
    context.fillStyle = gradient
    context.fillRect(-1,-1,2,2)
    context.restore()
  }
  shadow(383,518,355,490,.75)
  for (const side of [-1,1]) {
    shadow(384+side*140,542,46,274,.72)
    shadow(384+side*140,534,12,231,.95)
  }
  return new THREE.CanvasTexture(canvas)
}

const direction = (azimuth,elevation)=>new THREE.Vector3(Math.sin(azimuth*rad)*Math.cos(elevation*rad),Math.sin(elevation*rad),Math.cos(azimuth*rad)*Math.cos(elevation*rad))
function perspectiveView(camera,view,aspect) {
  const distance = view.height/(2*Math.tan(camera.fov*rad/2)*view.zoom)
  camera.position.copy(view.target).addScaledVector(direction(view.azimuth,view.elevation),distance)
  camera.aspect = aspect
  camera.near = Math.max(.5,distance/1500)
  camera.far = Math.max(80000,distance*5)
  camera.lookAt(view.target)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

export function createStudio(canvas, model, materials) {
  const renderer = new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
  renderer.setPixelRatio(Math.min(2,Math.max(1.5,devicePixelRatio)))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = .87
  renderer.localClippingEnabled = true
  renderer.setClearColor(0x000000,0)
  renderer.autoClear = false
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(27,1,1,120000)
  scene.add(model.root)
  for (const part of model.parts) for (const mesh of part.frame.children) {
    mesh.geometry.computeBoundingSphere()
    mesh.castShadow=mesh.geometry.boundingSphere.radius>90&&!mesh.material.transmission
  }
  const batches=createBatches(model,scene)
  scene.environment = softboxes(renderer)
  scene.environmentIntensity = .7
  const hemi = new THREE.HemisphereLight(0xf1f6ff,0xa39c91,.52)
  scene.add(hemi)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  for (const [position,tint,power] of [[[4200,7800,2100],0xfff1dc,1.78],[[-3200,2600,-4100],0xdde8ff,1.74],[[800,1500,5000],0xdbedff,.38]]) {
    const source = new THREE.DirectionalLight(tint,power)
    source.position.fromArray(position)
    if (power===1.78) {
      source.castShadow=true
      source.shadow.mapSize.set(2048,2048)
      source.shadow.normalBias=2.4
      source.shadow.bias=-.0001
      source.shadow.radius=3
      Object.assign(source.shadow.camera,{left:-6360,right:6360,bottom:-5600,top:5600,near:100,far:21000})
      source.shadow.camera.updateProjectionMatrix()
    }
    scene.add(source)
  }
  const ground = new THREE.GridHelper(32000,80,0x9fafc2,0x9fafc2)
  ground.material.transparent = true
  ground.material.depthWrite = false
  ground.material.opacity = .075
  ground.material.onBeforeCompile = shader=>{
    shader.vertexShader = 'varying vec3 localCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalCoord=position;')
    shader.fragmentShader = 'varying vec3 localCoord;\n'+shader.fragmentShader.replace('#include <opaque_fragment>','diffuseColor.a*=1.-smoothstep(1800.,8400.,length(localCoord.xz));\n#include <opaque_fragment>')
  }
  ground.position.set(0,-4,-1000)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(6000,8900),new THREE.MeshBasicMaterial({map:contactTexture(),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:1,opacity:.9}))
  shadow.rotation.x = -Math.PI/2
  shadow.position.y = -1
  shadow.renderOrder = -1
  scene.add(ground,shadow)
  const guides = new THREE.Group()
  guides.name = 'Smart explode lines'
  scene.add(guides)
  const guideMaterial = new THREE.LineDashedMaterial({color:0xefaa75,transparent:true,opacity:.29,dashSize:22,gapSize:26,depthWrite:false})
  for (const part of model.parts) {
    const guide = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()]),guideMaterial)
    guide.visible = false
    guides.add(guide)
  }
  function paths(enabled) {
    for (const [index,part] of model.parts.entries()) {
      const guide = guides.children[index]
      guide.visible = !!(enabled && part.object.visible && part.object.position.length()>50 && !/bolt|stud|lock|roller|plug|roller|race-ball|injector/.test(part.id))
      if (!guide.visible) continue
      const point = new THREE.Box3().setFromObject(part.object).getCenter(new THREE.Vector3()).sub(part.object.position)
      const points = [point.clone()]
      for (const [begin,end,horizontal,height,depth] of part.path) {
        point.add(new THREE.Vector3(horizontal,height,depth))
        points.push(point.clone())
      }
      guide.geometry.dispose()
      guide.geometry = new THREE.BufferGeometry().setFromPoints(points)
      guide.computeLineDistances()
    }
  }
  let width=0,height=0,quad=false
  const view = {azimuth:55,elevation:19,height:6200,zoom:1,target:new THREE.Vector3(0,1530,-1100)}
  const ortho = Array.from({length:3},()=>new THREE.OrthographicCamera(-1,1,1,-1,.1,130000))
  const panes = []
  function resize() {
    const bounds = canvas.getBoundingClientRect()
    if (width!==bounds.width || height!==bounds.height) {
      width = Math.max(1,bounds.width)
      height = Math.max(1,bounds.height)
      renderer.setSize(width,height,false)
    }
    perspectiveView(camera,view,width/height)
  }
  function draw() {
    for (const name of displayNames) materials[name].userData.refresh(model.kin)
    batches(renderViews)
  }
  function renderViews() {
    resize()
    renderer.setScissorTest(false)
    renderer.setViewport(0,0,width,height)
    renderer.clear()
    panes.length = 0
    if (!quad) {
      panes.push({camera,left:0,bottom:0,width,height})
      renderer.render(scene,camera)
    } else {
      renderer.setScissorTest(true)
      for (const [index,cam] of [camera,...ortho].entries()) {
        const left = index%2*width/2, bottom = index<2?height/2:0
        if (index) {
          const extent = view.height*.55/view.zoom
          const normal = [[0,1,0],[0,0,1],[1,0,0]][index-1]
          cam.up.set(0,index===1?0:1,index===1?-1:0)
          cam.position.copy(view.target).addScaledVector(new THREE.Vector3(...normal),62000)
          cam.lookAt(view.target)
          Object.assign(cam,{left:-extent*width/height,right:extent*width/height,top:extent,bottom:-extent})
          cam.updateProjectionMatrix()
        }
        renderer.setViewport(left,bottom,width/2,height/2)
        renderer.setScissor(left,bottom,width/2,height/2)
        renderer.render(scene,cam)
        panes.push({camera:cam,left,bottom,width:width/2,height:height/2})
      }
      renderer.setScissorTest(false)
    }
    canvas.style.setProperty('--mm',view.height/height/view.zoom)
  }
  function fit(parts=model.parts,margin=1.13,orientation = null) {
    resize()
    if (orientation) Object.assign(view,orientation)
    const normal = direction(view.azimuth,view.elevation), across = new THREE.Vector3(normal.z,0,-normal.x).normalize()
    const up = normal.clone().cross(across), slope = Math.tan(camera.fov*rad/2), aspect = width/height
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity,near=-Infinity,far=Infinity
    const point = new THREE.Vector3()
    for (const part of parts) if (part.object.visible) for (const mesh of part.frame.children) {
      const positions = mesh.geometry.attributes.position
      for (let index=0;index<positions.count;index++) {
        point.fromBufferAttribute(positions,index).applyMatrix4(mesh.matrixWorld)
        const horizontal = across.dot(point), vertical = up.dot(point), depth = normal.dot(point)
        left = Math.min(left,horizontal-slope*depth*aspect)
        right = Math.max(right,horizontal+slope*depth*aspect)
        bottom = Math.min(bottom,vertical-slope*depth)
        top = Math.max(top,vertical+slope*depth)
        near = Math.max(near,depth)
        far = Math.min(far,depth)
      }
    }
    if (!Number.isFinite(near)) return
    view.target.copy(across).multiplyScalar((right+left)/2).addScaledVector(up,(top+bottom)/2).addScaledVector(normal,(near+far)/2)
    view.height = margin*(Math.max(top-bottom,(right-left)/aspect)-slope*(far+near))
    view.zoom = 1
  }
  const ray = new THREE.Raycaster()
  function pick(clientX,clientY) {
    const bounds = canvas.getBoundingClientRect(), horizontal = clientX-bounds.left, vertical = bounds.bottom-clientY
    const pane = panes.find(area=>horizontal>=area.left&&horizontal<=area.left+area.width&&vertical>=area.bottom&&vertical<=area.bottom+area.height)
    if (!pane) return null
    ray.setFromCamera({x:2*(horizontal-pane.left)/pane.width-1,y:2*(vertical-pane.bottom)/pane.height-1},pane.camera)
    const hits = ray.intersectObjects(model.parts.filter(part=>part.object.visible).map(part=>part.object),true)
    return hits.find(hit=>!hit.object.material.clippingPlanes?.some(plane=>plane.distanceToPoint(hit.point)<0))?.object.userData.instanceId
  }
  const active = new THREE.MeshStandardMaterial({color:0xff7934,emissive:0x7f2606,metalness:.5,roughness:.35,side:THREE.DoubleSide})
  const glass = new THREE.MeshPhysicalMaterial({color:0xabc8d7,metalness:.2,roughness:.31,transparent:true,opacity:.129,depthWrite:false,side:THREE.DoubleSide})
  const wire = new THREE.MeshBasicMaterial({color:0xabc1cf,wireframe:true})
  const clay = new THREE.MeshStandardMaterial({color:0xc7cdd3,roughness:.5,side:THREE.DoubleSide})
  const plane = new THREE.Plane(new THREE.Vector3(-1,0,0),0), cut = new Map()
  function appearance({section,style,selected,highlight=[]}) {
    const axis = section.axis.toLowerCase()
    plane.normal.set(0,0,0)
    plane.normal[axis] = -1
    plane.constant = section.offset_mm
    for (const part of model.parts) for (const mesh of part.frame.children) {
      const original = materials[mesh.userData.surface]
      const base = part.id===selected||highlight.includes(part.id)?active:style==='wireframe'?wire:style==='clay'?clay:original
      const retain=section.excludeFasteners&&/bolt|stud|dzus|lock|pin|screw/.test(part.id)
      if (part.envelope&&!retain&&(section.enabled||style==='glass')) {
        if (section.enabled) {
          if (!cut.has(base)) {
            const clipped = base.clone()
            clipped.clippingPlanes = [plane]
            clipped.clipShadows = true
            clipped.onBeforeCompile = shader=>{
              shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',`if (!gl_FrontFacing) {
                float hatch=step(.57,fract((gl_FragCoord.x+gl_FragCoord.y)*.115));
                outgoingLight=mix(vec3(.29,.09,.026),vec3(1.,.44,.13),hatch);}
                #include <opaque_fragment>`)
            }
            cut.set(base,clipped)
          }
          mesh.material = cut.get(base)
        } else mesh.material = glass
      } else mesh.material = base
    }
  }
  const target = new THREE.WebGLRenderTarget(340,180,{samples:4})
  target.texture.colorSpace = THREE.SRGBColorSpace
  function thumbnail(system,options={}) {
    const visible = model.parts.map(part=>part.object.visible)
    const saved = [ground.visible,shadow.visible,guides.visible]
    const selected = model.parts.filter(part=>part.subassemblyId===system.id&&part.zone!=='cockpit')
    const cameraThumb = new THREE.PerspectiveCamera(25,340/180,1,64000)
    const bounds = new THREE.Box3(), data = new Uint8Array(340*180*4)
    const previous = renderer.getRenderTarget(), viewport = renderer.getViewport(new THREE.Vector4()), scissor = renderer.getScissor(new THREE.Vector4()), scissorTest = renderer.getScissorTest()
    try {
      ground.visible=shadow.visible=guides.visible=false
      for (const part of model.parts) part.object.visible = selected.includes(part)
      for (const part of selected) bounds.expandByObject(part.object,true)
      const center = bounds.getCenter(new THREE.Vector3()), extent = bounds.getSize(new THREE.Vector3())
      const thumbView = {azimuth:58,elevation:21,target:center,height:Math.max(extent.x*.56,extent.y,extent.z*.61)*1.23,zoom:1,...options}
      perspectiveView(cameraThumb,thumbView,340/180)
      renderer.setRenderTarget(target)
      renderer.setScissorTest(false)
      renderer.clear()
      batches(()=>renderer.render(scene,cameraThumb))
      renderer.readRenderTargetPixels(target,0,0,340,180,data)
    } finally {
      renderer.setRenderTarget(previous)
      renderer.setViewport(viewport)
      renderer.setScissor(scissor)
      renderer.setScissorTest(scissorTest)
      model.parts.forEach((part,index)=>part.object.visible=visible[index]);[ground.visible,shadow.visible,guides.visible]=saved
    }
    const bitmap = document.createElement('canvas')
    bitmap.width=340;bitmap.height=180
    const context=bitmap.getContext('2d'), image=context.createImageData(340,180)
    for (let row=0;row<180;row++) image.data.set(data.subarray(row*1360,(row+1)*1360),(179-row)*1360)
    context.putImageData(image,0,0)
    return bitmap.toDataURL()
  }
  return {scene,camera,renderer,view,draw,fit,resize,pick,paths,thumbnail,appearance,ground,shadow,guides,panes,
    floor(level,opacity){ground.position.y=level-4;shadow.position.y=level-1;shadow.material.opacity=.9*opacity},
    setQuad(enabled){quad=enabled},theme(light){ground.material.opacity=light?.22:.075;shadow.material.opacity=light?.47:.9;renderer.toneMappingExposure=light?.81:.87}}
}
