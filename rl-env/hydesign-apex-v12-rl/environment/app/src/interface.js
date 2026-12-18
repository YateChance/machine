import {icon,brand} from './icons.js'
import {groups,groupIds} from './assembly.js'
import {rad} from './geometry.js'

const modes=[['assembly','装配检视','cube'],['motion','运动仿真','motion'],['exploded','爆炸视图','exploded'],['disassemble','逐件拆装','disassemble'],['section','剖面视图','section'],['quad','工程四视图','parts']]
const styles={pbr_clean:'工业 PBR',pbr_edges:'带边线着色',clay:'工程灰模',xray:'X-Ray 透视'}
const cameras={hero:'主视角',iso:'等轴测',front:'正视',right:'右视',back:'后视',top:'俯视',macro:'机舱特写',wheel:'轮毂特写'}
const engines=['engine','gears','spring','rear','wheel','car','chassis','seat']
const studies={showcase:'工作室展示',all:'整车联动',engine:'V12 配气机构',drive:'传动与制动',steering:'阿克曼转向',suspension:'悬架跳动',doors:'剪刀门举升',wing:'主动尾翼',still:'基准零位'}
const shortNames=['V12 发动机','双离合变速箱','前悬架','后悬架','轮毂与制动','气动覆盖件','单体壳底盘','赛车座舱']
const button=(action,symbol,text='',extra='',title='')=>`<button type="button" data-action="${action}" class="${extra}" title="${title||text}" aria-label="${title||text}">${symbol?icon(symbol):''}${text?`<span>${text}</span>`:''}</button>`
const select=(id,items,chosen)=>`<select data-field="${id}" aria-label="${id}">${Object.entries(items).map(([key,label])=>`<option value="${key}" ${chosen===key?'selected':''}>${label}</option>`).join('')}</select>`
const slider=(name,value,title,min=0,max=100,suffix='%')=>`<label class="slider"><span>${title}</span><output data-output="${name}">${value}${suffix}</output><input aria-label="${title}" type="range" data-range="${name}" min="${min}" max="${max}" value="${value}" style="--fill:${(value-min)*100/(max-min)}%"></label>`
const check=(id,label,on)=>`<label class="check"><input type="checkbox" data-field="${id}" ${on?'checked':''}><span>${label}</span></label>`
const row=(name,content)=>`<div class="row"><span>${name}</span><strong>${content}</strong></div>`
const axes=`<svg class="axes" width="93" height="86" viewBox="0 0 93 86"><g stroke-linecap="round" stroke-width="1.6"><path stroke="#e96b53" d="M44 53L18 44"/><path stroke="#91cfa5" d="M44 53V18"/><path stroke="#7fa8e1" d="M44 53L74 62"/></g><g font-size="11" font-family="technical,monospace"><text x="6" y="45" fill="#f27860">X</text><text x="41" y="12" fill="#91cfa5">Y</text><text x="78" y="67" fill="#7fa8e1">Z</text></g><circle cx="44" cy="53" r="3" fill="#ced3d9"/></svg>`

export function interfaceFor(api,state){
  const {model,inspect}=api,root=document.querySelector('#ui'),summary=api.getBOMSummary(),byGroup=Object.fromEntries(groupIds.map(id=>[id,model.parts.filter(part=>part.info.subassemblyId===id)]))
  const find=selector=>root.querySelector(selector)
  const popupState={name:null},expanded=new Set(),filter={value:''}
  let lastMode='',pending=null,tipTimer=0
  const active=()=>model.byId.get(inspect.selection)
  const labHeader=()=>`<header class="lab-head"><div class="identity"><div class="logo">${brand}<i></i><div class="model-name">V12 <em>GT</em></div></div><div class="subtitle">65° V12 <b>/</b> MID-ENGINE <b>/</b> RWD</div></div><div class="lab-actions">${button('cad','cad','CAD 工作台<kbd>C</kbd>','cad-entry','切换 CAD 工程工作台')}${button('fullscreen','full','','tool','全屏')}</div></header>`
  function cards(small=false){
    return `<div class="component-grid ${small?'small':''}">${groupIds.map((id,index)=>`<button type="button" data-action="standalone:${id}" class="component ${id===inspect.standalone?'active':''}" title="独立取出爆炸 · ${groups[id][0]}">${icon(engines[index],small?18:23)}<div><strong>${small?shortNames[index]:groups[id][0]}</strong><small>${String(byGroup[id].length).padStart(2,'0')} 件</small></div>${small?'':icon('next',14)}</button>`).join('')}</div>`
  }
  const explodeLabel=()=>inspect.standalone?'部件爆炸':inspect.scope==='ALL'?'整车爆炸':'局部爆炸'
  function labDock(){
    return `<div class="dock-wrap"><div class="lab-dock glass">${button('play',state.playing?'pause':'play','','play',state.playing?'暂停运动':'播放运动')}<i></i><div class="explode-quick">${icon('exploded',21)}${slider('explode',Math.round(inspect.factor*100),explodeLabel())}</div><i></i><button data-action="choose" class="extract ${popupState.name==='choose'?'active':''}">${icon('parts',19)}<span>单部件独立爆炸</span>${icon('up',14)}</button><i></i>${button('cameras','cam','','tool','切换视角')}${button('door','door','','tool','开启 / 关闭剪刀门')}${button('reset','reset','','tool','重置整车')}</div></div>`
  }
  function propertyCard(part){
    if(!part)return `<div class="part-prompt">${icon('cube',20)}<span>点选模型或装配树中的零件<br>查看材料、尺寸与配合关系</span></div>`
    const meta=part.info
    return `<div class="part-info"><div class="eyebrow">${meta.partNumber}<b>${part.removed?'已拆卸':'已装配'}</b></div><h3>${meta.nameZh}</h3><p>${meta.nameEn}</p>${row('材质',meta.material)}${row('包络 / mm',meta.dimensions_mm.join(' × '))}${row('估算质量',meta.mass_g.toLocaleString()+' g')}${row('配合类型',meta.mateType)}${row('爆炸阶段','0'+meta.explodeStage)}${row('前置件',meta.blockedBy.length+' 件')}<div class="tool-row">${button('focus','focus','','','聚焦')}${button('hide',part.hidden?'hidden':'visible','','',part.hidden?'显示':'隐藏')}${button('isolate','cube','','',inspect.isolated?'取消独显':'独显')}${button('transparent','layers','','','透视')}${button('clear','close','','','取消选择')}</div>${button('part',part.removed?'plus':'minus',part.removed?'拼装此件':'拆下此件','wide')}${pending?button('auto','disassemble','按序处理前置件','wide primary'):''}</div>`
  }
  function trayPanel(){
    return `<div class="tray-panel"><div class="row"><strong>检修托盘</strong><small>${model.tray.length} 件</small></div><div class="tray-list">${model.tray.toReversed().map(id=>`<button data-action="partpick:${id}">${icon('cube',15)}${model.byId.get(id).info.nameZh}<small>${model.plan(id,true).length===1?'可装回':'等待'}</small></button>`).join('')||'<p>托盘为空</p>'}</div></div>`
  }
  function properties(){
    const selected=active(),standalone=inspect.standalone
    let content=''
    if(state.mode==='motion'){
      content=`<div class="pair">${select('motion',studies,state.preset)}${button('play',state.playing?'pause':'play','','primary',state.playing?'暂停':'播放')}</div>${slider('speed',Math.round(state.speed*100),'运动速度',10,200)}${slider('steering',Math.round(model.current.steer/rad),'转向角',-24,24,'°')}${slider('suspension',Math.round(model.current.jump),'悬架跳动',-28,28,' mm')}${slider('door',Math.round(model.current.rightDoor*100),'剪刀门')}${slider('wing',Math.round(model.current.wing*100),'尾翼攻角')}${row('挡位',select('gear',Object.fromEntries(Array.from({length:7},(_,index)=>[index+1,index+1+' 挡'])),String(model.drive.gear)))}`
    }else if(state.mode==='section'){
      const axis=inspect.section.axis,bounds=inspect.bounds(),low=Math.floor(bounds.min[axis]),high=Math.ceil(bounds.max[axis])
      content=`<div class="segment">${['x','y','z'].map(key=>button('axis:'+key,'',key.toUpperCase()+' 轴',key===axis?'active':'')).join('')}</div>${slider('cut',Math.round(inspect.section.offset_mm),'剖切偏移',low,high,' mm')}${check('fasteners','紧固件与传动件免剖切',inspect.section.excludeFasteners)}`
    }else if(state.mode==='disassemble'){
      content=`<div class="pair">${button('step-out','minus','单步拆解')}${button('step-in','plus','单步拼装')}</div><div class="pair">${button('remove-all','disassemble','全部拆下')}${button('assemble-all','reset','全部装回')}</div>${trayPanel()}`
    }else if(state.mode==='quad')content=`<div class="note">俯视 · 等轴测 · 正视 · 右视<br>工程比例尺随模型范围更新</div>${button('single','cube','返回单视口','wide')}`
    if(state.mode==='exploded'||standalone||state.mode==='assembly')content+=`${!standalone?select('scope',Object.fromEntries([['ALL','整车五级爆炸'],...groupIds.map(id=>['SUB:'+id,'原地 · '+groups[id][0]])]),inspect.scope):''}${slider('explode',Math.round(inspect.factor*100),explodeLabel())}${check('lines','智能爆炸轨迹线',state.showLines)}${button('flat','parts',inspect.flat?'退出平铺':'BOM 零件平铺','wide')}`
    return `<div class="panel-title">${icon('sliders',16)}<strong>属性管理器</strong><small>PROPERTIES</small></div><div class="property-scroll"><section><h4>${modes.find(([key])=>key===state.mode)[1]}</h4>${content}</section>${selected?`<section>${propertyCard(selected)}</section>`:''}<section><h4>单部件独立爆炸</h4>${standalone?button('return','back','返回整车','wide return'):''}${cards(true)}</section>${selected?'':`<section>${propertyCard(null)}</section>`}</div>`
  }
  function tree(){
    const query=filter.value.trim().toLowerCase()
    return `<div class="tree-root">${icon('cube',18)}<strong>APEX V12 GT</strong><small>${summary.totalInstances}</small></div>`+groupIds.map((id,index)=>{
      const parts=byGroup[id].filter(({info})=>[info.nameZh,info.nameEn,info.instanceId,info.partNumber,groups[id][0]].join(' ').toLowerCase().includes(query))
      if(!parts.length)return ''
      const open=expanded.has(id)||query,hidden=parts.every(part=>part.hidden)
      const items=parts.map(part=>`<div class="tree-item ${part.id===inspect.selection?'active':''} ${part.removed?'removed':''}"><button data-action="partpick:${part.id}" title="${part.info.partNumber} · ${part.info.nameEn} · ${part.info.mateType}">${icon('cube',14)}<span>${part.info.nameZh}</span><small>${part.removed?'已拆':part.info.mateType==='Fastened'?'固连':part.info.mateType==='Revolute'?'转动':'配合'}</small></button>${button('toggle:'+part.id,part.hidden?'hidden':'visible','','eye','显隐')}</div>`).join('')
      return `<div class="tree-group ${inspect.standalone===id?'selected':''}"><button data-action="expand:${id}">${icon(open?'down':'next',13)}${icon(engines[index],16)}<span>${groups[id][0]}</span><small>${parts.length}</small></button>${button('group:'+id,hidden?'hidden':'visible','','eye','总成显隐')}</div>${open?items:''}`
    }).join('')
  }
  function hud(){
    if(state.layout==='quad')return `<div class="quad">${['俯视','等轴测','正视','右视'].map((name,index)=>`<div><strong>${name}</strong>${index===1?'':`<small data-scale="${index===0?0:index-1}"></small>`}</div>`).join('')}</div>`
    const name=groups[inspect.standalone]
    return `${name?`<div class="part-title">${button('return','back','整车')}<i></i><div><strong>${name[0]}</strong><small>${name[1]} / ${byGroup[inspect.standalone].length} PCS</small></div></div>`:''}${state.lab&&!name&&!inspect.selection?`<div class="lab-hints">${icon('mouse',15)} 拖动旋转 <b>·</b> 滚轮缩放 <b>·</b> 双击聚焦</div>`:''}<div class="axis-frame">${axes}</div>${state.lab&&active()?`<div class="focus-info glass"><div>${icon('cube',18)}<strong>${active().info.nameZh}</strong><small>${active().info.partNumber}</small></div>${button('goto-component','exploded','取出总成')}${button('clear','close','','','取消选择')}</div>`:''}`
  }
  function popup(){
    if(popupState.name==='choose')return `<div class="popup components glass"><div class="pop-title"><div><h3>单部件独立爆炸</h3><small>COMPONENT INSPECTION</small></div>${button('close','close','','tool','关闭')}</div>${cards()}${inspect.standalone?button('return','back','返回整车','wide'):''}</div>`
    if(popupState.name==='cameras')return `<div class="popup cameras glass">${Object.entries(cameras).map(([key,label])=>button('view:'+key,'',label,key===inspect.preset?'active':'')).join('')}</div>`
    return ''
  }
  function sync(){
    if(state.clean){root.innerHTML='';lastMode='';return}
    const rightScroll=find('.property-scroll')?.scrollTop||0,treeScroll=find('.tree')?.scrollTop||0
    const mode=state.lab?'lab':'cad'
    const change=lastMode!==mode;lastMode=mode
    root.className=mode
    if(state.lab)root.innerHTML=`${labHeader()}<div class="hud">${hud()}</div>${labDock()}${popup()}<div id="report"></div><div id="notice"></div>`
    else{
      root.innerHTML=`<header class="cad-title"><div class="logo">${brand}<i></i><strong>V12 GT</strong><span>装配工作台</span></div><div>${select('style',styles,inspect.style)}${button('lab','back','实验室<kbd>C</kbd>','cad-entry','切换实验室')}</div></header>
      <nav class="commands">${modes.map(([id,label,symbol])=>button('mode:'+id,symbol,label,state.mode===id?'active':'')).join('')}<div class="spacer"></div>${button('reset','reset','','','重置整车')}${button('fit','full','','','适应窗口')}${select('view',cameras,inspect.preset)}</nav>
      <aside class="left"><div class="panel-title">${icon('tree',17)}<strong>装配树</strong><small>ASSEMBLY</small></div><label class="search">${icon('search',16)}<input aria-label="搜索零件" placeholder="搜索名称或料号"></label><div class="tree">${tree()}</div><div class="tree-stats">${row('独立料号',summary.uniquePartNumbers)}${row('已装配',`${model.parts.length-model.tray.length} / ${model.parts.length}`)}</div></aside>
      <aside class="right">${properties()}</aside><div class="hud">${hud()}</div><div id="report"></div><div id="notice"></div>
      <footer><span><b></b>${state.playing?'运动中':'就绪'}</span><span>${summary.totalInstances} 零件</span><span>8 总成</span><div class="spacer"></div><span>${active()?.info.instanceId||'APEX-V12-GT'}</span><span>MMGS</span><span>1 : 1</span></footer>`
      find('.search input').value=filter.value;find('.tree').scrollTop=treeScroll;find('.property-scroll').scrollTop=change?0:rightScroll
    }
    tick()
  }
  function tick(){
    const report=find('#report')
    if(report){const value=model.broken.length?'传动链断开 · '+model.broken.map(id=>model.byId.get(id)?.info.nameZh||id).join(' / '):'';if(report.textContent!==value)report.textContent=value}
  }
  function notify(message){
    const notice=find('#notice');if(!notice)return
    notice.textContent=message;clearTimeout(tipTimer);tipTimer=setTimeout(()=>notice.textContent='',3300)
  }
  function close(){if(!popupState.name)return false;popupState.name=null;sync();return true}
  async function operate(part,automatic){
    const result=await api[part.removed?'reassemblePart':'disassemblePart'](part.id,{autoPrerequisites:automatic})
    pending=result.blockedBy?.length?part.id:null;sync()
    if(pending)notify(`需先处理 ${result.blockedBy.length} 件 · ${model.byId.get(result.blockedBy[0]).info.nameZh}`)
  }
  root.addEventListener('click',event=>{
    const control=event.target.closest('[data-action]');if(!control)return
    const [action,id]=control.dataset.action.split(':'),selected=active()
    if(action==='choose'||action==='cameras'){popupState.name=popupState.name===action?null:action;sync();return}
    popupState.name=null
    switch(action){
      case 'cad':api.setLabView(false);break
      case 'lab':api.setLabView(true);break
      case 'play':api.play(!state.playing);break
      case 'fullscreen':if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen();break
      case 'mode':api.setMode(id);find('.property-scroll').scrollTop=0;break
      case 'standalone':case 'goto-component':{
        const key=id||selected.info.subassemblyId
        api.setStandaloneExplode(key,.46,true);find('.property-scroll')?.scrollTo(0,0);break
      }
      case 'return':api.setStandaloneExplode(null,0,true);break
      case 'view':api.setCameraPreset(id,true);break
      case 'door':api.setActuatorValue('door',model.current.rightDoor>.49?0:1);api.reframe(true);break
      case 'reset':api.reset();break
      case 'fit':api.reframe(true);break
      case 'flat':api.setFlatLayCatalog(!inspect.flat);break
      case 'single':api.setMode('assembly');break
      case 'expand':if(expanded.has(id))expanded.delete(id);else expanded.add(id);sync();break
      case 'partpick':pending=null;api.selectPart(id);find('.property-scroll').scrollTop=0;break
      case 'clear':pending=null;api.selectPart(null);break
      case 'group':{
        const hide=byGroup[id].some(part=>!part.hidden)
        byGroup[id].forEach(part=>part.hidden=hide);api.reframe();break
      }
      case 'toggle':case 'hide':{const part=id?model.byId.get(id):selected;part.hidden=!part.hidden;inspect.arrange();api.refresh();break}
      case 'isolate':inspect.isolated=inspect.isolated?null:selected.id;api.reframe(true);break
      case 'transparent':selected.transparent=!selected.transparent;inspect.materials();api.refresh();break
      case 'focus':api.selectPart(selected.id,true);break
      case 'part':operate(selected,false);break
      case 'auto':operate(selected,true);break
      case 'step-out':api.disassembleStep();break
      case 'step-in':api.reassembleStep();break
      case 'remove-all':api.disassembleAll({instant:true});break
      case 'assemble-all':api.assembleAll({instant:true});break
      case 'axis':api.setSection({...inspect.section,axis:id,offset_mm:inspect.bounds().getCenter(api.controls.target.clone())[id]});break
      default:sync()
    }
  })
  root.addEventListener('input',event=>{
    const element=event.target
    if(element.matches('.search input')){filter.value=element.value;find('.tree').innerHTML=tree();return}
    const name=element.dataset.range;if(!name)return
    const value=Number(element.value),min=Number(element.min),max=Number(element.max),proportion=(value-min)/(max-min)
    element.style.setProperty('--fill',proportion*100+'%')
    const label=find(`[data-output="${name}"]`);label.textContent=value+(['cut','suspension'].includes(name)?' mm':name==='steering'?'°':'%')
    const method=api.uiDrag;api.uiDrag=true
    if(name==='explode'){
      if(inspect.standalone)api.setStandaloneExplode(inspect.standalone,proportion)
      else api.setExplode(proportion,inspect.scope)
    }else if(name==='cut')api.setSection({...inspect.section,offset_mm:value})
    else if(name==='speed')state.speed=value/100
    else api.setActuatorValue(name,proportion)
    api.uiDrag=method
  })
  root.addEventListener('change',event=>{
    const {value,checked,dataset}=event.target
    if(dataset.range){sync();return}
    switch(dataset.field){
      case 'motion':api.setMotionPreset(value);api.play(true);break
      case 'style':api.setRenderStyle(value);break
      case 'view':api.setCameraPreset(value,true);break
      case 'scope':api.setExplode(inspect.factor,value);break
      case 'lines':api.setLines(checked);break
      case 'fasteners':api.setSection({...inspect.section,excludeFasteners:checked});break
      case 'gear':model.drive.gear=Number(value);api.seek(state.time);break
    }
  })
  document.querySelector('#view').addEventListener('pointerdown',close)
  return {sync,tick,close}
}
