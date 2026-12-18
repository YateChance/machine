import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

export function occlusion(renderer,camera) {
  const depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedInt248Type)
  depthTexture.format=THREE.DepthStencilFormat
  const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthTexture,stencilBuffer:true,samples:4})
  const uniforms={
    colorBuffer:{value:target.texture},depthBuffer:{value:target.depthTexture},
    resolution:{value:new THREE.Vector2()},projectionInverse:{value:camera.projectionMatrixInverse},
    worldRadius:{value:85},strength:{value:1}
  }
  const quad=new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 coordinates;
      void main(){ coordinates=uv;gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:`varying vec2 coordinates;
      uniform sampler2D colorBuffer,depthBuffer;
      uniform vec2 resolution;
      uniform mat4 projectionInverse;
      uniform float worldRadius,strength;
      vec3 viewAt(vec2 uv) {
        vec4 homogeneous=projectionInverse*vec4(uv*2.-1.,texture2D(depthBuffer,uv).r*2.-1.,1.);
        return homogeneous.xyz/homogeneous.w;
      }
      float randomValue(vec2 v) {return fract(52.982*fract(dot(v,vec2(.06711,.005837))));}
      void main() {
        vec2 uv=coordinates,texel=1./resolution;
        vec3 point=viewAt(uv);
        vec3 dx=viewAt(uv+vec2(texel.x,0.))-point, dx2=point-viewAt(uv-vec2(texel.x,0.));
        vec3 dy=viewAt(uv+vec2(0.,texel.y))-point, dy2=point-viewAt(uv-vec2(0.,texel.y));
        vec3 normal=normalize(cross(abs(dx.z)<abs(dx2.z)?dx:dx2,abs(dy.z)<abs(dy2.z)?dy:dy2));
        float radius=clamp(worldRadius*resolution.y/(-2.*point.z*projectionInverse[1][1]),3.,135.);
        float seed=randomValue(gl_FragCoord.xy);
        float theta=6.283185*seed;
        vec2 direction=vec2(cos(theta),sin(theta));
        float visibility=0.;
        for(int index=0;index<42;index++){
          float portion=(float(index)+.5+seed)/42.;
          vec2 pixel=round(direction*(1.5+radius*portion*portion));
          vec3 offset=viewAt(uv+pixel*texel)-point;
          float distanceToPoint=max(.001,length(offset));
          float falloff=1.-smoothstep(worldRadius*.18,worldRadius*1.7,distanceToPoint);
          visibility+=max(dot(normal,offset)/distanceToPoint-.11,0.)*falloff;
          direction=mat2(-.73737,.67549,-.67549,-.73737)*direction;
        }
        vec3 color=texture2D(colorBuffer,uv).rgb;
        color*=exp(-strength*visibility*.155);
        color*=1.-.155*smoothstep(.12,.71,length(uv-.5));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  return (scene,distance,style)=>{
    const dimensions=renderer.getDrawingBufferSize(uniforms.resolution.value)
    target.setSize(dimensions.x,dimensions.y)
    uniforms.worldRadius.value=THREE.MathUtils.clamp(distance*.028,21,153)
    uniforms.strength.value=style==='clay'?1.28:1.03
    renderer.setRenderTarget(target);renderer.render(scene,camera)
    renderer.setRenderTarget(null);quad.render(renderer)
  }
}
