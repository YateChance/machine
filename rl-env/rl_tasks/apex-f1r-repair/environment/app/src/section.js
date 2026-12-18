import * as THREE from 'three'

export function sectionCap(scene,clip) {
  const passes=new THREE.Group(),bounds=new THREE.Box3(),cache=new WeakMap()
  passes.name='Section stencil';passes.renderOrder=-2;passes.userData.isHelper=true
  const masks=[THREE.BackSide,THREE.FrontSide].map((side,index)=>{
    const operation=index?THREE.DecrementWrapStencilOp:THREE.IncrementWrapStencilOp
    return new THREE.MeshBasicMaterial({side,clippingPlanes:[clip],colorWrite:false,depthWrite:false,depthTest:false,
      stencilWrite:true,stencilFunc:THREE.AlwaysStencilFunc,stencilFail:operation,stencilZFail:operation,stencilZPass:operation})
  })
  const hatch=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,stencilWrite:true,stencilFunc:THREE.NotEqualStencilFunc,stencilRef:0,
    stencilFail:THREE.ReplaceStencilOp,stencilZFail:THREE.ReplaceStencilOp,stencilZPass:THREE.ReplaceStencilOp,
    vertexShader:`varying vec2 sheet;
      void main(){sheet=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 sheet;
      void main(){
        float phase=(sheet.x+sheet.y)/27.;
        float width=clamp(fwidth(phase)*.5,.002,.23);
        float gap=abs(fract(phase)-.5);
        float amount=smoothstep(.09-width,.09+width,gap);
        gl_FragColor=vec4(mix(vec3(.14,.036,.023),vec3(.92,.27,.145),amount),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const surface=new THREE.Mesh(new THREE.PlaneGeometry(16000,16000),hatch)
  surface.userData.isHelper=true;surface.renderOrder=1
  passes.add(surface);scene.add(passes)
  const forward=new THREE.Vector3(0,0,1)
  function register(node) {
    const proxies=masks.map(mask=>{
      const primitive=node.isInstancedMesh?new THREE.InstancedMesh(node.geometry,mask,0):new THREE.Mesh(node.geometry,mask)
      if (node.isInstancedMesh) {primitive.instanceMatrix=node.instanceMatrix;primitive.count=node.count}
      primitive.userData.isHelper=true;primitive.matrixAutoUpdate=false;primitive.frustumCulled=false
      passes.add(primitive)
      return primitive
    })
    cache.set(node,proxies)
    return proxies
  }
  return (enabled,meshes)=>{
    passes.visible=enabled
    if (!enabled) return
    clip.coplanarPoint(surface.position);surface.quaternion.setFromUnitVectors(forward,clip.normal)
    for (const child of passes.children) if (child!==surface) child.visible=false
    for (const {node,part} of meshes) {
      if (!part.object.visible||!node.visible||!node.material.clippingPlanes?.includes(clip)) continue
      const stock=node.isInstancedMesh?node:node.geometry
      if (!stock.boundingBox) stock.computeBoundingBox()
      if (!bounds.copy(stock.boundingBox).applyMatrix4(node.matrixWorld).intersectsPlane(clip)) continue
      for (const proxy of cache.get(node)??register(node)) {
        proxy.visible=true;proxy.matrix.copy(node.matrixWorld);proxy.matrixWorldNeedsUpdate=true
      }
    }
  }
}
