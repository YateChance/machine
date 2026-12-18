import * as THREE from 'three'
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js'

export function contactPass(renderer) {
  const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4,depthTexture:new THREE.DepthTexture(1,1,THREE.UnsignedIntType)})
  const uniforms={image:{value:target.texture},depth:{value:target.depthTexture},pixel:{value:new THREE.Vector2()},lens:{value:new THREE.Vector2()},distances:{value:new THREE.Vector2()},radius:{value:29}}
  const quad=new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms,blending:THREE.NoBlending,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 coords;
      void main(){coords=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`uniform sampler2D image,depth;
      uniform vec2 pixel,lens,distances;
      uniform float radius;
      varying vec2 coords;
      vec3 locationAt(vec2 sampleCoord){
        float fraction=texture2D(depth,sampleCoord).x;
        float span=distances.x*distances.y/(distances.y-fraction*(distances.y-distances.x));
        return vec3((2.*sampleCoord-1.)*lens,-1.)*span;
      }
      vec3 slope(vec3 center,vec2 shift){
        vec3 next=locationAt(coords+shift)-center;
        vec3 prev=center-locationAt(coords-shift);
        return abs(next.z)<abs(prev.z)?next:prev;
      }
      float obscurance(vec3 center){
        vec3 horizontal=slope(center,vec2(pixel.x,0.)),vertical=slope(center,vec2(0.,pixel.y));
        vec3 normal=normalize(cross(horizontal,vertical));
        vec2 offset=radius/(-2.*lens*center.z);
        float angle=fract(dot(gl_FragCoord.xy,vec2(.75488,.56984)))*1.5;
        vec2 direction=vec2(sin(angle),cos(angle));
        mat2 golden=mat2(-.7373689,.6754903,-.6754903,-.7373689);
        float sum=0.;
        for(int sampleId=0;sampleId<32;sampleId++) {
          float weight=(float(sampleId)+.5)/32.;
          vec3 delta=locationAt(coords+direction*offset*(.035+.965*weight*weight))-center;
          float gap=length(delta);
          sum+=max(dot(normal,delta)-.15,0.)/(gap+.05)*(1.-smoothstep(.08*radius,radius*1.5,gap));
          direction=golden*direction;
        }
        return clamp(1.-sum*.118,.26,1.);
      }
      void main(){
        vec4 sampleColor=texture2D(image,coords);
        vec3 point=locationAt(coords);
        float ambient=point.z < -distances.y*.95?1.:obscurance(point);
        gl_FragColor=vec4(sampleColor.rgb/max(.001,sampleColor.a)*ambient,sampleColor.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb*=gl_FragColor.a;
      }`
  }))
  const size=new THREE.Vector2()
  return (scene,camera)=>{
    renderer.getDrawingBufferSize(size)
    target.setSize(size.x,size.y)
    const slope=Math.tan(camera.fov*Math.PI/360)
    uniforms.pixel.value.set(1/size.x,1/size.y)
    uniforms.lens.value.set(slope*camera.aspect,slope)
    uniforms.distances.value.set(camera.near,camera.far)
    uniforms.radius.value=THREE.MathUtils.clamp(camera.position.length()*.018,10,40)
    renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera)
    renderer.setRenderTarget(null);quad.render(renderer)
  }
}
