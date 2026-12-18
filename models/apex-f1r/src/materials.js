import * as THREE from 'three'
import { createClayMaterial,createMatCapMaterial,createZebraMaterial } from '../templates/kit/diag/shaders.js'

export async function palette() {
  const maps={}
  const loader=new THREE.TextureLoader()
  await Promise.all(Object.entries(__PAINTS__).map(async ([name,files])=>{
    const [map,normalMap,orm]=await Promise.all(files.map(url=>loader.loadAsync(url)))
    for (const texture of [map,normalMap,orm]) {
      texture.wrapS=texture.wrapT=THREE.RepeatWrapping
      texture.anisotropy=8
    }
    map.colorSpace=THREE.SRGBColorSpace
    maps[name]={map,normalMap,aoMap:orm,metalnessMap:orm,roughnessMap:orm}
  }))
  const materials={}
  function finish(id,color,metalness,roughness,type,clearcoat=0,strength=.25) {
    const data=type?maps[type]:{}
    const Standard=clearcoat?THREE.MeshPhysicalMaterial:THREE.MeshStandardMaterial
    const paint=materials[id]=new Standard({name:id,color,metalness,roughness,...data})
    if (clearcoat) Object.assign(paint,{clearcoat,clearcoatRoughness:id==='pearl'?.26:.32})
    paint.normalScale.setScalar(strength)
    paint.userData.family=type??id
    return paint
  }
  finish('pearl',0xfffdfb,.53,1.12,'lacquer',.76,.11)
  materials.pearl.metalnessMap=null
  finish('weave',0xafb1b6,.85,1.08,'carbon-weave',.29,.56)
  finish('carbon',0x66696e,.82,1.5,'carbon-weave',.065,.6)
  finish('floor',0x46474b,.67,1.89,'carbon-weave',.025,.5).envMapIntensity=.31
  finish('rubber',0xd1cec9,.32,.9,'matte-rubber',0,.92)
  finish('rubberRib',0xd2cecc,.45,.86,'matte-rubber')
  finish('titanium',0xe1d8ce,.9,1.04,'brushed-metal')
  finish('aluminium',0xacaeb1,.83,1.54,'brushed-metal')
  finish('steel',0xe0e2e3,.99,.89,'brushed-metal')
  finish('silver',0xebebeb,.84,.27)
  finish('gunmetal',0x44464a,.94,1.08,'brushed-metal',.23)
  finish('graphite',0x333438,.73,.32)
  finish('black',0x0a0b0e,.08,.86).envMapIntensity=.22
  finish('intake',0x050608,0,.94).envMapIntensity=.06
  finish('heat',0xc1ada0,.96,1.11,'heat-alloy')
  finish('ceramic',0xffffff,1,.92,'ceramic-disc')
  finish('gold',0xd59445,.91,.28)
  finish('bronze',0xc39261,.85,.34)
  finish('lockBlue',0x74acff,.89,.97,'anodized',.52)
  finish('lockRed',0xe32623,.68,.29,null,.55)
  finish('caliper',0xcb5333,.64,.32)
  finish('red',0xffffff,.37,1,'race-red',.72,.17).metalnessMap=null
  finish('mirror',0xd2dbea,1,.065)
  finish('pinstripe',0xbc9b63,.28,.52)
  finish('rain',0xf41513,.15,.2).emissive.setHex(0xf70c02)
  finish('strap',0x97161b,.06,.66)
  finish('hose',0x64676a,.7,.42)
  finish('spring',0xe12718,.48,.29,null,.58)
  finish('glass',0x09131c,.42,.17,null,.74)
  finish('wood',0xb18756,.1,1,'wood-longitudinal')
  finish('radiator',0x202226,.56,.38)
  finish('ledRed',0xdc180d,.3,.29).emissive.setHex(0xab0701)
  finish('ledMint',0x11feb2,.3,.29).emissive.setHex(0x23aa74)
  const styles={clay:createClayMaterial({color:0xbab9b9,roughness:.68}),zebra:createZebraMaterial({stripes:12}),matcap:createMatCapMaterial()}
  for (const shader of [styles.zebra,styles.matcap]) {
    shader.clipping=true
    shader.uniforms.opacity={value:1}
    shader.vertexShader='#include <clipping_planes_pars_vertex>\n'+shader.vertexShader.replace('void main() {',`void main() {
      vec4 point = vec4(position, 1.0);
      vec3 surface = normal;
      #ifdef USE_INSTANCING
        point = instanceMatrix * point;
        surface = mat3(instanceMatrix) * surface;
      #endif
      vec4 mvPosition = modelViewMatrix * point;
      #include <clipping_planes_vertex>
    `).replace('modelMatrix * vec4(position, 1.0)','modelMatrix * point').replace('modelViewMatrix * vec4(position, 1.0)','modelViewMatrix * point').replaceAll('* normal)', '* surface)')
    shader.fragmentShader='uniform float opacity;\n#include <clipping_planes_pars_fragment>\n'+shader.fragmentShader.replace('void main() {','void main() {\n#include <clipping_planes_fragment>\n').replace(/, 1\.0\);\s*}\s*$/,', opacity);\n}')
  }
  return {materials,styles}
}

export function lightTent(renderer) {
  const width=768,height=384,bytes=new Float32Array(width*height*4)
  const strips=[
    [-1.12,.92,1.13,.17,4.8,1,.97,.93],[1.64,.9,.97,.22,6.6,.95,.97,1],
    [.08,.46,.7,.11,1.65,1,.89,.78],[2.84,.27,.13,.44,4.8,1,.91,.8],
    [-2.48,.31,.43,.13,3.7,.81,.88,1],[.95,.25,.045,.46,3.6,.9,.95,1],
    [-.48,1.32,.75,.14,4,1,1,1],[-1.67,-.11,.86,.047,1.45,.9,.91,.95]
  ]
  for (let row=0;row<height;row++) for (let column=0;column<width;column++) {
    const azimuth=(column/width-.5)*Math.PI*2,elevation=(row/height-.5)*Math.PI
    const offset=(row*width+column)*4
    const base=.064+.13*Math.max(0,Math.sin(elevation))
    bytes.set([base,base,base*1.06,1],offset)
    for (const [yaw,pitch,span,rise,energy,red,green,blue] of strips) {
      const distance=Math.abs(azimuth-yaw)
      const horizontal=Math.min(distance,Math.PI*2-distance)/span
      const vertical=Math.abs(elevation-pitch)/rise
      const power=energy*Math.exp(-Math.pow(horizontal,10)-Math.pow(vertical,6))
      bytes[offset]+=power*red;bytes[offset+1]+=power*green;bytes[offset+2]+=power*blue
    }
  }
  const panorama=new THREE.DataTexture(bytes,width,height,THREE.RGBAFormat,THREE.FloatType)
  panorama.mapping=THREE.EquirectangularReflectionMapping;panorama.needsUpdate=true
  const generator=new THREE.PMREMGenerator(renderer)
  const result=generator.fromEquirectangular(panorama).texture
  panorama.dispose();generator.dispose()
  return result
}
