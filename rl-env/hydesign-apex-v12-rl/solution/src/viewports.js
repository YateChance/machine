import * as THREE from 'three'
import {vec} from './geometry.js'

export function makeViews(renderer,scene,camera,controls,inspection,state){
  const ortho=Array.from({length:3},()=>new THREE.OrthographicCamera(-1,1,1,-1,5,40000))
  const views=[[[0,1,0],[0,0,1]],[[0,0,1],[0,1,0]],[[-1,0,0],[0,1,0]]]
  const scaleScene=new THREE.Scene(),scaleCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1)
  const scalePlane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    depthWrite:false,depthTest:false,transparent:true,uniforms:{span:{value:new THREE.Vector2()}},
    vertexShader:`varying vec2 metric; uniform vec2 span;void main(){metric=position.xy*span;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 metric;float grid(float interval){vec2 line=abs(fract(metric/interval+.5)-.5)*interval/max(fwidth(metric),vec2(.00001));return 1.-min(1.,min(line.x,line.y));}
    void main(){float minor=grid(10.)*(1.-smoothstep(2.,7.,fwidth(metric.x)));gl_FragColor=vec4(.48,.57,.62,minor*.06+grid(50.)*.065+grid(250.)*.10);}`
  }));scaleScene.add(scalePlane)
  const viewport={left:0,top:0,width:innerWidth,height:innerHeight}
  function resize(){
    const docked=!state.lab&&!state.clean
    const compact=innerWidth<1100
    const narrow=innerWidth<=600
    const left=docked&&!narrow?(compact?202:244):0,right=docked&&!narrow?(compact?234:278):0,top=docked?108:0
    const width=Math.max(1,innerWidth-left-right),height=Math.max(1,innerHeight-top-(docked?narrow?242:28:0))
    Object.assign(viewport,{left,top,width,height})
    Object.assign(renderer.domElement.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'})
    renderer.setSize(width,height,false);camera.aspect=width/height
    camera.clearViewOffset()
    if(state.lab&&!state.clean&&state.layout!=='quad')camera.setViewOffset(width,height,0,Math.round(Math.min(54,height*.063)),width,height)
    camera.updateProjectionMatrix();controls.update()
  }
  function render(){
    const {width,height}=viewport
    renderer.info.reset();renderer.autoClear=false
    renderer.setScissorTest(false);renderer.setViewport(0,0,width,height);renderer.clear()
    if(state.layout!=='quad')renderer.render(scene,camera)
    else{
      const bounds=inspection.bounds(),center=bounds.getCenter(vec([])),dims=bounds.getSize(vec([]))
      const half=Math.floor(width/2),high=Math.floor(height/2),aspect=half/high
      const positions=[[0,high],[0,0],[half,0],[half,high]]
      renderer.setScissorTest(true)
      const shadow=inspection.stage.ground,original=shadow.visible
      for(let index=0;index<4;index++){
        const [left,bottom]=positions[index]
        renderer.setViewport(left,bottom,half,high);renderer.setScissor(left,bottom,half,high)
        shadow.visible=index===3
        if(index===3){renderer.render(scene,camera);continue}
        const cam=ortho[index],[[across,vertical,depth],normal]=views[index]
        const extent=Math.max((index===2?dims.z:dims.x)/aspect,index===0?dims.z:dims.y)*.625
        Object.assign(cam,{left:-extent*aspect,right:extent*aspect,top:extent,bottom:-extent})
        cam.up.set(...normal);cam.position.copy(center).addScaledVector(vec([across,vertical,depth]),12500);cam.lookAt(center);cam.updateProjectionMatrix()
        scalePlane.material.uniforms.span.value.set(extent*aspect,extent);renderer.render(scaleScene,scaleCamera);renderer.render(scene,cam)
        const scale=document.querySelector(`[data-scale="${index}"]`)
        if(scale){const mm=[10,50,100,250,500,1000,2000].find(value=>value*high/(2*extent)>32)||2000;scale.style.width=mm*high/(2*extent)+'px';scale.textContent=mm+' mm'}
      }
      shadow.visible=original;renderer.setScissorTest(false);renderer.setViewport(0,0,width,height)
    }
  }
  return {resize,render,viewport,ortho}
}
