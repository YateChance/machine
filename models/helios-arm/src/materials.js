import * as THREE from 'three'

export async function surfaces(assets) {
  const loader=new THREE.TextureLoader(), lib={}
  await Promise.all(Object.entries(assets).map(async([key,asset])=>{
    const [map,normalMap,orm]=await Promise.all(asset.png.map(async source=>{
      const texture=await loader.loadAsync(source)
      texture.wrapS=texture.wrapT=THREE.RepeatWrapping
      texture.repeat.setScalar(1/asset.mm)
      texture.anisotropy=8
      return texture
    }))
    map.colorSpace=THREE.SRGBColorSpace
    const strength=key==='carbon'?2.1:key==='iron'?2.4:1.45
    lib[key]=new THREE.MeshStandardMaterial({map,normalMap,roughnessMap:orm,metalnessMap:orm,aoMap:orm,metalness:1,roughness:1,normalScale:new THREE.Vector2(strength,strength)})
  }))
  lib.iron.color.set(0x969da4)
  lib.ti.color.set(0xe8e7e5)
  lib.brass.color.set(0xffefdc)
  const metal=(color,metalness,roughness)=>new THREE.MeshStandardMaterial({color,metalness,roughness})
  lib.steel=metal(0xced3dc,.96,.228)
  lib.dark=metal(0x505761,.88,.31)
  lib.gold=metal(0xe1b366,.98,.23)
  lib.black=metal(0x181d23,.26,.48)
  lib.glass=new THREE.MeshPhysicalMaterial({transparent:true,opacity:.127,color:0x78a9d3,ior:1.77,roughness:.065,metalness:.32,clearcoat:1,depthWrite:false,side:THREE.DoubleSide})
  lib.glass.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 reflection=reflect(normalize(-vViewPosition),normal);
      float band=1.-smoothstep(.03,.085,abs(reflection.y+.37*reflection.x-.51));
      float stripe=1.-smoothstep(.004,.017,abs(reflection.y+.37*reflection.x-.62));
      float highlight=(band*.19+stripe*.18)*(1.-smoothstep(-.2,.7,reflection.x));
      diffuseColor.a+=highlight;
      outgoingLight+=vec3(.8,.94,1.)*highlight*2.5;
      #include <opaque_fragment>`)
  }
  lib.optic=new THREE.MeshPhysicalMaterial({color:0x133b5e,metalness:.83,roughness:.11,clearcoat:1,clearcoatRoughness:.04})
  const badge=document.createElement('canvas')
  badge.width=768;badge.height=288
  const brush=badge.getContext('2d')
  brush.fillStyle='#222932';brush.textAlign='center'
  brush.font='bold 126px Inter, sans-serif';brush.fillText('HELIOS-7',384,149)
  brush.font='bold 32px Inter, sans-serif';brush.letterSpacing='5px';brush.fillText('PRECISION  ROBOTICS',384,217)
  const engraving=new THREE.CanvasTexture(badge)
  engraving.colorSpace=THREE.SRGBColorSpace
  engraving.repeat.set(1/53,1/20);engraving.offset.set(.5,.5)
  lib.ink=new THREE.MeshBasicMaterial({map:engraving,transparent:true,depthWrite:false})
  return lib
}

export function studio(renderer,scene) {
  const width=1024,height=512
  const image=new Float32Array(width*height*4)
  for(let row=0;row<height;row++)for(let col=0;col<width;col++) {
    const vertical=(row/height-.5)*Math.PI, angle=col/width*2*Math.PI
    const up=Math.sin(vertical),front=Math.cos(vertical)*Math.cos(angle),side=Math.cos(vertical)*Math.sin(angle)
    let light=up>0?.5+.24*up:.14-.14*up
    if(up>.73)light=.88
    if(up>.82&&Math.abs(front)<.52&&Math.abs(side)<.33)light=3.85
    if(front<-.57&&Math.abs(side)<.52&&up>.15&&up<.75)light=6.1
    if(side>.64&&front>.1&&up>.03&&up<.65)light=3.2
    if(side<-.6&&up>.15&&up<.52&&front<0)light=4.1
    if(Math.abs(up)<.115)light=.065
    if(front>.5&&up>-.4&&up<.69&&side<-.38)light=.08
    if(front>.62&&side>.08&&side<.19&&up>-.32)light=3.2
    if(up<-.38&&side<-.46&&front<-.16)light=.72
    const offset=(row*width+col)*4
    image[offset]=light;image[offset+1]=light*(1+side*.04);image[offset+2]=light*(1.01+side*.084);image[offset+3]=1
  }
  const source=new THREE.DataTexture(image,width,height,THREE.RGBAFormat,THREE.FloatType)
  source.mapping=THREE.EquirectangularReflectionMapping
  source.needsUpdate=true
  const filter=new THREE.PMREMGenerator(renderer)
  scene.environment=filter.fromEquirectangular(source).texture
  scene.environmentIntensity=.68
  filter.dispose();source.dispose()
  const key=new THREE.DirectionalLight(0xfff5e9,2.04)
  key.position.set(170,650,240)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-489,right:489,top:435,bottom:-435,near:10,far:1340})
  key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.00025;key.shadow.normalBias=.24;key.shadow.radius=4
  const rim=new THREE.DirectionalLight(0xe9f4ff,1.65)
  rim.position.set(-300,450,-400)
  scene.add(key,rim)
  return key
}
