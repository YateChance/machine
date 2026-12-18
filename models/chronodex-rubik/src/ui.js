import {subassemblies} from './assembly.js'
import {sequence} from './cube.js'
import {brokenChains} from './motion.js'
import {vec,rad} from './geometry.js'

export const modes={inspect:'装配检视',explode:'爆炸视图',disassembly:'逐件拆装',motion:'运动仿真',section:'剖面视图',quad:'工程四视图'}
const glyphs={inspect:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10',explode:'M3 7l9-5 9 5-9 5z M3 12l9 5 9-5 M3 17l9 5 9-5',disassembly:'M14 5a6 6 0 0 0-7.5 7.5L2 17l5 5 4.5-4.5A6 6 0 0 0 19 10l-4 4-5-5z',motion:'M3 13h4l3-9 4 16 3-9h4',section:'M3 5h18v14H3zM8 5v14m0-8 6-6m-6 13L21 5m-7 14 7-7',quad:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',play:'M6 3l14 9-14 9z',pause:'M7 4v16M17 4v16',next:'M5 5l11 7-11 7z M19 5v14',eye:'M2 12Q12-3 22 12 12 27 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M16 16l5 5',focus:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',reset:'M4 10a8.5 8.5 0 1 1 2 8M4 4v6h6',chevron:'M8 5l7 7-7 7',tray:'M3 7h18v12H3zM3 13h5l2 3h4l2-3h5',lab:'M9 3h6M10 3v7L4 20h16l-6-10V3M8 14h8',view:'M3 5h18v14H3zM7 9h10m-10 3h6',expand:'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',close:'M5 5l14 14M5 19 19 5',check:'M4 12l5 5L20 6',cross:'M12 3v18M3 12h18'}
export const icon=(name,size=17)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[name]??glyphs.inspect}"/></svg>`
const brand=`<svg class="logo" width="38" height="42" viewBox="0 0 38 42" fill="none"><path d="M19 1 36 10.8 28.6 15 19 9.6 9.4 15v11.3L19 32l9.6-5.7 7.4 4.3L19 41 2 31V11Z" fill="currentColor"/><path d="m19 15 10.1 5.9L19 27l-5.1-3v-6Z" fill="currentColor"/></svg><div><strong>CHRONO<span>-</span>DEX <b>V5</b></strong><small>DEXTEROUS HAND LAB</small></div>`
const button=(action,content,cls='',title='')=>`<button data-action="${action}" class="${cls}" title="${title}">${content}</button>`
const action=(id,ico,label)=>button(id,icon(ico)+label,'action')
const select=(id,options,value)=>`<select data-setting="${id}">${Object.entries(options).map(([key,name])=>`<option value="${key}" ${key===value?'selected':''}>${name}</option>`).join('')}</select>`
const slider=(id,title,value,min,max,suffix='°',step=1)=>`<label class="range"><span>${title}</span><output>${Number(value).toFixed(step<1?1:0)}${suffix}</output><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-setting="${id}" data-unit="${suffix}"></label>`
const checkbox=(id,title,checked)=>`<label class="check"><input type="checkbox" data-setting="${id}" ${checked?'checked':''}>${title}</label>`
const cameraLabels={iso:'等轴测',front:'正面',back:'背面',left:'左侧',right:'右侧',top:'俯视',hand:'手部',macro:'微距',gear:'腕部'}
const finishNames={pbr:'工业 PBR',edge:'带边线着色',xray:'传动透视',clay:'工程灰模'}
const brandBlock=`<div class="brand">${brand}</div>`

export function markup(){
  return `<header id="top">${brandBlock}<nav>${Object.entries(modes).map(([key,name])=>button('mode:'+key,icon(key,19)+name)).join('')}</nav>${button('lab',icon('lab')+'实验室 <kbd>C</kbd>','dark')}</header>
    <aside id="tree"><div class="asideTitle">装配特征树 <span id="total"></span></div><div class="search">${icon('search')}<input placeholder="搜索名称、料号或配合" id="search" autocomplete="off"></div><div id="groups"></div><div class="treeFoot" id="treeFoot"></div></aside>
    <main id="viewport"><canvas id="view"></canvas><div id="quadGrid"></div><svg id="callouts" xmlns="http://www.w3.org/2000/svg"></svg>
    <div id="cameras"><div>${select('camera',cameraLabels,'iso')}${select('style',finishNames,'pbr')}</div><div>${button('fit',icon('expand'),'square','适合窗口')}${button('focus',icon('focus'),'square','聚焦选中件')}${button('resetView',icon('reset'),'square','复位视角')}</div></div>
    <div id="compass"><svg viewBox="0 0 90 90"></svg></div><div id="legend"></div><div id="tray"></div><div id="notice" role="status"></div>
    <div id="labTop">${brandBlock}<div class="labActions">${button('clean',icon('eye'),'glass square','隐藏浮层 · H')}${button('cad',icon('quad',18)+'CAD 工作台 <kbd>C</kbd>','dark')}</div></div>
    <div id="transport"><div class="status"><span class="dot"></span><strong id="phase"></strong><span id="move"></span></div><div class="playbar">${button('play',icon('pause'),'playToggle','播放 / 暂停 · 空格')}${button('next',icon('next'),'square','下一拍')}<div class="track"><input type="range" data-setting="time" min="0" max="1" step=".0001" value="0"></div><span id="clock"></span>${button('rate','1.0×','rate')}</div></div>
    <div id="restoreHud">${button('clean',icon('eye')+' 显示控制栏','glass')}</div></main>
    <aside id="inspector"><div id="tools"></div><div id="property"></div></aside><footer><span id="footMode"></span><span>左键旋转　·　右键平移　·　滚轮缩放</span><span id="footMeta"></span></footer>`
}

export class UI {
  constructor(app,model,studio,state){
    Object.assign(this,{app,model,studio,state})
    this.opened=new Set(['finger_index']);this.query='';this.noticeTimer=null
    this.el=id=>document.getElementById(id)
    this.el('total').textContent=`${model.parts.size} PCS`
    this.el('search').oninput=event=>{this.query=event.target.value.trim().toLowerCase();this.tree()}
  }
  notice(text,timeout=3500){
    const notice=this.el('notice');notice.textContent=text;notice.classList.toggle('on',!!text)
    clearTimeout(this.noticeTimer);if(timeout)this.noticeTimer=setTimeout(()=>notice.classList.remove('on'),timeout)
  }
  tree(){
    const {model,state,query}=this
    const groups=Object.entries(subassemblies).map(([id,[name,nameEn]],index)=>{
      const fullGroup=`${name} ${nameEn} ${id}`.toLowerCase().includes(query)
      const parts=[...model.parts.values()].filter(({meta})=>meta.subassemblyId===id&&(fullGroup||[meta.nameZh,meta.nameEn,meta.instanceId,meta.partNumber,meta.mateType].join(' ').toLowerCase().includes(query)))
      if(!parts.length)return ''
      const expanded=this.opened.has(id)||!!query
      const title=`<div class="branch ${expanded?'open':''}">${button('group:'+id,icon('chevron',13)+icon('inspect',16)+`<span>${name}</span><em>${parts.length}</em>`,'branchButton',nameEn)}</div>`
      if(!expanded)return title
      return title+`<div class="leaves">${parts.map(({id:part,meta,hidden,state:status})=>`<div class="leaf ${state.selected===part?'current':''} ${hidden?'dim':''}" data-id="${part}">${button('select:'+part,`<i class="partIcon ${status}"></i><span>${meta.nameZh}<small>${meta.nameEn}</small></span><em>${status==='tray'?'已拆':meta.mateType.split('+')[0].slice(0,5)}</em>`,'leafName',`${meta.partNumber} · ${meta.mateType}`)}${button('hide:'+part,icon('eye',14),'visibility',hidden?'显示':'隐藏')}</div>`).join('')}</div>`
    }).join('')
    this.el('groups').innerHTML=groups||'<div class="empty">没有匹配的零件</div>'
    this.el('treeFoot').innerHTML=`<i class="dot"></i> 在位 ${model.parts.size-model.tray.length} <span>已拆 ${model.tray.length}</span>${button('showAll','全部显示')}`
  }
  property(){
    const {model,state}=this,record=model.parts.get(state.selected),{meta,id}=record
    const installed=model.has(id),locks=model.blockers(id,!installed)
    const pairs=[['工程料号',meta.partNumber],['材料牌号',meta.material],['包络 / mm',meta.dimensions_mm.map(value=>+value.toFixed(2)).join(' × ')],['估算质量',meta.mass_g.toFixed(2)+' g'],['配合约束',meta.mateType],['公差 / mm','±'+meta.tolerance_mm]]
    this.el('property').innerHTML=`<div class="asideTitle">零件属性 <span class="tag">${installed?'在位':'已拆'}</span></div>
      <div class="partPreview"><canvas width="480" height="206" id="thumbnail"></canvas><span>${meta.partNumber}</span></div>
      <div class="propBody"><h2>${meta.nameZh}</h2><p>${meta.nameEn}</p><div class="propActions">${button('hide:'+id,icon('eye',15)+(record.hidden?'显示':'隐藏'))}${button('isolate',state.isolate?'取消独显':'独显')}${button('ghost',record.ghost?'实体':'透视')}${button('focus',icon('focus',15),'','聚焦')}</div>
      <dl>${pairs.map(([label,value])=>`<dt>${label}</dt><dd>${value}</dd>`).join('')}</dl>
      <h4>${installed?'前置锁紧件':'回装前置件'} <em>${locks.length}</em></h4><div class="locks">${locks.map(lock=>button('select:'+lock,icon('chevron',12)+model.parts.get(lock).meta.nameZh+' · '+lock)).join('')||'<span>无前置阻挡</span>'}</div></div>`
    this.studio.thumbnail(record,this.el('thumbnail'))
  }
  tools(){
    const {state,model}=this,{mode,section}=state
    let markup=''
    if(mode==='inspect')markup=`${checkbox('annotations','引线标注',state.annotations)}${action('local','explode','局部爆炸')}`
    if(mode==='explode')markup=`${select('scope',{all:'整机 · 全局爆炸',...Object.fromEntries(Object.entries(subassemblies).map(([id,names])=>[id,names[0]]))},state.scope||'all')}
      ${slider('explode','分离行程',state.explode*100,0,100,'%')}<div class="stages">${[0,20,42,65,85,100].map((value,index)=>button('stage:'+value,index?'S'+index:'0')).join('')}</div>
      ${checkbox('guides','爆炸轨迹线',state.guides)}${checkbox('zeroExplode','基准零位',state.zeroExplode)}${action('flat','quad',state.flat?'返回轴向爆炸':'BOM 零件平铺')}`
    if(mode==='disassembly'){
      const installed=model.has(state.selected),locks=model.blockers(state.selected,!installed)
      markup=`<div class="statusBox ${locks.length?'warn':''}">${locks.length?'请先处理 '+locks.length+' 件前置件':installed?'当前零件可拆卸':'当前零件可回装'}</div>
        ${button(installed?'remove':'install',installed?'拆下选中件':'回装选中件','primary')}
        ${button('prereq',installed?'按序拆除前置件及选中件':'按序回装前置件及选中件','wide')}
        <div class="two">${button('stepOut','单步拆卸')}${button('stepIn','单步回装')}${button('allOut','全部拆卸')}${button('allIn','全部装回')}</div>`
    }
    if(mode==='section')markup=`<div class="stages">${['x','y','z'].map(key=>button('plane:'+key,key.toUpperCase(),key===section.direction?'active':'')).join('')}</div>
      ${slider('section','剖切偏移',section.offset,section.direction==='x'?-200:-85,section.direction==='x'?170:85,' mm',.5)}${checkbox('exclude','紧固件与传动件免剖',section.exclude)}`
    if(mode==='motion'){
      const faults=brokenChains(model)
      markup=`${faults.map(({key,missing})=>`<div class="statusBox warn">${subassemblies['finger_'+key][0]} 传动断开 · ${model.parts.get(missing[0]).meta.nameZh}</div>`).join('')}
        <div class="two">${action('play',state.playing?'pause':'play',state.playing?'暂停':'播放')}${action('loop','reset','演示循环')}</div>
        ${slider('time','动作进度',state.time,0,1,'',.0001)}<div class="moves">${['U','R','F','L','D',"U'","R'","F'","L'","D'",'X','Y','Z'].map(move=>button('move:'+move,move)).join('')}</div>
        <div class="two">${button('shuffle','随机打乱')}${button('solve','自动复原')}${button('wave','五指波浪')}${button('pinch','精密对捏')}${button('zero','零位标定')}${button('resetMotion','重置微调')}</div>
        <details><summary>关节微调</summary>${slider('pitch','腕部俯仰',state.manual.pitch??-6,-18,18)}${slider('yaw','腕部偏航',state.manual.yaw??0,-20,20)}${model.fingers.map(finger=>{
          const name=subassemblies['finger_'+finger.key][0].split(' ·')[0]
          return slider('flex:'+finger.key,name+'屈曲',state.manual[finger.key]?.flex??Math.round(finger.pivots[1].rotation.z/rad),0,110)+slider('spread:'+finger.key,name+'外展',state.manual[finger.key]?.spread??Math.round(finger.abd.rotation.y/rad),-65,65)
        }).join('')}</details>`
    }
    if(mode==='quad')markup=`<div class="statusBox">第三角法 · 毫米</div>${checkbox('dimensions','显示尺寸与比例尺',state.dimensions)}`
    this.el('tools').innerHTML=`<div class="asideTitle">${modes[mode]} ${icon(mode,18)}</div><div class="toolBody ${mode}">${markup}</div>`
  }
  shell(){
    const {state,app,studio,model}=this
    app.className=`${state.lab?'lab':'cad'} ${state.clean?'clean':''} ${state.mode} ${state.flat?'flat':''}`
    for(const item of app.querySelectorAll('nav button'))item.classList.toggle('active',item.dataset.action==='mode:'+state.mode)
    const style=app.querySelector('[data-setting=style]'),cam=app.querySelector('[data-setting=camera]')
    style.value=state.style;cam.value=cameraLabels[studio.presetName]?studio.presetName:'iso'
    this.el('footMode').textContent=modes[state.mode]+'   /   '+(state.flat?'BOM':finishNames[state.style])
    this.el('footMeta').textContent=`${model.joints.length} 单轴副　 · 　${model.pins.length} 销轴　 · 　mm`
    this.el('legend').innerHTML=`<span>${state.flat?'BOM · 零件平铺':state.mode==='explode'?`五级轴向爆炸　${Math.round(state.explode*100)}%`:state.mode==='section'?`剖面 ${state.section.direction.toUpperCase()} / ${state.section.offset} mm`:studio.view.isOrthographicCamera?'正交投影':'透视投影'}</span>`
    this.el('tray').innerHTML=state.mode==='disassembly'&&model.tray.length?`<strong>${icon('tray')} 检修托盘 · ${model.tray.length}</strong><div>${model.tray.map(id=>button('tray:'+id,model.parts.get(id).meta.nameZh,state.selected===id?'active':'',id)).join('')}</div>`:''
    this.el('quadGrid').innerHTML=state.mode==='quad'?['俯视图','等轴测','正视图','右视图'].map((name,index)=>{
      const scale=studio.height/2/(index===3?230:Math.max(435/(studio.width/studio.height),226))
      const size=[342,0,342,102][index]
      return `<div class="qcell ${index===1?'persp':''}" style="--mm:${scale}px"><b>${name}</b>${index!==1&&state.dimensions?`<div class="dimension" style="width:${size*scale}px"><span>${size} mm</span></div><div class="measure" style="width:${50*scale}px">50 mm</div>`:''}</div>`
    }).join(''):''
    this.playback();this.project()
  }
  playback(){
    const {state,model}=this
    const cursor=state.time*sequence.length,idx=Math.min(sequence.length-1,Math.floor(cursor))
    const phase=state.styleMotion==='cube'?(state.custom?'手动拨转':idx<sequence.length/2?'单手打乱':'逆序复原'):({wave:'五指波浪',pinch:'精密对捏',zero:'零位标定'})[state.styleMotion]
    this.el('phase').textContent=phase;this.el('move').textContent=model.cube.move||'✓'
    const clock=time=>`00:${String(Math.floor(time*18)).padStart(2,'0')}`
    this.el('clock').textContent=clock(state.time)+' / 00:18'
    for(const slider of this.app.querySelectorAll('[data-setting=time]')){
      slider.value=state.time;slider.style.setProperty('--progress',`${state.time*100}%`)
      if(slider.previousElementSibling)slider.previousElementSibling.textContent=Math.round(state.time*100)+'%'
    }
    const play=this.app.querySelector('.playToggle')
    if(play.dataset.playing!==String(state.playing)){
      play.innerHTML=icon(state.playing?'pause':'play',18);play.dataset.playing=String(state.playing)
    }
    this.app.querySelector('.rate').textContent=state.rate.toFixed(1)+'×'
  }
  project(){
    const {studio,state,model}=this
    if(state.lab||state.mode==='quad')return
    const {width,height,view}=studio
    const relative=view.quaternion.clone().invert()
    this.el('compass').firstElementChild.innerHTML=['X','Y','Z'].map((label,index)=>{
      const dir=vec(index===0?1:0,index===1?1:0,index===2?1:0).applyQuaternion(relative)
      const color=['#be5549','#078477','#447db3'][index],left=45+dir.x*31,top=45-dir.y*31
      return `<g data-action="camera:${['right','top','front'][index]}"><path d="M45 45L${left} ${top}" stroke="${color}" stroke-width="2"/><circle cx="${left}" cy="${top}" r="9" fill="${color}"/><text x="${left}" y="${top+3.5}" fill="white" text-anchor="middle">${label}</text></g>`
    }).join('')
    const annotations=this.el('callouts')
    if(!state.annotations||state.mode!=='inspect'||state.isolate||!['iso','hero','front'].includes(studio.presetName)){annotations.innerHTML='';return}
    const tags=[['window1','01  /  八角驱动舱',.22,.2],['pitch_front_pin','02  /  差动万向腕',.42,.75],['thumb_pip_body','03  /  对掌指链',.67,.17],[state.selected,'04  /  '+model.parts.get(state.selected).meta.nameZh,.75,.83]]
    annotations.innerHTML=tags.map(([id,label,horizontal,vertical])=>{
      const record=model.parts.get(id)
      if(!record.item.visible)return ''
      const {x,y}=studio.project(record.localCenter.clone().applyMatrix4(record.item.matrixWorld))
      const left=horizontal*width,top=vertical*height,edge=left+(left>x?-1:1)*27
      return `<g data-action="select:${id}"><path d="M${x} ${y} L${edge} ${top} H${left}"/><circle cx="${x}" cy="${y}" r="3"/><text x="${left}" y="${top-7}" text-anchor="middle">${label}</text></g>`
    }).join('')
  }
}
