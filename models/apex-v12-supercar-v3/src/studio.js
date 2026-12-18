import * as THREE from 'three'
import { clamp, radians } from './kin.js'

export async function createMaterials() {
  const materials = {}, loader = new THREE.TextureLoader()
  await Promise.all(Object.entries(PBR_MAPS).map(async ([name, maps]) => {
    const textures = {}
    await Promise.all(Object.entries(maps).map(async ([channel, url]) => {
      const texture = await loader.loadAsync(url)
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping
      texture.anisotropy = 4
      if (channel === 'basecolor') texture.colorSpace = THREE.SRGBColorSpace
      textures[channel] = texture
    }))
    const settings = { map: textures.basecolor, normalMap: textures.normal, aoMap: textures.ao, bumpMap: textures.height,
      bumpScale: .015, normalScale: new THREE.Vector2(.27, .27), metalness: 1, metalnessMap: textures.metallic,
      roughness: 1.15, roughnessMap: textures.roughness, side: THREE.DoubleSide, envMapIntensity: .8 }
    if (name === 'white') {
      materials[name] = new THREE.MeshPhysicalMaterial({ ...settings, clearcoat: .94, clearcoatRoughness: .17, roughness: 1.48, envMapIntensity: .62 })
    } else materials[name] = new THREE.MeshStandardMaterial({ ...settings,
      envMapIntensity: name === 'carbon' ? .21 : name === 'rubber' ? .29 : .72,
      roughness: name === 'carbon' ? 1.52 : name === 'rubber' ? 1.37 : 1.24 })
  }))
  const standard = (color, metalness, roughness, props = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide, ...props })
  materials.steel = standard(0x848c96, .82, .36)
  materials.dark = standard(0x191c22, .58, .38, { envMapIntensity: .32 })
  materials.intake = standard(0x090a0b, .02, .87, { envMapIntensity: .06 })
  materials.ceramic = standard(0x606164, .65, .51)
  materials.leather = standard(0x25272a, .1, .69)
  materials.glass = standard(0x101b26, .37, .165, { transparent: true, opacity: .83, depthWrite: false, envMapIntensity: .63 })
  materials.lidGlass = standard(0x283747, .36, .2, { transparent: true, opacity: .19, depthWrite: false, envMapIntensity: .55 })
  materials.lamp = standard(0xe3f4ff, .12, .27, { emissive: 0xd4efff, emissiveIntensity: .92 })
  materials.red = standard(0x940404, .3, .24, { emissive: 0xff1c04, emissiveIntensity: .73 })
  materials.amber = standard(0xcf6008, .45, .35)
  materials.cobalt = standard(0x2084e9, .55, .25)
  materials.webbing = standard(0xb32516, .06, .68)
  materials.signal = standard(0xa3f733, .16, .23, { emissive: 0x88ef12, emissiveIntensity: 1.1 })
  materials.optic = standard(0x7396b4, .32, .09, { transparent: true, opacity: .24, depthWrite: false })
  return materials
}

function studioMap(renderer) {
  const width = 1024, height = width / 2, data = new Float32Array(width * height * 4)
  const lamps = [[.17, .71, .123, .093, 3.9], [.5, .905, .24, .044, 4.2], [.418, .608, .034, .069, 4.7],
    [.785, .753, .022, .142, 6.4], [.86, .882, .218, .018, 3.4], [.108, .54, .037, .12, 2.05],
    [.68, .548, .083, .016, 3.9], [.954, .643, .033, .16, 3.6], [.351, .791, .118, .022, 3.65]]
  for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
    const across = col / width, rise = row / height, offset = (row * width + col) * 4
    let light = .034 + .17 * rise + .39 * Math.max(0, rise - .49) + .105 * Math.cos(rise * 12) ** 2
    for (const [center, level, span, tall, power] of lamps) {
      const delta = Math.abs(across - center)
      const distance = Math.max(Math.min(delta, 1 - delta) / span, Math.abs(rise - level) / tall)
      light += power * clamp((1.05 - distance) * 10)
    }
    data[offset] = light * .95
    data[offset + 1] = light
    data[offset + 2] = light * 1.07
    data[offset + 3] = 1
  }
  const panorama = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType)
  panorama.mapping = THREE.EquirectangularReflectionMapping
  panorama.needsUpdate = true
  const generator = new THREE.PMREMGenerator(renderer), result = generator.fromEquirectangular(panorama)
  panorama.dispose()
  generator.dispose()
  return result.texture
}

function gridMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { lightMode: { value: 0 }, contact: { value: 1 }, extent: { value: 1 } },
    vertexShader: `varying vec3 world;
      void main(){world=(modelMatrix*vec4(position,1.0)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.0);}`,
    fragmentShader: `varying vec3 world; uniform float lightMode, contact, extent;
      float lineGrid(vec2 coords){vec2 dist=abs(fract(coords-.5)-.5)/max(fwidth(coords),vec2(.00001));return 1.-min(1.,min(dist.x,dist.y));}
      void main(){
        vec2 plane=world.xz;float dist=length(plane)/extent;
        float grid=(lineGrid(plane/500.)*.125+lineGrid(plane/100.)*.025)*(1.-smoothstep(800.,5350.,dist));
        vec2 diff=abs(plane)-vec2(815.,1350.);
        float footprint=length(max(vec2(0.),abs(plane)-vec2(628.,1570.)));
        float shadow=exp(-footprint*footprint/219000.)*.76;
        shadow+=.34*exp(-length(plane/vec2(1700.,3100.))*1.75);
        shadow+=.62*exp(-dot(diff/vec2(195.,311.),diff/vec2(195.,311.)));
        shadow=clamp(shadow*contact,0.,.98);
        vec3 hue=mix(vec3(.54,.62,.7),vec3(.2,.26,.29),lightMode);
        gl_FragColor=vec4(mix(hue,vec3(.001,.002,.004),shadow/max(shadow+grid,.001)),grid+shadow*(1.-grid));
      }` })
}

export function createStudio(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = .97
  renderer.localClippingEnabled = true
  renderer.setClearColor(0, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(25, 1, 5, 88000)
  scene.environment = studioMap(renderer)
  scene.environmentIntensity = .78
  const fill = new THREE.HemisphereLight(0xdce6ff, 0x737984, .69)
  scene.add(fill)
  const key = new THREE.DirectionalLight(0xfff5e8, 1.95)
  key.position.set(2900, 5300, 3200)
  key.castShadow = true
  Object.assign(key.shadow.camera, { near: 500, far: 13200, left: -3350, right: 3350, top: 3350, bottom: -3350 })
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.normalBias = 2.2
  key.shadow.bias = -.00014
  key.shadow.radius = 4
  scene.add(key)
  const rim = new THREE.DirectionalLight(0xc5deff, 1.37)
  rim.position.set(-2100, 1700, -2400)
  scene.add(rim)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), gridMaterial())
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -1
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(15600, 15600), new THREE.ShadowMaterial({ transparent: true,
    color: 0x020406, opacity: .34, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, depthWrite: false, side: THREE.DoubleSide }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = -.4
  shadow.receiveShadow = true
  ground.userData.isHelper = shadow.userData.isHelper = true
  scene.add(ground, shadow)
  const ortho = Array.from({ length: 3 }, () => new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 80000))
  const view = { azimuth: 52, elevation: 17.5, zoom: 1, target: new THREE.Vector3(0, 506, 0), pan: new THREE.Vector3(), width: 6900, height: 2280, quad: false }
  let width = 1, height = 1, quality = 0
  function resize() {
    width = Math.max(1, canvas.clientWidth); height = Math.max(1, canvas.clientHeight)
    const ratio = quality === 0 ? Math.min(2, Math.max(1.5, devicePixelRatio)) : quality === 1 ? 1.25 : 1
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
  }
  function lowerQuality() {
    if (quality >= 3) return
    quality++
    if (quality === 3) { renderer.shadowMap.enabled = false; shadow.visible = false }
    resize()
  }
  const target = new THREE.Vector3(), direction = new THREE.Vector3()
  function positionCamera() {
    target.copy(view.target).add(view.pan)
    camera.aspect = width / height
    const span = Math.max(view.width / camera.aspect, view.height) / view.zoom
    const distance = span / (2 * Math.tan(camera.fov * radians * .5))
    const azimuth = view.azimuth * radians, elevation = view.elevation * radians
    direction.set(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth))
    camera.position.copy(target).addScaledVector(direction, distance)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function draw() {
    positionCamera()
    if (!view.quad) {
      renderer.setScissorTest(false)
      renderer.setViewport(0, 0, width, height)
      renderer.render(scene, camera)
      return
    }
    renderer.setScissorTest(true)
    const halfWidth = width / 2, halfHeight = height / 2, directions = [[0, 1, 0], [0, 0, 1], [1, 0, 0]]
    for (let index = 0; index < 4; index++) {
      const left = index % 2 * halfWidth, bottom = index > 1 ? 0 : halfHeight
      renderer.setViewport(left, bottom, halfWidth, halfHeight)
      renderer.setScissor(left, bottom, halfWidth, halfHeight)
      const projection = ortho[index] || camera
      if (index < 3) {
        const span = Math.max(view.width * (index === 1 ? .53 : .91) / camera.aspect, index === 0 ? view.width * .9 : view.height * .39) / view.zoom
        Object.assign(projection, { left: -span * camera.aspect / 2, right: span * camera.aspect / 2, top: span / 2, bottom: -span / 2 })
        projection.position.copy(target).addScaledVector(new THREE.Vector3(...directions[index]), 24000)
        projection.up.set(0, index ? 1 : 0, index ? 0 : -1)
        projection.lookAt(target)
        projection.updateProjectionMatrix()
      }
      renderer.render(scene, projection)
    }
    renderer.setScissorTest(false)
  }
  function setTheme(light) {
    ground.material.uniforms.lightMode.value = Number(light)
    renderer.toneMappingExposure = light ? .87 : .97
    shadow.material.opacity = light ? .19 : .37
  }
  function floor(level, contact, extent) {
    ground.position.y = level - 1
    shadow.position.y = level - .45
    ground.material.uniforms.contact.value = contact
    ground.material.uniforms.extent.value = extent
  }
  resize()
  positionCamera()
  return { scene, camera, renderer, view, ortho, draw, resize, lowerQuality, setTheme, floor, ground, shadow,
    warmShaders: () => renderer.compileAsync(scene, camera), get quality() { return quality } }
}
