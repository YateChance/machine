export function makeViews(renderer,scene,camera,controls,inspection,state){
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
    renderer.render(scene,camera)
  }
  return {resize,render,viewport,ortho:[]}
}
