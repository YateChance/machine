import * as THREE from 'three'

export function skyTexture() {
  const width = 2560, height = 1440, canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  let seed = 39423
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  const field = Float32Array.from({ length: 65536 }, random)
  const smooth = value => value * value * (3 - value * 2)
  function noise(horizontal, vertical) {
    const col = Math.floor(horizontal), row = Math.floor(vertical)
    const across = smooth(horizontal - col), down = smooth(vertical - row)
    const low = field[((row & 255) << 8) + (col & 255)] * (1 - across) + field[((row & 255) << 8) + ((col + 1) & 255)] * across
    const high = field[(((row + 1) & 255) << 8) + (col & 255)] * (1 - across) + field[(((row + 1) & 255) << 8) + ((col + 1) & 255)] * across
    return low * (1 - down) + high * down
  }
  const image = context.createImageData(width, height)
  for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
    const across = col / width, down = row / height
    let mist = 0, weight = .55
    for (let frequency = 3; frequency <= 256; frequency *= 2.11) {
      mist += noise(across * frequency * 1.62 + 3, (down + across * .28) * frequency + 7) * weight
      weight *= .57
    }
    const halo = Math.exp(-((across - .49) ** 2 * 3.9 + (down - .44) ** 2 * 5.3))
    const cloud = Math.max(0, mist - .33) ** 2 * 64 * halo
    const grain = random() * 2.35
    const channel = 4 * (row * width + col)
    image.data[channel] = 5 + halo * 11 + cloud * .73 + grain
    image.data[channel + 1] = 8 + halo * 17 + cloud + grain
    image.data[channel + 2] = 13 + halo * 26 + cloud * 1.35 + grain
    image.data[channel + 3] = 255
  }
  context.putImageData(image, 0, 0)
  for (let index = 0; index < 2650; index++) {
    const along = width * random(), down = height * random(), size = .32 + (random() ** 6) * 1.18
    const bright = random() ** 3 * .47 + .07
    context.fillStyle = `rgba(199,221,251,${bright})`
    context.beginPath()
    context.arc(along, down, size, 0, Math.PI * 2)
    context.fill()
    if (size > 1.29 && bright > .36) {
      const glow = context.createRadialGradient(along, down, 0, along, down, 10)
      glow.addColorStop(0, '#93bff959')
      glow.addColorStop(1, '#99cdff00')
      context.fillStyle = glow
      context.fillRect(along - 10, down - 10, 20, 20)
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function lighting(renderer, scene) {
  const space = skyTexture()
  scene.background = space
  const room = new THREE.Scene()
  room.background = new THREE.Color(0x424e64)
  function panel(position, size, intensity, color) {
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    material.color.multiplyScalar(intensity)
    const light = new THREE.Mesh(new THREE.PlaneGeometry(...size), material)
    light.position.set(...position)
    light.lookAt(0, 0, 0)
    room.add(light)
  }
  panel([1, 6, 2], [11, 3.5], 2.8, 0xf2f5ff)
  panel([0, 2, -4], [16, 1.8], 3.4, 0xadcfff)
  panel([6, 1, .6], [3, 8], 1.9, 0xffe4d3)
  panel([-4, .6, 3], [1.63, 6.5], 1.1, 0x96c7ff)
  panel([1, -4, 1], [5, .7], 1.7, 0x5a7392)
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room, .035, .1, 30, { size: 256 }).texture
  pmrem.dispose()
  room.traverse(node => { node.geometry?.dispose(); node.material?.dispose() })
  const sky = new THREE.HemisphereLight(0xd2e0ff, 0x637eaa, .46)
  scene.add(sky)
  function directional(color, intensity, position) {
    const light = new THREE.DirectionalLight(color, intensity)
    light.position.set(...position)
    scene.add(light)
    return light
  }
  const key = directional(0xffefdb, 2.16, [-94, 112, 54])
  key.castShadow = true
  key.shadow.mapSize.set(4096, 4096)
  key.shadow.bias = -.000086
  key.shadow.normalBias = .045
  key.shadow.radius = 2
  Object.assign(key.shadow.camera, { left: -107, right: 107, top: 78, bottom: -78, near: 8, far: 306 })
  key.shadow.camera.updateProjectionMatrix()
  directional(0x99ccff, 2.69, [38, 27, -100])
  directional(0x9fbfff, .59, [14, -42, 94])
  directional(0xffdebf, .69, [104, 9, 16])
  return theme => {
    const light = theme === 'light_study'
    scene.background = light ? new THREE.Color('#dce3e9') : space
    sky.intensity = light ? 1.62 : .46
    space.repeat.set(Math.min(1, innerWidth / innerHeight / (16 / 9)), Math.min(1, innerHeight / innerWidth * (16 / 9)))
    space.offset.set((1 - space.repeat.x) / 2, (1 - space.repeat.y) / 2)
  }
}
