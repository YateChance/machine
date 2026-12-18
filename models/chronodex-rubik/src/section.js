import * as THREE from 'three'
import {exclusions} from './assembly.js'
import {axis,unit} from './geometry.js'

export class Section {
  constructor(studio){
    this.studio=studio;this.group=new THREE.Group();this.group.visible=false
    studio.scene.add(this.group)
    this.masks=[THREE.BackSide,THREE.FrontSide].map((side,index)=>{
      const step=index===0?THREE.IncrementWrapStencilOp:THREE.DecrementWrapStencilOp
      return new THREE.MeshBasicMaterial({side,depthTest:false,depthWrite:false,colorWrite:false,clippingPlanes:[studio.activePlane],stencilWrite:true,stencilFunc:THREE.AlwaysStencilFunc,stencilFail:step,stencilZFail:step,stencilZPass:step})
    })
    const hatch=new THREE.ShaderMaterial({side:THREE.DoubleSide,stencilWrite:true,stencilRef:0,stencilFunc:THREE.NotEqualStencilFunc,stencilZPass:THREE.ReplaceStencilOp,
      vertexShader:`varying vec2 coord;void main(){coord=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 coord;void main(){float stripe=step(.79,fract((coord.x+coord.y)*.385));gl_FragColor=vec4(mix(vec3(.99,.69,.25),vec3(.38,.21,.065),stripe),1.);}`})
    this.cap=new THREE.Mesh(new THREE.PlaneGeometry(1100,1100),hatch)
    this.cap.renderOrder=-1;this.cap.onAfterRender=renderer=>renderer.clearStencil();this.group.add(this.cap)
    this.parts=[]
  }
  apply(state){
    this.group.visible=state.mode==='section'
    if(!this.group.visible)return
    const {model,activePlane}=this.studio,{direction,offset,exclude}=state.section
    activePlane.normal.fromArray(unit[direction]).negate();activePlane.constant=offset
    this.cap.position.fromArray(unit[direction]).multiplyScalar(offset);this.cap.rotation.set(...axis[direction])
    if(!this.parts.length){
      for(const solid of model.meshes){
        const masks=this.masks.map((material,index)=>{
          const proxy=new THREE.Mesh(solid.geometry,material)
          proxy.matrixAutoUpdate=false;proxy.renderOrder=-3+index;this.group.add(proxy);return proxy
        })
        this.parts.push({solid,masks,record:model.parts.get(solid.userData.id)})
      }
    }
    model.root.updateMatrixWorld(true)
    for(const {solid,masks,record} of this.parts){
      const cut=!(exclude&&exclusions.has(record.meta.category))&&record.item.visible
      for(const proxy of masks){
        proxy.visible=cut;proxy.matrix.copy(solid.matrixWorld);proxy.matrixWorldNeedsUpdate=true
      }
    }
  }
}
