import * as THREE from 'three'

export const recipes = {
  steel:['拉丝不锈钢',0,0xffffff,1,1,7.9],chrome:['镀铬钢',0,0xfaffff,.63,1,7.8],
  alloy:['阳极铝合金',0,0xd9dfe4,1.2,.83,2.7],zinc:['镀锌钢板',3,0xffffff,.98,1,7.8],
  enamel:['钴蓝点釉钢',1,0xf5f7ff,1.06,1,7.5],pan:['蓝黑搪瓷',1,0xb2b4bd,.89,1,7.5],
  wool:['陶瓷纤维棉',2,0xffffff,1,0,.14],cord:['玻纤编织绳',2,0x514e47,.85,0,.65],
  braid:['玻纤绝缘线',2,0xede0be,.84,0,2.4],ceramic:['氧化铝陶瓷',2,0xfffaf3,.4,0,3.6],
  broil:['耐热镍铬合金',4,0xffffff,1,1,4.3],bake:['耐热镍铬合金',4,0xffffff,1,1,4.3],ring:['Inconel 800',4,0xffffff,1,1,4.3],
  black:['黑色玻璃陶瓷',5,0xffffff,1,1,2.55],rubber:['耐热硅胶',5,0xbbbbbb,3.9,0,1.15],
  graphite:['喷粉钢板',3,0x35373c,1.1,.76,7.8],motor:['硅钢叠片',0,0x626467,1.2,1,7.7],
  brass:['车削黄铜',0,0xffb551,.87,1,8.4],copper:['紫铜漆包线',0,0xfb7838,1,1,8.91],
  pcb:['玻纤覆铜板',3,0x126360,1.55,.18,1.8],lamp:['耐热石英',2,0xffd698,.31,0,2.3],
  glass:['Low-E 钢化玻璃',null,0x627a86,.09,.14,2.55],smoke:['烟灰钢化玻璃',null,0x26333b,.105,.21,2.55],
  white:['白色丝印',null,0xf9f6ee,.5,0,1.2],amber:['琥珀指示灯',null,0xff772e,.35,0,2.3]
}
export const tiles=[96,80,96,112,80,64]
export function materials(textures=[]) {
  return Object.fromEntries(Object.entries(recipes).map(([id,[label,family,color,roughness,metalness]])=>{
    const maps = textures[family]??{}
    const glass=id==='glass'||id==='smoke'
    const material=new THREE.MeshStandardMaterial({name:label,color,roughness,metalness,...maps,
      normalScale:new THREE.Vector2().setScalar(id==='wool'?.62:.45),aoMapIntensity:.65,bumpScale:.04,
      transparent:glass,opacity:glass?(id==='glass'?.135:.36):1,depthWrite:!glass,side:THREE.FrontSide})
    if (['lamp','amber','white','broil','bake','ring'].includes(id)) {
      material.emissive.set(id==='lamp'?0xffab56:id==='white'?0xfffbf3:0xff4508)
      material.emissiveIntensity= id==='lamp'?2.6:id==='white'?1.1:id==='amber'?1.5:0
    }
    material.userData={id,family,tile:tiles[family]??80}
    return [id,material]
  }))
}
export async function loadMaterials(sources) {
  const loader=new THREE.TextureLoader()
  const slots={basecolor:'map',normal:'normalMap',metallic:'metalnessMap',height:'bumpMap',roughness:'roughnessMap',ao:'aoMap'}
  const textures=await Promise.all(sources.map(async channels=>Object.fromEntries(await Promise.all(Object.entries(channels).map(async ([name,url])=>{
    const texture=await loader.loadAsync(url)
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping
    texture.anisotropy=4
    if (name==='basecolor') texture.colorSpace=THREE.SRGBColorSpace
    return [slots[name],texture]
  })))))
  return materials(textures)
}
