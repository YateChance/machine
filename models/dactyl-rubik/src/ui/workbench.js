import { Vector3, Box3 } from 'three'
import { icon, logo } from './icons.js'
import { assemblies, fingerNames, digits } from '../spec/bom-schema.js'

const modes = [['assembly','cube','装配检视'],['exploded','explode','爆炸视图'],['disassemble','wrench','逐件拆装'],['motion','motion','运动仿真'],['section','section','剖面视图'],['quad','quad','工程四视图']]
const styles = {pbr_clean:'工业 PBR',pbr_edges:'着色与边线',xray:'传动透视',clay:'工程灰模'}
const cameras = {iso:'等轴测',front:'正视',back:'后视',left:'左视',right:'右视',top:'俯视',palmar:'掌心',dorsal:'掌背',knuckle_macro:'关节特写',pbr_macro:'材质微距'}
const presets = {auto:'单手拧魔方',manual:'手动单步',open_rest:'零位标定伸展',precision_pinch:'精密对捏',finger_wave:'五指波浪巡检',power_grasp:'五指抓握'}
const $ = key => document.getElementById(key)
const actions = (name,label,glyph='',className='',title=label) => `<button data-do="${name}" class="${className}" title="${title}" aria-label="${title}">${glyph?icon(glyph):''}${label}</button>`
const tool = (name,glyph,title,className='') => actions(name,'',glyph,`tool ${className}`,title)
const select = (key,items,chosen) => `<label class="select"><select aria-label="${key}" id="${key}">${Object.entries(items).map(([value,text])=>`<option ${chosen===value?'selected':''} value="${value}">${text}</option>`).join('')}</select>${icon('down',13)}</label>`
const buttonRow=(items,selected='')=>`<div class="buttons">${items.map(([code,label,glyph])=>actions(code,label,glyph,code===selected?'chosen':'')).join('')}</div>`
const section=(title,contents,action='')=>`<section><h3>${title}${action}</h3>${contents}</section>`
const labelRow=(label,content)=>`<div class="row"><span>${label}</span>${content}</div>`
const property=(label,value)=>`<div class="property"><dt>${label}</dt><dd>${value}</dd></div>`
const toggle=(action,label,enabled)=>`<button data-do="${action}" class="toggle ${enabled?'on':''}">${label}<i></i></button>`
const fromParts=(items,id)=>items.find(part=>part.id===id)
const badge=(value)=>`<span class="badge">${value}</span>`

export class Workbench {
  expanded = new Set(['lab_mount'])
  query = ''
  labels = true
  trayPage = 0
  constructor(app) {
    this.app=app
    this.model=app.model
    this.view=app.view
    this.stage=$('stage')
    const {bom}=this.model
    const header=`<header><div class="brand">${logo}<strong>DACTYL</strong><span>STUDIO</span></div>
      <nav>${modes.map(([key,glyph,zh])=>actions('mode:'+key,zh,glyph)).join('')}</nav>
      <div class="headEnd">${actions('drawer:left','装配结构','tree','drawerButton')}${actions('drawer:right','属性','sliders','drawerButton')}${actions('clean','实验室实景','expand','cinema')}</div></header>`
    const side=`<aside id="left"><div class="panelTitle">${icon('tree',19)}<b>装配结构</b>${badge(bom.parts.size)}${tool('collapse','layersOff','折叠全部')}</div>
      <div class="search">${icon('search',16)}<input autocomplete="off" id="query" placeholder="搜索零件、料号…"><kbd>/</kbd></div>
      <div id="tree"></div><div id="treeTools"></div></aside>`
    this.stage.insertAdjacentHTML('beforebegin',header+side)
    this.stage.insertAdjacentHTML('afterend',`<aside id="right"><div class="panelTitle" id="panelName"></div><div class="panelScroll"><div id="controls"></div><div id="detail"></div></div></aside>
      <footer><span class="signal"></span><span id="health"></span><i></i><span id="installed"></span><i></i>10 个子总成<div class="spacer"></div><span id="position"></span><i></i>毫米 · mm<i></i>WebGL 2</footer>`)
    this.stage.insertAdjacentHTML('beforeend',`<div id="overlay"><div class="viewTools"><span class="swatch"></span>${select('style',styles,this.view.style)}<i></i>${tool('labels','label','引线标注','active')}${tool('frame','focus','适应窗口 F')}${tool('home','home','重置视角')}</div>
      <div id="modeStamp"></div><div id="viewCube"><svg viewBox="0 0 94 81" width="92" height="79"><g stroke="#8b99ac" stroke-linejoin="round"><path data-do="camera:top" d="M47 3 82 20 47 38 12 20Z" fill="#fff"/><path data-do="camera:front" fill="#edf1f5" d="M12 20 47 38 47 77 12 58Z"/><path data-do="camera:right" fill="#cbd5df" d="M47 38 82 20 82 58 47 77Z"/></g><g fill="#455365" font-size="12" font-weight="600" text-anchor="middle" pointer-events="none"><text x="47" y="24">上</text><text transform="translate(29 52) skewY(28)">前</text><text transform="translate(65 52) skewY(-28)">右</text></g></svg>${select('camera',cameras,'iso')}</div>
      <svg id="annotations"></svg><div id="quadOverlay"></div><div id="axes"></div><div id="rail">${tool('in','zoomin','放大')}${tool('out','zoomout','缩小')}${tool('fit','orbit','等轴测')}</div>
      <div id="scale"></div><div id="tray"></div><div id="player"></div><div id="toast"></div></div>`)
    document.body.insertAdjacentHTML('beforeend',`<button id="shade" data-do="drawer" aria-label="返回工作台"></button><button id="exit" data-do="clean">${icon('expand')} 返回工作台 <kbd>Esc</kbd></button>`)
    $('query').oninput=event=>{this.query=event.target.value.trim().toLowerCase();this.tree()}
    document.body.addEventListener('click',event=>{
      const target=event.target.closest('[data-do]')
      if(target && !target.disabled) app.action(target.dataset.do)
    })
    document.body.addEventListener('change',event=>app.change(event.target.id,event.target.value))
    document.body.addEventListener('input',event=>{
      if(event.target.type==='range') app.slide(event.target.id,Number(event.target.value))
    })
  }
  tree() {
    const {bom}=this.model, {finish}=this.view
    const match = part=>[part.id,part.meta.partNumber,part.meta.nameZh,part.meta.nameEn].join(' ').toLowerCase().includes(this.query)
    const rows=bom.groups.map(({id,zh,items})=>{
      const filtered=this.query && !zh.includes(this.query)?items.filter(match):items
      if(!filtered.length) return ''
      const open=this.expanded.has(id)||!!this.query
      const groupSelected=finish.isolated===id, hidden=items.every(part=>part.hidden)
      const header=`<div class="branch ${groupSelected?'selected':''}"><button data-do="toggle:${id}">${icon(open?'down':'chevron',13)}${icon(open?'layers':'assembly',17)}<span>${zh}</span><small>${filtered.length}</small></button>${tool('eye:'+id,hidden?'hidden':'eye','总成显隐')}${tool('only:'+id,'isolate','独显总成','only')}</div>`
      return header+(open?`<div class="leaves">${filtered.map(part=>`<div class="leaf ${finish.selected===part.id?'selected':''} ${part.installed?'':'removed'}" title="${part.meta.partNumber} · ${part.meta.mateType}"><button data-do="select:${part.id}">${icon('cube',15)}<span>${part.meta.nameZh.replace(/^.+ · /,'')}</span><small>${part.installed?({Fastened:'固定',Revolute:'转动',Concentric:'同轴',PulleyWrap:'绕线',FourBarPin:'铰接'})[part.meta.mateType]||'配合':'已拆'}</small></button>${tool('eye:'+part.id,part.hidden?'hidden':'eye','零件显隐')}</div>`).join('')}</div>`:'')
    }).join('')
    $('tree').innerHTML=`<button data-do="root" class="root">${icon('down',13)}${icon('layers',19)}Dactyl Hand <small>ASM</small></button>${rows||'<p class="muted">没有匹配零件</p>'}`
    $('treeTools').innerHTML=buttonRow([['show','全显','eye'],['only','独显','isolate'],['ghost','透视','xray']],finish.isolated?'only':'')
  }
  details() {
    const {bom,state}=this.model, selected=bom.parts.get(this.view.finish.selected)
    if (!selected) {
      const mass=[...bom.parts.values()].reduce((sum,part)=>sum+part.meta.mass_g,0)
      $('detail').innerHTML=section('装配属性',`<div class="partName"><span class="partIcon">${icon('layers',23)}</span><div><b>Dactyl Hand</b><small>DH-27 · REV 02</small></div></div>
        <dl>${property('总成类型','水平前臂台架')}${property('独立零件',bom.parts.size+' 件')}${property('零件料号',bom.prototypes.size+' 种')}${property('估算质量',(mass/1000).toFixed(3)+' kg')}${property('传动结构','20 路肌腱')}${property('魔方规格','3 × 3 × 3')}</dl>`)
      return
    }
    const {id,meta,installed}=selected, locks=state.locks(id)
    const blockers=locks.map(key=>`<button class="lock" data-do="select:${key}">${icon('lock',13)}${state.get(key).meta.nameZh}${icon('chevron',12)}</button>`).join('')
    $('detail').innerHTML=section('零件属性',`<div class="partName"><span class="partIcon">${icon('cube',24)}</span><div><b>${meta.nameZh}</b><small>${meta.partNumber} · ${installed?'在位':'已拆卸'}</small></div>${tool('clear','close','取消选择')}</div>
      <dl>${property('所属总成',fromParts(bom.groups,selected.sub).zh)}${property('材料',meta.material)}${property('尺寸 (mm)',meta.dimensions_mm.map(size=>+size.toFixed(2)).join(' × '))}${property('质量',meta.mass_g+' g')}${property('配合',meta.mateType)}${property('爆炸阶段','0'+meta.stage+' / 05')}</dl>
      ${buttonRow([['eye:'+id,selected.hidden?'显示':'隐藏','eye'],['only:'+id,'独显','isolate'],['ghost','透视','xray']])}
      ${installed && locks.length?`<details class="locks" ${this.app.mode==='disassemble'?'open':''}><summary>前置锁紧件 · ${locks.length}</summary>${blockers}</details>`:''}
      ${this.app.mode==='disassemble'?actions(installed?'removeAuto':'install',installed?(locks.length?'按序解锁并拆下':'拆下此件'):'拼装此件',installed?'wrench':'arrow','primary wide'):''}`)
  }
  motionPanel() {
    const {study,state}=this.model
    const commands=['U',"U'",'R',"R'",'F',"F'",'L',"L'",'D',"D'"]
    const fault=state.broken().map(key=>fingerNames[digits.indexOf(key)]||({cube:'魔方',wrist:'腕部'})[key])
    const problem=state.tray.find(id=>state.get(id).chain)
    return (fault.length?`<div class="warning">${icon('info')}<div><b>${fault.join('、')}传动断开</b><p>缺件：${state.get(problem).meta.nameZh}</p>${actions('repair','前往拼装','wrench')}</div></div>`:'')+
      section('运动预设',select('preset',presets,study.preset)+toggle('auto','自动打乱与复原',study.auto))+
      section('魔方指令',`<div class="moves">${commands.map(move=>actions('move:'+move,move.replace("'",'′'))).join('')}</div>
        ${labelRow('掌内翻面',buttonRow(['X','Y','Z'].map(axis=>['move:'+axis,axis,'reset'])))}
        ${buttonRow([['shuffle','随机打乱','shuffle'],['solve','自动复原','reset']])}`)+
      section('手指驱动',`<div class="meters">${fingerNames.map((name,index)=>`<div>${name}<div class="meter"><i id="meter${index}"></i></div><output id="tension${index}"></output></div>`).join('')}</div>`,badge('行程 %'))
  }
  modePanel() {
    const {app,view,model}=this, {state,bom}=model
    const mode=app.mode
    $('panelName').innerHTML=`${icon('sliders',18)}<b>${({motion:'运动控制',assembly:'属性管理器',section:'剖面设置',exploded:'爆炸控制',disassemble:'拆装引导',quad:'视口设置'})[mode]}</b>${tool('resetMode','reset','重置当前模式')}`
    let html=''
    if(mode==='motion') html=this.motionPanel()
    if(mode==='assembly') html=section('检视选项',labelRow('渲染样式',select('render',styles,view.style))+toggle('labels','总成引线标注',this.labels)+toggle('isolateGroup','独显当前总成',!!view.finish.isolated))
    if(mode==='quad') html=section('正交投影',`${labelRow('投影视角',badge('第三角法'))}${labelRow('网格间隔',badge('10 / 50 mm'))}${toggle('labels','尺寸标注',this.labels)}${actions('fit','适应四视口','focus','wide')}`)
    if(mode==='exploded') {
      const options={ALL:'整机全局爆炸',...Object.fromEntries(assemblies.map(group=>['SUB:'+group.id,group.zh]))}
      html=section('爆炸范围',`${select('scope',options,view.scope)}${buttonRow([['freeze','定格当前姿态'],['zero','回基准零位']],app.zero?'zero':'freeze')}`)+
        section('轴向分离',`<input id="factor" aria-label="爆炸比例" type="range" min="0" max="100" value="${Math.round(view.factor*100)}"><div class="minmax"><span>装配</span><span>全展开</span></div>
          <div class="stages">${['外壳与紧固件','触觉头与分指模块','轴承、卡簧与销轴','连杆与导向滑轮','执行器与主骨架'].map((label,index)=>`<button data-do="stage:${index}"><i>0${index+1}</i>${label}${icon('check',15)}</button>`).join('')}</div>`,`<output id="percent"></output>`)+
        section('显示选项',toggle('lines','爆炸轨迹线',view.lines)+toggle('catalog','BOM 蓝图平铺',view.flat))
    }
    if(mode==='section') {
      const {axis,offset_mm,excludeFasteners}=view.section.config
      html=section('剖切平面',`${buttonRow(['x','y','z'].map(value=>['axis:'+value,value.toUpperCase()+' 轴']),'axis:'+axis)}
        ${labelRow('轴向偏移',`<output id="offsetText">${offset_mm} mm</output>`)}<input id="offset" aria-label="轴向偏移" type="range" min="-180" max="200" step=".5" value="${offset_mm}">${toggle('exclude','紧固件与传动轴销免剖',excludeFasteners)}${labelRow('断面填充','<span class="hatch"></span>45° 斜纹')}`)
    }
    if(mode==='disassemble') {
      const previous=state.tray.at(-1), next=state.next()
      html=section('拆卸进度',`<div class="bar"><i style="width:${100*state.tray.length/bom.parts.size}%"></i></div>${buttonRow([['removeStep','单步拆卸','wrench'],['installStep','单步拼装','arrow']])}
      ${buttonRow([['removeAll','全部拆卸'],['assemble','全部复原']])}`,badge(`${state.tray.length} / ${bom.parts.size}`))+
        section('拼装引导',previous?`<button class="guide" data-do="installStep">${icon('cube',22)}<span><b>${state.get(previous).meta.nameZh}</b><small>对准青色虚影 · 点击装回</small></span>${icon('arrow')}</button>`:`<p>${next?'选择零件查看锁止关系，或单步拆卸。':'已全部拆卸'}</p>`)
    }
    $('controls').innerHTML=html
    this.details()
    this.updateFactor()
  }
  updateFactor() {
    if(!$('percent')) return
    const amount=Math.round(this.view.factor*100)
    $('percent').textContent=amount+'%'
    $('factor').value=amount
    $('factor').style.setProperty('--fill',amount+'%')
    document.querySelectorAll('.stages button').forEach((button,index)=>{
      button.className=amount>=[18,42,65,85,100][index]?'done':amount>=[0,18,42,65,85][index]?'current':''
    })
  }
  tray() {
    const ids=this.model.state.tray.slice().reverse(), length=ids.length
    const perPage=Math.min(9,Math.max(1,Math.floor((this.view.width-155)/96)))
    const pages=Math.max(1,Math.ceil(length/perPage))
    this.trayPage=Math.max(0,Math.min(this.trayPage,pages-1))
    const visible=ids.slice(this.trayPage*perPage,(this.trayPage+1)*perPage)
    $('tray').innerHTML=this.app.mode==='disassemble'&&length?`<b>检修托盘<small>${length} 件</small></b>${tool('prevTray','left','上一页')}${visible.map(id=>`<button data-do="install:${id}" class="slot" title="${this.model.state.get(id).meta.nameZh}"><span data-slot="${id}"></span><small>${this.model.state.get(id).meta.partNumber}</small></button>`).join('')}${tool('nextTray','chevron','下一页')}`:''
    this.view.tray.refresh(this.view.finish.selected)
  }
  render() {
    const {app,view,model}=this,{study}=model
    document.body.classList.toggle('clean',view.clean)
    document.body.dataset.mode=app.mode
    for (const button of document.querySelectorAll('nav button')) button.classList.toggle('current',button.dataset.do==='mode:'+app.mode)
    $('style').value=view.style
    $('camera').value=cameras[view.preset]?view.preset:'iso'
    $('overlay').classList.toggle('quad',view.quad)
    $('overlay').classList.toggle('flat',view.flat)
    $('quadOverlay').innerHTML=view.quad?['俯视图 · TOP','等轴测 · ISO','正视图 · FRONT','右视图 · RIGHT'].map((name,index)=>`<span class="quadName q${index}">${name}</span>`).join(''):''
    $('modeStamp').textContent=view.flat?'BOM  /  零件图录    ·    独立缩放':app.mode==='section'?'A — A   /   剖面':app.mode==='exploded'?'EXP  /  静止爆炸':''
    $('player').innerHTML=app.mode==='motion'?`${tool('play',study.running?'pause':'play','播放 / 暂停 · 空格键','play')}${tool('next','next','下一拍')}
    <i></i><b id="notation"></b><div class="timeline"><div><span id="phase"></span><small id="clock"></small></div><div id="scrub" class="bar"><i id="elapsed"></i></div></div>${select('speed',{'0.25':'0.25×','0.5':'0.5×','1':'1.0×','1.5':'1.5×','2':'2.0×'},String(study.speed))}${tool('resetStudy','reset','回到初始状态')}`:''
    this.tree();this.modePanel();this.tray();this.live()
    document.querySelector('.viewTools [data-do="labels"]').classList.toggle('active',this.labels)
    const {installedCount,totalInstances}=model.bom.summary()
    $('installed').textContent=`${installedCount} / ${totalInstances} 件在位`
    const healthy=!model.state.broken().length
    $('health').textContent=healthy?'配合正常':'传动断开'
    document.querySelector('.signal').classList.toggle('fault',!healthy)
  }
  live() {
    const {study,cube}=this.model
    if(!$('phase')) return
    const play=$('player').querySelector('.play'), state=study.running?'pause':'play'
    if (play.dataset.state!==state) {play.innerHTML=icon(state,16);play.dataset.state=state}
    $('notation').textContent=study.holding?(cube.active?.move||study.queue[0]||'—'):'J4'
    $('phase').textContent=study.holding?(study.fault.length?'传动断开':study.phaseName):presets[study.preset]
    $('clock').textContent=study.holding?`${String(study.steps+1).padStart(2,'0')}  /  ${Math.abs((cube.active?.angle||0)*180/Math.PI).toFixed(1)}°`:`${study.time.toFixed(1)} s`
    $('elapsed').style.width=100*(study.holding?study.progress:study.time%3/3)+'%'
    study.tensions.forEach((tension,index)=>{
      const value=Math.round(tension*100)
      $('meter'+index).style.width=value+'%'
      $('tension'+index).textContent=value+'%'
    })
  }
  toast(message) {
    $('toast').textContent=message
    clearTimeout(this.timeout)
    this.timeout=setTimeout(()=>{$('toast').textContent=''},3000)
  }
  overlay() {
    const {view,app}=this, {width,height,camera,controls,quad,flat}=view
    if(view.clean) return
    const span = 2*Math.tan(camera.fov*Math.PI/360)*camera.position.distanceTo(controls.target)
    const scale = [1,2,5,10,20,50,100,200,500].filter(value=>value*height/span<110).at(-1)||1
    $('scale').innerHTML=`<span style="width:${scale*height/span}px"></span>${scale} mm`
    $('position').textContent = flat?'BOM 图录':quad?'正交 / 透视':`${cameras[view.preset]||'自由视角'}  ·  ${styles[view.style]}`
    const inv=camera.quaternion.clone().invert()
    $('axes').innerHTML=`<svg width="92" height="92" viewBox="-46 -46 92 92">${['X','Y','Z'].map((label,index)=>{
      const point=new Vector3().setComponent(index,1).applyQuaternion(inv)
      const color=['#e45e43','#219467','#3878cc'][index]
      return `<path stroke="${color}" stroke-width="2" d="M0 0L${point.x*28} ${-point.y*28}"/><text x="${point.x*38}" y="${-point.y*38+3.5}" fill="${color}" font-size="11" font-weight="650" text-anchor="middle">${label}</text>`
    }).join('')}<circle fill="#66798a" r="3"/></svg>`
    let markup=''
    if (this.labels && quad) {
      const measures = [
        [view.ortho.top,0,0,'drum_shell',[-113,0,59],[-42,0,59]],
        [view.ortho.front,0,height/2,'drum_lock',[-40.7,-60,0],[-6.7,-60,0]],
        [view.ortho.right,width/2,height/2,'lab_base',[-151,-63,77],[-151,-63,-77]]
      ]
      for (const [cam,left,top,id,start,end] of measures) {
        if(!this.model.state.get(id).object.visible) continue
        const length=new Vector3(...start).distanceTo(new Vector3(...end)).toFixed(0)
        const [first,last]=[start,end].map(point=>new Vector3(...point).project(cam))
        if(Math.max(Math.abs(first.x),Math.abs(last.x),Math.abs(first.y))>.97) continue
        const from=left+width*(first.x+1)/4, to=left+width*(last.x+1)/4
        const origin=top+height*(1-first.y)/4+5, baseline=top+height*.5-28
        if (baseline-origin<20) continue
        markup+=`<path opacity=".55" d="M${from} ${origin}V${baseline+9}M${to} ${origin}V${baseline+9}"/><path d="M${from-6} ${baseline}H${to+6}M${from-4} ${baseline+4}l8 -8 M${to-4} ${baseline+4}l8 -8"/><text x="${(from+to)/2}" y="${baseline-7}" text-anchor="middle">${length} mm</text>`
      }
    } else if(!flat && this.labels && ['motion','assembly','section'].includes(app.mode) && width>620) {
      const sections=app.mode==='section'
      const anchors = [
        [sections?'servo_03':'drum_shell',sections?'伺服线轮组':'前臂肌腱鼓轮',.218,.225],
        ['wrist_bearing_0','双轴万向节',.478,.182],
        ['cube_core','三阶魔方',.746,.228],
        ['blue_jst','传感器线束',.415,.798],
        ['index_pip_pin','食指关节',.846,.745]
      ]
      for(const [id,label,anchorX,anchorY] of anchors) {
        const part=this.model.state.get(id)
        if(!part.object.visible || (id==='cube_core' && !this.model.study.holding)) continue
        const bounds=new Box3().setFromObject(part.object)
        const point=bounds.getCenter(new Vector3())
        if(id==='drum_shell') point.add(new Vector3(0,40,38))
        if(id==='cube_core') point.add(new Vector3(0,24,8))
        const [px,py,depth]=view.project(point)
        if(px<0 || py<0 || px>width || py>height || depth>1) continue
        const tx=anchorX*width, ty=anchorY*height, side=tx>px?1:-1
        const half=label.length*6.4+10
        markup+=`<g data-do="select:${id}" class="callout"><path d="M${px} ${py}L${tx-side*(half+13)} ${ty}H${tx}"/><circle cx="${px}" cy="${py}" r="3.2"/><rect x="${tx-half}" y="${ty-13}" width="${half*2}" height="26" rx="4"/><text x="${tx}" y="${ty+4.3}" text-anchor="middle">${label}</text></g>`
      }
    }
    $('annotations').innerHTML=markup
    this.live()
  }
}
