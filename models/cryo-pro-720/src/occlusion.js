import * as THREE from 'three'

export function createOcclusion(renderer) {
  const size = new THREE.Vector2()
  const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) })
  const shader = new THREE.ShaderMaterial({
    uniforms: {
      source: { value: target.texture }, depthMap: { value: target.depthTexture }, resolution: { value: size },
      inverseProjection: { value: new THREE.Matrix4() }, reach: { value: 70 }
    },
    depthWrite: false, depthTest: false,
    vertexShader: `varying vec2 screen;
      void main(){ screen=uv;gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `
      uniform sampler2D source, depthMap;
      uniform vec2 resolution;
      uniform float reach;
      uniform mat4 inverseProjection;
      varying vec2 screen;
      vec3 unprojectAt(vec2 coords){
        float depth=texture2D(depthMap,coords).x;
        vec4 pos=inverseProjection*vec4(coords*2.-1.,depth*2.-1.,1.);
        return pos.xyz/pos.w;
      }
      void main(){
        vec4 sampleColor=texture2D(source,screen);
        float visibility=1.;
        if(texture2D(depthMap,screen).x<.999999){
          vec2 pixel=1./resolution;
          vec3 viewPos=unprojectAt(screen);
          vec3 left=viewPos-unprojectAt(screen-vec2(pixel.x,0.));
          vec3 right=unprojectAt(screen+vec2(pixel.x,0.))-viewPos;
          vec3 below=viewPos-unprojectAt(screen-vec2(0.,pixel.y));
          vec3 above=unprojectAt(screen+vec2(0.,pixel.y))-viewPos;
          vec3 normal=normalize(cross(abs(left.z)<abs(right.z)?left:right,abs(below.z)<abs(above.z)?below:above));
          float spin=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283185;
          float occ=0.;
          float span=min(54.,reach*resolution.y/(-2.*viewPos.z*inverseProjection[1][1]));
          for(int index=0;index<36;index++){
            float stepUnit=(float(index)+1.)/36.;
            float angle=spin+float(index)*2.39996323;
            vec2 delta=vec2(cos(angle),sin(angle))*(1.25+span*stepUnit*stepUnit);
            vec3 toSample=unprojectAt(screen+delta*pixel)-viewPos;
            float distanceToSample=max(length(toSample),.0001);
            float cosine=dot(normal,toSample)/distanceToSample;
            occ+=max(cosine-.065,0.)*(1.-smoothstep(.02,1.,distanceToSample/reach));
          }
          visibility=exp(-4.8*occ/36.);
        }
        gl_FragColor=vec4(sampleColor.rgb*visibility,sampleColor.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shader)
  quad.frustumCulled = false; scene.add(quad)
  return function shade(world, lens, span) {
    renderer.getDrawingBufferSize(size)
    target.setSize(size.x, size.y)
    shader.uniforms.inverseProjection.value.copy(lens.projectionMatrixInverse)
    shader.uniforms.reach.value = Math.min(span * .074, 135)
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(world, lens)
    renderer.setRenderTarget(null); renderer.render(scene, camera)
  }
}
