import {brand,icon} from './icons.js'
import {modes} from './kin.js'
export const modeNames=['热风对流','上下烘焙','顶部烧烤','热解自洁']
export const views=[['full','cube','整机'],['cutaway','slice','半剖'],['stripped','layers','剥壳'],['glass','eye','透视'],['section','section','剖切']]
export const tool=(action,label,glyph,size=18,extra='')=>`<button data-action="${action}" title="${label}" aria-label="${label}" ${extra}>${icon(glyph,size)}</button>`
export const range=(key,label,glyph,min,max,step=1)=>`<div class="range" data-row="${key}"><label for="${key}">${icon(glyph,16)}${label}<span class="value" id="${key}-out"></span></label><input aria-label="${label}" id="${key}" type="range" min="${min}" max="${max}" step="${step}"></div>`
const lab=`<div class="panel telemetry">
  <div class="panel-title"><h2>${icon('pulse',19)}热工监测</h2><button class="status" data-action="sim" id="status"></button></div>
  <div class="readings"><div><span class="caption">炉腔温度</span><div class="temperature"><strong id="temp"></strong><i>°C</i></div></div>
  <div class="metric-stack"><span>${icon('bolt',15)}<b id="watts"></b> W</span><span>${icon('fan',15)}<b id="rpm"></b> rpm</span></div></div>
  <div class="chart-tabs"><button data-chart="pid">升温曲线</button><button data-chart="glass">玻璃温度</button><button data-chart="flow">热流路径</button><button data-chart="hinge">铰链</button></div>
  <svg id="plot" viewBox="0 0 278 119" role="img" aria-label="温度与功率模拟图"></svg>
  <div id="legend"></div>
  <div class="timer">${tool('sim','启动或暂停热模拟','play',15,'id="sim-icon"')}<span id="timer"></span><input id="timeSec" aria-label="热模拟时间" type="range" min="0" max="1200" step="1"><button id="speed" data-action="speed">1×</button></div>
</div>
<div class="panel inputs">
  <div class="panel-title"><h2>${icon('adjust',18)}工况调节</h2>${tool('restoreInputs','恢复默认工况','reset',16)}</div>
  <div id="modes">${modes.map((mode,index)=>`<button data-heating="${mode}" title="${modeNames[index]}">${icon(index?mode:'fan',20)}${['对流','烘焙','烧烤','热解'][index]}</button>`).join('')}</div>
  ${range('targetTempC','目标温度','thermo',50,480)}${range('doorOpen','炉门开度','door',0,88)}${range('rackSlide','烤架伸出','tray',0,320)}
</div>`
export function shellHTML() {
  return `<header><div class="identity">${brand}<div class="wordmark">PYRO<span>–</span>600</div><div class="pro">PRO</div><span class="product">嵌入式对流烤炉</span></div>
    <nav><button data-action="lab">${icon('lab',18)}热工实验室</button><button data-action="cad">${icon('cad',18)}CAD 工作台</button></nav>
    <div class="head-tools"><button class="tour" data-action="tour" id="tour"></button><i></i>${tool('reset','复位场景 · R','reset')}${tool('theme','切换明暗主题','sun',18,'id="theme"')}${tool('fullscreen','全屏 · F','full')}${tool('help','快捷键与模型说明','help')}</div>
  </header>
  <div id="workspace"><aside id="sidebar"><div id="lab">${lab}</div>
    <div id="tree-panel" class="panel"><div class="panel-title"><h2>${icon('layers')}装配结构</h2>${tool('showAll','显示全部零件','eye')}</div>
      <label class="search">${icon('search',15)}<input type="search" id="search" placeholder="搜索零件、料号或材料" aria-label="零件搜索"></label>
      <div id="tree"></div><div id="stock"></div></div></aside>
    <main id="stage">
      <div id="quad-labels"><span>俯视 · XZ</span><span>正视 · XY</span><span>右视 · ZY</span><span>透视</span></div>
      <div id="view-label"><span id="view-dot"></span><span id="view-name"></span><i></i><span id="projection-name">透视投影</span></div>
      <div id="cadbar"><button data-action="single">${icon('cube',16)}单视图</button><button data-action="quad">${icon('grid',16)}四视图</button><select id="render" aria-label="渲染样式"><option value="solid">真实材质</option><option value="clay">素模</option><option value="wireframe">线框</option></select></div>
      <svg id="axis" viewBox="0 0 94 94" aria-label="视角导航"></svg>
      <div class="zoom">${tool('fit','适配视图 · 0','fit',19)}<i></i>${tool('in','放大','plus')}<span id="zoom-value">100%</span>${tool('out','缩小','minus')}</div>
      <div id="part-tag"></div><div id="notice" role="status"></div><div id="local-controls"></div>
      <div id="section-controls"><select id="cut-axis" aria-label="截面方向"><option>X</option><option>Y</option><option>Z</option></select><input type="range" aria-label="截面位置" id="offset" min="-296" max="296"><span id="offset-out"></span>${tool('flip','翻转截面','reset',16)}</div>
      <div id="toolbar"><div class="views">${views.map(([id,glyph,label])=>`<button data-view="${id}">${icon(glyph,18)}${label}</button>`).join('')}</div><i></i><button id="explode-label" data-action="explode">${icon('explode',17)}爆炸</button><input id="explode" type="range" min="0" max="100" step="1" aria-label="爆炸程度"><span id="explode-out"></span></div>
    </main>
    <aside id="inspector" class="panel"><div class="panel-title"><h2>${icon('pin')}零件属性</h2>${tool('export','导出零件清单','save')}</div><div id="details"></div>
      <div class="panel-title"><h2>${icon('cad')}独立子总成</h2><button data-action="exit-part" class="small">返回整机</button></div><div id="systems"></div>
    </aside>
  </div>
  <footer><div>${icon('cad',14)}<span id="totals"></span></div><div class="tips">${icon('mouse',14)}左键旋转<i></i>右键平移<i></i>滚轮缩放<i></i>单击选取</div><div><span id="scale"></span><i></i>单位 mm</div></footer>
  <dialog id="help"><div class="panel-title"><h2>操作与工程说明</h2>${tool('close','关闭','close')}</div>
  <p>拖动模型旋转，右键拖动平移，滚轮缩放。选取实体后可进入 CAD 工作台，查看配合与拆装顺序。单击坐标轴切换正投方向。</p>
  <p>按 C 切换工作台，按 0 适配视角，按 R 复位，按 F 全屏，空格播放或暂停热工模拟。双击实体可聚焦，Esc 取消选取。</p>
  <p>门开至 70° 才可拉出烤架，关门且目标温度高于 300 °C 时锁止。先降低设定温度再开门。拆卸后相关传动与加热会断开。</p>
  <p>热工数据来自集总参数模型，非实测或安全认证。机身 558 × 575 mm，面板 595 × 595 mm，标称深度 568 mm。爆炸视图以冷机闭门基准显示。</p></dialog>`
}
