import * as THREE from 'three'
import { box, cylinder, X, Z } from '../cad/parts-factory.js'

export function labBackground(renderer) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32,16/9,1,4000)
  camera.position.set(0,0,870)
  camera.lookAt(0,0,0)
  scene.background = new THREE.Color(0xf1f4f5)
  scene.add(new THREE.HemisphereLight(0xfffefa,0xb6c5d0,2.1))
  const light = new THREE.DirectionalLight(0xffffff,2.2)
  light.position.set(250,420,450)
  scene.add(light)
  const pale = new THREE.MeshStandardMaterial({color:0xf2f6f7}), alloy = new THREE.MeshStandardMaterial({color:0xb4bec5,metalness:.22})
  const shadow = new THREE.MeshStandardMaterial({color:0x65717c}), charcoal = new THREE.MeshStandardMaterial({color:0x3e4751})
  box(scene,[1660,960,25],2,pale,[0,0,-286])
  for (const offset of [-410,50,460]) box(scene,[2,820,12],.8,alloy,[offset,0,-269])
  const rig = new THREE.Group()
  scene.add(rig)
  rig.rotation.set(-.05,-.265,.053)
  function rail(cx,cy,cz,length,vertical) {
    const beam = new THREE.Group()
    rig.add(beam)
    beam.position.set(cx,cy,cz)
    beam.rotation.z = vertical ? Math.PI/2:0
    box(beam,[length,42,41],2,alloy)
    box(beam,[length,8,5],1,shadow,[0,0,21])
    box(beam,[length,3,7],.6,charcoal,[0,0,22])
    for(const side of [-1,1]) box(beam,[length,2.6,3],.3,pale,[0,side*16,20])
  }
  for(const offset of [-365,-22,257]) rail(offset,0,-120,900,true)
  for(const offset of [-300,167]) rail(-54,offset,-96,660,false)
  for(const offset of [-165,213]) rail(-78,offset,-254,1150,false)
  for(const offset of [-366,253]) {
    box(rig,[85,83,24],5,shadow,[offset,185,-59])
    for(const side of [-1,1]) cylinder(rig,7,6,charcoal,[offset+side*24,167,-46],Z,6)
  }
  const target = new THREE.WebGLRenderTarget(1024,576,{type:THREE.HalfFloatType})
  renderer.setRenderTarget(target)
  renderer.render(scene,camera)
  const blurred = new THREE.WebGLRenderTarget(1024,576,{type:THREE.HalfFloatType})
  const post = new THREE.Scene(), screen = new THREE.OrthographicCamera(-1,1,1,-1,0,1)
  const material = new THREE.ShaderMaterial({
    uniforms:{map:{value:target.texture},offset:{value:new THREE.Vector2(1/1024,0)}},
    vertexShader:'varying vec2 tex; void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D map; uniform vec2 offset; varying vec2 tex;
      void main(){vec3 color=vec3(0.); float weights=0.;
        for(int i=-12; i<=12; ++i){ float x=float(i); float w=exp(-x*x/28.);
        color+=texture2D(map,tex+offset*x).rgb*w; weights+=w; }
        gl_FragColor=vec4(mix(color/weights,vec3(.83,.86,.88),.16),1.);}`
  })
  post.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),material))
  renderer.setRenderTarget(blurred)
  renderer.render(post,screen)
  renderer.setRenderTarget(target)
  material.uniforms.map.value=blurred.texture
  material.uniforms.offset.value.set(0,1/576)
  renderer.render(post,screen)
  renderer.setRenderTarget(null)
  blurred.dispose()
  material.dispose()
  scene.traverse(item=>{if(item.isMesh) item.material.dispose()})
  return target.texture
}

export function draftingSheet() {
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms = {size:{value:new THREE.Vector2()}, grid:{value:20}, strong:{value:0}, dark:{value:0}}
  const material = new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 tex; void main(){ tex=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:`varying vec2 tex; uniform vec2 size; uniform float grid, strong, dark;
      void main(){
        vec2 p=(tex-.5)*size; vec2 r=abs(mod(p+grid*.5,grid)-grid*.5);
        vec2 big=abs(mod(p+grid*2.5,grid*5.)-grid*2.5);
        float minor=1.-smoothstep(.05,.8,min(r.x,r.y)); float major=1.-smoothstep(.05,.9,min(big.x,big.y));
        float dotgrid=1.-smoothstep(.45,1.1,length(r));
        vec3 base=mix(vec3(.958,.97,.982),vec3(.891,.913,.938),smoothstep(.1,.9,length(tex-.5)));
        base-=vec3(.125,.105,.085)*(mix(dotgrid*.52,minor*.33+major*.62,strong));
        vec3 night=vec3(.066,.128,.204)+vec3(.06,.102,.132)*(minor*.38+major*.84);
        gl_FragColor=vec4(mix(base,night,dark),1.);}`})
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),material))
  return {scene,camera,uniforms}
}
