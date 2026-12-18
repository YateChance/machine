import { icon,button } from './icons.js'
import { cycleAt, DEG, ranges, ramp } from './kin.js'

export const controls = [
  ['driveSpeed','行驶速度','m/s',.1],['pivotSteer','差速转向','%',1,100],['turretYaw','炮塔方位','°',1,1/DEG],
  ['gunElev','主炮俯仰','°',.5,1/DEG],['fireRecoil','后坐周期','%',1,100],['suspensionWave','地形起伏','%',1,100],['blastDoor','隔离滑门','%',1,100],
  ['hatchOpen','乘员舱盖','%',1,100],['skirtOpen','重型侧裙','%',1,100],['grilleOpen','散热百叶','%',1,100],
  ['citvYaw','周视仪方位','°',1,1/DEG],['citvPitch','热像头俯仰','°',1,1/DEG],['sightDoor','主瞄保护门','%',1,100]
]
export const $ = id=>document.getElementById(id)
export const pct = value => Math.round(value*100)+'%'
export const pad = index=>String(index).padStart(2,'0')
export function slider(id,minimum,maximum,step,label) {
  return `<input id="${id}" type="range" min="${minimum}" max="${maximum}" step="${step}" value="0" aria-label="${label}">`
}
export function setSlider(element,value) {
  element.value=value
  element.style.setProperty('--fill',pct((value-element.min)/(element.max-element.min)))
}
const emblem = `<svg width="38" height="38" viewBox="0 0 40 40" fill="currentColor"><path d="M3 12 20 2l17 10-6 3.5L20 9 9 15.5zM3 15.5l6 3.4v7.2l8 4.7v7L3 29.5zM37 15.5l-6 3.4v7.2l-8 4.7v7l14-8.3zM12 21l8-4.7 8 4.7-8 4.7z"/></svg>`
const plotGrid = (count,step) => Array.from({length:count},(_,index)=>`<path d="M${index*step} 2v55"/>`).join('')
function charts() {
  const curve=key=>Array.from({length:121},(_,index)=>{
    const sample=cycleAt(index/120)
    return `${index===0?'M':'L'}${(index*1.7).toFixed(2)},${(56-48*sample[key]/(key==='recoil'?300:1)).toFixed(2)}`
  }).join('')
  const grid=`<g class="plot-grid">${plotGrid(7,34)}<path d="M0 3H204 M0 21H204 M0 39H204 M0 56H204"/></g>`
  return `<div class="telemetry" id="telemetry">
    <section class="readout"><div class="metric"><span>主炮后坐</span><strong><b id="displacement">0</b> <small>mm</small></strong></div>
      <svg id="recoil-plot" class="chart" viewBox="-2 0 208 61"><defs><linearGradient id="amber" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".23"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
      ${grid}<path d="${curve('recoil')}L204,57H0Z" fill="url(#amber)"/><path d="${curve('pressure')}" class="pressure"/><path d="${curve('recoil')}" class="curve"/>
      <path id="cursor" d="M0 0v56"/><circle id="marker" cx="0" cy="56" r="2.7" fill="currentColor"/></svg>
      <div class="legend"><span>位移</span><span>液压负载</span></div>
    </section>
    <section class="readout"><div class="metric"><span>悬架跳动</span><strong><b id="travel">0</b> <small>mm</small></strong></div>
      <svg id="travel-plot" class="chart" viewBox="-4 0 212 68">${grid}<g id="travel-nodes"></g>
      ${Array.from({length:7},(_,index)=>`<text text-anchor="middle" x="${index*34}" y="67">${pad(index+1)}</text>`).join('')}</svg>
      <div class="legend"><span>左侧</span><span>右侧</span></div>
    </section>
  </div>`
}
export function plot(kin) {
  $('displacement').textContent=Math.round(kin.recoil)
  $('cursor').setAttribute('transform',`translate(${kin.state.fireRecoil*204},0)`)
  $('marker').setAttribute('cx',kin.state.fireRecoil*204)
  $('marker').setAttribute('cy',56-kin.recoil*.16)
  const groups=kin.tracks.map(track=>track.arms.map((arm,index)=>[34*index,49-arm.lift*.98]))
  $('travel').textContent=Math.round(Math.max(...kin.tracks.flatMap(track=>track.arms.map(arm=>arm.lift))))
  $('travel-nodes').innerHTML=groups.map((points,index)=>`<g class="${index?'other':'self'}"><path class="curve" d="M${points.join(' L')}"/>${points.map(([across,up])=>`<circle cx="${across}" cy="${up}" r="${index?1.8:3.1}"/>`).join('')}</g>`).join('')
}

export function layout(model) {
  const total=model.parts.length, unique=new Set(model.parts.map(item=>item.partNumber)).size
  const cards=model.systems.map(({id,index,name})=>`<button class="module-card" data-system="${id}" aria-label="独立查看${name}"><div class="card-meta"><span>${pad(index+1)}</span>${icon('arrow',14)}</div><img alt="" class="thumb" data-index="${index}"><div class="card-caption">${name}</div></button>`).join('')
  $('shell').innerHTML=`<header>
    <div class="brand"><span class="mark">${emblem}</span><span>AEGIS</span><i></i><span class="edition">工程装配台</span></div>
    <nav><button id="lab-mode">${icon('cube',17)}实验室</button><button id="cad-mode">${icon('cad',17)}CAD 工作台<kbd>C</kbd></button></nav>
    <div class="utilities">${button('theme','sun','切换浅色 / 深色')}${button('reset','reset','恢复初始状态 · R')}<i></i>${button('fullscreen','full','全屏')}</div>
  </header>
  <main id="stage">
    <aside class="cad-only sidebar left"><div class="side-title">装配结构 <small>${total}</small></div>
      <label class="search">${icon('search',16)}<input id="search" placeholder="搜索零件或料号" autocomplete="off"></label>
      <button class="tree-root" id="show-all">${icon('cube',16)} AEGIS–M2A <small>显示全部</small></button>
      <div id="tree"></div>
    </aside>
    <div id="viewport"><canvas id="cad-canvas" tabindex="0" aria-label="三维装配视口"></canvas>
      <div id="view-labels"><span>俯视图</span><span>正视图</span><span>侧视图</span><span>透视图</span></div>
      <div class="lab-only identity"><div class="eyebrow"><i></i> PHASE 02 <em>/</em> 全车装配</div><h1>AEGIS<span>–</span>M2A</h1>
        <div class="subtitle">现代主战坦克</div><div class="specs"><span><b>${total}</b> 零件</span><i></i><span><b>${unique}</b> 料号</span></div></div>
      ${charts()}
      <div id="orientation"><svg viewBox="0 0 96 96" id="gizmo"></svg></div>
      <div id="tool-rail">${button('fit','fit','适配视图 · F')}${button('orthos','grid','四视图 · 4')}<i></i>${button('glass','glass','玻璃追踪 · G')}${button('cut','section','硬剖面 · X')}<i></i>${button('zoom-in','zoomIn','放大')}${button('zoom-out','zoomOut','缩小')}</div>
      <div class="cad-only render-row"><button id="solid">实体</button><button id="wire">线框</button><button id="cad-glass">玻璃</button><button id="cad-section">剖面</button></div>
      <div id="part-tag" hidden></div><div id="toast" hidden></div>
      <div id="isolated" hidden><button id="return">${icon('back',16)}整机</button><i></i><strong id="isolated-name"></strong></div>
      <div id="transport"><button id="play" title="运行演示 · 空格" aria-label="运行演示">${icon('play',19)}</button>
      <div class="divider"></div><button id="explode-toggle" title="展开或合拢">${icon('layers',18)}<span>爆炸视图</span></button>
      ${slider('explode',0,1,.001,'爆炸进度')}<output id="explode-value">0%</output><div class="divider"></div>
      <button id="strip" title="剥离外壳与侧裙 · S" aria-label="剥离外壳与侧裙">${icon('expand',17)}<span>剥离外壳</span></button>
      <button id="parameters">${icon('tune',17)}运动参数</button></div>
      <div id="drawer" hidden><div class="side-title">运动参数 ${button('close-drawer','close','关闭')}</div>
      ${controls.map(([id,title,unit,step,scale=1])=>`<label class="channel"><span>${title}<output id="out-${id}"></output></span>${slider(id,...ranges[id].map(value=>value*scale),step,title)}</label>`).join('')}
      <button id="cycle">${icon('wave',16)}演示后坐周期</button></div>
      <div id="section-bar" hidden><button id="section-axis">X</button>${slider('section-value',-1,1,.01,'剖面位置')}<small>剖切位置</small></div>
    </div>
    <aside class="cad-only sidebar right"><div class="side-title">零件属性 ${icon('info',16)}</div><div id="properties"></div>
      <div class="command-grid"><button id="remove">拆卸</button><button id="replace">装回</button><button id="undo">撤销</button><button id="assemble">全部复位</button></div>
      <div class="inventory" id="inventory"></div><div class="side-title group-title">独立总成 <small>${pad(model.systems.length)}</small></div><div class="cad-cards">${cards}</div></aside>
  </main>
  <footer class="lab-only"><div class="shelf-title"><div>子总成 <span>${pad(model.systems.length)}</span></div><div class="shelf-hint">${icon('arrow',13)} 点击独立查看</div></div>
  <div id="cards">${cards}</div></footer>`
}

export function timeline(fraction) {
  const phase=fraction===1?0:fraction, angle=phase*Math.PI*2, wave=(1-Math.cos(angle))/2
  const travel = 5000*Math.sin(angle)
  return { time:phase*6, sL:travel+wave*1600, sR:travel-wave*1600, driveSpeed:5*Math.cos(angle), pivotSteer:.4*Math.sin(angle),
    turretYaw:.38*Math.sin(angle),gunElev:wave*.237,fireRecoil:ramp(phase,.25,.75),suspensionWave:wave,blastDoor:wave,
    hatchOpen:wave,skirtOpen:wave*.78,grilleOpen:wave,citvYaw:wave*Math.PI,citvPitch:wave*.42,sightDoor:wave }
}
