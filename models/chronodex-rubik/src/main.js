import {buildModel} from './model.js'
import {pose,canTurn,brokenChains} from './motion.js'
import {beat,sequence,inverse,moves} from './cube.js'
import {Studio,loadFinishes} from './studio.js'
import {Layout} from './layout.js'
import {UI,markup,modes} from './ui.js'
import {diagnostics} from './diagnostics.js'
import {subassemblies} from './assembly.js'

async function start(){
  const app=document.querySelector('#app');app.className='lab motion';app.innerHTML=markup()
  app.style.setProperty('--photo',`url(data:image/jpeg;base64,${window.__ASSETS__.lab})`)
  const model=buildModel()
  await document.fonts.ready;await loadFinishes(model)
  const studio=new Studio(model,document.querySelector('#view')),layout=new Layout(model,studio)
  const state={lab:true,clean:false,mode:'motion',style:'pbr',playing:true,time:2/18,rate:1,styleMotion:'cube',manual:{},custom:false,selected:'index_yoke',scope:null,explode:0,flat:false,guides:true,zeroExplode:false,annotations:true,dimensions:true,section:{direction:'z',offset:0,exclude:true},isolate:null,blocked:[]}
  const ui=new UI(app,model,studio,state)
  let history=[],queue=[],progress=0,previous=performance.now(),dirty=true,hoverFrame=0,down=null,explodeTarget=null
  function motion(){
    const frame=state.custom?{history,move:queue[0],progress}:beat(state.time)
    if(frame.move&&!canTurn(model,frame.move)){
      state.playing=false;ui.notice('传动链断开 · 当前拨转已锁止，请先回装缺件',5000)
      frame.move=null;frame.progress=0
    }
    pose(model,{...frame,time:state.time,manual:state.manual,style:state.styleMotion})
  }
  function draw(){studio.render();ui.project();dirty=false}
  function refresh(full=true){
    layout.arrange(state);studio.sync(state)
    ui.shell();studio.resize()
    if(!state.lab&&full){ui.tree();ui.tools();ui.property()}
    ui.shell();draw()
  }
  function fit(){
    const factor=state.scope?1+state.explode*.11:1+state.explode*.46
    studio.preset(state.flat?'catalog':state.lab?'hero':'iso',state.flat?1:factor)
    if(state.explode&&!state.scope){
      const shift=state.explode*25
      studio.controls.target.x+=shift;studio.view.position.x+=shift;studio.controls.target.y+=shift*.48;studio.view.position.y+=shift*.48;studio.controls.update()
    }
  }
  function setMode(input,lab=false,clean=false){
    const aliases={assembly:'inspect',assembled:'inspect',exploded:'explode',disassemble:'disassembly',reassembly:'disassembly',simulation:'motion',workbench:'inspect',four:'quad',multiview:'quad',lab:'motion'}
    const mode=aliases[input]??input
    if(!modes[mode])return false
    layout.animations.clear();explodeTarget=null;ui.notice('')
    Object.assign(state,{mode,lab:lab||input==='lab',clean,playing:false,flat:false,explode:mode==='explode'?.55:0,scope:null,blocked:[],isolate:null})
    if(mode==='motion'){
      motion()
      const faults=brokenChains(model)
      if(faults.length)ui.notice('传动断开 · '+faults.map(fault=>model.parts.get(fault.missing[0]).meta.nameZh).join(' / '))
    }
    if(mode==='explode'&&state.zeroExplode)pose(model,{style:'zero'})
    if(mode!=='motion')model.cube.root.visible=true
    ui.shell();studio.resize();fit();refresh();return true
  }
  function setCameraPreset(key){
    const names={isometric:'iso',lab:'hero',closeup:'macro',wrist:'gear',joint:'macro',rubik:'hand'}
    studio.preset(names[key]??key);ui.shell();draw();return true
  }
  function select(id,scroll=false){
    const record=model.parts.get(id)
    if(!record)return false
    state.selected=id;state.blocked=[];ui.opened.add(record.meta.subassemblyId)
    refresh()
    if(scroll)ui.el('groups').querySelector('.current')?.scrollIntoView({block:'nearest'})
    return true
  }
  function setExplode(amount,scope=null){
    if(typeof amount==='object'){scope=amount.scope??amount.subassemblyId;amount=amount.amount??amount.value??1}
    if(state.mode!=='explode'||state.lab)setMode('explode')
    if(scope&&typeof scope==='object')scope=scope.subassemblyId??scope.scope
    state.scope=!scope||scope==='all'?null:scope.replace(/^SUB:/,'')
    state.flat=false;state.playing=false;state.explode=Math.max(0,Math.min(1,Number(amount)))
    fit();refresh();return state.explode
  }
  function setFlat(on=true){
    if(state.mode!=='explode')setMode('explode')
    state.flat=!!on;state.explode=on?0:.55;fit();refresh();return state.flat
  }
  function change(id,install=false,auto=false,animate=false){
    if(state.mode!=='disassembly')setMode('disassembly')
    if(!model.parts.has(id))return {ok:false,reason:'unknown'}
    const result=model.change(id,install,auto===true||auto?.auto||auto?.cascade||auto?.autoPrerequisites)
    state.selected=id;state.blocked=result.blockedBy??[]
    if(!result.ok)ui.notice('前置锁止 · '+state.blocked.map(lock=>model.parts.get(lock).meta.nameZh).join('、'))
    else{
      ui.notice('');layout.animations.clear()
      if(animate&&result.changed.length<30)layout.animate(result.changed,install,performance.now())
    }
    refresh();return result
  }
  function step(install=false,animate=false){
    const id=install?model.tray.at(-1):model.plan([state.selected])[0]??model.order.find(key=>model.has(key))
    return id?change(id,install,false,animate):{ok:true,changed:[]}
  }
  function all(install){
    if(state.mode!=='disassembly')setMode('disassembly')
    layout.animations.clear()
    for(const id of install?model.tray.toReversed():model.order)model.change(id,install)
    state.blocked=[];state.flat=!install;fit();refresh();return model.tray.length
  }
  function setSection(direction='z',offset=0,exclude=true){
    if(typeof direction==='object'){
      const options=direction;direction=options.axis??options.direction??'z';offset=options.offset??options.position??0;exclude=options.excludeFasteners??options.exclude??true
    }
    if(state.mode!=='section')setMode('section')
    state.section={direction:direction.toLowerCase(),offset:Number(offset),exclude};refresh();return state.section
  }
  function seek(time){
    state.time=Math.max(0,Math.min(1,Number(time)));state.custom=false;state.styleMotion='cube';state.manual={};state.playing=false
    history=[];queue=[];progress=0;motion();ui.playback();draw();return model.cube.getState()
  }
  function play(enabled=true){
    if(state.mode!=='motion'&&enabled)setMode('motion')
    if(enabled&&state.custom&&!queue.length){state.custom=false;state.time=0}
    state.playing=!!enabled;previous=performance.now();ui.playback();if(!state.lab)ui.tools();return state.playing
  }
  function customStart(){
    if(state.mode!=='motion')setMode('motion')
    if(!state.custom){
      const frame=beat(state.time)
      history=frame.history.slice();if(frame.progress>=.5)history.push(frame.move)
      queue=[];progress=0;state.custom=true
    }
    state.styleMotion='cube';state.manual={}
  }
  function trigger(move,options={}){
    if(!/^[URFLDBXYZ]'?$/.test(move)||!canTurn(model,move)){
      ui.notice('拨转锁止 · 请检查指节销轴、传动链及魔方组件');return {ok:false,blocked:true,brokenChains:brokenChains(model)}
    }
    customStart();queue.push(move)
    if(options.instant||options.animate===false){history.push(...queue);queue=[];progress=0;state.playing=false}
    else play(true)
    motion();ui.playback();draw();return {ok:true,move}
  }
  function automatic(solve){
    customStart()
    if(solve){
      const pending=[...history,...queue]
      queue.push(...pending.toReversed().map(inverse))
      if(!queue.length){ui.notice('魔方已复原');return}
    }else for(let index=0;index<8;index++)queue.push('URFLD'[Math.floor(Math.random()*5)]+(Math.random()<.5?"'":''))
    play(true)
  }
  function styleMotion(style){
    if(state.mode!=='motion')setMode('motion')
    state.styleMotion=style;state.custom=false;state.time=0;state.manual={}
    play(style==='wave'||style==='cube');motion();refresh()
  }
  function dispatch(command){
    const [action,value]=command.split(':'),record=model.parts.get(state.selected)
    switch(action){
      case 'cad':return setMode('inspect')
      case 'lab':setMode('motion',true);return play(true)
      case 'clean':state.clean=!state.clean;ui.shell();break
      case 'mode':return setMode(value)
      case 'camera':return setCameraPreset(value)
      case 'play':return play(!state.playing)
      case 'rate':state.rate=state.rate===1?1.5:state.rate===1.5?.5:1;ui.playback();break
      case 'next':return seek(((Math.floor(state.time*18+.00001)+1)%19)/18)
      case 'group':if(ui.opened.has(value))ui.opened.delete(value);else ui.opened.add(value);ui.tree();break
      case 'select':return select(value)
      case 'hide':model.parts.get(value).hidden=!model.parts.get(value).hidden;refresh();break
      case 'isolate':state.isolate=state.isolate?null:state.selected;if(state.isolate){record.hidden=false;studio.focus(record)}else fit();refresh();break
      case 'ghost':record.ghost=!record.ghost;refresh();break
      case 'showAll':for(const part of model.parts.values()){part.ghost=false;part.hidden=false}state.isolate=null;fit();refresh();break
      case 'focus':studio.focus(record);studio.presetName='focus';draw();break
      case 'fit':case 'resetView':fit();refresh();break
      case 'local':return setExplode(1,record.meta.subassemblyId)
      case 'flat':return setFlat(!state.flat)
      case 'stage':explodeTarget={start:performance.now(),from:state.explode,to:Number(value)/100};break
      case 'remove':case 'install':case 'prereq':return change(state.selected,!model.has(state.selected),action==='prereq',true)
      case 'stepIn':case 'stepOut':return step(action==='stepIn',true)
      case 'allIn':case 'allOut':return all(action==='allIn')
      case 'tray':return change(value,true,false,true)
      case 'plane':return setSection(value,0,state.section.exclude)
      case 'move':return trigger(value)
      case 'loop':case 'resetMotion':return styleMotion('cube')
      case 'wave':case 'pinch':case 'zero':return styleMotion(action)
      case 'shuffle':case 'solve':return automatic(action==='solve')
    }
  }
  app.addEventListener('click',event=>{
    const button=event.target.closest('[data-action]')
    if(button)dispatch(button.dataset.action)
  })
  app.addEventListener('input',event=>{
    const input=event.target,setting=input.dataset.setting
    if(!setting)return
    const [key,part]=setting.split(':'),value=input.type==='range'?Number(input.value):input.type==='checkbox'?input.checked:input.value
    if(input.type==='range'&&input.previousElementSibling)input.previousElementSibling.textContent=value+input.dataset.unit
    if(key==='time'){seek(value);return}
    if(key==='camera'){setCameraPreset(value);return}
    if(key==='scope'){setExplode(state.explode,value);return}
    if(key==='explode'){state.explode=value/100;state.flat=false;fit()}
    else if(key==='section')state.section.offset=value
    else if(key==='exclude')state.section.exclude=value
    else if(key==='zeroExplode'){state.zeroExplode=value;if(value)pose(model,{style:'zero'});else motion();model.cube.root.visible=true}
    else if(['pitch','yaw','flex','spread'].includes(key)){
      state.playing=false
      if(part){state.manual[part]??={};state.manual[part][key]=value}
      else state.manual[key]=value
      motion()
    }else state[key]=value
    refresh(false)
  })
  studio.controls.addEventListener('change',()=>{dirty=true})
  studio.canvas.addEventListener('pointerdown',event=>{down=[event.clientX,event.clientY]})
  studio.canvas.addEventListener('pointerup',event=>{
    if(!down||Math.hypot(event.clientX-down[0],event.clientY-down[1])>4||event.button!==0)return
    const hit=studio.pick(event)
    if(!hit||state.lab)return
    if(state.mode==='disassembly')change(hit,!model.has(hit),false,true)
    else select(hit,true)
  })
  studio.canvas.addEventListener('pointermove',event=>{
    if(state.lab||event.buttons||hoverFrame||state.playing)return
    hoverFrame=requestAnimationFrame(()=>{
      hoverFrame=0
      const id=studio.pick(event)
      if(id===studio.hover)return
      studio.hover=id;studio.canvas.style.cursor=id?'pointer':'grab';studio.sync(state);dirty=true
    })
  })
  window.addEventListener('keydown',event=>{
    if(event.target.matches('input,select,textarea')||event.altKey||event.ctrlKey||event.metaKey||event.repeat)return
    const key=event.key.toUpperCase()
    if(key==='C')dispatch(state.lab?'cad':'lab')
    else if(key==='H'&&state.lab)dispatch('clean')
    else if(key===' '){event.preventDefault();dispatch('play')}
    else if(key==='ESCAPE'){state.isolate=null;state.clean=false;fit();refresh()}
    else if(Object.hasOwn(moves,key))trigger(key+(event.shiftKey?"'":''))
  })
  window.addEventListener('resize',()=>{studio.resize();fit();refresh()})
  function update(now){
    const elapsed=Math.min(.12,(now-previous)/1000)*state.rate;previous=now
    if(state.playing){
      if(state.custom){
        progress+=elapsed
        if(progress>=1){
          if(queue.length)history.push(queue.shift())
          progress-=1
          if(!queue.length){progress=0;state.playing=false;if(!state.lab)ui.tools()}
        }
      }else state.time=(state.time+elapsed/(state.styleMotion==='wave'?3.5:18))%1
      motion();dirty=true;ui.playback()
    }
    if(explodeTarget){
      const amount=Math.min(1,(now-explodeTarget.start)/650)
      state.explode=explodeTarget.from+(explodeTarget.to-explodeTarget.from)*amount
      layout.arrange(state);fit();ui.shell();dirty=true
      if(amount===1){explodeTarget=null;ui.tools()}
    }
    if(layout.tick(now,state))dirty=true
    if(dirty)draw()
    requestAnimationFrame(update)
  }
  function summary(){
    const bom=model.bom
    return {total:bom.length,partCount:bom.length,uniquePartNumbers:new Set(bom.map(entry=>entry.partNumber)).size,subassemblies:Object.fromEntries(Object.keys(subassemblies).map(key=>[key,bom.filter(entry=>entry.subassemblyId===key).length])),installed:bom.length-model.tray.length,removed:model.tray.length}
  }
  refresh();motion();draw();previous=performance.now()
  window.__CAD_APP__={ready:true,getBOMSummary:summary,getBOM:()=>model.bom,runDiagnostics:()=>diagnostics(model),
    getState:()=>({...state,tray:model.tray.slice(),camera:studio.presetName,cube:model.cube.getState(),brokenChains:brokenChains(model),viewportCount:studio.quad?4:1}),
    setMode,setLabView(enabled=true,clean=false){return setMode(enabled?'motion':'inspect',enabled,clean)},setCameraPreset,setExplode,setFlatLayCatalog:setFlat,
    selectPart:select,disassemblePart:(id,options)=>change(id,false,options),reassemblePart:(id,options)=>change(id,true,options),disassembleStep:()=>step(),reassembleStep:()=>step(true),disassembleAll:()=>all(false),assembleAll:()=>all(true),
    setSection,triggerCubeMove:trigger,seek,play,pause:()=>play(false),setRenderStyle(style){state.style=style;refresh()},setMotionPreset:styleMotion,
    setJointValues(manual){state.manual=manual;state.playing=false;motion();refresh()},render:draw}
  requestAnimationFrame(update)
}
start()
