import * as THREE from 'three'
import { bakeCurvatureAndCavity } from '../templates/kit/hs/surface-bake.js'

const recipes = {
  void: [0x101720, .39, .51], basalt: [0x202934, .51, .72], graphite: [0x344150, .5, .72],
  gunmetal: [0x536478, .44, .76], anodized: [0x486384, .38, .65], steel: [0x8393a2, .36, .78],
  titanium: [0xa9b3bd, .4, .62], pearl: [0xd6dedd, .38, .5], ceramic: [0x27262c, .64, .37],
  armor: [0xd2d6dc, .43, .19], slate: [0x8f98a3, .45, .31], satin: [0x8e969c, .48, .21],
  port: [0xff3322], starboard: [0x31ffac], beacon: [0xe1f9ff], hot: [0xeeffff], window: [0x173f5a, .12, .48, 0x087199, .33],
  alloy: [0xa99379, .35, .76], copper: [0xcb8053, .35, .83], orange: [0xc85a28, .41, .17],
  glass: [0x062632, .18, .43, 0x107284, .7], cyan: [0x38e8ff, .25, .1, 0x38e8ff, 3.2],
  blue: [0x2aadc7, .35, .24, 0x16c8fa, 1.2], amber: [0xff7726, .4, .24, 0xff520a, 2.6]
}

export const textureLoads = []
function finish(recipe) {
  const loader = new THREE.TextureLoader()
  function tile(channel) {
    let texture
    textureLoads.push(new Promise((resolve, reject) => { texture = loader.load(recipe[channel], resolve, undefined, reject) }))
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.repeat.setScalar(1 / recipe.tile)
    texture.anisotropy = 4
    if (channel === 'basecolor') texture.colorSpace = THREE.SRGBColorSpace
    return texture
  }
  const orm = tile('orm')
  return { map: tile('basecolor'), normalMap: tile('normal'), roughnessMap: orm, metalnessMap: orm,
    aoMap: orm, bumpMap: tile('height'), bumpScale: .0003, vertexColors: true }
}

function plating(shader) {
  shader.vertexShader = `attribute float armorRadius;
    varying vec3 platePosition, plateNormal;
    varying float panelPitch;\n` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      platePosition=position;
      plateNormal=normal;
      panelPitch=armorRadius;`)
  shader.fragmentShader = `varying vec3 platePosition, plateNormal;
    varying float panelPitch;
    float grout(vec2 point,float thickness){
      vec2 d=abs(fract(point+.5)-.5);
      vec2 delta=max(fwidth(point),vec2(.00005));
      vec2 band=(1.-smoothstep(vec2(0.),delta+thickness,d))*min(vec2(1.),thickness/delta);
      return max(band.x,band.y);
    }
    float platingTone(vec2 point){
      point+=vec2(.34,.13);
      vec2 panel=point*vec2(.83,1.34);
      panel.x+=floor(panel.y)*.38;
      float line=grout(panel,.0032);
      float subtle=grout(point*12.,.007);
      float studs=grout(point*80.,.04);
      float batch=fract(dot(floor(panel),vec2(.17,.47)));
      return 1.-line*.55-subtle*.06-studs*.018-batch*.063;
    }\n` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec3 axes=pow(abs(normalize(plateNormal)),vec3(6.));
      axes/=max(.001,axes.x+axes.y+axes.z);
      vec3 point=platePosition/panelPitch;
      vec3 tones=vec3(platingTone(point.zy),platingTone(point.xz),platingTone(point.xy));
      diffuseColor.rgb*=dot(axes,tones);`)
}

export function prepareSurfaces(model) {
  const shells = new Map()
  for (const part of model.parts) part.object.traverse(mesh => {
    if (!mesh.isMesh) return
    const surface = mesh.geometry
    if (['armor', 'slate'].includes(mesh.material.name)) {
      mesh.material.onBeforeCompile = plating
      const size = surface.boundingBox.getSize(new THREE.Vector3())
      const pitch = THREE.MathUtils.clamp(Math.max(size.x, size.y, size.z) * .64, 2.4, 14)
      if (!surface.hasAttribute('armorRadius')) surface.setAttribute('armorRadius', new THREE.BufferAttribute(new Float32Array(surface.attributes.position.count).fill(pitch), 1))
    }
    if (mesh.material.vertexColors && !surface.hasAttribute('color')) {
      const baked = bakeCurvatureAndCavity(surface.clone(), { unitScale: 1, cavityRadius: .42, rayBias: .00075, cavityRays: 8 })
      const { aCavityAO, aCurvature } = baked.attributes
      const colors = new Float32Array(aCavityAO.count * 3)
      for (let index = 0; index < aCavityAO.count; index++) {
        const value = (.34 + .66 * aCavityAO.getX(index)) * (1 + .077 * aCurvature.getX(index))
        colors.fill(value, index * 3, index * 3 + 3)
      }
      surface.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      baked.dispose()
    }
    if (part.subassemblyId !== 'quiet_armor_plates') return
    if (!shells.has(mesh.material)) {
      const shell = mesh.material.clone()
      shell.onBeforeCompile = mesh.material.onBeforeCompile
      shell.userData.armor = true
      shells.set(mesh.material, shell)
    }
    mesh.material = shells.get(mesh.material)
  })
  return [...shells.values()]
}

export function makeMaterials() {
  const pack = typeof PBR_PACK === 'undefined' ? {} : PBR_PACK
  const finishes = Object.fromEntries(Object.entries(pack).map(([key, recipe]) => [key, finish(recipe)]))
  return Object.fromEntries(Object.entries(recipes).map(([name, [color, roughness, metalness, emissive, intensity]]) => {
    const family = { armor: 'armor', slate: 'armor', orange: 'oxide', copper: 'copper', ceramic: 'char', basalt: 'char' }[name] ?? 'trench'
    if (['cyan', 'blue', 'amber', 'port', 'starboard', 'beacon', 'hot'].includes(name)) return [name, new THREE.MeshBasicMaterial({ name, color, toneMapped: false })]
    const recipe = pack[family]
    const options = emissive ? { emissive, emissiveIntensity: intensity } : !recipe || name === 'satin' ? {} : {
      ...finishes[family], color: new THREE.Color(color).multiply(new THREE.Color().fromArray(
        new THREE.Color(`#${recipe.color}`).toArray().map(value => 1 / value))),
      roughness: roughness / recipe.roughness, metalness: metalness / recipe.metalness
    }
    const material = new THREE.MeshStandardMaterial({ name, color, roughness, metalness, ...options,
      ...(name === 'window' ? { transparent: true, opacity: .51, depthWrite: false } : {}) })
    if (name === 'orange') {
      material.roughness *= 1.47
      material.color.multiplyScalar(.78)
    }
    return [name, material]
  }))
}
