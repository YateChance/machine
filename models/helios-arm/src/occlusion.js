import * as THREE from 'three'
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js'

export function contactPass(renderer) {
  const buffer=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4,depthTexture:new THREE.DepthTexture(1,1)})
  const pixel=new THREE.Vector2(),size=new THREE.Vector2(),clip=new THREE.Vector2()
  const shader=new THREE.ShaderMaterial({
    uniforms:{beauty:{value:buffer.texture},depthTex:{value:buffer.depthTexture},pixel:{value:pixel},clip:{value:clip},projection:{value:new THREE.Vector2()}},
    depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 at;
      uniform sampler2D beauty,depthTex;
      uniform vec2 pixel,clip,projection;
      vec3 positionAt(vec2 point){
        float distanceZ=clip.x*clip.y/(clip.y-texture2D(depthTex,point).r*(clip.y-clip.x));
        return vec3((2.*point-1.)*projection,-1.)*distanceZ;
      }
      void main(){
        vec4 color=texture2D(beauty,at);
        vec3 center=positionAt(at);
        if(-center.z<clip.y*.995){
          vec3 normal=normalize(cross(dFdx(center),dFdy(center)));
          float shade=0.;
          float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
          float px=2.*projection.y*pixel.y*(-center.z);
          for(int index=0;index<32;index++){
            float angle=float(index)*2.39996+noise*6.283;
            float fraction=(float(index)+noise)/32.;
            vec2 sampleAt=at+pixel*vec2(cos(angle),sin(angle))*(1.7+fraction*fraction*min(110.,47./px));
            vec3 delta=positionAt(sampleAt)-center;
            float span=length(delta);
            shade+=max(0.,(dot(delta,normal)-.13)/max(.12,span)-.045)*(1.-smoothstep(7.,60.,span));
          }
          color.rgb*=max(.16,exp(-shade*.178));
          color.rgb*=1.+(noise-.5)*.018;
        }
        gl_FragColor=color;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const quad=new FullScreenQuad(shader)
  return (scene,camera)=>{
    renderer.getDrawingBufferSize(size)
    buffer.setSize(size.x,size.y)
    pixel.set(1/size.x,1/size.y)
    clip.set(camera.near,camera.far)
    shader.uniforms.projection.value.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5])
    renderer.setRenderTarget(buffer)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    quad.render(renderer)
  }
}
