import * as THREE from 'three'

export function contactPass(renderer){
  const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4,depthTexture:new THREE.DepthTexture(1,1,THREE.UnsignedIntType)})
  const screen=new THREE.Scene(),projection=new THREE.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms={image:{value:target.texture},depth:{value:target.depthTexture},inverseProjection:{value:new THREE.Matrix4()},scale:{value:new THREE.Vector2()}}
  const material=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:`
    varying vec2 coords;
    void main(){coords=uv;gl_Position=vec4(position.xy,0.,1.);}
  `,fragmentShader:`
    varying vec2 coords;
    uniform sampler2D image;
    uniform sampler2D depth;
    uniform mat4 inverseProjection;
    uniform vec2 scale;
    vec3 positionAt(vec2 at){
      vec4 clip=inverseProjection*vec4(at*2.-1.,texture2D(depth,at).r*2.-1.,1.);
      return clip.xyz/clip.w;
    }
    void main(){
      vec4 pixel=texture2D(image,coords);
      vec3 point=positionAt(coords);
      vec3 normal=normalize(cross(dFdx(point),dFdy(point)));
      if(pixel.a<.001){gl_FragColor=vec4(0.);return;}
      float angle=6.2831853*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      float occ=0.;
      for(int index=0;index<24;index++){
        float ring=(float(index)+.5)/24.;
        float radius=.36+ring*ring*13.;
        vec2 offset=vec2(cos(angle),sin(angle))*radius*scale/max(2.,-point.z);
        vec3 delta=positionAt(coords+offset)-point;
        float dist=length(delta);
        occ+=max(0.,dot(normal,delta)/max(.0001,dist)-.073)*(1.-smoothstep(1.,15.,dist));
        angle+=2.399963;
      }
      vec3 color=pixel.rgb/max(.001,pixel.a)*exp(-occ*.152);
      gl_FragColor=vec4(color,pixel.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb=mix(vec3(dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722))),gl_FragColor.rgb,1.15)*gl_FragColor.a;
    }
  `})
  screen.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),material))
  return (scene,camera)=>{
    const size=renderer.getDrawingBufferSize(new THREE.Vector2())
    target.setSize(size.x,size.y);uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse)
    uniforms.scale.value.set(camera.projectionMatrix.elements[0]/2,camera.projectionMatrix.elements[5]/2)
    renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(screen,projection)
  }
}
