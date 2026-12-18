import * as THREE from 'three'
import { rad } from './kin.js'
import { vec } from './solids.js'
import { styleLibrary } from './finishing.js'

function lightbox(renderer) {
  const width = 768, height = 384, pixels = new Float32Array(width * height * 4)
  const areas = [
    [-2.24, .35, .27, .79, 4.6, 4.8, 5.2], [.54, .41, .17, .71, 4.1, 3.66, 3.03],
    [-.67, .27, .12, .57, 2.92, 3.42, 3.9], [2.46, .36, .43, .85, 4.65, 4.32, 3.92],
    [1.5, 1.1, .64, .18, 3.52, 3.22, 3.05], [-1.36, .41, .71, .085, 2.7, 2.6, 2.45]
  ]
  for (let row = 0; row < height; row++) {
    const pitch = (row / height - .5) * Math.PI
    for (let col = 0; col < width; col++) {
      const angle = (col / width - .5) * Math.PI * 2, offset = (row * width + col) * 4
      const base = pitch > 0 ? .11 + .22 * Math.sin(pitch) : .065 - .097 * Math.sin(pitch)
      pixels.set([base, base, base * 1.05, 1], offset)
      for (const [az, el, span, rise, red, green, blue] of areas) {
        const falloff = Math.max(0, Math.min(1, (1 - Math.max(Math.abs((angle - az) / span), Math.abs((pitch - el) / rise))) * 6))
        pixels[offset] += falloff * red
        pixels[offset + 1] += falloff * green
        pixels[offset + 2] += falloff * blue
      }
    }
  }
  const map = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.FloatType)
  map.mapping = THREE.EquirectangularReflectionMapping
  map.needsUpdate = true
  const generator = new THREE.PMREMGenerator(renderer), environment = generator.fromEquirectangular(map)
  generator.dispose()
  map.dispose()
  return environment.texture
}

const vertexShader = `varying vec2 sampleUV;
void main() { sampleUV = uv; gl_Position = vec4(position.xy, 0., 1.); }`
const quad = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false })
const target = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
const bloomShader = `
varying vec2 sampleUV;
uniform sampler2D frame;
uniform vec2 stepUV;
uniform bool isolate;
void main() {
  vec3 total = vec3(0.);
  float divisor = 0.;
  for (int index = -8; index <= 8; index++) {
    vec3 texel = texture2D(frame,sampleUV + float(index)*stepUV).rgb;
    float peak = max(max(texel.r,texel.g),texel.b);
    float gain = isolate ? smoothstep(1.3,2.2,peak) : 1.;
    float weight = exp(-.055*float(index*index));
    total += clamp(texel,0.,6.) * weight * gain;
    divisor += weight;
  }
  gl_FragColor = vec4(total/divisor,1.);
}`

const presentShader = `
varying vec2 sampleUV;
uniform sampler2D picture;
uniform sampler2D depthMap;
uniform sampler2D bloomMap;
uniform vec2 range;
uniform vec2 cameraSlope;
uniform vec2 screenPx;
uniform float radius;
uniform bool light;
uniform bool thumbnail;
uniform float bloomGain;
uniform vec3 lantern;
vec3 unprojectPoint(vec2 coord) {
  float depth = texture2D(depthMap,coord).r;
  float forward = range.x * range.y / (range.y - depth * (range.y - range.x));
  return vec3((coord*2.-1.)*cameraSlope,-1.) * forward;
}
float occlusion(vec3 point) {
  vec3 dx = dFdx(point), dy = dFdy(point);
  vec3 normal = normalize(cross(dx,dy));
  float px = -point.z * 2. * cameraSlope.y / screenPx.y;
  float span = min(radius,px*64.);
  float spin = 6.2831853 * fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec2 ray = vec2(cos(spin),sin(spin));
  float sum = 0.;
  for(int index=0; index<18; index++) {
    float rank = (float(index)+.5)/18.;
    vec2 uvHit = sampleUV + ray * (1.7 + rank*rank*span/px) / screenPx;
    vec3 diff = unprojectPoint(uvHit)-point;
    float dist = length(diff);
    float weight = 1.-smoothstep(span*.22,span,dist);
    sum += weight * max(0.,(dot(diff,normal)-px*.17) / max(dist,.001) - .045);
    ray = mat2(-.73737,.67549,-.67549,-.73737)*ray;
  }
  return clamp(1.-sum*(2.35/18.),.32,1.);
}
void main() {
  vec3 pt = unprojectPoint(sampleUV);
  vec4 surface = texture2D(picture,sampleUV);
  vec3 color = surface.rgb;
  vec3 bloom = texture2D(bloomMap,sampleUV).rgb;
  bool background = texture2D(depthMap,sampleUV).r >= .999999;
  float shade = occlusion(pt);
  if (!background) color *= mix(shade,1.,smoothstep(range.y*.35,range.y*.55,-pt.z));
  float falloff = length((sampleUV-vec2(.51,.42))*vec2(1.,.75));
  float halo = 1. - smoothstep(.03,.85,falloff);
  vec3 falloffColor = light ? vec3(.60,.63,.65) : mix(vec3(.018,.019,.021),vec3(.059,.058,.059),halo);
  color += falloffColor * (1.-surface.a);
  color += bloom * bloomGain;
  vec2 offset = (sampleUV-lantern.xy)*screenPx;
  float haloRadius = length(offset) / max(.1,lantern.z);
  if(lantern.z>0.) color += vec3(1.,.52,.15)*(.056*exp(-haloRadius*haloRadius*.46)+.007*exp(-haloRadius*haloRadius*.045));
  color *= 1.-.24*pow(falloff,1.75);
  float alpha = thumbnail && background ? surface.a : 1.;
  gl_FragColor = vec4(max(color,vec3(0.)),alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float grain = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  gl_FragColor.rgb += grain / 260.;
}`

function compositor(renderer, camera) {
  const capture = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) })
  const blur = target(), glow = target()
  const passCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const filter = quad(bloomShader, { frame: { value: null }, stepUV: { value: new THREE.Vector2() }, isolate: { value: false } })
  const uniforms = {
    picture: { value: capture.texture }, depthMap: { value: capture.depthTexture }, bloomMap: { value: glow.texture },
    range: { value: new THREE.Vector2() }, cameraSlope: { value: new THREE.Vector2() }, screenPx: { value: new THREE.Vector2() },
    radius: { value: 120 }, light: { value: false }, thumbnail: { value: false }, bloomGain: { value: 0 }, lantern: { value: new THREE.Vector3() }
  }
  const present = quad(presentShader, uniforms), screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), present)
  screen.frustumCulled = false
  const size = new THREE.Vector2()
  return (scene, studio) => {
    renderer.getDrawingBufferSize(size)
    const width = size.x, height = size.y
    capture.setSize(width, height)
    blur.setSize(Math.ceil(width / 3), Math.ceil(height / 3))
    glow.setSize(blur.width, blur.height)
    renderer.setRenderTarget(capture)
    renderer.render(scene, camera)
    Object.assign(studio.stats, { triangles: renderer.info.render.triangles, drawCalls: renderer.info.render.calls })
    screen.material = filter
    const glowRadius = Math.max(1.2, height / 310)
    filter.uniforms.frame.value = capture.texture
    filter.uniforms.stepUV.value.set(glowRadius / width, 0)
    filter.uniforms.isolate.value = true
    renderer.setRenderTarget(blur)
    renderer.render(screen, passCamera)
    filter.uniforms.frame.value = blur.texture
    filter.uniforms.stepUV.value.set(0, glowRadius / height)
    filter.uniforms.isolate.value = false
    renderer.setRenderTarget(glow)
    renderer.render(screen, passCamera)
    screen.material = present
    const slope = Math.tan(camera.fov * rad * .5)
    uniforms.cameraSlope.value.set(slope * camera.aspect, slope)
    uniforms.range.value.set(camera.near, camera.far)
    uniforms.screenPx.value.copy(size)
    uniforms.radius.value = Math.min(145, studio.view.height * .075)
    uniforms.bloomGain.value = studio.style === 'pbr_clean' ? .42 : 0
    uniforms.light.value = studio.theme === 'light_study'
    uniforms.thumbnail.value = studio.thumbnail
    const location = studio.power.position.clone().project(camera)
    const lanternRadius = 121 * height / (2 * slope * camera.position.distanceTo(studio.power.position))
    uniforms.lantern.value.set(.5 + location.x * .5, .5 + location.y * .5, studio.power.visible && location.z < 1 ? lanternRadius : 0)
    renderer.setRenderTarget(null)
    renderer.render(screen, passCamera)
  }
}

function makeFloor() {
  const material = new THREE.MeshStandardMaterial({ color: 0x555456, roughness: .9, metalness: .15 })
  const uniforms = {
    feet: { value: Array.from({ length: 11 }, () => new THREE.Vector4()) }, sceneSpan: { value: 2500 },
    studioCenter: { value: new THREE.Vector2() }, study: { value: false }, groundGain: { value: 1 }, resolution: { value: new THREE.Vector2() }
  }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'varying vec3 vFloor;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFloor=(modelMatrix*vec4(position,1.)).xyz;')
    shader.fragmentShader = `varying vec3 vFloor; uniform vec4 feet[11]; uniform vec2 studioCenter; uniform vec2 resolution; uniform float sceneSpan; uniform bool study; uniform float groundGain;\n` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float shade = 1.;
      for(int index=0;index<11;index++) {
        vec4 foot = feet[index];
        if (foot.z > 0.) {
          vec2 rel = (vFloor.xz-foot.xy)/foot.zw;
          float radiusSq = dot(rel,rel);
          vec2 penumbra = (rel - vec2(.57,-.38)) * vec2(.66,.89);
          shade *= 1.-groundGain*(.42*exp(-.36*radiusSq)+.4*exp(-1.2*radiusSq)+.18*exp(-.54*dot(penumbra,penumbra)));
        }
      }
      float farEdge = length((vFloor.xz-studioCenter)/sceneSpan);
      float intensity = .46 + .16*exp(-farEdge*farEdge*.6);
      float heightFalloff = length((gl_FragCoord.xy/resolution-vec2(.51,.42))*vec2(1.,.75));
      float halo = 1.-smoothstep(.03,.85,heightFalloff);
      vec3 horizon = study ? vec3(.60,.63,.65) : mix(vec3(.018,.019,.021),vec3(.059,.058,.059),halo);
      outgoingLight = mix(outgoingLight * shade * intensity, horizon, smoothstep(.7,3.5,farEdge));
      #include <opaque_fragment>`)
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(200000, 200000), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.receiveShadow = true
  mesh.position.y = -.48
  mesh.userData.isHelper = true
  return { mesh, uniforms }
}

export function createStudio(canvas, model) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true, premultipliedAlpha: false })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.04
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.setClearColor(0x000000, 0)
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 3, 50000)
  const renderFrame = compositor(renderer, camera), styles = styleLibrary(model)
  const ground = makeFloor()
  scene.add(model.root, ground.mesh)
  scene.environment = lightbox(renderer)
  scene.environmentIntensity = .78
  const ambient = new THREE.HemisphereLight(0xe6f0ff, 0xd5b38c, .41)
  scene.add(ambient)
  function softbox(color, energy, position) {
    const source = new THREE.DirectionalLight(color, energy)
    source.position.fromArray(position)
    scene.add(source, source.target)
    return source
  }
  const key = softbox(0xfff0df, 1.89, [-3450, 6250, 3800])
  key.castShadow = true
  key.shadow.mapSize.set(4096, 4096)
  key.shadow.bias = -.00013
  key.shadow.normalBias = 1.2
  key.shadow.radius = 9
  key.shadow.intensity = .68
  softbox(0xcadfff, 1.56, [-2800, 4700, -3100])
  softbox(0xffebd3, .93, [3900, 2400, -800])
  const power = new THREE.PointLight(0xffbd68, 14800, 580, 2)
  const stripLights = [-1, 1].map(sign => new THREE.PointLight(sign < 0 ? 0x49e6ff : 0xffad60, 4000, 310, 2))
  const oilLight = new THREE.PointLight(0xffae49, 3400, 315, 2)
  const tapers = new THREE.PointLight(0xffba60, 4900, 395, 2)
  scene.add(power, ...stripLights, oilLight, tapers)
  const view = { target: new THREE.Vector3(), height: 2800, azimuth: 0, elevation: 7, zoom: 1 }
  const studio = { camera, renderer, scene, styles, view, power, ground: ground.mesh, stats: {}, style: 'pbr_clean', theme: 'dark_lab', thumbnail: false, clean: false, active: 'lineup', shift: 0 }
  function updateLights() {
    const neutral = studio.style !== 'pbr_clean'
    const lamp = model.props.get('streetlamp'), machine = model.props.get('vending_machine')
    power.visible = lamp.root.visible && !neutral
    power.position.set(0, 2065, 0).applyMatrix4(model.registry.get('streetlamp.tungsten-lamp').frame.matrixWorld)
    for (const [index, source] of stripLights.entries()) {
      source.visible = machine.root.visible && !neutral
      source.position.set(index === 0 ? -274 : 256, 1733, 414).applyMatrix4(model.registry.get('vending_machine.neon-envelope').frame.matrixWorld)
    }
    for (const [source, id, local] of [[oilLight,'camp_tent.oil-wick',[0,1025,811]],[tapers,'tavern_table_set.taper-4',[-115,987,-72]]]) {
      const owner = model.registry.get(id)
      source.visible = owner.object.visible && !neutral
      source.position.fromArray(local).applyMatrix4(owner.frame.matrixWorld)
    }
    const single = model.props.get(studio.active)
    const size = single ? Math.max(670, single.bounds.max.y * 1.24) : studio.active === 'lineup' ? 5190 : 3850
    const projection = key.shadow.camera
    Object.assign(projection, { left: -size, right: size, top: size, bottom: -size, near: 100, far: 14800 })
    projection.updateProjectionMatrix()
    key.shadow.normalBias = size / 1700
    const footprints = [[0, 423, 326], [0, 176, 175], [0, 328, 202], [0, 287, 286], [0, 206, 147], [-288, 112, 112], [0,265,241],[0,350,234],[0,645,583],[-115,244,230,-72]]
    for (const [index, prop] of [...model.props.values()].entries()) {
      const [offset, width, depth, out = 0] = footprints[index], center = vec([offset, 0, out]).applyMatrix4(prop.root.matrixWorld)
      ground.uniforms.feet.value[index].set(center.x, center.z, prop.root.visible ? width : -1, depth)
    }
    const table = model.props.get('tavern_table_set')
    const seat = vec([346,0,257]).applyMatrix4(table.root.matrixWorld)
    ground.uniforms.feet.value[10].set(seat.x, seat.z, table.root.visible ? 146 : -1,146)
    ground.uniforms.groundGain.value = 1 - Math.max(...[...model.props.values()].map(prop => prop.explode)) * .58
    renderer.shadowMap.needsUpdate = true
  }
  function resize(width, height, ratio) {
    renderer.setPixelRatio(ratio ?? Math.min(1.5, Math.max(1, devicePixelRatio), Math.sqrt(1500000 / (width * height))))
    renderer.setSize(width, height, false)
    renderer.getDrawingBufferSize(ground.uniforms.resolution.value)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  function positionCamera() {
    const theta = view.azimuth * rad, phi = view.elevation * rad
    const distance = view.height / (2 * Math.tan(camera.fov * rad / 2)) / view.zoom
    camera.position.set(Math.sin(theta) * Math.cos(phi), Math.sin(phi), Math.cos(theta) * Math.cos(phi)).multiplyScalar(distance).add(view.target)
    camera.near = Math.max(.4, distance / 160)
    camera.far = Math.max(distance * 8, 11000)
    camera.lookAt(view.target)
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[9] = -studio.shift
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
  function fit(id = studio.active, reset = true) {
    studio.active = id
    const prop = model.props.get(id)
    if (reset) {
      const [azimuth, elevation] = prop ? prop.view : id === 'lineup' ? [0, 34.5] : id === 'fantasy' ? [0, 9.5] : [0, 7.6]
      Object.assign(view, { azimuth, elevation, zoom: 1 })
    }
    const margin = studio.thumbnail ? .136 : studio.clean ? .147 : .187
    const angle = view.azimuth * rad, pitch = view.elevation * rad
    const horizontal = vec([Math.cos(angle), 0, -Math.sin(angle)])
    const vertical = vec([-Math.sin(angle) * Math.sin(pitch), Math.cos(pitch), -Math.cos(angle) * Math.sin(pitch)])
    const forward = horizontal.clone().cross(vertical)
    const width = camera.aspect * (studio.thumbnail || prop ? 1 - margin : .93)
    const height = 1 - margin
    const tangent = Math.tan(camera.fov * rad / 2)
    const point = new THREE.Vector3()
    let top = -Infinity, bottom = Infinity, left = Infinity, right = -Infinity, min = Infinity, max = -Infinity
    for (const record of model.parts) {
      if (!record.object.visible) continue
      for (const mesh of record.frame.children) {
        const { min: low, max: high } = mesh.geometry.boundingBox
        for (let index = 0; index < 8; index++) {
          point.set(index & 1 ? low.x : high.x, index & 2 ? low.y : high.y, index & 4 ? low.z : high.z).applyMatrix4(mesh.matrixWorld)
          const out = point.dot(forward), across = point.dot(horizontal), up = point.dot(vertical)
          left = Math.min(left, across - out * width * tangent)
          right = Math.max(right, across + out * width * tangent)
          bottom = Math.min(bottom, up - out * height * tangent)
          top = Math.max(top, up + out * height * tangent)
          min = Math.min(min, out)
          max = Math.max(max, out)
        }
      }
    }
    const center = (min + max) / 2
    view.target.copy(horizontal).multiplyScalar((left + right) / 2).addScaledVector(vertical, (bottom + top) / 2).addScaledVector(forward, center)
    view.height = Math.max((top - bottom) / height, (right - left) / width) - 2 * center * tangent
    studio.shift = studio.clean || studio.thumbnail ? 0 : .075
    updateLights()
    positionCamera()
  }
  function draw() {
    model.syncBatches(false)
    positionCamera()
    ground.uniforms.sceneSpan.value = Math.max(view.height * .78, 530)
    ground.uniforms.studioCenter.value.set(view.target.x, view.target.z)
    const light = studio.theme === 'light_study'
    ground.uniforms.study.value = light
    ground.mesh.material.color.setHex(light ? 0xbfbfc0 : 0x3c3b3a)
    ground.mesh.visible = !studio.thumbnail && view.elevation >= -1
    scene.environmentIntensity = light ? 1.03 : .64
    renderFrame(scene, studio)
    studio.onDraw?.()
  }
  Object.assign(studio, { draw, fit, resize, updateLights, positionCamera })
  return studio
}
