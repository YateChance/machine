import {Aperture,Box,Boxes,Layers,MousePointer2,ScanLine,PanelsTopLeft,Play,Pause,RotateCcw,ChevronDown,ChevronRight,ChevronLeft,Search,Settings2,Eye,EyeOff,Focus,Blend,Expand,Minimize,Orbit,Grid2X2,Maximize2,PanelLeft,PanelRight,X,ArrowLeft,ArrowRight,Move3D,ZoomIn,CircleDot,Check,Unplug,Wrench,SlidersHorizontal,Camera,Crosshair,Cuboid,MoveDiagonal,PackageOpen,PackageCheck,Rotate3D,Waypoints,Video,Scan,FileBox,Activity,Component,ChevronsDownUp,LocateFixed} from 'lucide'
import {modules,limits} from './rig.js'
import {Vector3} from 'three'

export function icon(data,size=18) {
  const elements=data[2].map(([tag,attrs])=>`<${tag} ${Object.entries(attrs).map(([key,value])=>`${key}="${value}"`).join(' ')}/>`).join('')
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${elements}</svg>`
}
const modes={assembly:[Box,'装配检视'],exploded:[Boxes,'爆炸视图'],disassemble:[Wrench,'逐件拆装'],motion:[Activity,'运动仿真'],section:[ScanLine,'剖面视图'],quad:[Grid2X2,'工程四视图']}
const styles={pbr_clean:'工业 PBR',pbr_edges:'带边线着色',xray:'传动透视',clay:'工程灰模'}
const presets={iso:'等轴测',front:'正视',back:'背视',left:'左视',right:'右视',top:'俯视',knuckle_macro:'关节微距',core:'光学芯体'}
const phases=['下探定位','四指夹紧','旋转解锁','抽芯检视','回插复位']
const timestamps=[.002,.16,.28,.41,.61]
const labels={J1:'云台回转',J2:'丝杠俯仰',J3:'腕俯仰',J4:'腕回转',splay:'对置指分度角',grip:'四指夹紧度'}
const motorPresets={auto:'卡口自动拆装循环',inspect:'抽芯倾斜检视',open:'最大包络开合',zero:'零位标定'}
const button=(action,glyph,label='',title=label,classes='')=>`<button type="button" class="${classes}" data-action="${action}" title="${title}" aria-label="${title}">${glyph?icon(glyph):''}${label}</button>`
const options=(items,selected)=>Object.entries(items).map(([key,label])=>`<option value="${key}" ${key===selected?'selected':''}>${label}</option>`).join('')
const select=(name,items,value)=>`<label class="select"><select data-select="${name}" aria-label="${name}">${options(items,value)}</select>${icon(ChevronDown,14)}</label>`
const slider=(key,min,max,step,value)=>`<input aria-label="${labels[key]||key}" data-range="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}">`
const toggle=(name,label,value)=>`<label class="check"><input type="checkbox" data-toggle="${name}" ${value?'checked':''}>${label}</label>`
const query=selector=>document.querySelector(selector)
const put=(selector,text)=>{const target=query(selector);if(target)target.textContent=text}
const mark=`<svg class="mark" viewBox="0 0 44 44" fill="none"><g stroke="currentColor" stroke-width="4.8" stroke-linejoin="round" stroke-linecap="round">${Array.from({length:6},(_,index)=>`<path transform="rotate(${index*60} 22 22)" d="M13.65 7.5 22 3l11 6.35-10.8 6.25"/>`).join('')}</g></svg>`

export function ui(model,view,state,display,actions) {
  const {byId,parts,rig,removed}=model
  const groups=Object.keys(modules).map(id=>({id,items:parts.filter(item=>item.meta.subassemblyId===id)}))
  const open=new Set(['bevel_wrist'])
  let filter='',noticeTimer
  const body=document.body
  body.insertAdjacentHTML('beforeend',`
    <header><div class="identity">${mark}<strong>HELIOS<span>-</span>7</strong><i></i><span class="lab-text">精密机械臂</span><span class="cad-text">装配工作台</span></div>
      <nav>${Object.entries(modes).map(([key,[glyph,title]])=>button('mode:'+key,glyph,title)).join('')}</nav>
      <div class="top-end"><span class="online"><i></i> <span id="status">仿真运行中</span></span>
      ${button('switch',PanelsTopLeft,'<span class="lab-text">CAD 工作台</span><span class="cad-text">实验室视图</span><kbd>C</kbd>','切换视图 (C)','switcher')}</div>
    </header>
    <section class="transport"><div class="transport-buttons">${button('play',Pause,'','暂停 / 继续 (Space)','play')}${button('reset-motion',RotateCcw,'','重新播放')}</div>
      <div class="sequence"><div class="phase-labels">${phases.map((name,index)=>button('phase:'+index,null,`<span>0${index+1}</span>${name}`,name)).join('')}</div>
      <div class="track">${slider('time',0,1,.0001,0)}${timestamps.slice(1).map(value=>`<b style="left:${value*100}%"></b>`).join('')}</div></div>
      <div class="clock"><strong id="clock">00:00</strong><span> / 00:20</span></div>
      ${select('speed',{'.25':'0.25×','.5':'0.5×','1':'1×','1.5':'1.5×','2':'2×'},'1')}
      <i></i>${button('lens',Camera,'','切换全景 / 微距','lens')}${button('fit',Scan,'','复位相机 (F)')}${button('full',Expand,'','全屏','full')}</section>
    <aside id="tree"><div class="bar"><b>${icon(Layers)}装配特征树</b>${button('collapse',ChevronsDownUp,'','全部展开 / 收起')}</div>
      <label class="search">${icon(Search,16)}<input placeholder="搜索零件名称或料号" id="search">${button('clear',X,'','清空')}</label>
      <div class="root">${icon(Box,19)} HELIOS-7 <small>${parts.length} 件</small></div><div id="branches"></div>
      <div class="tree-actions">${button('visibility',Eye,'显隐')}${button('isolate',Focus,'独显')}${button('ghost',Blend,'透视')}${button('restore-view',RotateCcw,'','全部显示')}</div>
    </aside>
    <aside id="inspector"><div class="bar"><b>${icon(Settings2)}属性管理器</b>${button('deselect',X,'','取消选择')}</div><div id="settings"></div><div id="info"></div></aside>
    <footer><span id="installed"></span><span id="faults"></span><div class="grow"></div><span>单位　mm</span><span>比例　1 : 1</span><span id="mesh-count"></span></footer>
    <div id="notice" role="status"></div>`)
  view.host.insertAdjacentHTML('beforeend',`
    <div class="viewtools"><div>${button('tree',PanelLeft,'','装配树')}${select('style',styles,state.style)}</div>
    <div>${button('fit',Scan,'','适合窗口')}${button('lens',ZoomIn,'','关节微距')}${select('view',presets,'iso')}${button('inspector',PanelRight,'','属性管理器')}</div></div>
    <div id="orientation"><svg viewBox="0 0 80 80"><path data-action="camera:top" d="M40 3 73 21 40 39 7 21Z"/><path data-action="camera:front" d="M7 21 40 39 40 76 7 57Z"/><path data-action="camera:right" d="M40 39 73 21 73 57 40 76Z"/><g><text x="40" y="24">俯</text><text x="23" y="51">正</text><text x="56" y="51">右</text></g></svg></div>
    <div class="ruler"><span></span><small>50 mm</small></div><div id="callouts"></div><div id="quad-labels"></div><div id="tray"></div>
    <div id="tip"></div><div class="view-caption"></div>`)
  function notice(message) {
    const element=query('#notice')
    element.textContent=message;element.classList.add('visible')
    clearTimeout(noticeTimer)
    noticeTimer=setTimeout(()=>element.classList.remove('visible'),2800)
  }
  function tree() {
    const html=groups.map(({id,items})=>{
      const children=filter?items.filter(({meta})=>[meta.nameZh,meta.nameEn,meta.instanceId,meta.partNumber,modules[id]].join('').toLowerCase().includes(filter)):items
      if(!children.length)return ''
      const expanded=open.has(id)||filter
      const branch=children.map(({meta,hidden,ghost})=>{
        const key=meta.instanceId
        return `<div class="row ${state.selected===key?'selected':''} ${removed.has(key)?'removed':''}" data-action="pick:${key}" title="${meta.nameZh} · ${meta.partNumber} · ${meta.mateType}">${icon(removed.has(key)?PackageOpen:meta.category==='gear'?Component:Box,15)}<span>${meta.nameZh}</span><small>${removed.has(key)?'已拆':meta.mateType==='Fastened'?'固定':meta.mateType==='Revolute'?'转动':meta.mateType==='FourBarPin'?'销接':meta.mateType==='Gear'?'齿轮':meta.mateType==='Prismatic'?'移副':'配合'}</small>${button('hide:'+key,hidden?EyeOff:ghost?Blend:Eye,'','切换显示')}</div>`
      }).join('')
      return `<div class="group ${expanded?'open':''}" data-action="group:${id}">${icon(expanded?ChevronDown:ChevronRight,14)}${icon(Boxes,17)}<span>${modules[id]}</span><small>${children.length}</small></div>${expanded?`<div class="children">${branch}</div>`:''}`
    }).join('')
    query('#branches').innerHTML=html||'<div class="empty">没有匹配零件</div>'
  }
  const field=(label,value)=>`<div class="field"><span>${label}</span><strong>${value}</strong></div>`
  const head=(glyph,title)=>`<h3>${icon(glyph,17)}${title}</h3>`
  const progress=(id,value,unit='')=>`<output id="${id}">${value}${unit}</output>`
  function controls() {
    const {mode,section}=state
    let html=''
    if(mode==='exploded') {
      const scopes={ALL:'整机装配',TOOL:'腕部与四指',...Object.fromEntries(Object.entries(modules).map(([key,label])=>['SUB:'+key,label]))}
      html+=head(Boxes,'分级轴向爆炸')+select('scope',scopes,state.scope)
        +field('爆炸进度',progress('percent',Math.round(state.explode*100),' %'))+slider('explode',0,1,.001,state.explode)
        +`<div class="steps">${[1,2,3,4,5].map(number=>button('stage:'+number,null,'0'+number)).join('')}</div>`
        +toggle('guides','显示爆炸轨迹线',state.guides)+toggle('flat','BOM 零件平铺',state.flat)
        +`<div class="pair">${button('zero-explode',Crosshair,'基准零位')}${button('fold',Layers,'收拢')}</div>`
    } else if(mode==='motion') {
      html+=head(Activity,'运动控制')+select('motion',motorPresets,state.preset)
      html+=`<div class="motors">${Object.entries(limits).map(([key,[min,max]])=>`<div>${field((key.startsWith('J')?key+'　':'')+labels[key],progress('val-'+key,'—'))}${slider(key,min,max,key==='grip'?.001:.1,rig.pose[key])}</div>`).join('')}</div>`
      html+=head(SlidersHorizontal,'四指接触力')+'<div class="forces">'+rig.digits.map(({id,index})=>`<div>${modules[id]}${progress('force-'+index,'—')}</div>`).join('')+'</div>'
      html+=field('抽芯位移',progress('mm','0.00 mm'))
    } else if(mode==='disassemble') {
      html+=head(Wrench,'拆装顺序')+field('检修托盘',removed.size+' / '+parts.length)
        +`<div class="pair">${button('step',PackageOpen,'单步拆卸')}${button('undo',PackageCheck,'单步拼装')}</div>
        <div class="pair">${button('strip',null,'全部拆卸')}${button('assemble',null,'全部复原')}</div>`
      if(state.ready)html+=`<div class="ready">${icon(LocateFixed,16)} 可回装 · ${byId.get(state.ready).meta.nameZh}</div>`
    } else if(mode==='section') {
      const axis=section.axis,range={x:[-400,400],y:[-40,380],z:[-235,235]}[axis]
      html+=head(ScanLine,'剖面控制')+`<div class="pair">${['x','y','z'].map(dir=>button('axis:'+dir,null,dir.toUpperCase(),dir,dir===axis?'active':'')).join('')}</div>`
        +field('截面偏移',progress('offset',section.offset_mm,' mm'))+slider('cut',...range,.1,section.offset_mm)
        +toggle('excludeFasteners','紧固件与传动件免剖',section.excludeFasteners)+field('填充角度','45°')+field('封口轮廓',progress('loops',state.caps?.contours??0))
    } else if(mode==='quad') {
      html+=head(Grid2X2,'工程视图')+field('投影方式','第三角法')+field('尺寸单位','毫米')+toggle('dimensions','显示尺寸标注',state.dimensions)
    } else {
      html+=head(Cuboid,'整机装配')+field('子总成',groups.length+' 组')+field('独立零件',parts.length+' 件')+field('零件料号',model.summary().uniquePartNumbers+' 种')+toggle('labels','显示引线标注',state.labels)
    }
    if(rig.brokenChains.length)html+=`<div class="fault">${icon(Unplug)}传动断开<br>${rig.brokenChains.map(key=>modules[key]||labels[key]||'肘部驱动').join('、')}</div>`
    query('#settings').innerHTML=html
  }
  function info() {
    const item=byId.get(state.selected)
    if(!item) {
      query('#info').innerHTML=`<div class="empty">${icon(MousePointer2,22)}选择零件查看属性</div>`
      return
    }
    const {meta}=item,id=meta.instanceId,detached=removed.has(id)
    const blockers=detached?model.required(id):model.blocked(id)
    const children=blockers.map(key=>button('pick:'+key,ChevronRight,byId.get(key).meta.nameZh,byId.get(key).meta.nameZh,'prereq')).join('')
    const length=meta.dimensions_mm.map(value=>Number(value.toFixed(1))).join(' × ')
    query('#info').innerHTML=head(FileBox,'零件属性')+`<div class="detail"><img src="${display.thumbnail(id)}"><div><strong>${meta.nameZh}</strong><small>${meta.nameEn}</small><em>${meta.partNumber}</em></div></div>`
      +field('所属总成',modules[meta.subassemblyId])+field('材料',meta.material)+field('包络 / mm',length)+field('估算质量',meta.mass_g.toLocaleString('en-US')+' g')+field('配合',meta.mateType)
      +field('建议公差',item.exempt?'± 0.01 mm':'± 0.05 mm')+field('状态',detached?'已拆卸':'在位')
      +`<div class="pair">${button('focus',Focus,'聚焦')}${button('isolate',Eye,state.isolate?'退出独显':'独显')}</div>`
      +(state.mode==='disassemble'?button(detached?'install':'remove',detached?PackageCheck:PackageOpen,detached?'拼装此件':'拆卸此件','操作选中零件','primary wide'):'')
      +(blockers.length?`<div class="deps">${field(detached?'需先拼装':'前置锁紧件',blockers.length+' 件')}${children}${state.mode==='disassemble'?button('auto-remove',Waypoints,detached?'按序拼装':'按序拆卸','','primary wide'):''}</div>`:'')
  }
  let trayPage=0
  function tray() {
    const count=removed.size,slots=[...removed].reverse(),offset=trayPage*6
    query('#tray').innerHTML=state.mode==='disassemble'&&count?`<div class="tray-head">${icon(Layers,16)}检修零件托盘<span>${count} 件</span><div class="grow"></div>${button('prev',ChevronLeft,'','上一页')}${1+trayPage}/${Math.ceil(count/6)}${button('next',ChevronRight,'','下一页')}</div><div class="tray-grid">${slots.slice(offset,offset+6).map(id=>`<button class="${state.ready===id?'ready-item':''}" data-action="tray:${id}" title="${byId.get(id).meta.nameZh}"><img src="${display.thumbnail(id)}"><small>${byId.get(id).meta.partNumber}</small></button>`).join('')}</div>`:''
  }
  function overlay() {
    const {width,height,active,quad}=view
    const overlay=query('#callouts')
    if(!state.lab&&state.mode==='assembly'&&state.labels&&!quad&&!state.isolate) {
      const points=[['spur_60','01','回转云台',-114,76],['main_upper','02','碳纤维平行臂',-150,-84],['fore_nut','03','滚珠丝杠',126,-99],['housing','04','差动机械腕',24,-141],['bayonet_ring','05','陀螺芯体',105,83]]
      const placed=[]
      overlay.innerHTML=points.map(([id,number,label,dx,dy])=>{
        const item=byId.get(id)
        if(!item.node.visible)return ''
        const point=item.node.localToWorld(item.center.clone()).project(active)
        const left=(point.x+1)*width/2,top=(1-point.y)*height/2
        if(Math.abs(point.x)>1||Math.abs(point.y)>1)return ''
        const targetX=Math.max(76,Math.min(width-77,left+dx))
        let targetY=Math.max(72,Math.min(height-48,top+dy))
        for(const prior of placed) {
          if(Math.abs(prior.left-targetX)<132&&Math.abs(prior.top-targetY)<39)targetY=prior.top+(targetY<prior.top?-41:41)
        }
        placed.push({left:targetX,top:targetY})
        return `<svg><path d="M${left} ${top} L${targetX} ${targetY}"/><circle cx="${left}" cy="${top}" r="3.2"/></svg><button data-action="pick:${id}" style="left:${targetX}px;top:${targetY}px"><b>${number}</b>${label}</button>`
      }).join('')
    } else overlay.innerHTML=''
    const distance=active.position.distanceTo(view.controls.target)
    const span=active.isOrthographicCamera?(active.top-active.bottom)/active.zoom:2*distance*Math.tan(active.fov*Math.PI/360)
    query('.ruler span').style.width=`${height/span*50}px`
    query('#quad-labels').innerHTML=quad?['TOP　俯视','ISO　等轴测','FRONT　正视','RIGHT　右视'].map((label,index)=>{
      const projection=view.drawings[[0,-1,1,2][index]],length=index===3?470:800
      const scale=projection?height/2/(projection.top-projection.bottom):1
      const measure=projection&&state.dimensions?`<div class="dimension" style="width:${length*scale}px"><b>${length}.00 mm</b></div>`:''
      return `<div class="cell" style="--grid:${10*scale}px"><span>${label}</span>${measure}</div>`
    }).join(''):''
  }
  function range(key,value) {
    const element=query(`[data-range="${key}"]`)
    if(!element)return
    element.value=value
    element.style.setProperty('--fill',(value-element.min)/(element.max-element.min)*100+'%')
  }
  function values() {
    range('time',state.time)
    put('#clock','00:'+String(Math.floor(state.time*20)).padStart(2,'0'))
    put('#status',state.playing?'仿真运行中':state.mode==='motion'?'仿真已暂停':'静态检视')
    for(const [index,node] of query('.phase-labels').querySelectorAll('button').entries())node.classList.toggle('current',index===rig.pose.phase-1)
    if(state.mode==='motion') {
      for(const key of Object.keys(limits)) {
        const value=rig.pose[key]
        range(key,value)
        put('#val-'+key,key==='grip'?(value*100).toFixed(1)+' %':value.toFixed(1)+'°')
      }
      for(const digit of rig.digits)put('#force-'+digit.index,digit.force.toFixed(1)+' N')
      put('#mm',rig.pose.stroke.toFixed(2)+' mm')
    }
    if(state.mode==='exploded') {
      range('explode',state.explode)
      put('#percent',Math.round(state.explode*100)+' %')
      query('.steps')?.querySelectorAll('button').forEach((button,index)=>button.classList.toggle('active',index===Math.max(0,Math.ceil(state.explode*5)-1)))
    }
    if(state.mode==='section') {
      range('cut',state.section.offset_mm)
      put('#offset',state.section.offset_mm+' mm');put('#loops',state.caps?.contours||0)
    }
  }
  function layout() {
    for(const [name,value] of Object.entries({lab:state.lab,cad:!state.lab,quad:view.quad,flat:state.flat,playing:state.playing,clean:state.clean,transporting:state.mode==='motion',noTree:state.noTree,noInspector:state.noInspector}))body.classList.toggle(name,!!value)
    for(const node of document.querySelectorAll('nav button'))node.classList.toggle('active',node.dataset.action==='mode:'+(view.quad?'quad':state.mode))
    query('[data-select="style"]').value=state.style
    query('[data-select="view"]').value=Object.hasOwn(presets,view.preset)?view.preset:'iso'
    query('.play').innerHTML=icon(state.playing?Pause:Play,20)
    query('.play').title=state.playing?'暂停 (Space)':'播放 (Space)'
    put('#installed',`在位 ${parts.length-removed.size} / ${parts.length}　 ·　已拆 ${removed.size}`)
    put('#faults',rig.brokenChains.length?`传动断开 ${rig.brokenChains.length} 路`:'')
    put('#mesh-count',`三角面　${state.triangles.toLocaleString()}`)
    query('.view-caption').textContent=state.flat?'BOM　/　零件阵列':state.mode==='section'?`剖面 ${state.section.axis.toUpperCase()} – ${state.section.axis.toUpperCase()}`:''
    view.resize()
  }
  function refresh() {
    layout()
    if(!state.lab) {
      trayPage=Math.min(trayPage,Math.max(0,Math.ceil(removed.size/6)-1))
      controls();tree();info();tray()
    }
    values()
  }
  query('#search').addEventListener('input',event=>{filter=event.target.value.trim().toLowerCase();tree()})
  body.addEventListener('click',event=>{
    const target=event.target.closest('[data-action]')
    if(!target)return
    const [action,key]=target.dataset.action.split(':')
    if(action==='group') {if(open.has(key))open.delete(key);else open.add(key);tree()}
    else if(action==='collapse') {if(open.size)open.clear();else groups.forEach(group=>open.add(group.id));tree()}
    else if(action==='clear') {query('#search').value='';filter='';tree()}
    else if(action==='prev'||action==='next') {trayPage=Math.max(0,Math.min(Math.ceil(removed.size/6)-1,trayPage+(action==='next'?1:-1)));tray()}
    else if(action==='phase')actions.seek(timestamps[+key]+.001)
    else actions.dispatch(action,key)
  })
  body.addEventListener('input',event=>{
    const key=event.target.dataset.range
    if(key)actions.input(key,+event.target.value)
  })
  body.addEventListener('change',event=>{
    const {toggle,select}=event.target.dataset
    if(toggle)actions.dispatch(toggle,event.target.checked)
    if(select)actions.dispatch(select,event.target.value)
  })
  function reveal(id) {
    if(!byId.has(id))return
    open.add(byId.get(id).meta.subassemblyId);tree()
    query('#branches .selected')?.scrollIntoView({block:'nearest'})
  }
  return {refresh,layout,notice,values,tree,info,overlay,reveal}
}
