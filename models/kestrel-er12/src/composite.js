import * as THREE from 'three'

const vertexShader = `
varying vec2 screen;
void main() {
  screen = uv;
  gl_Position = vec4(position.xy,0.,1.);
}`

const fragmentShader = `
varying vec2 screen;
uniform sampler2D radiance;
uniform sampler2D depths;
uniform mat4 inverseCamera;
uniform mat4 toWorld;
uniform vec2 texel;
uniform float lightTheme;
uniform float contact;
uniform float diagnostic;
uniform float lens;
float hash(vec2 uv) {return fract(52.982 * fract(0.06711*uv.x+0.005837*uv.y));}
vec3 viewPoint(vec2 uv) {
  float depth=texture2D(depths,uv).r;
  vec4 result=inverseCamera*vec4(uv*2.-1.,depth*2.-1.,1.);
  return result.xyz/result.w;
}
vec3 bestDerivative(vec2 delta,vec3 center){
  vec3 forward=viewPoint(screen+delta)-center;
  vec3 backward=center-viewPoint(screen-delta);
  return abs(forward.z)<abs(backward.z)?forward:backward;
}
float cavity(vec3 position,float seed){
  vec3 slopeX=bestDerivative(vec2(texel.x,0.),position);
  vec3 slopeY=bestDerivative(vec2(0.,texel.y),position);
  vec3 normal=normalize(cross(slopeX,slopeY));
  float reach=clamp(-position.z*0.025,5.,25.);
  float radius=clamp(reach*lens/-position.z,8.,98.);
  float sum=0.;
  float phase=seed*6.283185;
  vec2 spiral=vec2(cos(phase),sin(phase));
  for(int sampleIndex=0;sampleIndex<32;sampleIndex++) {
    float fraction=(float(sampleIndex)+.65)/32.;
    vec2 uv=screen+round(spiral*(1.3+radius*fraction*fraction))*texel;
    vec3 delta=viewPoint(uv)-position;
    float lengthSq=max(dot(delta,delta),.00001);
    sum+=max(0.,dot(normal,delta)*inversesqrt(lengthSq)-.068) * max(0.,1.-lengthSq/(reach*reach));
    spiral=mat2(-.73737,.67549,-.67549,-.73737)*spiral;
  }
  return exp(-sum*.111);
}
vec3 studioFloor(vec3 position) {
  vec2 delta=(screen-vec2(.52,.38))*vec2(1.25,1.);
  float backdrop=exp(-dot(delta,delta)*3.15);
  float floorLight=1.-smoothstep(.0,.52,screen.y);
  vec3 dark=vec3(.098,.098,.101)+vec3(.137,.135,.13)*backdrop + floorLight*vec3(.056,.054,.052);
  vec3 light=vec3(.768,.78,.795) + vec3(.17)*backdrop + .038*floorLight;
  vec3 ray=mat3(toWorld)*position;
  vec3 origin=toWorld[3].xyz;
  float attenuation=1.;
  if(ray.y<-.001 && origin.y>0. && contact>0.) {
    vec2 point=(origin-ray*(origin.y/ray.y)).xz-vec2(353.,0.);
    vec2 box=abs(point)-vec2(265.,50.);
    float distance=max(0.,length(max(box,0.))+min(max(box.x,box.y),0.)-15.);
    float spread=length((point-vec2(29.,-21.))/vec2(350.,118.));
    float shadow=.44*exp(-distance*.32)+.16*exp(-distance*.052)+.24*exp(-spread*spread*1.65);
    attenuation=1.-contact*shadow;
  }
  return mix(dark,light,lightTheme)*attenuation;
}
void main(){
  vec3 center=viewPoint(screen);
  float seed=hash(gl_FragCoord.xy);
  vec4 hdr=texture2D(radiance,screen);
  float coverage=hdr.a;
  vec3 background=studioFloor(center);
  if(coverage<.00001) {
    gl_FragColor=vec4(background+(seed-.5)*.009,1.);
    return;
  }
  vec3 color=hdr.rgb/coverage;
  if(diagnostic<.5) {
    if(coverage>.99) color*=cavity(center,seed);
    vec2 halo=vec2(1.,0.);
    vec3 bloom=vec3(0.);
    float glowRadius=clamp(-.45*lens/center.z,4.,14.);
    for(int sampleIndex=0;sampleIndex<32;sampleIndex++) {
      vec3 nearby=texture2D(radiance,screen+halo*texel*(1.5+float(sampleIndex)*glowRadius/32.)).rgb;
      bloom+=max(vec3(0.),nearby-vec3(.84))*smoothstep(.3,.9,nearby.b-nearby.r);
      halo=mat2(-.73737,.67549,-.67549,-.73737)*halo;
    }
    color+=bloom*vec3(.002,.006,.007);
  }
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb=mix(background,gl_FragColor.rgb,coverage)+(seed-.5)*.008;
}`

export function compositor(renderer) {
  const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4,depthTexture:new THREE.DepthTexture(1,1,THREE.UnsignedIntType)})
  const uniforms={radiance:{value:target.texture},depths:{value:target.depthTexture},inverseCamera:{value:null},toWorld:{value:null},
    texel:{value:new THREE.Vector2()},contact:{value:1},lightTheme:{value:0},diagnostic:{value:0},lens:{value:1}}
  const scene=new THREE.Scene(), camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1)
  const shader=new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthWrite:false,depthTest:false})
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),shader))
  return (world,eye,{theme,style,contact})=>{
    const {width,height}=renderer.domElement
    target.setSize(width,height)
    uniforms.texel.value.set(1/width,1/height)
    uniforms.lightTheme.value=Number(theme==='light_study')
    uniforms.diagnostic.value=Number(style==='zebra'||style==='matcap')
    uniforms.contact.value=contact
    uniforms.lens.value=height*eye.projectionMatrix.elements[5]*.5
    uniforms.inverseCamera.value=eye.projectionMatrixInverse
    uniforms.toWorld.value=eye.matrixWorld
    renderer.info.reset()
    renderer.setRenderTarget(target)
    renderer.render(world,eye)
    renderer.setRenderTarget(null)
    renderer.render(scene,camera)
  }
}
