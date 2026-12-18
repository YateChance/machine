import * as THREE from 'three'

export const finishes = {
  heat:'heat_anodized_cowl', orange:'safety_orange_collar', carbon:'sls_carbon_nylon',
  steel:'turned_stainless_304', white:'ivory_powder_coat', polymer:'tactile_elastomer_and_abs'
}

export async function loadPbr(assets,loader = new THREE.TextureLoader()) {
  const sets = await Promise.all(Object.entries(assets).map(async ([key,asset])=>{
    const [width,height] = asset.sizeM.map(metres=>metres*1000)
    const [map,normalMap,orm] = await Promise.all(['basecolor','normal','orm'].map(async name=>{
      const texture = await loader.loadAsync(asset[name])
      texture.name = `${finishes[key]}/${name}`
      texture.colorSpace = name==='basecolor' ? THREE.SRGBColorSpace : THREE.NoColorSpace
      texture.channel = 0
      texture.flipY = texture.generateMipmaps = true
      texture.minFilter = THREE.LinearMipmapLinearFilter
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping
      texture.repeat.set(1/width,1/height)
      texture.offset.set(.5,.5)
      return texture
    }))
    return [key,{map,normalMap,normalMapType:THREE.TangentSpaceNormalMap,aoMap:orm,roughnessMap:orm,metalnessMap:orm}]
  }))
  return Object.fromEntries(sets)
}

export function makeMaterials(textures = {}) {
  const standard = (color,metalness,roughness,params = {}) => new THREE.MeshStandardMaterial({color,metalness,roughness, ...params})
  const finish = (key,color=0xffffff,roughness=1,relief=1) => standard(color,1,roughness,{
    ...textures[key],normalScale:new THREE.Vector2(relief,relief)
  })
  const mat = {
    steel:finish('steel'), silver:finish('steel',0xf5f6f9), alloy:finish('steel',0xbfc5ca),
    titanium:finish('steel',0x8c949e), dark:finish('carbon',0xc6cbd0,.91,.83),
    carbon:finish('carbon'), black:finish('carbon',0x92969f,.82,.68),
    rubber:finish('polymer',0x1b1d20), pad:finish('polymer',0x303236),
    orange:finish('orange'), heat:finish('heat'), white:finish('white'), brass:finish('steel',0xffbc52),
    copper:standard(0xff802f,.55,.29,{emissive:0x5e1602,emissiveIntensity:.52}), wire:standard(0xfd5017,.18,.39),
    pcb:standard(0x154439,.29,.51), blue:standard(0x0963c6,.18,.41), spring:finish('steel',0xa0abb5),
    lens:standard(0xff9b30,.2,.21,{emissive:0xff4a03,emissiveIntensity:2.4}),
    light:standard(0xffebcc,0,.12,{emissive:0xffbb5a,emissiveIntensity:3.6}),
    plastic:finish('polymer',0x16181d,.46,.26), inset:standard(0x08090b,.1,.79),
    stickers:['#e94323','#ff7411','#ffdc23','#ffffff','#0cb478','#225cc2'].map(color=>finish('polymer',color,.47,.18))
  }
  for (const [key,value] of Object.entries(mat)) {
    if(Array.isArray(value)) value.forEach((face,index)=>{face.name=`sticker_${index}`})
    else value.name = key
  }
  return mat
}

export function studio(renderer, scene) {
  const room = new THREE.Scene()
  room.background = new THREE.Color(0x707780)
  function panel(pos,width,height,level,tint) {
    const color = new THREE.Color(tint).multiplyScalar(level)
    const panelMesh = new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}))
    panelMesh.position.set(...pos)
    panelMesh.lookAt(0,0,0)
    room.add(panelMesh)
  }
  panel([-5,7,2],13,6,3.8,0xfff6ea)
  panel([4,7,-5],11,3.3,4.5,0xf0f6ff)
  panel([0,0,-7],12,5,.05,0xeeeeee)
  panel([6,1,3],2.5,9,3.2,0xffffff)
  panel([1,3,8],12,1.6,2.2,0xeff6ff)
  panel([-5,-3,2],2,8,1.6,0xf3f6ff)
  panel([1,-5,0],10,9,.135,0xc2c9d2)
  const generator = new THREE.PMREMGenerator(renderer)
  scene.environment = generator.fromScene(room,.045,.1,40).texture
  generator.dispose()
  room.children.forEach(child => {child.geometry.dispose();child.material.dispose()})
  scene.environmentIntensity = .79
  const sun = new THREE.DirectionalLight(0xfff7ea,1.87)
  sun.position.set(264,364,166)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-235,right:240,top:190,bottom:-180,near:90,far:870})
  sun.shadow.normalBias = .27
  sun.shadow.bias = -.00016
  sun.shadow.radius = 3.2
  const rim = new THREE.DirectionalLight(0xecf5ff,1.58)
  rim.position.set(-272,194,-109)
  scene.add(sun,rim,new THREE.HemisphereLight(0xffffff,0xc3c9d2,.67))
}
