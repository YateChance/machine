import * as THREE from 'three'
import { createClayMaterial, createMatCapMaterial, createZebraMaterial } from '../templates/kit/diag/shaders.js'

const recipes = {
  titanium: [0x626465,.86,.475,'titanium'], pewter: [0x767674,.83,.415,'titanium'],
  steel: [0x636466,.87,.32,'steel'], gunmetal: [0x46494b,.78,.39,'steel'],
  graphite: [0x464749,.76,.44,'anodized'], blackSteel: [0x303133,.73,.395,'anodized'],
  blueSteel: [0x515357,.88,.34,'steel'], spring: [0x55575a,.88,.27,'steel'],
  basalt: [0x343537,.58,.52,'anodized'], polymer: [0x3b3c3d,.15,.535,'nylon'],
  nylon:[0x38393a,.065,.565,'nylon'], anodized:[0x3b3c3e,.75,.39,'anodized'],
  rubber: [0x202124,.045,.73,'nylon'], oxide: [0x282729,.48,.5,'anodized'],
  ceramic: [0x5a5754,.18,.49,'ceramic'], copper: [0xb16b50,.94,.31,'copper'],
  ice: [0x5ddef4,.18,.22,'glass']
}

async function map(source,color) {
  const texture=await new THREE.TextureLoader().loadAsync(`data:image/webp;base64,${source}`)
  if(color) texture.colorSpace=THREE.SRGBColorSpace
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping
  texture.generateMipmaps=true
  texture.magFilter=THREE.LinearFilter
  texture.minFilter=THREE.LinearMipmapLinearFilter
  texture.anisotropy=8
  texture.needsUpdate=true
  return texture
}

export async function finishes(textures) {
  const media={}
  await Promise.all(Object.entries(textures).map(async([id,source])=>{
    const [base,normal,orm]=await Promise.all([map(source.basecolor,true),map(source.normal),map(source.orm)])
    media[id]={base,normal,orm,...source.params}
  }))
  const materials = {}
  for (const [name,[color,metalness,roughness,family]] of Object.entries(recipes)) {
    const texture=media[family]
    const material=new THREE.MeshStandardMaterial({name,color,metalness,roughness})
    if (texture) {
      const {red,green,blue,rough,metal,base,normal,orm}=texture
      material.color.multiply(new THREE.Color(1/red,1/green,1/blue))
      material.roughness=roughness/rough
      material.metalness=metalness/metal
      material.map=base
      material.normalMap=normal
      const strength=({nylon:1.95,polymer:.73,rubber:.35,copper:.65})[name]??1.16
      material.normalScale.set(strength,strength)
      material.roughnessMap=material.metalnessMap=material.aoMap=orm
      material.onBeforeCompile = shader=>{
        shader.vertexShader=`attribute float aCurvature;attribute float aCavityAO;varying vec2 surface;\n`+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          surface=vec2(aCurvature,aCavityAO);`)
        shader.fragmentShader=`varying vec2 surface;\n`+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          float edge=smoothstep(.33,.93,surface.x);
          diffuseColor.rgb *= .48+.52*surface.y;
          diffuseColor.rgb += vec3(.009,.009,.008)*edge;
          roughnessFactor=clamp(roughnessFactor-.052*edge+.105*(1.-surface.y),.19,.92);`)
      }
    }
    if(name==='ice') {
      material.emissive.set('#4de8ff')
      material.emissiveIntensity=1.03
    }
    materials[name]=material
  }
  for(const [name,green] of [['glassGreen',true],['glassBlue',false]]) {
    materials[name]=new THREE.MeshPhysicalMaterial({name,color:green?0x47898c:0x315282,
      transmission:green?.88:.78,thickness:4.1,ior:1.51,metalness:0,roughness:.052,
      iridescence:.46,iridescenceIOR:1.34,iridescenceThicknessRange:[180,335],
      specularColor:green?0x82ffe7:0x9dabff,specularIntensity:1,envMapIntensity:1.68,
      clearcoat:.37,clearcoatRoughness:.069,attenuationColor:green?0x24545a:0x142e4b,attenuationDistance:6.3})
  }
  const styles = {clay:createClayMaterial({color:0xb4b0a9,roughness:.65}),zebra:createZebraMaterial(),matcap:createMatCapMaterial()}
  return {materials,styles}
}

function reflectionBox(renderer,lights,base=1) {
  const width=512, height=256, pixels=new Float32Array(width*height*4)
  const cards = lights.map(([dx,dy,dz,wide,high,power,color])=>{
    const facing=new THREE.Vector3(dx,dy,dz).normalize()
    const right=new THREE.Vector3().crossVectors(facing,new THREE.Vector3(0,1,0)).normalize()
    return {facing,right,up:new THREE.Vector3().crossVectors(right,facing),wide,high,power,color}
  })
  const direction=new THREE.Vector3()
  for(let row=0;row<height;row++) for(let col=0;col<width;col++) {
    const az=(col/width-.5)*2*Math.PI, pitch=(row/height-.5)*Math.PI
    direction.set(Math.cos(az)*Math.cos(pitch),Math.sin(pitch),Math.sin(az)*Math.cos(pitch))
    const index=(row*width+col)*4
    const ambient=base*(.095+.14*Math.max(0,direction.y)+.036*(1-direction.y*direction.y))
    pixels[index]=pixels[index+1]=pixels[index+2]=ambient
    for(const card of cards) {
      const incidence = direction.dot(card.facing)
      if(incidence<.2) continue
      const along=direction.dot(card.right)/card.wide, across=direction.dot(card.up)/card.high
      const light=card.power*Math.exp(-.8*(along**6+across**6))
      for(let channel=0;channel<3;channel++) pixels[index+channel]+=light*card.color[channel]
    }
    pixels[index+3]=1
  }
  const map=new THREE.DataTexture(pixels,width,height,THREE.RGBAFormat,THREE.FloatType)
  map.mapping=THREE.EquirectangularReflectionMapping
  map.needsUpdate=true
  const generator=new THREE.PMREMGenerator(renderer)
  const environment=generator.fromEquirectangular(map).texture
  map.dispose(); generator.dispose()
  return environment
}

export function lighting(scene,renderer,materials) {
  scene.environment=reflectionBox(renderer,[
    [-.98,.7,.11,.34,.21,1.69,[1,.964,.91]], [.2,.72,-.98,.44,.18,4.95,[.96,.97,1]],
    [1,.28,.4,.17,.5,3.5,[1,.97,.94]], [-1,.1,-.24,.11,.41,2.9,[.86,.92,1]],
    [-.44,-.14,1,.24,.29,1.32,[.97,.97,1]], [.25,-.55,.84,.45,.06,.7,[1,.91,.82]],
    [.02,.97,.15,.52,.12,2.8,[1,.985,.953]],[-.32,.21,.96,.18,.07,.95,[.9,.94,1]]
  ])
  scene.environmentIntensity=1.02
  const filtered=reflectionBox(renderer,[
    [.9,.14,-.56,.285,.084,5.85,[.63,.98,1]],[.94,.29,-.5,.26,.023,3.35,[.72,.92,1]],
    [.82,-.43,-.14,.132,.22,1.68,[.17,.56,1]],[1,-.44,-.96,.24,.27,2.38,[.03,.94,.8]],
    [-1,.15,-.3,.33,.095,3.95,[.6,.98,1]],[-.94,-.2,-.33,.115,.27,1.98,[.2,.67,.89]],
    [.62,.14,-1,.09,.26,2.05,[.71,1,.96]],[.7,.31,.82,.22,.33,4.3,[.59,.8,1]]
  ],.11)
  materials.glassGreen.envMap=materials.glassBlue.envMap=filtered
  const target=new THREE.Object3D()
  target.position.set(426,170,0)
  scene.add(target)
  const key=new THREE.DirectionalLight(0xfff6e7,1.12)
  key.target=target
  key.position.set(-400,990,270)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-565,right:565,bottom:-350,top:350,near:35,far:1820})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(4096,2048)
  key.shadow.bias=-.00012; key.shadow.normalBias=.24; key.shadow.radius=3.5
  scene.add(key)
  const rim=new THREE.DirectionalLight(0xdde8ff,1.22)
  rim.target=target; rim.position.set(680,590,-570)
  scene.add(rim)
  const fill=new THREE.DirectionalLight(0xffffff,.73)
  fill.target=target; fill.position.set(800,320,750)
  scene.add(fill)
  const bank=new THREE.PointLight(0xf9f4ea,77000,890,2)
  bank.position.set(106,490,390)
  scene.add(bank)
  for (const center of [459.5,511.5,563.5]) {
    for (const sign of [-1,1]) {
      const glow=new THREE.PointLight(0x4de8ff,60,22,2)
      glow.position.set(center,226,sign*14)
      glow.name='coil-spill'
      scene.add(glow)
    }
  }
  return key
}
