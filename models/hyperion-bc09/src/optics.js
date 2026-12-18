import * as THREE from 'three'

export function createExhaust(scene, model) {
  const field = new THREE.Group()
  field.name = 'Plasma exhaust · optical only'
  field.userData.isHelper = true
  scene.add(field)
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, vertexShader: `varying vec2 coord;
      void main(){coord=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 coord;
      void main(){
        float axial=coord.x;
        float radius=abs(coord.y*2.-1.);
        float cells=cos(20.*axial+4.*axial*axial);
        float taper=1.-axial*.58;
        float jet=radius/max(.15,taper);
        float core=exp(-7.*jet*jet);
        float shell=exp(-68.*pow(abs(jet-.55-.14*cells),2.));
        float shock=exp(-19.*jet*jet)*pow(.5-.5*cells,4.);
        float alpha=(1.-smoothstep(.06,1.,axial))*(.13*core+.043*shell+.31*shock);
        gl_FragColor=vec4(mix(vec3(.024,.47,1.),vec3(.52,.94,1.),shock),alpha);
      }` })
  const plane = new THREE.PlaneGeometry(30, 12.5).translate(15, 0, 0)
  const jets = [1, 2, 3, 4].map(index => {
    const housing = model.registry.get(`BC09.engine.${index}.rim`).object
    const plume = new THREE.Group()
    field.add(plume)
    for (let layer = 0; layer < 5; layer++) {
      const ribbon = new THREE.Mesh(plane, material)
      ribbon.rotation.x = layer * Math.PI / 5
      plume.add(ribbon)
    }
    return { housing, plume }
  })
  return enabled => {
    field.visible = enabled
    if (!enabled) return
    for (const { housing, plume } of jets) {
      plume.visible = housing.visible
      plume.position.set(18.32, 0, 0).applyMatrix4(housing.matrixWorld)
    }
  }
}

export function createOptics(renderer) {
  const frame = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
  })
  const flare = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const vertexShader = `varying vec2 coord;
    void main(){ coord=uv; gl_Position=vec4(position.xy,0.,1.); }`
  const blueMask = `float blueMask(vec3 color){
    return smoothstep(.14,.54,min(color.b,color.g)-color.r*1.95)*smoothstep(.38,.87,color.b);
  }`
  const uniforms = {
    surface: { value: frame.texture }, depthMap: { value: frame.depthTexture },
    pixel: { value: new THREE.Vector2() }, slope: { value: new THREE.Vector2() },
    clip: { value: new THREE.Vector2() }, glow: { value: true }, streak: { value: flare.texture }
  }
  const scatter = new THREE.ShaderMaterial({
    vertexShader, uniforms, depthTest: false, depthWrite: false,
    fragmentShader: `varying vec2 coord;
    uniform sampler2D surface;
    uniform vec2 pixel;
    ${blueMask}
    void main(){
      float energy=0.;
      for(int offset=-8;offset<=8;offset++){
        float shift=float(offset)*2.;
        float weight=exp(-shift*shift*.014);
        energy+=blueMask(texture2D(surface,coord+vec2(pixel.x*shift,0.)).rgb)*weight;
      }
      gl_FragColor=vec4(energy*.136,0.,0.,1.);
    }`
  })
  const shader = new THREE.ShaderMaterial({
    uniforms, depthWrite: false, depthTest: false,
    vertexShader,
    fragmentShader: `
    varying vec2 coord;
    uniform sampler2D surface,depthMap,streak;
    uniform vec2 pixel,slope,clip;
    uniform bool glow;
    vec3 cameraPoint(vec2 point) {
      float depth=texture2D(depthMap,point).r;
      float distanceZ=clip.x*clip.y/(clip.y-depth*(clip.y-clip.x));
      return vec3((point*2.-1.)*slope,-1.)*distanceZ;
    }
    vec3 gradient(vec3 center,vec2 delta) {
      vec3 ahead=cameraPoint(coord+delta)-center;
      vec3 behind=center-cameraPoint(coord-delta);
      return abs(ahead.z)<abs(behind.z)?ahead:behind;
    }
    float contactShadow(vec3 center,float phase) {
      vec3 horizontal=gradient(center,vec2(pixel.x,0.));
      vec3 vertical=gradient(center,vec2(0.,pixel.y));
      vec3 normal=normalize(cross(horizontal,vertical));
      float unit=max(.0001,-center.z*2.*slope.y*pixel.y);
      float radius=clamp(unit*22.,.16,2.5);
      float obscurance=0.;
      for(int index=0;index<14;index++) {
        float stepSize=(float(index)+1.)/14.;
        float angle=float(index)*2.39996+phase;
        vec2 direction=vec2(cos(angle),sin(angle));
        vec2 offset=round(direction*(1.6+stepSize*stepSize*radius/unit))*pixel;
        vec3 diff=cameraPoint(coord+offset)-center;
        float dist=max(length(diff),.00001);
        float shade=max(dot(normal,diff)/dist-.081,0.);
        obscurance+=shade*(1.-smoothstep(.1,1.12,dist/radius));
      }
      return clamp(1.-obscurance*.133,.29,1.);
    }
    ${blueMask}
    void main() {
      vec3 color=texture2D(surface,coord).rgb;
      float phase=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      bool solid=texture2D(depthMap,coord).r<.999999;
      float strength=blueMask(color);
      vec3 light=vec3(0.);
      if(glow){
        float energy=0.;
        for(int offset=-5;offset<=5;offset++){
          float shift=float(offset)*3.;
          energy+=texture2D(streak,coord+vec2(0.,shift*pixel.y)).r*exp(-shift*shift*.014);
        }
        light=vec3(.011,.55,1.)*energy*.243;
      }
      if(solid){
        float visibility=contactShadow(cameraPoint(coord),phase);
        color*=mix(visibility,1.,strength);
        color=toneMapping(color);
        if(glow)color=mix(color,vec3(.027,.76,1.),strength*.81);
      }
      gl_FragColor=vec4(color+light,1.);
      #include <colorspace_fragment>
    }`
  })
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shader)
  screen.frustumCulled = false
  const orthographic = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const size = new THREE.Vector2()
  return function composite(scene, camera, style) {
    if (renderer.getRenderTarget() || !['pbr_clean', 'clay'].includes(style)) {
      renderer.render(scene, camera)
      return
    }
    renderer.getDrawingBufferSize(size)
    frame.setSize(size.x, size.y)
    flare.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2))
    uniforms.pixel.value.set(1 / size.x, 1 / size.y)
    const slope = Math.tan(camera.fov * Math.PI / 360)
    uniforms.slope.value.set(slope * camera.aspect, slope)
    uniforms.clip.value.set(camera.near, camera.far)
    uniforms.glow.value = style === 'pbr_clean'
    renderer.setRenderTarget(frame)
    renderer.render(scene, camera)
    if (uniforms.glow.value) {
      screen.material = scatter
      renderer.setRenderTarget(flare)
      renderer.render(screen, orthographic)
    }
    screen.material = shader
    renderer.setRenderTarget(null)
    renderer.render(screen, orthographic)
  }
}
