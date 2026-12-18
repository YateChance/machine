import { limits, pitchCurve, speedTrace, rad, tau } from './kin.js'
import { systems } from './model.js'

const icons = {
  lab:'M2 12h5l3-8 4 16 3-8h5',cad:'M12 2 22 7.5v9L12 22 2 16.5v-9L12 2Zm0 20V12L2 7.5m10 4.5 10-4.5M7 5l10 5',
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  reset:'M3 4v6h6m-6 0a9 9 0 1 1 2 8',full:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  gear:'M3 5h9m4 0h5M12 3v4m-9 5h3m4 0h11M10 10v4m-7 5h11m4 0h3m-7-2v4',
  home:'M3 10 12 3l9 7v10h-7v-6h-4v6H3z',cross:'M4 4l16 16M4 20 20 4',
  layers:'M2 7 12 2l10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5',
  section:'M5 5h14v14H5zM2 22 22 2M5 11l6-6m2 14 6-6',
  glass:'M12 3 3 8v9l9 5 9-5V8l-9-5Zm0 19v-9L3 8m9 5 9-5M7 15v-4m10 6v-4',
  quad:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
  focus:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  play:'M7 4 20 12 7 20z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',
  down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',back:'m10 5-7 7 7 7M3 12h18',
  eye:'M2 12C8 2 16 2 22 12 16 22 8 22 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hidden:'M3 3l18 18M3 12c3-5 6-6 10-6 3 0 6 2 9 6l-3 4M5 15q5 5 10 2',
  arrow:'M5 19 19 5M5 5h14v14',mouse:'M5 8a7 7 0 0 1 14 0v8a7 7 0 0 1-14 0ZM12 6v4',
  search:'M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0Zm-2 5 6 6',
  chart:'M2 20h20M3 4v16M4 12c4 0 4-6 8-6s4 10 8 10',
  link:'M10 13a4 4 0 0 0 6 1l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6-1l-4 4a4 4 0 0 0 6 6l2-2',
  wrench:'M14 7l3 3 4-4a6 6 0 0 1-7 8L7 21a3 3 0 1 1-4-4l7-7a6 6 0 0 1 8-7z',
  undo:'M3 10h11a6 6 0 0 1 0 12h-4M9 4l-6 6 6 6',
  pin:'M4 8h16M12 3v18M4 16h16M7 5 4 8l3 3m10 2 3 3-3 3',
  speed:'M3 17a10 10 0 1 1 18 0M12 14l6-6M7 8l-1-1m6-2V3M3 13h2m14 0h2',
  box:'M3 7h18v14H3zM6 3h12l3 4H3zM9 11h6',
  left:'M15 6l-6 6 6 6'
}
export const icon = (name,size=17)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${['play','pause'].includes(name)?'currentColor':'none'}" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`
const button = (action,glyph,title,label='',extra='')=>`<button data-action="${action}" title="${title}" aria-label="${title}" ${extra}>${icon(glyph)}${label}</button>`
const labels = {rotorRpm:'主旋翼转速',collective:'总距',cyclicPitch:'纵向周期距',cyclicRoll:'横向周期距',pedal:'尾桨脚蹬',n1Pct:'N1 燃气发生器',n2Pct:'N2 动力涡轮',rotorAngle:'旋翼相位',explode:'爆炸视图',leftDoor:'左驾驶舱门',rightDoor:'右驾驶舱门',slidingDoor:'后滑客舱门'}
const cabinControls=()=>`<section class="box cabin"><div class="heading">${icon('layers',18)}座舱与检修${button('strip','layers','剥离动力整流罩与尾轴盖','剥壳')}</div>${['leftDoor','rightDoor','slidingDoor'].map(slider).join('')}</section>`
const slider = key=>{
  const [min,max] = limits[key]??(key==='rotorAngle'?[0,360]:[0,1])
  return `<label class="slider ${key}"><span>${labels[key]}</span><input aria-label="${labels[key]}" data-control="${key}" type="range" min="${min}" max="${max}" step="${max>1?1:.01}"><output></output></label>`
}
const logo = `<svg class="logo" width="40" height="40" viewBox="0 0 42 42" fill="none"><g transform="rotate(-22 21 21)" fill="currentColor">${[0,90,180,270].map(angle=>`<path transform="rotate(${angle} 21 21)" d="M18.4 15.9 19.2 4 24 1.4 24.7 3 22.7 15.8 21 17Z"/>`).join('')}<circle cx="21" cy="21" r="3.3"/></g><circle cx="21" cy="21" r="15.3" stroke="currentColor" stroke-width="1.2" stroke-dasharray="17 7"/></svg>`
const byId = id=>document.getElementById(id)
const digits = number=>String(number).padStart(2,'0')
const colors = ['#ff884d','#6aceed','#b1d77a','#bf9cff']

export function createWorkbench(model) {
  const groups = systems.map(system=>({...system,parts:model.parts.filter(part=>part.subassemblyId===system.id)}))
  const cards = groups.map((group,index)=>`<button class="card" data-system="${group.id}"><small>${digits(index+1)}</small><img alt="${group.name}"><span>${group.name}</span></button>`).join('')
  document.getElementById('app').innerHTML = `
  <header><div class="brand">${logo}<div>AERO<span> H400</span></div><i></i><small>旋翼动力系统</small></div>
  <nav>${button('lab','lab','动力实验室','动力实验室')}${button('cad','cad','CAD 工作台','CAD 工作台')}</nav>
  <div class="global"><span id="status"><b></b>系统就绪</span><i></i>${button('theme','sun','切换灯光主题')}${button('reset','reset','复位全部')}${button('fullscreen','full','全屏')}</div></header>
  <section id="tree"><div class="heading">${icon('layers')}装配结构 <small>${model.parts.length}</small></div><label class="search">${icon('search')}<input id="query" placeholder="搜索零件或料号"></label><div id="branches"></div></section>
  <main><section id="stage"><canvas id="scene" tabindex="0" aria-label="可旋转三维机械装配"></canvas>
  <div id="view-title"><span class="crumb">${button('all','back','返回全机')} <b id="current-view">全机总览</b><span id="count"></span></span><small id="subline"></small></div>
  <div id="view-tools" class="toolgroup">${button('strip','layers','剥离动力整流罩与尾轴盖')}${button('glass','glass','玻璃透视')}${button('section','section','剖切机匣')}${button('quad','quad','四视口')}<i></i>${button('fit','focus','适合窗口 (F)')}</div>
  <div id="section-tools"><select id="cut-axis" aria-label="剖面方向"><option>X</option><option>Y</option><option>Z</option></select><input type="range" id="cut-depth" aria-label="剖切位置"><output></output></div>
  <div id="quad-labels"><span>等轴测</span><span>俯视</span><span>正视</span><span>左视</span></div>
  <div id="axis"></div><div id="scale"></div><div id="notice"></div>
  <div id="picked"><strong></strong><small></small>${button('isolate','focus','独立查看总成')}${button('deselect','cross','取消选择')}</div>
  <div id="playbar">${button('play','play','播放或暂停 (空格)')}<button id="speed" data-action="speed">0.1×</button><i></i>${icon('layers',18)}${slider('explode')}<i></i>${button('home','home','回到默认视角')}</div>
  <div id="help">${icon('mouse',14)}拖动旋转 <em>·</em> 滚轮缩放 <em>·</em> 右键平移</div>
  </section>
  <section id="catalog"><div class="catalog-title"><strong>核心总成</strong><small>${digits(groups.length)}</small><div></div><button data-action="all">${icon('cad',15)}全机</button></div><div class="cards">${cards}</div></section></main>
  <aside id="panel"><div class="lab-panel"><div class="heading">${icon('speed',20)}动力监测 <button data-action="motor" title="发动机转速设定">${icon('gear')}</button></div>
  <div class="gauge"><div id="dial"></div>${slider('rotorRpm')}</div>
  <div id="motor">${slider('n1Pct')}${slider('n2Pct')}${slider('rotorAngle')}<div id="rpm-trace"></div></div>
  <div class="metrics">${[['lift','总升力','kN'],['mach','桨尖马赫数','Ma'],['power','输出功率','kW'],['torque','反扭矩','N·m']].map(([id,name,unit])=>`<div><span>${name}</span><strong id="${id}"></strong><small>${unit}</small></div>`).join('')}</div>
  <section class="box controls"><div class="heading">${icon('gear',18)}飞行操纵${button('neutral','reset','操纵杆回中')}</div>${['collective','cyclicPitch','cyclicRoll','pedal'].map(slider).join('')}</section>
  <section class="box graph"><div class="heading">${icon('chart',18)}周期变距角 <small>0° — 360°</small></div><div id="wave"></div><div id="legend"></div></section>
  ${cabinControls()}<section class="box swash"><div class="heading">${icon('pin',18)}倾斜盘姿态</div><div id="vector"></div></section></div>
  <div class="cad-panel"><div class="heading">${icon('gear')}视图设置</div>
  <div class="cad-tools"><select id="style" aria-label="渲染模式"><option value="pbr">物理材质</option><option value="glass">玻璃透视</option><option value="clay">白模</option><option value="wireframe">线框</option></select><button data-action="local">原位爆炸</button></div><div id="props"></div>
  <section class="box"><div class="heading">${icon('wrench')}维修台<small id="inventory"></small></div><div class="service">${button('remove','arrow','拆下所选','拆下')}${button('install','link','装回所选','装回')}${button('undo','undo','撤销上一步','撤销')}${button('step','right','拆卸下一件','下一件')}${button('remove-all','box','全拆当前范围','全拆')}${button('install-all','reset','装回全部','装回全部')}</div><div id="tray"></div></section>
  ${cabinControls()}<section class="box"><div class="heading">${icon('layers')}独立取出</div><div class="cards">${cards}</div></section></div></aside>`
  const refs = {stage:byId('stage'),canvas:byId('scene')}
  function tree(state) {
    const search = byId('query').value.trim().toLowerCase()
    const previous = new Set(Array.from(document.querySelectorAll('#branches details[open]'),node=>node.dataset.id))
    const parent = model.registry.get(state.selected)?.subassemblyId
    byId('branches').innerHTML = groups.map(group=>{
      const matches = group.parts.filter(part=>!search||`${part.id} ${part.name} ${part.partNumber} ${group.name}`.toLowerCase().includes(search))
      if (!matches.length) return ''
      const eye = id=>`<button class="eye" data-eye="${id}" title="显示或隐藏">${icon(state.hidden.includes(id)?'hidden':'eye',14)}</button>`
      return `<details data-id="${group.id}" ${previous.has(group.id)||group.id===parent||search?'open':''}><summary>${icon('right',13)}${group.name}<small>${matches.length}</small><button data-system="${group.id}" title="独立取出">${icon('focus',14)}</button>${eye(group.id)}</summary>${matches.map(part=>`<div class="row ${state.selected===part.id?'chosen':''} ${state.removed.includes(part.id)?'removed':''}"><button title="${part.id}" data-part="${part.id}">${icon('cad',13)}${part.name}</button>${eye(part.id)}</div>`).join('')}</details>`
    }).join('')
  }
  function props(state) {
    const part = model.registry.get(state.selected)
    const properties = part?{料号:part.partNumber,材料:part.material,尺寸:`${part.dimensionsMm.map(value=>Math.round(value*10)/10).join(' × ')} mm`,估算质量:`${part.massKg.toFixed(3)} kg`,配合:part.mates.map(mate=>mate.type).join(' / ')||'结构安装',前置件:part.blockedBy.join(' / ')||'无'}:{独立零件:model.parts.length,料号:new Set(model.parts.map(part=>part.partNumber)).size,核心总成:systems.length,长度单位:'mm',支承:'双滑撬'}
    byId('props').innerHTML = `<h3>${part?.name??'AERO H400'}</h3><p>${part?.id??'全机机械装配'}</p><dl>${Object.entries(properties).map(([name,value])=>`<dt>${name}</dt><dd>${value}</dd>`).join('')}</dl>`
    byId('inventory').textContent = `托盘 ${state.removed.length}`
    byId('tray').innerHTML = state.removed.map(id=>`<button data-part="${id}">${model.registry.get(id).name} ${icon('right',13)}</button>`).join('')
    byId('picked').classList.toggle('show',!!part)
    if (part) {
      byId('picked').querySelector('strong').textContent=part.name
      byId('picked').querySelector('small').textContent=part.partNumber
    }
  }
  function sliders(state) {
    for (const input of document.querySelectorAll('[data-control]')) {
      const key = input.dataset.control
      const value = key==='explode'?state.explode:key==='rotorAngle'?(state.input.rotorAngle/rad%360+360)%360:state.input[key]
      input.value = value
      input.style.setProperty('--fill',`${100*(value-input.min)/(input.max-input.min)}%`)
      input.nextElementSibling.textContent = key==='rotorAngle'?`${value.toFixed(0)}°`:key==='explode'||key.endsWith('Door')?`${Math.round(value*100)}%`:key.endsWith('Pct')?`${value.toFixed(0)}%`:key==='rotorRpm'?`${value.toFixed(0)}`:value.toFixed(2)
    }
  }
  function update(state) {
    document.body.className = [state.lab?'lab':'cad',state.clean?'clean':'',state.mode==='quad'?'quad':'',state.theme==='light_study'?'light':'',state.standalone?'solo':'',state.section.enabled?'cut':'',state.motor?'motor':''].join(' ')
    const group = groups.find(item=>item.id===state.standalone)
    byId('current-view').textContent=group?.name??'全机总览'
    byId('count').textContent=`${group?.parts.length??model.parts.length} 件`
    byId('subline').textContent=group?`${group.code}  /  ${group.en}`:'AERO H400  /  核心机械装配'
    for (const key of ['lab','cad','glass','section','quad','local','motor','strip']) {
      const active = {lab:state.lab,cad:!state.lab,glass:state.style==='glass',section:state.section.enabled,quad:state.mode==='quad',local:!!state.local,motor:state.motor,strip:state.stripShell}[key]
      for (const node of document.querySelectorAll(`[data-action="${key}"]`)) node.classList.toggle('active',active)
    }
    for (const card of document.querySelectorAll('[data-system]')) card.classList.toggle('active',card.dataset.system===state.standalone)
    byId('style').value = state.style
    byId('cut-axis').value = state.section.axis
    const cut = byId('cut-depth')
    const range = {X:[-500,500],Y:[1520,2300],Z:[-2330,402]}[state.section.axis]
    cut.min=range[0];cut.max=range[1];cut.value=state.section.offset_mm
    cut.nextElementSibling.textContent=`${cut.value} mm`
    document.querySelector('[data-action="play"]').innerHTML=icon(state.playing?'pause':'play',17)
    byId('speed').textContent=`${state.speed}×`
    byId('status').innerHTML=`<b></b>${state.brokenChains.length?'反扭矩失衡':state.playing?'仿真运行中':state.explode?'分解视图':'系统就绪'}`
    byId('status').classList.toggle('warning',!!state.brokenChains.length)
    byId('notice').textContent=state.message||state.brokenChains[0]||''
    sliders(state)
    props(state)
    if (!state.lab) tree(state)
  }
  function instruments(snapshot) {
    const {rotorRpm,liftKN,tipMach,powerKW,torqueNm,tailThrustN} = snapshot
    for (const [id,value] of Object.entries({lift:liftKN.toFixed(1),mach:tipMach.toFixed(2),power:powerKW.toFixed(0),torque:torqueNm.toFixed(0)})) byId(id).textContent=value
    const point = (value,radius)=>[135+radius*Math.cos((195+150*value)*rad),122+radius*Math.sin((195+150*value)*rad)]
    const arc = (from,to,radius)=>`M${point(from,radius)} A${radius},${radius} 0 0 1 ${point(to,radius)}`
    const fraction = rotorRpm/420
    byId('dial').innerHTML=`<svg viewBox="0 0 270 122"><path d="${arc(0,1,105)}" stroke="var(--edge)" stroke-width="5" fill="none"/><path d="${arc(0,Math.max(.0001,fraction),105)}" stroke="var(--accent)" stroke-linecap="round" stroke-width="5" fill="none"/>
    ${Array.from({length:57},(_,index)=>`<path d="M${point(index/56,96)} L${point(index/56,index%8===0?85:91)}" stroke="${index/56<=fraction?'var(--accent)':'var(--soft)'}" stroke-width="${index%8===0?1.5:1}"/>`).join('')}
    ${[0,1,2,3,4,5,6,7].map(index=>`<text x="${point(index/7,119)[0]}" y="${point(index/7,119)[1]+3}" class="tick">${index*60}</text>`).join('')}
    <circle cx="${point(fraction,105)[0]}" cy="${point(fraction,105)[1]}" r="4.2" fill="var(--text)" stroke="var(--accent)" stroke-width="2"/><text class="rpm" x="135" y="92">${rotorRpm.toFixed(0)}</text><text x="135" y="113" class="unit">主旋翼 · RPM</text></svg>`
    const curve = pitchCurve(snapshot,96), low = Math.min(...curve), high = Math.max(...curve)
    const base = Math.floor((low+high)/2), extent = Math.max(3,Math.ceil((high-low)/2)+1)
    const ordinate = value=>47-(value-base)*36/extent
    const path = curve.map((value,index)=>`${index?'L':'M'}${29+index*235/96},${ordinate(value)}`).join(' ')
    byId('wave').innerHTML=`<svg viewBox="0 0 276 109"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#f78b51" stop-opacity=".25"/><stop offset="1" stop-color="#f78b51" stop-opacity="0"/></linearGradient></defs>
    ${[-1,0,1].map(level=>`<text class="tick" x="12" y="${50-36*level}">${base+level*extent}°</text><path d="M29 ${47-level*36}H264" stroke="var(--edge)"/>`).join('')}
    ${[0,90,180,270,360].map(angle=>`<text class="tick" x="${29+angle*235/360}" y="103">${angle}°</text><path d="M${29+angle*235/360} 9v76" stroke="var(--edge)" stroke-dasharray="3 3"/>`).join('')}
    <path d="${path}L264 86H29Z" fill="url(#shade)"/><path d="${path}" fill="none" stroke="var(--accent)" stroke-width="1.7"/>
    ${snapshot.blades.map((blade,index)=>`<circle cx="${29+((blade.angle/tau%1+1)%1)*235}" cy="${ordinate(blade.pitchDeg)}" r="4.3" fill="${colors[index]}" stroke="var(--panel)" stroke-width="1.6"/>`).join('')}</svg>`
    byId('legend').innerHTML=snapshot.blades.map((blade,index)=>`<div><i style="background:${colors[index]}"></i>${digits(index+1)}<b>${blade.pitchDeg.toFixed(1)}°</b></div>`).join('')
    const {roll,pitch,height,servos} = snapshot.swashplate
    byId('vector').innerHTML=`<svg viewBox="0 0 114 89"><g transform="translate(56 44)"><circle r="35" fill="none" stroke="var(--soft)" stroke-dasharray="3 4"/><circle r="25" fill="none" stroke="var(--edge)"/><path d="M-43 0H43M0-42V42" stroke="var(--edge)"/>${servos.map(servo=>`<circle cx="${servo.top[0]*.14}" cy="${-servo.top[2]*.14}" r="3.2" fill="var(--soft)"/>`).join('')}<path d="M0 0L${-roll*680} ${pitch*680}" stroke="var(--accent)" stroke-width="2"/><circle cx="${-roll*680}" cy="${pitch*680}" r="4" fill="var(--accent)"/></g></svg><dl><dt>盘高</dt><dd>${height.toFixed(1)} mm</dd><dt>俯仰 / 滚转</dt><dd>${(pitch/rad).toFixed(1)}° / ${(roll/rad).toFixed(1)}°</dd><dt>平衡推力</dt><dd>${tailThrustN.toFixed(0)} N</dd></dl>`
    const speeds=speedTrace(snapshot)
    byId('rpm-trace').innerHTML=`<div>起转估算 · 额定转速比 / 6 s</div><svg viewBox="0 0 266 74"><path d="M6 5V68H261M6 36H261M6 5H261" fill="none" stroke="var(--edge)"/>${speeds.map((series,index)=>`<polyline points="${series.map((rpm,order)=>`${6+order*255/72},${68-59*rpm/[46300,6300,420][index]}`).join(' ')}" stroke="${colors[index]}" fill="none" stroke-width="1.8"/>`).join('')}</svg>${speeds.map((series,index)=>`<span style="color:${colors[index]}">${['N1','N2','主轴'][index]} ${Math.round(series.at(-1))}</span>`).join(' · ')} RPM`
  }
  function axis(studio) {
    const vector = direction=>direction.applyQuaternion(studio.camera.quaternion.clone().invert()).toArray()
    const directions = [[1,0,0],[0,1,0],[0,0,1]].map(axis=>vector(studio.camera.position.clone().fromArray(axis)))
    byId('axis').innerHTML=`<svg viewBox="0 0 80 80">${directions.map(([horizontal,vertical],index)=>`<path d="M40 40l${horizontal*24} ${-vertical*24}" stroke="${['#f38564','#96d084','#7fb7ef'][index]}" stroke-width="1.6"/><text x="${40+horizontal*33}" y="${43-vertical*33}" fill="${['#f38564','#96d084','#7fb7ef'][index]}">${'XYZ'[index]}</text>`).join('')}<circle cx="40" cy="40" r="3.5" fill="var(--text)"/></svg>`
    const perPixel = studio.view.height/(refs.canvas.clientHeight*studio.view.zoom)
    const ruler = [1,2,5,10,20,50,100,200,500,1000,2000,5000,10000,20000].find(value=>value/perPixel>44)??50000
    byId('scale').style.width=`${ruler/perPixel}px`
    byId('scale').textContent=`${ruler>=1000?ruler/1000+' m':ruler+' mm'}`
  }
  return {...refs,tree,update,instruments,axis,sliders}
}
