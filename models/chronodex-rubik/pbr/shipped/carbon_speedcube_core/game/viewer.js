import * as THREE from './three.module.js'
import { loadPbr } from './loader.js'

// Linear, procedural sky, dark ground and two large light panels for reflections.
// This environment is used only to inspect the runtime material.
export function makeEnvironment(renderer) {
  const w = 256, h = 128
  const pixels = new Float32Array(w * h * 4)
  for (let j = 0; j < h; j++) {
    const elevation = ((j + 0.5) / h - 0.5) * Math.PI
    const y = Math.sin(elevation)
    for (let i = 0; i < w; i++) {
      const azimuth = ((i + 0.5) / w - 0.5) * 2 * Math.PI
      const x = Math.cos(azimuth) * Math.cos(elevation)
      const z = Math.sin(azimuth) * Math.cos(elevation)
      const sky = Math.max(0, y) * 0.48
      const key = z > 0 && x < -0.56 && y > -0.12 && y < 0.47 ? 3.6 : 0
      const rim = x > 0.12 && x < 0.81 && y > 0.21 && z < 0 ? 2.8 : 0
      const p = (j * w + i) * 4
      pixels[p] = 0.14 + 0.70 * sky + key + 0.82 * rim
      pixels[p + 1] = 0.13 + 0.90 * sky + 0.96 * key + 0.88 * rim
      pixels[p + 2] = 0.12 + 1.16 * sky + 0.91 * key + rim
      pixels[p + 3] = 1
    }
  }
  const texture = new THREE.DataTexture(pixels, w, h, THREE.RGBAFormat, THREE.FloatType)
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.needsUpdate = true
  const pmrem = new THREE.PMREMGenerator(renderer)
  const env = pmrem.fromEquirectangular(texture)
  pmrem.dispose()
  texture.dispose()
  return env
}

export async function createViewer(canvas, {buildId, sizeM: [sx, sy]}) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: false})
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1
  const gl = renderer.getContext()
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const start = performance.now()
  const {material} = await loadPbr(THREE, {anisotropy})
  const meta = {
    buildId, three: THREE.REVISION, anisotropy, loadMs: performance.now() - start,
    renderer: gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
    shading: 'MeshStandardMaterial / ACES 1.0 / tangent +Y / UV0 / normal only',
  }

  const scene = new THREE.Scene()
  scene.environment = makeEnvironment(renderer).texture
  scene.environmentIntensity = 0.91
  scene.background = new THREE.Color(0x242629)
  const light = new THREE.DirectionalLight(0xfff3e4, 3.8)
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(48 * sx, 48 * sy), material)
  const uv = wall.geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i)-0.5)*48+0.5, (uv.getY(i)-0.5)*48+0.5)
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), material)
  const buv = ball.geometry.attributes.uv
  for (let i = 0; i < buv.count; i++) buv.setX(i, buv.getX(i) * Math.max(1, Math.round(2*sy/sx)))
  scene.add(light, wall, ball)
  const front = new THREE.OrthographicCamera(-1,1,1,-1,0.001,10000)
  const perspective = new THREE.PerspectiveCamera(35,1,0.001,10000)
  const rad = THREE.MathUtils.degToRad

  function draw(view, width, height, angle = -58, frame = 0, tx=.5, ty=.5, extent=1) {
    renderer.setSize(width, height, false)
    const aspect = width / height
    light.position.set(Math.sin(rad(angle)), 0.45, Math.cos(rad(angle)))
    wall.visible = view !== 'sphere'
    ball.visible = !wall.visible
    let camera = perspective
    if (view === 'patch' || view === 'tile' || view === 'sphere') {
      camera = front
      const y = view === 'sphere' ? 1.115 * Math.max(1,1/aspect) : (view === 'patch' ? extent * .5 : 1.5) * Math.max(sy,sx/aspect)
      Object.assign(camera, {left: -y*aspect, right: y*aspect, top: y, bottom: -y})
      // Source pixels run down from the top edge. Keep the lens parallel
      // to the tile when shifting the fixed observation window.
      camera.position.set(view==='patch'?(tx-.5)*sx:0,view==='patch'?(.5-ty)*sy:0,3)
    } else {
      const grazing = view === 'grazing'
      camera.aspect = aspect
      camera.fov = grazing ? Math.min(21, 38 / aspect) : 34
      const span = (view === 'close' ? 0.24 : view === 'far' ? 2.45 : grazing ? 0.52 : 0.83) * Math.max(sy,sx/aspect)
      const radius = span / (2 * Math.tan(rad(camera.fov/2)))
      const yaw = rad(grazing ? 59 : 13)
      const x = view === 'motion' ? frame * 0.32 * span / height : 0
      camera.position.set(x + radius*Math.sin(yaw), 0.048*radius, radius*Math.cos(yaw))
      camera.lookAt(x,0,0)
    }
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }

  function capture(...pose) {
    const start = performance.now()
    draw(...pose)
    const pixel = new Uint8Array(4)
    // Include a readback barrier. This is wall-clock latency, not hardware GPU time.
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    const latencyMs = performance.now() - start
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('WebGL render failed')
    return {latencyMs, png: canvas.toDataURL('image/png').split(',')[1]}
  }
  return {draw, capture, meta}
}
