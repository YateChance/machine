import * as THREE from 'three'
import { TARGETS } from '../kinematics/hand-solver.js'
import { Machining, HALF, bush, cylinder, torus, ball } from '../cad/features.js'

export function studio(renderer, scene) {
  const room = new THREE.Scene()
  room.background = new THREE.Color(0x8995a6)
  for (const [horizontal, height, depth, width, length, intensity] of [
    [-5, 6, -4, 5, 8, 5], [5, 1, -4, 3, 6, 3], [-1, 5, 5, 10, 3, 6], [0, 8, 0, 5, 4, 5],
    [0, -4, -4, 9, 3, 0.22], [1, 1, 7, 9, 2, 0.12], [-6, 0, 0, 3, 11, 0.12], [7, 1, 0, 4, 12, 0.25]
  ]) {
    const box = new THREE.Mesh(new THREE.PlaneGeometry(width, length), new THREE.MeshBasicMaterial({ color: new THREE.Color(intensity, intensity, intensity) }))
    box.position.set(horizontal, height, depth)
    box.lookAt(0, 0, 0)
    room.add(box)
  }
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room, 0.045).texture
  scene.environmentIntensity = 0.93
  pmrem.dispose()
  const key = new THREE.DirectionalLight(0xfff7e9, 2.25)
  key.position.set(-90, 325, -145)
  key.target.position.set(8, 75, 0)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -174, right: 174, top: 174, bottom: -174, near: 20, far: 650 })
  key.shadow.normalBias = 0.16
  key.shadow.bias = -0.00022
  key.shadow.radius = 3
  const fill = new THREE.DirectionalLight(0xe1efff, 1.5)
  fill.position.set(200, 80, 100)
  scene.add(key, key.target, fill, new THREE.HemisphereLight(0xfafcff, 0x99b4d5, 0.87))
  const ground = new THREE.Group()
  const grid = new THREE.GridHelper(1200, 120, 0x7092b0, 0x6986a1)
  grid.material.transparent = true
  grid.material.opacity = 0.18
  grid.material.depthWrite = false
  grid.material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPoint = position;')
    shader.fragmentShader = 'varying vec3 vPoint;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a *= 1.0-smoothstep(65.,270.,length(vPoint.xz));')
  }
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.ShadowMaterial({ color: 0x536b83, opacity: 0.21, depthWrite: false }))
  plane.rotation.x = -HALF
  plane.receiveShadow = true
  const surface = document.createElement('canvas')
  surface.width = surface.height = 256
  const context = surface.getContext('2d')
  const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128)
  gradient.addColorStop(0, 'rgba(27,48,73,.36)')
  gradient.addColorStop(0.45, 'rgba(42,59,80,.22)')
  gradient.addColorStop(1, 'rgba(60,85,104,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 256, 256)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(114, 86), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(surface), transparent: true, depthWrite: false }))
  shadow.rotation.x = -HALF
  shadow.position.y = 0.1
  ground.position.y = -1.75
  ground.add(grid, plane, shadow)
  scene.add(ground)
  return { ground, grid, key }
}

export function calibration(type) {
  const target = TARGETS[type]
  const builder = new Machining()
  if (type === 'cylinder') {
    builder.add('target', cylinder(target.radius, target.length - 3, 72).rotateZ(HALF))
    for (const side of [-1, 1]) {
      builder.add('steel', bush(target.radius, 4.5, 2.5, 0.36, 72).rotateZ(HALF), side * (target.length / 2 - 1.25))
      builder.add('black', cylinder(4.5, 1.2).rotateZ(HALF), side * (target.length / 2 - 1.25))
      builder.add('white', bush(target.radius + 0.06, 16.29, 0.75, 0.15, 64).rotateZ(HALF), side * 51.7)
      builder.add('graphite', torus(13.85, 0.24, 60).rotateY(HALF), side * (target.length / 2))
    }
  } else builder.add('steel', ball(target.radius, 80), 0, 0, 0, false)
  const group = builder.finish()
  group.position.set(...target.center)
  return group
}
