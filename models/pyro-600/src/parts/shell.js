import {box,plate,profile,disk,tube,loop,repeat,fastener,alongX,alongY,alongZ,stage} from '../geometry.js'
import {wallHoles} from './chamber.js'

export function blankets(add) {
  add('wool-top','上层陶瓷纤维毡','wool',alongY(96,.57,.94),plate([0,473.5,20],[528,392,31],11,[[155,10,19]],'y',null,4),{blockedBy:['roof','duct-floor','vent-stack']})
  add('wool-bottom','底部隔热毡','wool',alongY(-112,.48,.95),plate([0,26.8,20],[469,392,25.6],9,[],'y',null,2.7),{blockedBy:['base']})
  add('wool-back','背部开孔隔热毡','wool',alongZ(-127,.55,.95),
    plate([0,251,-195],[528,472,30],12,[[0,5,87],...wallHoles.slice(1).map(([right,top,radius])=>[right,top-251,radius+.45])]),{blockedBy:['rear-cover','motor-flange']})
  for (const sign of [-1,1]) {
    add(`wool-side${sign}`,`${sign===1?'右':'左'}侧陶瓷纤维毡`,'wool',alongX(sign*131,.51,.93),
      plate([sign*249.5,236,20],[392,444,29],10,[],'x',null,3.5),{blockedBy:[`hatch${sign}`,...repeat(3,index=>`band${sign}-${index}`)]})
  }
  for (const [index,front] of [-127,6,151].entries()) {
    add(`band-top${index}`,'顶面铝箔束带','steel',alongY(110,.48,.88),box([0,489.75,front],[527,1.5,14],.68))
    for (const sign of [-1,1]) {
      add(`band${sign}-${index}`,'侧面不锈钢扎带','steel',alongX(sign*159,.44,.82),[
        box([sign*264.7,313,front],[1.4,353,14],.55),box([sign*264.7,486,front],[1.4,5,14],.5)
      ],{blockedBy:[`buckle${sign}-${index}`]})
      add(`buckle${sign}-${index}`,'压紧式扎带扣','chrome',alongX(sign*183,.41,.79),plate([sign*266.8,169,front],[20,22,2.8],2,[[0,0,12,6,2]],'x'))
    }
  }
}
export function chassis(add) {
  const rear=alongZ(-625,0,.32),base=alongY(-183,.14,.56),roof=alongY(334,.02,.37)
  add('base','底盘折边托架','zinc',base,[
    profile([0,12.5,0],[[-279,-281],[279,-281],[279,-12],[264.5,-12],[264.5,216],[-264.5,216],[-264.5,-12],[-279,-12]],3,[],'y'),
    ...[-1,1].map(sign=>box([sign*205,10,-32],[16,3,458],.8))
  ],{blockedBy:repeat(4,index=>`foot${index}`)})
  for (const [index,[across,front]] of [[-242,-244],[242,-244],[-242,176],[242,176]].entries()) {
    add(`foot${index}`,'防滑调平脚','rubber',alongY(-212,.05,.51),[disk([across,3,front],16,6,'y'),disk([across,8.5,front],12,5,'y','motor')])
  }
  const backVents=[]
  for (const side of [-1,1]) for (let index=0;index<13;index++) backVents.push([side*145,85+index*12,141,5.5,2.7])
  for (let index=0;index<18;index++) backVents.push([0,-117+index*11,161,5,2.5])
  add('rear-cover','后部百叶检修盖','zinc',rear,[
    plate([0,293,-282.5],[558,558,3],4,backVents),
    ...[-1,1].flatMap(side=>[tube(loop(148,262,22).map(([right,top])=>[side*167+right,top+197,-284]),1.8,'zinc',8,true),
      ...repeat(13,index=>box([side*145,381+index*12,-284.6],[141,1.2,1.7],.4))])
  ],{blockedBy:repeat(6,index=>`rear-bolt${index}`)})
  for (let index=0;index<6;index++) add(`rear-bolt${index}`,'后盖自攻螺钉','steel',alongZ(-658,0,.31),fastener([index%2?264:-264,42+Math.floor(index/2)*252,-284],'z',4.7,-1))
  add('roof','压筋镀锌顶盖','zinc',roof,[
    plate([0,573.5,-32.5],[558,497,3],4,repeat(14,index=>[(index-6.5)*29,-212,21,5,2.4]),'y'),
    ...[-1,1].map(side=>tube(loop(228,369,21).map(([across,front])=>[side*131+across,574.8,front-10]),1.8,'zinc',10,true))
  ],{blockedBy:repeat(4,index=>`roof-bolt${index}`)})
  for (const [index,[across,front]] of [[-262,-260],[262,-260],[-262,192],[262,192]].entries()) {
    add(`roof-bolt${index}`,'顶盖自攻螺钉','steel',alongY(364,0,.35),fastener([across,575,front],'y',4.4))
  }
  add('moisture-shield','防潮导流挡板','zinc',alongY(290,.13,.47),[plate([0,570.8,66],[484,242,2],9,[],'y'),...[-1,1].map(sign=>box([sign*240,559,66],[3,22,233],.7))])
  for (const sign of [-1,1]) {
    const side=sign===1?'右':'左'
    const shift=amount=>alongX(sign*amount,.14,.41)
    const right=sign*277.5
    add(`side${sign}`,side+'侧折边承力板','zinc',shift(246),[
      profile([right,0,0],[[-281,14],[-281,572],[-224,572],[-224,431],[-100,198],[216,198],[216,133],[-12,133],[-12,14]],3,[[-150,87,48,14,5]],'x'),
      tube(loop(220,87,11).map(([front,up])=>[sign*279,up+79,front-148]),1.55,'zinc',8,true),
      tube(loop(32,316,11).map(([front,up])=>[sign*279,up+378,front-252]),1.55,'zinc',8,true),
      box([sign*276,144,94],[4,3,229],.8)
    ],{blockedBy:repeat(6,index=>`sidebolt${sign}-${index}`)})
    add(`hatch${sign}`,side+'侧可拆检修板','zinc',shift(267),[
      profile([right,0,0],[[-223.6,572],[-223.6,431.2],[-99.6,198.4],[216,198.4],[216,572]],3,[[38,448,128,31,13],...repeat(12,index=>[138,241+index*12,95,5,2.5])],'x'),
      tube(loop(284,145,17).map(([front,up])=>[sign*279,up+473,front+9]),1.65,'zinc',8,true),
      tube(loop(128,135,15).map(([front,up])=>[sign*279,up+292,front-4]),1.65,'zinc',8,true)
    ],{blockedBy:[`grip${sign}`]})
    add(`grip${sign}`,side+'侧提手衬套','graphite',shift(302),[plate([sign*280,448,38],[143,43,2],15,[[0,0,119,28,12]],'x'),box([sign*282,462,38],[3,6,106],1)])
    for (const [index,[up,front]] of [[26,-263],[26,-35],[186,194],[154,5],[324,-252],[554,-265]].entries()) {
      add(`sidebolt${sign}-${index}`,'侧板镀锌螺钉','steel',shift(328),fastener([sign*279,up,front],'x',4.2,sign))
    }
    add(`trim${sign}`,side+'安装框折边','graphite',alongZ(386,.34,.83),[
      plate([sign*281,318.5,218.5],[33,369,5],3,[[0,111,3.6],[0,-119,3.6]]),box([sign*293,318.5,222],[6,367,2],.7,'motor')
    ])
    for (const end of [-1,1]) add(`trim-bolt${sign}-${end}`,'安装法兰螺钉','motor',alongZ(407,.34,.83),
      [disk([sign*281,314.5+end*115,218.5],3.36,5),fastener([sign*281,314.5+end*115,221],'z',5.5,1,'motor')])
    add(`bracket${sign}`,side+'底角铰链支承座','zinc',alongX(sign*200,.3,.66),box([sign*267,37,-8],[5,46,10],.9))
  }
  add('lower-trim','前框下饰带','graphite',alongZ(386,.34,.83),box([0,11.5,218.5],[528,23,5],1.2))
}
