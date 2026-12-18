import {systems} from './model.js'
import {byId} from './charts.js'
import {icon} from './icons.js'
import {tool} from './interface.js'

export function workshop(model) {
  const groups=Object.groupBy(model.parts,part=>part.subassemblyId)
  const open=new Set(),history=[]
  let thumbs={}
  function disassemble(state,id,reverse=false) {
    const part=model.registry.get(id)
    if (!part || state.removed.includes(id)===!reverse) return {ok:false,message:'无效零件或当前状态不符'}
    const sameDomain=item=>!state.standalone||item.subassemblyId===state.standalone
    const blocked=reverse?model.parts.filter(item=>sameDomain(item)&&item.blockedBy.includes(id)&&state.removed.includes(item.id)).map(item=>item.id):part.blockedBy.filter(item=>sameDomain(model.registry.get(item))&&!state.removed.includes(item))
    if (blocked.length) {
      state.blocked=blocked
      const ordered=model.order.filter(item=>blocked.includes(item))
      return {ok:false,blockedBy:ordered,message:`请先${reverse?'装回':'拆下'}：${ordered.map(item=>model.registry.get(item).name).slice(0,3).join('、')}`}
    }
    state.blocked=[]
    if (reverse) state.removed=state.removed.filter(item=>item!==id)
    else state.removed.push(id)
    history.push([id,reverse]);state.selected=id
    return {ok:true,id,removed:state.removed.length}
  }
  function undo(state) {
    const record=history.pop()
    if(!record)return false
    const result=disassemble(state,record[0],!record[1]);history.pop();return result
  }
  function expand(id) {
    const part=model.registry.get(id)
    if (part) open.add(part.subassemblyId)
    else if (open.has(id)) open.delete(id)
    else open.add(id)
  }
  function tree(state) {
    const query=byId('search').value.toLowerCase().trim(),container=byId('tree'),scroll=container.scrollTop
    const visibility=id=>`<button data-hide="${id}" aria-label="显隐 ${id}" title="显隐">${icon(state.hidden.includes(id)?'hide':'eye',14)}</button>`
    const focus=id=>`<button data-isolate="${id}" aria-label="独显 ${id}" title="独显或还原" class="${state.isolated===id?'active':''}">${icon('focus',14)}</button>`
    container.innerHTML=systems.map(system=>{
      const rows=groups[system.id].filter(part=>[part.name,part.instanceId,part.partNumber,part.material,system.name].some(item=>item.toLowerCase().includes(query)))
      if (!rows.length) return ''
      const expanded=open.has(system.id)||query
      return `<div class="assembly-row"><button data-group="${system.id}">${icon(expanded?'down':'chevron',14)}<span>${system.name}</span><small>${rows.length}</small></button>${visibility(system.id)}${focus(system.id)}</div>`+
        (!expanded?'':rows.map(part=>`<div class="row ${part.id===state.selected?'active':''} ${state.removed.includes(part.id)?'gone':''} ${state.blocked.includes(part.id)?'blocked':''}"><button data-part="${part.id}" title="${part.partNumber} · ${part.id}">${icon(state.removed.includes(part.id)?'layers':'cube',13)}<span>${part.name}</span></button>${visibility(part.id)}${focus(part.id)}</div>`).join(''))
    }).join('')||'<div class="small">未找到匹配的零件</div>'
    container.scrollTop=scroll
    const current=state.standalone?groups[state.standalone]:model.parts
    const count=current.filter(part=>state.removed.includes(part.id)).length
    byId('stock').innerHTML=`已拆下 ${count} / ${current.length} 件<div><button data-action="step">下一件</button><button data-action="undo" ${history.length?'':'disabled'}>撤销</button><button data-action="all">${count?'全部装回':'全部拆下'}</button></div>`
    if(count) {
      const stock=state.removed.filter(id=>!state.standalone||model.registry.get(id).subassemblyId===state.standalone).reverse()
      byId('stock').innerHTML+=`<div class="bins">${stock.map(id=>`<button data-part="${id}" title="${id}">${icon('cube',14)}${model.registry.get(id).name}</button>`).join('')}</div>`
    }
    const selected=model.registry.get(state.selected)
    const details=byId('details')
    if (selected) {
      const removed=state.removed.includes(selected.id)
      const fields={'料号':selected.partNumber,'材料':selected.material,'尺寸 mm':selected.dimensionsMm.map(value=>+value.toFixed(1)).join(' × '),'估重':`${selected.massG.toFixed(1)} g`,'配合':selected.mate,'前置件':selected.blockedBy.map(id=>model.registry.get(id).name).join('、')||'无'}
      details.innerHTML=`<h3>${selected.name}</h3><dl>${Object.entries(fields).map(([label,value])=>`<dt>${label}</dt><dd>${value}</dd>`).join('')}</dl><div class="actions"><button data-action="remove">${removed?'装回零件':'拆下零件'}</button><button data-action="center">聚焦</button><button data-action="clear">取消</button></div>${state.blocked.length?`<div class="actions"><button data-action="prerequisite">先拆 ${model.registry.get(state.blocked[0]).name}</button></div>`:''}`
    } else details.innerHTML=`<h3>PYRO–600 Pro</h3><p>595 × 595 × 568 mm</p><p>${model.parts.length} 个实体 · ${new Set(model.parts.map(part=>part.partNumber)).size} 种料号</p><p>选取模型或树中零件，查看参数与拆装约束。</p>`
    if (!byId('systems').children.length&&Object.keys(thumbs).length) byId('systems').innerHTML=systems.map(system=>`<button data-system="${system.id}" title="独立取出 ${system.name}"><img src="${thumbs[system.id]}" alt="${system.name}"><sup>${groups[system.id].length}</sup>${system.name}</button>`).join('')
    for (const button of byId('systems').children) button.classList.toggle('active',button.dataset.system===state.standalone)
  }
  return {tree,expand,history,disassemble,undo,setImages(images){thumbs=images},clear(){history.length=0;open.clear()}}
}
