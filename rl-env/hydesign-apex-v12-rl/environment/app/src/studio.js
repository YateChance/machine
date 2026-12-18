import * as THREE from 'three'
import {vec,pi} from './geometry.js'

export async function paintLibrary(){
  const loader=new THREE.TextureLoader(),palette={}
  const names=['white','carbon','silver','gold','heat','rubber']
  await Promise.all(__TEXTURES__.map(async(urls,index)=>{
    const [map,normalMap,orm]=await Promise.all(urls.map(url=>loader.loadAsync(url)))
    for(const texture of [map,normalMap,orm]){texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=4}
    map.colorSpace=THREE.SRGBColorSpace
    const normal=[.13,.52,.4,.43,.6,.45][index]
    const material=new THREE.MeshPhysicalMaterial({side:THREE.DoubleSide,map,normalMap,normalScale:new THREE.Vector2(normal,normal),roughnessMap:orm,metalnessMap:orm,aoMap:orm,roughness:1,metalness:1,clearcoat:[.82,.4,.12,.23,.19,0][index],clearcoatRoughness:[.15,.25,.3,.26,.27,1][index]})
    palette[names[index]]=material
  }))
  function finish(key,color,metalness,roughness,extra={}){palette[key]=new THREE.MeshStandardMaterial({color,metalness,roughness,side:THREE.DoubleSide,...extra})}
  finish('black',0x101317,.29,.39);finish('steel',0x696e72,.83,.26);finish('bright',0xe4e7ec,.88,.19)
  finish('dark',0x34383f,.7,.32);finish('brake',0x414043,.68,.57);finish('leather',0x29292d,.04,.79)
  finish('glass',0x111e28,.53,.115,{transparent:true,opacity:.73,depthWrite:false,envMapIntensity:.60,side:THREE.FrontSide})
  finish('smoke',0x25303b,.43,.14,{transparent:true,opacity:.29,depthWrite:false,envMapIntensity:.54,side:THREE.FrontSide})
  finish('blue',0x101c25,.43,.15);finish('screen',0x090c10,.25,.21)
  finish('accent',0xff5320,.45,.27);finish('red',0xce0011,.18,.25,{emissive:0xff0710,emissiveIntensity:2.1})
  finish('lamp',0xe7f2ff,.18,.22,{emissive:0xc1e0ff,emissiveIntensity:2.5})
  const pattern=document.createElement('canvas');pattern.width=128;pattern.height=128
  const context=pattern.getContext('2d');context.fillStyle='#383b40';context.fillRect(0,0,128,128);context.fillStyle='#050608'
  for(let row=0;row<=8;row++)for(let col=-1;col<9;col++){
    context.beginPath();context.arc(col*16+row%2*8,row*16,7,0,2*pi);context.fill()
  }
  const meshMap=new THREE.CanvasTexture(pattern);meshMap.wrapS=meshMap.wrapT=THREE.RepeatWrapping;meshMap.colorSpace=THREE.SRGBColorSpace
  finish('mesh',0xbbbbbc,.31,.54,{map:meshMap})
  Object.entries(palette).forEach(([name,material])=>material.name=name)
  return palette
}

export function studio(renderer,scene){
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap
  renderer.localClippingEnabled=true
  const pmrem=new THREE.PMREMGenerator(renderer),room=new THREE.Scene()
  room.background=new THREE.Color(.15,.165,.19)
  function box(position,width,height,intensity,tint=[1,1,1]){
    const color=new THREE.Color(...tint).multiplyScalar(intensity)
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}))
    panel.position.set(...position);panel.lookAt(0,0,0);room.add(panel)
  }
  box([-5,7,1],13,3.8,3.2);box([3,6,-5],8,4,4.1,[.94,.97,1]);box([6,1.8,1],12,1.4,3.4)
  box([-6,1.5,-2],11,1.5,1.8,[.81,.88,1]);box([0,2,7],3,6,2.5);box([0,.6,-7],5,2,1.4)
  box([-1,-4,2],20,20,.13);box([1,7,1],4,6,1.6)
  scene.environment=pmrem.fromScene(room,.025,.1,60,{size:256}).texture;pmrem.dispose()
  const key=new THREE.DirectionalLight(0xfffbf5,1.57);key.position.set(-2700,5800,2300);key.castShadow=true
  Object.assign(key.shadow.camera,{left:-3200,right:3200,top:3200,bottom:-3200,near:100,far:14000});key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.00018;key.shadow.normalBias=3;key.shadow.radius=5
  scene.add(key)
  const rim=new THREE.DirectionalLight(0xd6e4ff,1.47);rim.position.set(3100,2400,-3100);scene.add(rim)
  scene.add(new THREE.HemisphereLight(0xe1e8ff,0xb4bdc9,.38))
  const ground=new THREE.Group();scene.add(ground)
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(55000,55000),new THREE.ShadowMaterial({opacity:.36,transparent:true,depthWrite:false}))
  floor.receiveShadow=true;floor.rotation.x=-pi/2;floor.position.y=-1;ground.add(floor)
  const texture=document.createElement('canvas');texture.width=texture.height=256
  const context=texture.getContext('2d'),gradient=context.createRadialGradient(128,128,0,128,128,128)
  for(const [stop,alpha] of [[0,1],[.42,.90],[.7,.6],[.85,.23],[1,0]])gradient.addColorStop(stop,`rgba(0,0,0,${alpha})`)
  context.fillStyle=gradient;context.fillRect(0,0,256,256)
  const map=new THREE.CanvasTexture(texture)
  function contact(width,depth,across,station,opacity){
    const shadow=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),new THREE.MeshBasicMaterial({map,transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
    shadow.rotation.x=-pi/2;shadow.position.set(across,.1,station);ground.add(shadow);return shadow
  }
  const mainShadow=contact(2950,6000,0,0,.84)
  for(const across of [-826,826])for(const station of [-1350,1350])contact(600,1130,across,station,.85)
  const grid=new THREE.Mesh(new THREE.PlaneGeometry(55000,55000),new THREE.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`varying vec3 world;
    void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
    fragmentShader:`varying vec3 world;void main(){vec2 pos=world.xz/500.;vec2 grad=max(fwidth(pos),vec2(.00001));vec2 line=abs(fract(pos-.5)-.5)/grad;
    float edge=1.-min(1.,min(line.x,line.y));float dotGrid=1.-smoothstep(0.,1.6,length(line));float fade=1.-smoothstep(1350.,5300.,length(world.xz));
    gl_FragColor=vec4(.7,.75,.8,(edge*.055+dotGrid*.17)*fade);}`}))
  grid.rotation.x=-pi/2;grid.position.y=-3;grid.renderOrder=-4;ground.add(grid)
  return {ground,grid,floor,mainShadow,key}
}
