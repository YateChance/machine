import { box,beam,cylinder,ring,curve } from './geometry.js'
import { mount,step } from './assembly.js'

export function cooling(model) {
  for (const side of [-1,1]) {
    const label=side>0?'L':'R',angle=side*.64, center=[side*575,348,-92]
    const at=(across,up,depth)=>[side*(575+across*Math.cos(angle)-up*Math.sin(.64)),348+up*Math.cos(angle)+across*Math.sin(.64),depth-92]
    const carrier=[[.04,.29,0,0,232],[.29,.8,side*473,50,0]]
    const add=(id,name,path=carrier,position=center,rotation=[0,0,angle])=>model.part(model.root,'cooling_cores',`${label}-${id}`,name,path,position,rotation)
    for (const [index,depth] of [-182,182].entries()) {
      const kit=add(index?'intercooler':'radiator',index?'Charge air matrix':'High temperature radiator',[...carrier,[.76,1,0,0,index?56:-56]])
      mount(kit,box(64,315,359,4),'radiator',[0,0,depth])
      const fin=box(5,2.4,354)
      const row=box(6,307,3)
      for (const face of [-1,1]) {
        for (let line=-28;line<=28;line++) mount(kit,fin,'aluminium',[face*33,line*5.45,depth])
        for (let post=-4;post<=4;post++) mount(kit,row,'steel',[face*37,0,depth+post*41])
      }
      for (const sign of [-1,1]) {
        mount(kit,box(78,8,358,3),'graphite',[0,sign*154,depth])
        mount(kit,box(79,315,8,3),'graphite',[0,0,depth+sign*176])
      }
    }
    for (const sign of [-1,1]) {
      const offset=sign*179
      const tank=add(sign>0?'header-tank':'sill-tank','Welded radiator end tank',[[.3,.61,side*(-sign*60),sign*82,0],...carrier])
      mount(tank,box(77,39,717,13,2),'graphite',[0,offset,0])
      mount(tank,box(33,5,698,2),'carbon',[0,sign*198,0])
      mount(tank,box(8,7,663,2),'red',[side*14,sign*201,4])
      for (const depth of [-331,-177,0,177,331]) {
        mount(tank,box(80,42,9,4),'steel',[0,offset,depth])
        mount(tank,cylinder(5,6,'y',6),'titanium',[0,sign*202,depth])
      }
      const tail=at(0,offset,-360)
      const port=sign===1?[side*293,455,-589]:[side*253,246,-600]
      const guide=sign===1?[side*390,491,-586]:[side*448,203,-580]
      const feed=add(sign===1?'flow':'return','Coolant transfer pipe',step(side*248,sign*35,0,.44,.89),[0,0,0],[0,0,0])
      const neck=[tail[0],tail[1],-506]
      mount(feed,beam(tail,neck,13,24),'aluminium')
      mount(feed,curve([neck,[tail[0]-side*7,tail[1],-542],guide,[port[0]+side*43,port[1],port[2]],port],13,35,16),'aluminium')
      const boss=add(sign===1?'outlet':'inlet','Coolant union boss',step(side*86,sign*39,0,.455,.94),port,[0,side>0?0:Math.PI,0])
      const shoulder=sign===1?25:24
      mount(boss,ring(16,9,shoulder-.7,'x',32,1),'bronze',[-shoulder/2,0,0])
      mount(boss,ring(19,11,8,'x',6,.8),'titanium',[-11,0,0])
      const sleeve=add(sign===1?'upper-coupler':'lower-coupler','Reinforced hose coupling',[[.17,.42,0,0,80],[.44,.89,side*327,sign*41,0]],[tail[0],tail[1],-476],[0,0,0])
      mount(sleeve,ring(18,13.4,45,'z',32,2),'rubber')
      for (const extent of [-1,1]) {
        const clip=add(`clamp-${sign===1?'in':'out'}-${extent>0?'a':'b'}`,'Constant tension hose clip',[[.17,.42,0,0,80],[.43,.68,0,0,extent*31],[.44,.89,side*327,sign*41,0],[.7,1,side*48,sign*15,0]],[tail[0],tail[1],-476+extent*14],[0,0,0])
        mount(clip,ring(20,18.4,6,'z',32,.4),'steel')
        mount(clip,box(9,7,7,1.5),'bronze',[0,22,0])
      }
    }
    for (const [index,station] of [-244,187].entries()) {
      const position=at(-50,-111,station)
      const brace=add(`support-${index}`, 'Core support truss',step(side*246,0,0,.46,.92),[0,0,0],[0,0,0])
      const base=index?338:341
      mount(brace,beam([side*(base+5),233,position[2]],position,11),'carbon')
      mount(brace,beam([side*(base+7),330,position[2]],position,8),'weave')
      mount(brace,box(15,126,44,6),'titanium',[side*(base+8),281,position[2]])
    }
  }
}
