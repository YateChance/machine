import * as THREE from 'three'
import { hinge, scope } from '../kin.js'
import { opticalLift } from './mount.js'
import { box, contour, drill, place, prism, ring, shift, sides, subtract, tau, turned, union } from './tools.js'

const axis=station=>[station,scope.height,0]
const axial=(sign,amount)=>[...opticalLift,shift(sign*amount,0,0,.75,1)]
const reverse=geometry=>geometry.rotateY(Math.PI)

function knurl(teeth,outer,relief,depth,axisName='z') {
  const loop=[]
  for(let tooth=0;tooth<teeth;tooth++) for(const [step,drop] of [[0,relief],[.17,0],[.64,0],[.81,relief]]) {
    const angle=tau*(tooth+step)/teeth
    loop.push([(outer-drop)*Math.cos(angle),(outer-drop)*Math.sin(angle)])
  }
  return prism(loop,depth,axisName,.085,1)
}

async function tube(add) {
  const body=prism(contour([[-19,-13],[-13,-19],[13,-19],[19,-13],[19,13],[13,19],[-13,19],[-19,13]],4),36,'x',3.8,5)
  add('scope-saddle','Faceted turret housing','anodized',await subtract(body,ring('x',11.4,42)),axis(scope.saddle),opticalLift)
  for(const [id,start,end,sign] of [['ocular',283,343,-1],['objective',379,433,1]]) {
    const depth=end-start
    const barrel=turned('x',[[0,11.4],[0,14.35],[.65,15],[depth-.65,15],[depth,14.35],[depth,11.4]],96)
    add(`${id}-tube`,'Main optical tube','anodized',barrel,axis(start),axial(sign,7))
    add(`${id}-stop`,'Internal stop','oxide',ring('x',11.32,2.3,8.3,.2),axis((start+end)/2),axial(sign,39.5))
  }
  add('zoom-shoulder','Index shoulder','gunmetal',ring('x',17.4,1.92,12,.35),axis(282),axial(-1,12))
  const collar=await subtract(knurl(36,21,1.15,18.9,'x'),ring('x',12,25))
  add('zoom-ring','Fluted magnification collar','graphite',collar,axis(271.5),axial(-1,19),{motion:'zoom'})
  const lever=prism(contour([[-4.9,20.97],[4.9,20.97],[3.4,31.4],[2.25,32.5],[-2.25,32.5],[-3.4,31.4]],.72),5.6,'z',.63,3)
  const slits=[25.4,27.35,29.3].map(height=>box(9,.82,2,0,height,3.27))
  add('zoom-paddle','Ribbed throw lever','blackSteel',await subtract(lever,slits),axis(271.5),[...axial(-1,19),shift(0,9,0,.61,.78)],{motion:'zoom'})
  add('zoom-seal','Rotary seal','rubber',ring('x',19.35,1.42,12,.26),axis(261.25),axial(-1,25))
  add('diopter','Diopter sleeve','blackSteel',ring('x',20.05,5.42,12,.5),axis(257.76),axial(-1,32))
}

async function dials(add) {
  const collar = ring('z',14.4,2.3,0,.38,96)
  const rim = knurl(72,13.3,.37,1.7)
  const blank = turned('z',[[0,0],[0,12.87],[.34,13.18],[4.5,13.18],[4.8,12.85],[5.24,12.85],[5.24,0]],96)
  const marks=Array.from({length:48},(_,index)=>{
    const long=index%6===0,depth=long?3.09:1.35
    return box(.63,long?.46:.28,depth,13.23,0,.74+depth/2).rotateZ(tau*(index+.5)/48)
  })
  const drum=await subtract(blank,marks)
  const grip = knurl(42,14.8,1.08,6.75)
  const flange = turned('z',[[0,0],[0,14.05],[.44,14.05],[1.31,13.02],[1.52,12.48],[1.52,10.9],[.96,10.45],[.96,0]],96)
  const insert=ring('z',10.38,.78,0,.19,96)
  const bezel=ring('z',13.7,.67,0,.18,96)
  const layers=[['foot','Turret bezel','blackSteel',collar,1.15,2.3],['index','Index flutes','steel',rim,.85,1.7],
    ['barrel','Dial drum','anodized',drum,0,5.24],['gasket','Dust seal','oxide',bezel,.335,.67],
    ['wheel','Straight knurl','graphite',grip,3.375,6.75],['crown','Chamfered crown','blackSteel',flange,0,1.52],
    ['inset','Dial inset','gunmetal',insert,-.14,.25]]
  for(const [id,up,side] of [['elevation',1,0],['windage',0,1],['parallax',0,-1]]) {
    let depth=19.045
    for(const [index,[suffix,title,finish,source,center,span]] of layers.entries()) {
      const travel=5+index*4.8
      const geometry=up?source.clone().rotateX(-Math.PI/2):source
      add(`${id}-${suffix}`,title,finish,geometry,[scope.saddle,scope.height+up*(depth+center),side*(depth+center)],
        [...opticalLift,shift(0,up*travel,side*travel,.74,.98)],{flip:side<0})
      depth+=span+.045
    }
  }
}

function lens(radius,sag,edge) {
  const points=[]
  for(const side of sides) for(let sample=0;sample<=12;sample++) {
    const ratio=side===1?1-sample/12:sample/12
    points.push([side*(edge/2+sag*(1-ratio*ratio)),radius*ratio])
  }
  return turned('x',points,112)
}

function retainer(bore) {
  const positions=[],indices=[],segments=112
  const profile=[[-9.86,bore-.08],[-.52,bore-.08],[-.52,bore-1.3],[-1.42,bore-2.2]]
  for(let index=0;index<=40;index++) profile.push([-1.69-index*.196,bore-2.2,index])
  profile.push([-9.86,bore-2.2])
  for(let sector=0;sector<segments;sector++) {
    const angle=tau*sector/segments
    for(const [row,[depth,root,turn]] of profile.entries()) {
      const flank=turn==null?0:.255*(1-Math.cos(tau*turn/5-angle))*Math.min(1,turn/3,(40-turn)/3)
      positions.push(depth,Math.cos(angle)*(root+flank),Math.sin(angle)*(root+flank))
      const current=sector*profile.length,adjacent=(sector+1)%segments*profile.length,next=(row+1)%profile.length
      indices.push(current+row,adjacent+row,adjacent+next,current+row,adjacent+next,current+next)
    }
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setIndex(indices)
  return geometry
}

function opticalCell(add,end) {
  const {id,sign,radius,station}=end
  const forward=sign>0, depth=forward?81:47, bore=radius-6
  const outer=radius-2
  const envelope=[[0,bore],[0,outer-.45],[-.45,outer],[-11.2,outer],[-11.5,outer-.35],[-12,outer-.35],
    [-12.3,outer],[-25,outer],[-25.3,outer-.25],[-26,outer-.25],[-26.3,outer]]
  envelope.push(...(forward?[[-35,26],[-38,25.8],[-41,25.2],[-70,16.22],[-74,15.36],[-77,15.02],[-81,15]]:
    [[-39,21],[-42,20.95],[-45.9,20.6],[-47,20.1]]),[-depth,11.4],[-33,11.4],[-29,bore])
  const cell=(suffix,title,material,geometry,offset,travel)=>add(`${id}-${suffix}`,title,material,forward?geometry:reverse(geometry),
    axis(station-sign*offset),axial(sign,travel))
  cell('shell',forward?'Flared objective bell':'Eyepiece barrel','anodized',turned('x',envelope,112),0,51)
  cell('field','Field element','glassBlue',lens(bore-.09,1.7,2.2),25,85)
  cell('spacer','Air cell separator','blackSteel',ring('x',bore-.085,7.2,bore-2.25,.3,96),18.65,91)
  cell('lens','Coated convex element','glassGreen',lens(bore-.09,2.34,2.4),12,99)
  cell('retainer','Threaded retaining ring','blackSteel',retainer(bore),0,109)
}

async function flipCap(add,end) {
  const {id,station,radius,sign}=end
  const datum=axis(station), pivot=hinge(end)
  const orient=geometry=>sign>0?geometry:reverse(geometry)
  const cuff=place(ring('x',radius,9.97,radius-1.92,.46,96),-4.985,0,0)
  const ear=prism(contour([[-8,radius-1.46,.5],[-.26,radius-1.46,.4],[-.26,radius+.62,.48],
    [5.36,radius+3.4,1.15],[5.36,radius+8.33,2.1],[-3.5,radius+8.33,1.2]]),3.86,'z',.35)
  const carrier=await union([cuff,...sides.map(side=>place(ear.clone(),0,0,side*5.99))])
  const bore=drill('z',1.37,24,2.6,radius+5.5,0)
  add(`${id}-cuff`,'Hinged bell clamp','blackSteel',orient(await subtract(carrier,bore)),datum,axial(sign,68))
  const pinPath=[...axial(sign,68),shift(0,0,24,.51,.69)]
  add(`${id}-pin`,'Hinge spindle','steel',ring('z',1.28,16.6,0,.13,48),pivot,pinPath,
    {turning:{axis:'z',outer:1.28},mate:{host:`${id}-cuff`,boreRadius:1.37,insertionDepth:16.22}})
  const head=ring('z',1.89,.74,.52,.17,48)
  for(const side of sides) {
    const release=shift(0,0,side*(side>0?34:8),.47,.68)
    add(`${id}-pin-retainer-${side}`,'Spindle retainer','blueSteel',head,[pivot[0],pivot[1],side*8.72],[...axial(sign,68),release])
  }
  const cap=turned('x',[[.08,radius-2.45],[.08,radius-.7],[.69,radius-.09],[3.44,radius-.09],
    [4.4,radius-1.05],[4.4,radius-3.45],[4.02,radius-3.9],[4.02,0],[2.54,0],[2.54,radius-2.45]],96)
  const tang=prism(contour([[.74,radius-1.45,.36],[4.28,radius-1.45,.36],[4.88,radius+5.7,1.92],
    [4.44,radius+7.87,1.24],[.34,radius+7.87,1.7],[.34,radius+3.19,.45]]),7.9,'z',.26)
  const tab=prism(contour([[.75,-radius+1.75],[.75,-radius-3.2],[4.38,-radius-4.5],[4.38,-radius+1.75]],.64),10.7,'z',.5)
  const lid=await subtract(await union([cap,tang,tab]),bore)
  const motion={motion:'cap',hinge:pivot,sign}
  add(`${id}-cap`,'Flip-up cover','graphite',orient(lid),datum,axial(sign,142),motion)
  add(`${id}-liner`,'Recessed dust liner','rubber',ring('x',radius-2.55,1.52,0,.23,96),axis(station+sign*1.73),axial(sign,128),motion)
}

export async function buildScope(inventory) {
  const add=inventory.add('optical_scope')
  await tube(add)
  await dials(add)
  for(const end of scope.ends) {
    opticalCell(add,end)
    await flipCap(add,end)
  }
}
