import * as THREE from 'three'
import { tools, shots, shades, movements, rooms } from './labels.js'
import { limits,clamp } from './kin.js'

const symbols = {
  home:'<path d="M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5"/><path d="m12 7 5 2.8v5L12 17.5l-5-2.7v-5zM7 9.8l5 2.7 5-2.7M12 12.5v5"/>',
  camera:'<path d="M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="12.5" r="4.2"/>',
  materials:'<circle cx="12" cy="12" r="9"/><path d="M5 17.5c6.9-.1 12.1-5.9 12.3-12.4M5.7 10.5C6.3 8 7.9 6.7 10 6"/>',
  motion:'<path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h5m4 0h9"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  explode:'<path d="m12 2 5 2.8-5 3-5-3L12 2ZM3 8l6.5 3.7v7.5L3 15.5ZM21 8l-6.5 3.7v7.5l6.5-3.7zM9 21l3 1.5 3-1.5"/>',
  layers:'<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  theme:'<circle cx="12" cy="12" r="4.1"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  full:'<path d="M9 4H4v5m11-5h5v5m0 6v5h-5M4 15v5h5"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',play:'<path d="m7 4 12 8-12 8z"/>',pause:'<path d="M8 5v14M16 5v14"/>'
}
const icon = key=>`<svg viewBox="0 0 24 24" aria-hidden="true">${symbols[key]}</svg>`
const tool = key=>`<button data-tool="${key}" aria-label="${tools[key]}" title="${tools[key]}">${icon(key)}</button>`
const choice=(value,label)=>`<button data-value="${value}">${label}</button>`
const list=entries=>`<div class="choices">${Object.entries(entries).map(([value,label])=>choice(value,label)).join('')}</div>`
const slider=(name,title,max)=>`<label>${title}<output></output><input type="range" min="0" max="${max}" step="${max/1000}" data-bind="${name}"></label>`

export function mount(api,state) {
  const stage=api.renderer.domElement, view=api.studio.view
  const dock=document.querySelector('nav'), panel=document.querySelector('aside')
  const gestures=new Map()
  let current=null, span=0
  dock.innerHTML=['home','camera','|','materials','layers','explode','motion','|','theme','full'].map(key=>key==='|'?'<i></i>':tool(key)).join('')
  function refresh() {
    const active=({materials:state.style,camera:state.preset,layers:state.standalone??'all'})[current]
    for(const element of panel.querySelectorAll('[data-value]')) element.classList.toggle('chosen',element.dataset.value===active)
    for(const input of panel.querySelectorAll('[data-bind]')) {
      const name=input.dataset.bind, scale=limits[name]??1
      const value=name==='explode'?state.explode:state.input[name]
      input.value=value
      const unit=scale===1?'%':['bipodDeploy','scopeCapsOpen','zoomRing'].includes(name)?'°':' mm'
      input.previousElementSibling.value=(scale===1?value*100:value).toFixed(scale===1?0:1)+unit
      input.style.setProperty('--value',`${value/scale*100}%`)
    }
    const playback=panel.querySelector('[data-tool=play]')
    if(playback) {
      playback.innerHTML=icon(state.playing?'pause':'play')
      playback.title=state.playing?tools.pause:tools.play
    }
  }
  function open(name) {
    current=name===current?null:name
    panel.hidden=!current
    for(const button of dock.querySelectorAll('button')) button.classList.toggle('chosen',button.dataset.tool===current)
    if(!current) {panel.replaceChildren();return}
    if(current==='motion' && state.explode) {
      if(state.standalone) api.setStandaloneExplode(state.standalone,0)
      else api.setExplode(0)
    }
    const contents={camera:()=>list(shots),materials:()=>list(shades),
      layers:()=>list({all:'整机',...Object.fromEntries(api.systems.map((item,index)=>[item.id,rooms[index]]))}),
      motion:()=>Object.entries(movements).map(([name,title])=>slider(name,title,limits[name])).join(''),
      explode:()=>slider('explode',tools.explode,1)}
    panel.innerHTML=`<header>${tools[current]}<span></span>${current==='motion'?tool('play'):''}${tool('close')}</header>${contents[current]()}`
    refresh()
  }
  for(const surface of [dock,panel]) surface.addEventListener('click',event=>{
    const button=event.target.closest('button')
    if(!button) return
    const {tool:name,value}=button.dataset
    if(name==='play') {api.play(!state.playing);return}
    api.play(false)
    if(value) {
      if(current==='camera') {api.setCameraPreset(value);open(null)}
      if(current==='materials') api.setRenderStyle(value)
      if(current==='layers') api.setStandaloneExplode(value==='all'?null:value,0)
    } else if(name==='home') {api.reset();open(null)}
    else if(name==='theme') api.setTheme(state.theme==='dark_lab'?'light_study':'dark_lab')
    else if(name==='full') {
      const change=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
      change.catch(()=>{})
    } else open(name==='close'?null:name)
  })
  panel.addEventListener('input',event=>{
    const input=event.target, name=input.dataset.bind, value=+input.value
    api.play(false)
    if(name==='explode') {
      if(state.standalone) api.setStandaloneExplode(state.standalone,value)
      else {
        if(!state.preset || !['hero','exploded'].includes(state.preset)) api.setCameraPreset('hero')
        api.setExplode(value)
      }
    } else api.setKinematics({[name]:value})
  })
  function pinch() {
    const [first,second]=[...gestures.values()]
    return Math.hypot(first.clientX-second.clientX,first.clientY-second.clientY)
  }
  const zoom=factor=>{
    state.preset=null
    view.height=THREE.MathUtils.clamp(view.height*factor,10,3400)
    api.studio.draw()
  }
  stage.addEventListener('contextmenu',event=>event.preventDefault())
  stage.addEventListener('wheel',event=>{
    event.preventDefault(); api.play(false); zoom(Math.exp(THREE.MathUtils.clamp(event.deltaY,-500,500)*.0011))
  },{passive:false})
  stage.addEventListener('pointerdown',event=>{
    api.play(false);stage.setPointerCapture(event.pointerId);gestures.set(event.pointerId,event)
    if(gestures.size===2) span=pinch()
  })
  stage.addEventListener('pointermove',event=>{
    const previous=gestures.get(event.pointerId)
    if(!previous) return
    gestures.set(event.pointerId,event)
    if(gestures.size===2) { const next=pinch();if(next>2) zoom(span/next);span=next;return }
    const dx=event.clientX-previous.clientX, dy=event.clientY-previous.clientY
    state.preset=null
    if(event.buttons!==1 || event.shiftKey) {
      const move=new THREE.Vector3(-dx,dy,0).multiplyScalar(view.height/innerHeight).applyQuaternion(api.camera.quaternion)
      view.target.add(move)
    } else {
      view.azimuth-=dx*.28
      view.elevation=clamp(view.elevation+dy*.28+89.7,179.4)-89.7
    }
    api.studio.draw()
  })
  stage.addEventListener('lostpointercapture',event=>gestures.delete(event.pointerId))
  stage.addEventListener('dblclick',event=>{
    const picker=new THREE.Raycaster()
    picker.setFromCamera({x:event.clientX/innerWidth*2-1,y:1-event.clientY/innerHeight*2},api.camera)
    const hit=picker.intersectObjects(api.model.parts.filter(part=>part.object.visible).map(part=>part.mesh),false)[0]
    if(hit) api.setCamera({target:hit.point.toArray(),distance:100,fov:40})
    else api.reset()
  })
  window.addEventListener('keydown',event=>{
    if(event.target.matches('input') && event.key!=='Escape') return
    if(event.key==='Escape') {open(null);api.setLabView(true,false)}
    if(event.key.toLowerCase()==='c') open('layers')
    if(event.key.toLowerCase()==='h') api.setLabView(true,!state.clean)
    if(event.key.toLowerCase()==='r') {api.reset();open(null)}
  })
  return refresh
}
