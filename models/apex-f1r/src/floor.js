import { mount,step } from './assembly.js'
import { Raycaster,Vector3 } from 'three'
import { box,curve,cylinder,loftZ,loop,roundedProfile,skin } from './geometry.js'

const stations=[[-2420,460,171],[-2330,472,156],[-2140,492,105],[-1930,510,69],[-1710,525,61],[-1500,539,57],[-1430,547,59],[-1330,643,79],[-1260,735,100],[-1100,800,123],[-775,812,155],[-395,815,160],[-80,817,147],[227,810,122],[490,792,106],[760,764,124],[935,740,148],[1035,698,145],[1090,649,124],[1110,605,112]]
const floorDepth=depth=>depth<=-2140?171+(depth+2420)*(-66/280):depth===-1930?77:depth===-1710?71:depth===-1500?72:depth===-1430?79:92
export function floor(model) {
  const add=(id,name,steps,position,rotation)=>model.part(model.root,'venturi_floor',id,name,steps,position,rotation)
  const main=add('floor-spine','Flat reference plane',step(0,-270,0,.29,.71))
  mount(main,loftZ(stations.map(([depth])=>[depth,roundedProfile(410,26,7,0,floorDepth(depth)-13,3)])),'carbon')
  const strip=add('plank','Laminated wear plank',step(0,-418,0,.2,.58))
  mount(strip,loftZ([[-1305,235],[-1220,285],[926,285],[1030,214]].map(([depth,width])=>[depth,roundedProfile(width,12,4,0,59.6,3)])),'wood')
  for (const [index,depth] of [-1225,-850,-430,0,430,850].entries()) {
    const bolt=add(`plank-pad-${index+1}`,'Countersunk skid button',step(0,-515,0,.12,.5),[0,52.9,depth])
    mount(bolt,cylinder(26,1.2,'y',32,32),'steel')
    mount(bolt,cylinder(19,3,'y',12,22),'titanium',[0,-2,0])
    mount(bolt,cylinder(8,1,'y',6),'graphite',[0,-3.5,0])
  }
  for (const side of [-1,1]) {
    const label=side===1?'L':'R'
    const path=step(side*134,-319,0,.24,.7)
    const tunnel=add(`tunnel-${label}`,'Venturi floor shell',path)
    const surface=(depth,width,peak)=>{
      const start=floorDepth(depth)-6,lip=depth<-1430?peak:Math.min(peak-5,83)
      const entrance=depth>760?(depth-760)*.0016:0
      const row=[[205,start],[245,start],[290,start+entrance*6],[334,start+(peak-start)*.09+entrance*9],[365,start+(peak-start)*.37],[396,start+(peak-start)*.81],[421,peak-4],[435,peak],[.55*width+200,peak-1],[.76*width+97,peak-7],[width-45,lip+8],[width-30,lip+1],[width-4,lip]]
      if (width<580) for (let index=3;index<row.length;index++) row[index][0]=290+(width-294)*(index-2)/10
      return [...row,...row.slice().reverse().map(([across,up])=>[across,up-13])].map(([across,up])=>[side*across,up,depth])
    }
  const skinMesh=mount(tunnel,skin(stations.map(values=>surface(...values))),'floor')
    const underside=(across,depth)=>{
      const heights=[-3,0,3].map(offset=>new Raycaster(new Vector3(across+offset,0,depth),new Vector3(0,1,0)).intersectObject(skinMesh)[0]?.distance??Infinity)
      return Math.min(...heights)-.68
    }
    const edge=add(`edge-${label}`,'Scalloped edge wing',step(side*262,-231,0,.14,.57))
    const selected=stations.slice(7)
    const rail=selected.map(([depth,width,peak],index)=>[side*(width+8),Math.min(peak-5,83)+8+(index===4?14:index===7?9:0),depth])
    mount(edge,skin(rail.map(([across,up,depth],index)=>{
      const wave=index>1&&index<10?1:.65
      return [[-12,-9],[-10,-17],[8,-12],[27,-3],[38,11],[43,34*wave],[39,37*wave],[32,18*wave],[19,6],[3,0]].map(([lateral,height])=>[across+side*lateral*wave,up+height,depth])
    })),'weave')
    mount(edge,curve(rail.map(([across,up,depth])=>[across+side*31,up+13,depth]),2.4,58,8),'red')
    for (const [index,[across,up,depth]] of rail.entries()) if (index>0&&index<11) mount(edge,cylinder(5,3,'y',8),'steel',[across,up-1,depth])
    for (let index=0;index<4;index++) {
      const fence=add(`fence-${label}-${index+1}`,'Inlet turning fence',step(side*134,-449,0,.12,.55))
      mount(fence,skin([...loop(37,index=>775+index*9),1100,1109,1154].map(depth=>{
        const across=side*(294+index*78+(depth-1010)*(.045+index*.04))
        const low=47-(depth-775)*.05,high=underside(across,Math.min(depth,1109))-(depth>1109?16:0)
        return roundedProfile(6,high-low,2.8,across,(high+low)/2,3).map(([lateral,up])=>[lateral,up,depth])
      })),'weave')
    }
    for (const [index,across] of [81,168,269,366,439].entries()) {
      const diffuser=add(`strake-${label}-${index+1}`,'Diffuser vertical vane',step(side*(index<2?0:134),-406,0,.15,.63))
      mount(diffuser,skin(stations.slice(0,3).flatMap(([depth],row)=>loop(9,index=>[depth+(stations[row+1][0]-depth)*index/9,row+index/9])).concat([[-1930,3]]).map(([depth,row])=>{
        const center=side*(across+(3-row)*1.5)
        const top=across<=205?floorDepth(stations[Math.floor(row)][0])*(1-row%1)+floorDepth(stations[Math.ceil(row)][0])*(row%1)-27:underside(center,Math.max(depth,-2419.9))
        const low=33+3*Math.cos(row*2)
        return roundedProfile(6,top-low,2.3,center,.5*(top+low),2).map(([lateral,up])=>[lateral,up,depth])
      })),'carbon')
    }
  }
  const boxTail=add('crash-box','Rear impact attenuator',step(0,0,-336,.36,.86))
  mount(boxTail,loftZ([[-2485,103,136,323],[-2333,125,159,330],[-2111,212,216,347]].map(([depth,width,height,up])=>[depth,roundedProfile(width,height,22,0,up)])),'weave')
  const lamp=add('rain-light','Rear rain light array',step(0,0,-506,.18,.72))
  mount(lamp,box(102,133,28,11),'black',[0,323,-2499.5])
  mount(lamp,box(92,122,10,4),'glass',[0,323,-2517])
  for (let row=-3;row<=3;row++) for (let col=-2;col<=2;col++) mount(lamp,box(12,12,6,2),'rain',[col*16,323+row*16,-2525])
}
