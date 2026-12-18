import { createModel } from './model.js'
import { Viewport } from './viewport/viewport.js'
import { InspectionTray } from './assembly/tray.js'
import { Workbench } from './ui/workbench.js'
import { initialPattern, undo } from './kinematics/cube.js'
import { clamp } from './assembly/state-machine.js'
import { digits } from './spec/bom-schema.js'

export class App {
  mode = 'motion'
  manualClock = false
  zero = false
  busy = false
  constructor(textures) {
    this.model = createModel(textures)
    this.view = new Viewport(document.querySelector('#cad-canvas'),this.model)
    this.view.tray = new InspectionTray(this.view)
    this.ui = new Workbench(this)
    this.view.resize()
    this.view.cameraPreset('iso')
    this.inputs()
    this.refresh()
    let previous=performance.now()
    const tick=now=>{
      const dt=Math.min(.08,(now-previous)/1000)
      previous=now
      const {study}=this.model
      if (this.mode==='motion' && study.running && !this.manualClock && dt>0) {
        study.advance(dt*study.speed)
        this.view.dirty=true
      }
      if(this.view.dirty) this.paint()
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
  paint() {
    this.view.draw()
    this.ui.overlay()
  }
  refresh() {
    this.view.finish.all()
    this.ui.render()
    this.paint()
  }
  setMode(mode) {
    if(this.busy) return false
    const {view,model}=this, {study}=model
    if(mode==='exploded') return this.setExplode(view.factor || .55)
    if(mode==='section') return this.setSection({enabled:true})
    if(!['motion','assembly','disassemble','quad'].includes(mode)) throw Error('Unknown mode '+mode)
    if(view.clean && mode!=='motion') this.setCleanLabView(false)
    if(this.zero) this.restorePose()
    view.tray.enabled=mode==='disassemble'
    view.section.set({enabled:false})
    view.factor=0
    view.flat=false
    view.quad=mode==='quad'
    view.layout.apply()
    this.mode=mode
    if(mode==='motion') {
      if(study.holding) study.check()
      view.style='pbr_clean'
    } else view.style='pbr_edges'
    view.cameraPreset(view.clean?'lab':'iso')
    this.refresh()
    return true
  }
  setCleanLabView(enabled) {
    if(enabled===this.view.clean) return
    if(enabled && this.mode!=='motion') this.setMode('motion')
    const {view}=this
    view.clean=enabled
    view.style='pbr_clean'
    view.finish.hover=''
    document.body.classList.toggle('clean',enabled)
    document.body.classList.remove('awake')
    view.resize()
    view.cameraPreset(enabled?'lab':'iso')
    this.refresh()
  }
  setExplode(amount,scope='ALL') {
    const {view}=this
    if(this.mode!=='exploded') {
      this.setMode('assembly')
      this.mode='exploded'
      view.finish.selected=''
    }
    view.flat=false
    view.scope=scope
    view.factor=clamp(amount)
    view.layout.apply()
    view.layout.fit()
    this.refresh()
  }
  setFlatLayCatalog(enabled) {
    const {view}=this
    if(this.mode!=='exploded') this.setExplode(0)
    view.flat=enabled
    view.layout.apply()
    view.layout.fit()
    this.refresh()
  }
  setSection(options) {
    if(!options.enabled && options.enabled!==undefined) return this.setMode('assembly')
    if(this.mode!=='section') {
      this.setMode('assembly')
      this.mode='section'
      this.view.frame([0,-12,0],[.29,.26,1],Math.max(267,430/this.view.camera.aspect),16)
    }
    this.view.section.set({...options,enabled:true})
    this.refresh()
  }
  restorePose() {
    this.model.study.preset=this.lastPreset || 'manual'
    this.model.study.pose()
    this.zero=false
  }
  setMotionPreset(name) {
    const {study}=this.model
    if(this.mode!=='motion') this.setMode('motion')
    if(name==='solve' || name==='scramble') return this.triggerCubeMove(name)
    study.setPreset(({rubik_auto:'auto',rubik_loop:'auto',single_hand:'auto',rubik_manual:'manual'})[name]||name)
    this.refresh()
  }
  triggerCubeMove(code) {
    if (this.mode!=='motion') this.setMode('motion')
    const {study,cube}=this.model
    let commands=[code]
    if(code==='solve') {
      study.queue=[]
      commands=undo([...cube.history,...(cube.active?[cube.active.move]:[])])
    } else if(code==='scramble') {
      commands=[]
      while(commands.length<12) {
        const letter='URFLD'[Math.floor(Math.random()*5)]
        if (letter!==commands.at(-1)?.[0]) commands.push(letter+(Math.random()<.5 ? "'":''))
      }
    }
    const ok=study.enqueue(commands)
    if(!ok) this.ui.toast('传动链断开，请先装回缺件')
    study.pose()
    this.refresh()
    return ok
  }
  select(id,reveal=false) {
    const {view,ui,model}=this
    view.finish.mark('selected',id)
    if(id && reveal) {
      ui.expanded.add(model.state.get(id).sub)
      ui.query=''
      document.getElementById('query').value=''
    }
    ui.tree()
    ui.details()
    if (view.tray.enabled) view.tray.refresh(id)
    if(reveal) document.querySelector('.leaf.selected')?.scrollIntoView({block:'nearest'})
    view.dirty=true
  }
  async operate(steps,install,instant=false) {
    if(this.busy || !steps.length) return false
    const {state}=this.model, {view}=this
    if(this.mode!=='disassemble') this.setMode('disassemble')
    this.busy=true
    try {
      for (const [index,id] of steps.entries()) {
        const part=state.get(id)
        if (install ? !state.ready(id) : state.locks(id).length>0) return false
        if(!instant && (steps.length<=20 || index<3 || index===steps.length-1)) await view.tray.animate(part,install,steps.length>1)
        if(install) state.install(id)
        else state.remove(id)
        view.finish.refresh(part)
      }
      view.finish.selected=install ? state.tray.at(-1)||steps.at(-1):steps.at(-1)
      this.ui.trayPage=0
      this.refresh()
      return true
    } finally {this.busy=false}
  }
  disassemblePart(id,{autoPrerequisites=false,instant=false}={}) {
    const {state}=this.model, {finish}=this.view
    if(this.mode!=='disassemble') this.setMode('disassemble')
    if(!state.get(id).installed) return false
    const locks=state.locks(id)
    if(!autoPrerequisites && locks.length) {
      this.select(id)
      this.ui.toast(`锁止中 · 需先拆卸 ${state.get(locks[0]).meta.nameZh}${locks.length>1?' 等 '+locks.length+' 件':''}`)
      clearInterval(this.flashing)
      let remaining=6
      finish.blocked=locks
      finish.all()
      this.flashing=setInterval(()=>{
        finish.blocked=--remaining%2 ? locks:[]
        finish.all()
        if(!remaining) clearInterval(this.flashing)
      },175)
      return false
    }
    return this.operate(state.plan(id),false,instant)
  }
  async action(command) {
    const [name,value]=command.split(':')
    const {view,ui,model}=this, {bom,state,study,cube}=model, {finish}=view
    const chosen=finish.selected, id=value || chosen
    if(this.busy) return
    switch(name) {
      case 'drawer':
        document.body.dataset.drawer=document.body.dataset.drawer===value ? '' : value || ''
        return
      case 'mode':document.body.dataset.drawer='';return this.setMode(value)
      case 'clean':document.body.dataset.drawer='';return this.setCleanLabView(!view.clean)
      case 'camera': return this.change('camera',value)
      case 'frame':case 'fit':case 'home':
        view.orthoZoom=1
        if(view.flat) view.layout.apply()
        else view.layout.fit()
        break
      case 'in':case 'out':view.camera.position.lerp(view.controls.target,name==='in' ? .19:-.24);view.controls.update();break
      case 'labels':ui.labels=!ui.labels;break
      case 'lines':view.lines=!view.lines;view.layout.guides.visible=view.lines;break
      case 'toggle':if(ui.expanded.has(value)) ui.expanded.delete(value);else ui.expanded.add(value);return ui.tree()
      case 'collapse':ui.expanded.clear();return ui.tree()
      case 'root':ui.expanded=ui.expanded.size?new Set():new Set(bom.groups.map(group=>group.id));return ui.tree()
      case 'select':return this.select(value)
      case 'clear':return this.select('')
      case 'eye': {
        const items=bom.groups.find(group=>group.id===id)?.items||[state.get(id)]
        const hide=!items.every(part=>part.hidden)
        items.forEach(part=>{part.hidden=hide});break
      }
      case 'isolateGroup':case 'only':case 'ghost': {
        if(finish.isolated && !value && name!=='ghost') {finish.isolated='';break}
        if(!id) return ui.toast('请先选择一个零件')
        if(name==='ghost') state.get(id).xray=!state.get(id).xray
        else finish.isolated=finish.isolated===id?'':name==='isolateGroup'?state.get(id).sub:id
        break
      }
      case 'show':for(const part of bom.parts.values()) part.hidden=part.xray=false;finish.isolated='';break
      case 'play':
        if(!study.running && !study.queue.length && !cube.active && study.holding) study.setPreset('auto')
        else study.running=!study.running && (!study.holding || study.check())
        break
      case 'next':
        if(study.holding && !cube.active && !study.start()) return this.triggerCubeMove('U')
        study.advance(study.holding ? study.duration-study.elapsed:.125);study.running=false;break
      case 'resetStudy':study.reset(initialPattern);study.setPreset('auto');break
      case 'auto':return this.setMotionPreset(study.auto?'manual':'auto')
      case 'move':return this.triggerCubeMove(value)
      case 'shuffle':case 'solve':return this.triggerCubeMove(name==='solve'?'solve':'scramble')
      case 'stage':return this.setExplode([.18,.42,.65,.85,1][Number(value)],view.scope)
      case 'catalog':return this.setFlatLayCatalog(!view.flat)
      case 'zero':case 'freeze':
        if(name==='zero' && !this.zero) {this.lastPreset=study.preset;study.preset='open_rest';study.pose();this.zero=true}
        if(name==='freeze' && this.zero) this.restorePose()
        return this.setExplode(view.factor,view.scope)
      case 'axis':return this.setSection({axis:value,offset_mm:0})
      case 'exclude':return this.setSection({excludeFasteners:!view.section.config.excludeFasteners})
      case 'removeAuto':return this.disassemblePart(chosen,{autoPrerequisites:true})
      case 'removeStep':case 'removeAll':case 'installStep':case 'assemble':return this.api()[({removeStep:'disassembleStep',removeAll:'disassembleAll',installStep:'reassembleStep',assemble:'assembleAll'})[name]]()
      case 'prevTray':case 'nextTray':ui.trayPage+=name==='prevTray'?-1:1;return ui.tray()
      case 'repair':this.setMode('disassemble');return this.select(state.tray.at(-1),true)
      case 'install':
        if(!state.ready(id)) return ui.toast('请先装回相应的母体零件')
        return this.operate([id],true)
      case 'resetMode':
        if(this.mode==='motion') return this.action('resetStudy')
        if(this.mode==='section') return this.setSection({axis:'z',offset_mm:0,excludeFasteners:true})
        if(this.mode==='exploded') return this.setExplode(.55)
        this.select('');return this.action('home')
    }
    this.refresh()
    if(this.mode==='section') this.setSection(view.section.config)
  }
  change(id,value) {
    if(id==='style' || id==='render') {this.view.style=value;this.refresh()}
    if(id==='camera') {this.view.cameraPreset(value);this.ui.render()}
    if(id==='preset') this.setMotionPreset(value)
    if(id==='speed') this.model.study.speed=Number(value)
    if(id==='scope') this.setExplode(this.view.factor,value)
  }
  slide(id,value) {
    if(id==='factor') {
      this.view.factor=value/100
      this.view.layout.apply();this.view.layout.fit();this.view.finish.all();this.ui.updateFactor()
    }
    if(id==='offset') {
      this.view.section.set({offset_mm:value})
      document.getElementById('offsetText').textContent=value+' mm'
      this.view.dirty=true
    }
  }
  inputs() {
    const {view,model}=this,canvas=view.renderer.domElement
    let start,hoverAt=0,timeout
    window.addEventListener('resize',()=>{
      view.resize()
      if (view.clean) view.cameraPreset('lab')
      else view.layout.fit()
      this.ui.tray()
    })
    canvas.addEventListener('pointerdown',event=>{start=[event.clientX,event.clientY]})
    canvas.addEventListener('pointermove',event=>{
      if(view.clean) {
        document.body.classList.add('awake')
        clearTimeout(timeout)
        timeout=setTimeout(()=>document.body.classList.remove('awake'),1500)
        return
      }
      if(event.buttons || performance.now()-hoverAt<50) return
      hoverAt=performance.now()
      const id=view.finish.pick(event)
      canvas.style.cursor=id?'pointer':'grab'
      view.finish.mark('hover',id)
    })
    canvas.addEventListener('pointerleave',()=>view.finish.mark('hover',''))
    canvas.addEventListener('pointerup',event=>{
      if(!start || view.clean || event.button!==0 || Math.hypot(event.clientX-start[0],event.clientY-start[1])>4) return
      const id=view.finish.pick(event)
      if (view.tray.enabled && view.tray.target && view.finish.raycaster.intersectObject(view.tray.ghost,true).length) {
        this.operate([view.tray.target],true);return
      }
      this.select(id,true)
      if (id && this.mode==='disassemble') this.disassemblePart(id)
    })
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape') {
        document.body.dataset.drawer=''
        if(view.clean) this.setCleanLabView(false)
        else this.select('')
        return
      }
      if(['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)) return
      if (event.key==='/') {
        event.preventDefault()
        if (window.innerWidth<=920) document.body.dataset.drawer='left'
        document.getElementById('query').focus()
      }
      if (event.code==='Space' && this.mode==='motion') {event.preventDefault();this.action('play')}
      if(event.key==='f') this.action('fit')
      if(event.key==='c') this.action('clean')
    })
    document.addEventListener('click',event=>{
      const timeline=event.target.closest('#scrub')
      if(!timeline || !model.study.holding) return
      const {study,cube}=model
      if(!cube.active && !study.start()) return
      const bounds=timeline.getBoundingClientRect()
      study.elapsed=0;study.running=false
      study.advance(study.duration*clamp((event.clientX-bounds.left)/bounds.width))
      this.paint()
    })
  }
  diagnostics() {
    const {model,view}=this
    const result=model.diagnostics()
    const render=view.renderer.info.render
    return {...result,drawCalls:render.calls,renderedTriangles:render.triangles,mode:this.mode,
      viewports:view.quad?4:1,sectionTriangles:view.section.cap?.geometry.attributes.position.count/3||0,
      contextLost:view.renderer.getContext().isContextLost(),ghost:view.tray.target,scope:view.scope,explode:view.factor,
      cube:model.cube.state(),phase:model.study.phaseName,blocked:model.study.fault,playing:model.study.running && this.mode==='motion'}
  }
  api() {
    const {model,view}=this,{study,state,bom,cube}=model
    return {
      getBOMSummary:()=>bom.summary(), getBOM:()=>[...bom.parts.values()].map(part=>({...part.meta,installed:part.installed})),
      getCubeState:()=>cube.state(), selectPart:id=>{this.select(id,true);this.paint()},
      setMode:mode=>this.setMode(mode), setRenderStyle:style=>this.change('style',style),
      setCleanLabView:enabled=>this.setCleanLabView(enabled),
      setViewportLayout:layout=>this.setMode(layout==='quad'?'quad':this.mode==='quad'?'assembly':this.mode),
      setCameraPreset:name=>{view.cameraPreset(name);this.ui.render();this.paint()},
      setExplode:(amount,scope)=>this.setExplode(amount,scope),setFlatLayCatalog:enabled=>this.setFlatLayCatalog(enabled),
      disassemblePart:(id,options)=>this.disassemblePart(id,options),
      disassembleStep:options=>state.next()?this.disassemblePart(state.next(),options):false,
      reassembleStep:options=>state.tray.length?this.operate([state.tray.at(-1)],true,options?.instant):false,
      disassembleAll:options=>this.operate(bom.order.filter(id=>state.get(id).installed),false,options?.instant),
      assembleAll:options=>this.operate(state.tray.slice().reverse(),true,options?.instant),
      setMotionPreset:name=>this.setMotionPreset(name),triggerCubeMove:code=>this.triggerCubeMove(code),
      setActuatorValue:(id,value)=>{
        const key=digits.find(name=>String(id).includes(name)) || digits[Number(String(id).match(/\d+/)?.[0]||0)%5]
        study.overrides.set(key,clamp(value));study.pose();this.paint()
      },
      setManualClock:enabled=>{this.manualClock=enabled},
      resetCube:(pattern=[])=>{study.reset(pattern);this.refresh()},
      stepSimulation:dt=>{
        this.manualClock=true
        if(this.mode==='motion') study.advance(dt)
        this.paint()
        return cube.state()
      },
      setSection:options=>this.setSection(options),runDiagnostics:()=>this.diagnostics()
    }
  }
}
