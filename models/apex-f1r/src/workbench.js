import * as THREE from 'three'
import { systems,modes,views,finishes } from './systems.js'
import { icon } from './icons.js'
import { rad } from './kin.js'

const find=selector=>document.querySelector(selector)
const each=(selector,fn)=>document.querySelectorAll(selector).forEach(fn)
const buttons=(names,tag,content)=>Object.entries(names).map(([id,title])=>`<button data-${tag}="${id}" title="${title}">${content(id,title)}</button>`).join('')
const tool=(name,title,action=name)=>`<button class="tool" data-do="${action}" title="${title}" aria-label="${title}">${icon(name)}</button>`
const slider=(id,title,low,high,step)=>`<label class="range" for="${id}"><span>${title}</span><output></output><input type="range" id="${id}" min="${low}" max="${high}" step="${step}"></label>`
const systemOf=id=>systems.find(system=>system.id===id)
const cameraAxes=[['X','side',0,'#ed6159'],['Y','top',1,'#69c391'],['Z','front',2,'#659cdc']]

export function workbench(api,bom) {
  const {studio,renderer}=api,canvas=renderer.domElement,root=find('#workspace')
  const summary=api.getBOMSummary()
  root.innerHTML=`
    <header>
      <div class="identity"><svg class="mark" viewBox="0 0 57 32"><path d="M0 30 23 2h12L12 30Zm17 0L38 4l18 26H42l-5-8-6 8Z"/></svg><strong>APEX</strong><em></em><span>装配工作台</span></div>
      <nav>${buttons(modes,'mode',(id,name)=>`${icon(id,19)}<span>${name}视图</span>`)}</nav>
      <div class="utilities">${tool('light','切换灯光主题','theme')}${tool('camera','保存当前画面','snapshot')}<em></em>${tool('fullscreen','全屏显示')}</div>
    </header>
    <div id="heroLabel"><div class="kicker"><i></i>FORMULA SERIES &nbsp; / &nbsp; 02</div><h1>APEX<span>-</span>F1R</h1>
      <div class="subline">一级方程式赛车</div>
      <button data-do="catalog" id="catalogToggle">${icon('tree',17)} 零件目录 <span>${bom.length}</span>${icon('right',14)}</button>
    </div>
    <div id="showcase" class="floating">${buttons({studio:'展厅',kit:'平铺套件',drive:'动态'},'showcase',(id,label)=>label)}<em></em><button data-do="body" title="显示或隐藏整流外覆件">${icon('eye',15)}<span>外壳</span></button></div>
    <div id="axes" aria-label="方向轴"></div>
    <aside id="catalog" class="panel" hidden>
      <div class="panelTitle">${icon('tree')} 零件目录 <small>${bom.length}</small>${tool('download','导出物料清单','bom')}${tool('close','关闭目录','catalog')}</div>
      <label class="search">${icon('search',16)}<input type="search" placeholder="搜索零件名称或编号" aria-label="搜索零件"></label>
      <div class="catalogInfo"><span>子总成 / ${systems.length}</span><button data-do="restore">全部显示</button></div>
      <div id="parts"></div>
    </aside>
    <div id="isolation" class="floating" hidden></div>
    <aside id="detail" class="panel" hidden></aside>
    <aside id="motion" class="panel" hidden>
      <div class="panelTitle">${icon('motion')} 运动控制 ${tool('reset','恢复零位','zero')}</div>
      <div class="chart"></div>
      ${slider('steerAngle','转向角',-20,20,.1)}${slider('rideHeight','悬挂跳动',-18,18,.1)}${slider('wheelSpin','车轮自转',0,1080,1)}
      ${slider('drsOpen','DRS 开度',0,38,.1)}${slider('vanityOpen','前盖升程',0,1,.01)}${slider('bodyworkOpacity','外壳不透明度',0,1,.01)}
      <button class="primary" data-do="play"></button>
    </aside>
    <div id="explode" class="floating" hidden>${tool('play','播放或暂停','play')}${slider('explodeValue','分解进度',0,100,.1)}${tool('reset','装配归位','assemble')}</div>
    <div id="cutaway" class="floating" hidden>
      ${buttons({off:'关闭',glass:'透视',x:'纵剖',y:'水平剖',z:'横剖'},'cut',(id,label)=>label)}${slider('offset','截面位置',-1000,1000,1)}
    </div>
    <div class="dock floating">
      <div class="finishes">${buttons(finishes,'finish',(id,name)=>`<i class="swatch ${id}"></i><span>${name}</span>`)}</div>
      <em></em>${tool('section','剖切工具','section')}${tool('quad','四视图','quad')}
    </div>
    <div class="viewButtons floating"><button data-do="views">${icon('assembly',18)}<span></span>${icon('up',14)}</button><em></em>${tool('reset','重置视角','home')}</div>
    <div class="viewMenu panel" hidden>${buttons(views,'view',(id,title)=>`${title}${icon('check',15)}`)}</div>
    <div class="quadLabels" hidden><span>透视</span><span>俯视</span><span>正视</span><span>侧视</span></div>
    <div id="toast" hidden></div>
    <footer><div class="counts"><i></i><span>${systems.length} 个子总成</span><em></em><span>${bom.length} 个零件</span><em></em><span>单位 mm</span></div>
    <div class="help">${icon('rotate',16)}旋转 ${icon('pan',16)}平移 ${icon('scroll',16)}缩放 <kbd>C</kbd> 零件目录</div></footer>`
  const catalog=find('#catalog'),detail=find('#detail'),search=find('.search input'),cuts=find('#cutaway'),menu=find('.viewMenu')
  const expanded=new Set(),parts=find('#parts')
  let lastDetail='',lastList='',lastChart='',press=null,timer=0,cleanMode=false
  const toast=message=>{
    const node=find('#toast');node.textContent=message;node.hidden=false
    clearTimeout(timer);timer=setTimeout(()=>node.hidden=true,2300)
  }
  function showCatalog(visible) {
    catalog.hidden=!visible;find('#heroLabel').hidden=visible;document.body.classList.toggle('cad',visible)
    if (visible) {lastList='';refresh()}
  }
  function download(href,filename) {
    const link=document.createElement('a');link.href=href;link.download=filename;link.click()
  }
  function updateCatalog(state) {
    const filter=search.value.trim().toLowerCase()
    const snapshot=JSON.stringify([filter,state.hidden,state.selection,state.standalone,[...expanded],state.removed])
    if (snapshot===lastList) return
    lastList=snapshot
    const filtered=summary.map(system=>{
      const rows=bom.filter(item=>item.subassemblyId===system.id&&`${item.instanceId} ${item.name} ${item.material} ${system.name}`.toLowerCase().includes(filter))
      if (!rows.length) return ''
      const open=expanded.has(system.id)||!!filter
      const visible=(!state.standalone||state.standalone===system.id)&&rows.some(item=>!state.hidden.includes(item.instanceId))
      return `<section class="${open?'expanded':''} ${visible?'':'dim'}"><div class="sysRow"><button class="sys" data-group="${system.id}">${icon(open?'down':'right',13)}<b>${system.name}</b><small>${rows.length}</small></button><button title="切换显隐" data-eye="${system.id}">${icon(visible?'eye':'hidden',16)}</button><button title="独显总成" data-solo="${system.id}" class="${state.standalone===system.id?'active':''}">${icon('isolate',16)}</button></div>
       ${open?rows.map(item=>`<div class="item ${state.selection===item.instanceId?'selected':''}"><button data-id="${item.instanceId}"><span>${item.name}</span><small>${item.instanceId}</small></button><button data-eye="${item.instanceId}" title="显隐">${icon(state.hidden.includes(item.instanceId)?'hidden':'eye',14)}</button></div>`).join(''):''}</section>`
    }).join('')
    parts.innerHTML=filtered||'<p class="empty">没有匹配的零件</p>'
  }
  function updateDetail(state) {
    const item=bom.find(entry=>entry.instanceId===state.selection)
    detail.hidden=!item
    if (!item) {lastDetail='';return}
    const key=JSON.stringify([state.selection,state.removed,state.explode>0,state.standalone,state.message])
    if (lastDetail===key) return
    lastDetail=key
    const detached=state.removed.includes(item.instanceId)
    detail.innerHTML=`<div class="panelTitle">${icon('assembly')}${systemOf(item.subassemblyId).name}${tool('close','取消选择','unselect')}</div>
    <h2>${item.name}</h2><code>${item.instanceId}</code>
    <dl><dt>材料</dt><dd>${item.material}</dd><dt>包围尺寸</dt><dd>${item.dimensions.join(' × ')} mm</dd><dt>料号</dt><dd>${item.partNumber}</dd>
    ${item.blockedBy.length?`<dt>拆卸前置</dt><dd>${item.blockedBy.slice(0,2).join(' · ')}${item.blockedBy.length>2?` +${item.blockedBy.length-2}`:''}</dd>`:''}</dl>
    <div class="detailActions"><button data-do="soloPart">${icon('isolate',16)} 独显</button><button data-do="hide">${icon('hidden',16)} 隐藏</button>
    ${!state.explode&&!state.standalone?`<button data-do="remove">${detached?'装回':'拆出'}</button>`:''}${state.removed.length?tool('undo','撤销上一步'):''}</div>${state.message?`<p class="message">${state.message}</p>`:''}`
  }
  function setRange(id,value,suffix,digits=0) {
    const input=find(`#${id}`),label=input.parentElement
    input.value=value
    input.style.setProperty('--amount',`${(value-input.min)/(input.max-input.min)*100}%`)
    label.querySelector('output').textContent=`${value.toFixed(digits)}${suffix}`
  }
  function chart(input) {
    const [left,right]=input.corners
    const wheel=(across,angle)=>`<g transform="translate(${across} 43) rotate(${-angle/rad})"><rect x="-9" y="-20" width="18" height="40" rx="4" fill="#494d52" stroke="#969ba2"/><path d="M0 -33V33" stroke="#fa534a" stroke-dasharray="3 3"/></g>`
    return `<svg viewBox="0 0 250 96" width="100%"><path d="M18 43H232M125 5V69" stroke="#66696f" stroke-dasharray="4 4"/><path d="M37 44L92 31H158L213 44M37 44L92 60H158L213 44" fill="none" stroke="#a5a8ad"/><path d="M87 35L100 10H150L163 35V62H87Z" fill="#32353a" stroke="#767b83"/><path d="M${72-input.rack/5} 48h106" stroke="#f45a50" stroke-width="3"/>${wheel(37,left.yaw)}${wheel(213,right.yaw)}<g text-anchor="middle" fill="currentColor" font-size="11"><text x="37" y="91">${(left.yaw/rad).toFixed(1)}°</text><text x="125" y="91">${input.rack.toFixed(1)} mm</text><text x="213" y="91">${(right.yaw/rad).toFixed(1)}°</text></g></svg>`
  }
  function refresh() {
    const state=api.getState()
    const input=state.input
    each('[data-mode]',node=>node.classList.toggle('active',state.mode===node.dataset.mode))
    find('#showcase').hidden=!!state.standalone||state.mode!=='assembly'||state.quad||!!state.removed.length
    each('[data-showcase]',node=>node.classList.toggle('active',node.dataset.showcase===state.showcaseMode))
    const body=find('[data-do=body]')
    if(body.dataset.shown!==String(!!state.bodyworkOpacity)) {
      body.dataset.shown=String(!!state.bodyworkOpacity)
      body.innerHTML=icon(state.bodyworkOpacity?'eye':'hidden',15)+'<span>外壳</span>'
    }
    each('[data-finish]',node=>node.classList.toggle('active',state.style===node.dataset.finish))
    each('[data-view]',node=>node.classList.toggle('active',state.preset===node.dataset.view))
    each('[data-cut]',node=>node.classList.toggle('active',state.section===node.dataset.cut))
    const nextTheme=state.theme==='dark_lab'?'light':'moon',themeButton=find('[data-do=theme]')
    if (themeButton.dataset.glyph!==nextTheme) {themeButton.dataset.glyph=nextTheme;themeButton.innerHTML=icon(nextTheme)}
    find('[data-do=quad]').classList.toggle('active',state.quad)
    find('[data-do=section]').classList.toggle('active',state.section!=='off'||!cuts.hidden)
    find('.quadLabels').hidden=!state.quad
    find('[data-do=views] span').textContent=views[state.preset]
    const stage=find('#isolation'),isolate=state.standalone||state.hidden.length||state.removed.length
    stage.hidden=!isolate
    if (isolate) stage.innerHTML=`<span>${state.standalone?systemOf(state.standalone).name:state.removed.length?`已拆出 ${state.removed.length} 件`:`隐藏 ${state.hidden.length} 件`}</span><button data-do="${state.removed.length?'assemble':'restore'}">${state.removed.length?'全部装回':'显示全部'} ${icon('close',14)}</button>`
    const showMotion=state.mode==='motion'&&!state.selection
    find('#motion').hidden=!showMotion;find('#explode').hidden=state.mode!=='explode'
    find('#axes').hidden=showMotion||!!state.selection||state.quad
    if (state.mode==='explode') setRange('explodeValue',state.explode*100,'%',0)
    if (showMotion) {
      setRange('steerAngle',input.steerAngle,'°',1);setRange('rideHeight',input.rideHeight,' mm',1);setRange('wheelSpin',input.wheelSpin/rad,'°')
      setRange('drsOpen',input.drsOpen,'°',1);setRange('vanityOpen',input.vanityOpen,'',2);setRange('bodyworkOpacity',state.bodyworkOpacity,'',2)
      if (lastChart!==input) {find('.chart').innerHTML=chart(input);lastChart=input}
    }
    each('[data-do=play]',node=>{
      if (node.dataset.play===String(state.playing)) return
      node.dataset.play=state.playing
      node.innerHTML=icon(state.playing?'pause':'play',16)+(node.classList.contains('primary')?(state.playing?'暂停演示':'运动演示'):'')
    })
    updateDetail(state)
    if (!catalog.hidden) updateCatalog(state)
    document.body.classList.toggle('analysis',state.mode==='motion'||!!state.selection)
  }
  function axes(camera) {
    const center=48,entries=[]
    for (const [label,view,index,color] of cameraAxes) {
      const vector=new THREE.Vector3().setComponent(index,1).applyQuaternion(camera.quaternion.clone().invert())
      const across=32*vector.x,up=-32*vector.y
      entries.push({depth:vector.z,shape:`<g data-view="${view}"><path d="M${center-across},${center-up}L48,48" stroke="${color}" opacity=".32"/><path d="M48,48l${across},${up}" stroke="${color}" stroke-width="1.6"/><circle cx="${center+across}" cy="${center+up}" r="9.2" fill="${color}"/><text x="${center+across}" y="${center+up+3.5}" text-anchor="middle">${label}</text></g>`})
    }
    find('#axes').innerHTML=`<svg viewBox="0 0 96 96">${entries.sort((first,second)=>first.depth-second.depth).map(entry=>entry.shape).join('')}<circle cx="48" cy="48" r="3.8" fill="#c9cdd0"/></svg>`
  }
  function fitWorkspace() {
    studio.resize()
    const state=api.getState()
    if (state.standalone) studio.fitVisible();else api.setCameraPreset(state.preset)
  }
  function switchCut(name) {
    const value=name==='y'?358:0,limit=name==='z'?3030:1000
    find('#offset').min=name==='y'?0:-limit;find('#offset').max=limit
    find('#offset').parentElement.hidden=['off','glass'].includes(name)
    setRange('offset',value,' mm');api.setSection(name,value)
  }
  root.addEventListener('click',async event=>{
    const button=event.target.closest('button,[data-view]')
    if (!button) return
    const {mode,finish,view,do:action,group,eye,solo,id,cut}=button.dataset,state=api.getState()
    if (button.dataset.showcase) {api.setShowcaseMode(button.dataset.showcase);cuts.hidden=true}
    else if (view) {menu.hidden=true;api.setCameraPreset(view)}
    else if (mode) {api.selectPart(null);api.setMode(mode);cuts.hidden=true}
    else if (finish) api.setRenderStyle(finish)
    else if (group) {if (expanded.has(group)) expanded.delete(group);else expanded.add(group);refresh()}
    else if (eye) {
      if (state.standalone) api.restoreVisibility()
      api.setVisible(eye,bom.filter(part=>[part.instanceId,part.subassemblyId].includes(eye)).every(part=>state.hidden.includes(part.instanceId)))
    } else if (solo) {
      api.selectPart(null);api.setStandaloneExplode(state.standalone===solo?null:solo,state.explode)
    } else if (id) {
      if (state.standalone&&api.model.registry.get(id).subassemblyId!==state.standalone) api.restoreVisibility()
      api.setVisible(id,true);api.selectPart(id)
      if (innerWidth<760) showCatalog(false)
    } else if (cut) switchCut(cut)
    else switch(action) {
      case 'catalog':showCatalog(catalog.hidden);break
      case 'body':api.setBodyworkOpacity(state.bodyworkOpacity?0:1);break
      case 'views':menu.hidden=!menu.hidden;break
      case 'quad':api.setQuad(!state.quad);break
      case 'restore':api.restoreVisibility();break
      case 'section':cuts.hidden=!cuts.hidden;if (!cuts.hidden&&state.section==='off') switchCut('x');refresh();break
      case 'assemble':api.reset();break
      case 'home':if (state.standalone||state.hidden.length) studio.fitVisible();else api.setCameraPreset('hero');break
      case 'theme':api.setTheme(state.theme==='dark_lab'?'light_study':'dark_lab');break
      case 'fullscreen':if (!document.fullscreenElement) await document.documentElement.requestFullscreen();else await document.exitFullscreen();break
      case 'snapshot':studio.render();download(canvas.toDataURL('image/png'),'APEX-F1R.png');toast('画面已保存');break
      case 'bom':download('data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(bom,null,2)),'APEX-F1R-BOM.json');break
      case 'unselect':api.selectPart(null);break
      case 'hide':api.setVisible(state.selection,false);break
      case 'soloPart':api.isolatePart(state.selection);api.selectPart(null);break
      case 'remove':if (state.removed.includes(state.selection)) api.reassemblePart(state.selection);else api.disassemblePart(state.selection);break
      case 'undo':api.undo();break
      case 'zero':api.play(false);api.setKinematics({steerAngle:0,rideHeight:0,wheelSpin:0,drsOpen:0,vanityOpen:0,bodyworkOpacity:1});break
      case 'play':api.play(!state.playing);break
    }
  })
  root.addEventListener('input',event=>{
    const node=event.target
    if (node===search) {refresh();return}
    const value=Number(node.value)
    api.play(false)
    if (node.id==='explodeValue') api.setExplode(value/100)
    else if (node.id==='offset') {api.setSection(api.getState().section,value);setRange('offset',value,' mm')}
    else api.setActuatorValue(node.id,node.id==='wheelSpin'?value*rad:value)
  })
  canvas.addEventListener('pointerdown',event=>{
    menu.hidden=true;cuts.hidden=true
    api.play(false)
    press=[event.clientX,event.clientY]
  })
  canvas.addEventListener('pointerup',event=>{
    if (event.button===0&&press&&Math.hypot(event.clientX-press[0],event.clientY-press[1])<4) api.selectPart(studio.pick(event))
    press=null
  })
  canvas.addEventListener('wheel',()=>api.play(false),{passive:true})
  window.addEventListener('keydown',event=>{
    if (event.target.tagName==='INPUT'||event.ctrlKey||event.metaKey) return
    if (event.key.toLowerCase()==='c') showCatalog(catalog.hidden)
    if (event.key.toLowerCase()==='r') api.reset()
    if (event.key.toLowerCase()==='h') {cleanMode=!cleanMode;api.setLabView(true,cleanMode)}
    if (event.key==='Escape') {cleanMode=false;api.setLabView(true,false);showCatalog(false);menu.hidden=cuts.hidden=true;api.selectPart(null);api.play(false)}
  })
  window.addEventListener('resize',fitWorkspace)
  studio.onCamera(axes);axes(api.camera)
  return {refresh,showCatalog}
}
