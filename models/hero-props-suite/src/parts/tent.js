import { coonsPatch } from '../../templates/kit/hs/surfaces.js'
import { circle, finish, sphere, tube, turn, units, vec } from '../solids.js'
import { grain, plate } from './craft.js'
import { travel } from '../kin.js'

const signs = [-1,1]
const wave = fraction => Math.sin(Math.PI * fraction)
const patch = (surface, segments, thickness) => finish(coonsPatch(
  along => vec(surface(along,0)), along => vec(surface(along,1)),
  across => vec(surface(0,across)), across => vec(surface(1,across)),
  { ...units, segU: segments[0], segV: segments[1], thickness }
))
const samples = (count, point) => Array.from({length: count + 1}, (_,index) => point(index / count))
const depthMove = (end, amount) => travel([0,0,end * amount],0,.6)
const postAt = level => 602 - .51 * level
const sloped = (side, lower, upper, half, thickness, bevel) => {
  const points = [[lower,-half],[lower,half],[upper,half],[upper,-half]].map(([level,delta]) => [side * postAt(level) + delta,level])
  return grain(plate(points,thickness,bevel),[-side * .51,1,0])
}

export function tent({ part, add, box, cyl, ring, rivet, rod, model }) {
  const ridge = part('ridge-pole',[travel([0,188,0],.68,1)])
  add(ridge,grain(turn([[0,-590.8],[26,-590.8],[30,-586],[30,586],[26,590.8],[0,590.8]],48).clone(),[0,1,0]),'oakWarm',[0,1145,0],[Math.PI / 2,0,0])
  for (const [index, side] of signs.entries()) {
    const cloth = part(`flysheet-${index}`,[travel([side * 168,0,0],.34,.86)])
    const fly = (along, across) => {
      const span = side > 0 ? across : 1 - across
      const fold = (1.6 * wave(12 * along) + 3.3 * wave(5 * along)) * wave(along)
      return [side * (.21 + 600 * along + fold), 1244 - 1218 * along - 21 * wave(along) - (30 - 22 * along) * wave(span) + 4 * along * wave(7 * span),1076 * (span - .5)]
    }
    add(cloth,patch(fly,[54,46],4.4),'canvas')
    for (const along of [.97,1]) add(cloth,tube(samples(48,across => fly(along,across)),along === 1 ? 5.8 : 2.6,66,10),'lining')
    for (const seam of [0, .033, .334,.666,.967,1]) {
      const curve = samples(46,along => {
        const [across,level,out] = fly(.016 + .98 * along,seam)
        return [across + side * 3.7,level + 2,out]
      })
      add(cloth,tube(curve,seam === 0 || seam === 1 ? 4.6 : 1.7,62,8),'lining')
    }
    const curtain = part(`tied-curtain-${index}`,[depthMove(1,75),travel([side * 91,0,0],.64,.94)])
    const flap = (fall, across) => {
      const gather = Math.exp(-((fall - .635) ** 2) / .029)
      const outer = 31 + 535 * fall + 13 * wave(fall)
      const inner = 5 + fall * 174 + 196 * gather
      const depth = 561 + (6.2 * wave(across * 8) + 3.8 * wave(across * 15)) + 4 * wave(2 * fall)
      return [side * (inner * (1 - across) + outer * across),1090 - fall * 1060 + fall * 7 * wave(across * 5),depth]
    }
    add(curtain,patch(flap,[58,40],3.35),'lining')
    for (const edge of [0,1]) add(curtain,tube(samples(60,fall => flap(fall,edge)),3.4,70,10),'canvas')
    add(curtain,tube(samples(28,across => flap(1,across)),3.5,44,10),'canvas')
    const tie = [[308,540],[363,539],[393,548],[398,560],[383,578],[348,579],[303,565]].map(([across,out]) => [side * across,416 - (across - 345) * .34,out])
    for (let wrap = 0; wrap < 3; wrap++) add(curtain,tube(tie.map(([across,level,out]) => [across,level + 8 * wrap,out]),4.5,50,10,true),'hemp')
    add(curtain,tube([[side * 370,431,578],[side * 366,411,583],[side * 385,402,578],[side * 373,392,580],[side * 362,346,571],[side * 359,323,576]],4.6,42,10),'hemp')
    const rear = part(`rear-gore-${index}`, [depthMove(-1,77),travel([side * 36,0,0],.67,1)])
    const wall = (fall,across) => [side * (2.1 + (24 + 548 * fall) * across),1093 - 1072 * fall,-559 + 6 * wave(7 * across) + 5 * wave(fall)]
    add(rear,patch(wall,[24,32],3.4),'lining')
    for (const owner of [curtain,rear]) {
      const position = owner === curtain ? 560 : -560
      add(owner,plate([[side * 4,1082],[side * 52,1082],[side * 23,1114],[side * 4,1114]],4,1),'lining',[0,0,position])
    }
    for (const end of signs) {
      const [across,level] = fly(.016 + .98 * 30 / 46,side === end ? 1 : 0)
      const owner = end === 1 ? curtain : rear
      rod(owner,'hemp',[side * 355,level + 2,561 * end],[across + side * 3.7,level + 2,550 * end],4)
      rod(owner,'hemp',[across + side * 3.7,level + 2,550 * end],[across + side * 3.7,level + 2,542.85 * end],4)
    }
  }
  for (const [face, end] of signs.entries()) {
    for (const [index, side] of signs.entries()) {
      const ordinal = 2 * face + index, depth = end * (620 + index * 58.35)
      const postPath = depthMove(end, 151 + 82 * index)
      const boot = part(`ferrule-shoe-${ordinal}`, [postPath,travel([0,-60,0],.62,1)], null, true)
      add(boot,sloped(side,0,88,35,68,2.8),'forged',[0,0,depth])
      for (const level of [18,68]) rivet(boot,[side * postAt(level),level,depth + end * 34],end === 1 ? 'z' : 'z-',1.17,'nail')
      const post = part(`cross-timber-${ordinal}`, [postPath])
      add(post,sloped(side,88,1344,28,58,3.2),index ? 'oakWarm' : 'oakDeep',[0,0,depth])
      const saddle = part(`guy-saddle-${ordinal}`, [postPath,travel([side * 86,0,0],.43,.86)])
      const band = sloped(side,542,593,32.2,5,1.1)
      for (const plane of signs) add(saddle,band,'ironEdge',[0,0,depth + plane * 31.7])
      add(saddle,sloped(side,542,593,2,61,1),'forged',[side * 30.2,0,depth])
      rivet(saddle,[side * postAt(567),567,depth + end * 34.2],end > 0 ? 'z' : 'z-',1.12,'nail')
      cyl(saddle,'iron',[side * 355,567,depth],11,16,'x',24,1)
      cyl(saddle,'iron',[side * 346.5,567,depth],5,5,'x',24,.7)
      const peg = part(`stake-${ordinal}`,[postPath,travel([side * 199,0,0],.37,1)],null,true)
      const stake = turn([[0,0],[6,0],[10,14],[10,119],[17,119],[18,121],[18,129],[16,131],[0,131]],16).clone()
      const vertices = stake.attributes.position
      for (let vertex = 0; vertex < vertices.count; vertex++) vertices.setX(vertex,vertices.getX(vertex) + side * (vertices.getY(vertex) - 102) * .25)
      add(peg,finish(stake),'forged',[side * 810,0,end * 790])
      for (const level of [91,100,109]) ring(peg,'hemp',[side * (810 + (level - 102) * .25),level,end * 790],12.5,4.4,'y',24)
      const line = part(`guy-line-${ordinal}`, [postPath,travel([side * 114,0,0],.41,.94)])
      const lead = [[363.3 * side,567,depth],[373 * side,567,depth],[396 * side,549,depth + 7 * end],[464 * side,468,depth + end * (790 - Math.abs(depth)) * .24],[762 * side,122,end * 784],[782 * side,100,end * 790],[792.3 * side,100,end * 790]]
      const rope = add(line,tube(lead,4.2,54,10),'hemp')
      model.cables.push({ mesh: rope, terminals: [saddle,peg] })
    }
    for (const [index, outside] of signs.entries()) {
      const binding = part(`cross-lashing-${face}-${index}`, [depthMove(end,index ? 301 : 111)])
      for (let loop = 0; loop < 4; loop++) {
        const level = 1185 + loop * 12, width = 74
        const lash = [[-width,0],[-width,41],[-71,57],[-62,63.4],[-51,64.3],[-26,64.3],[0,64.3],[26,64.3],[51,64.3],[62,63.4],[71,57],[width,41],[width,0]]
        add(binding,tube(lash.map(([across,out]) => [across,level + across * .037,end * (649.175 + outside * (out + .11))]),5.9,50,12),'hemp')
      }
    }
  }
  const bracket = part('lantern-bracket',[depthMove(1,372)])
  cyl(bracket,'oakEnd',[0,1203,765.35],18,91,'z',24,2)
  for (const out of [733,798]) cyl(bracket,'antique',[0,1203,out],19.2,9,'z',32,1)
  add(bracket,tube([[0,1194,787],[0,1170,786],[0,1149,792],[0,1143,811],[0,1143,828]],4.3,45,14),'brass')
  const away = depthMove(1,429), open = travel([0,-46,0],.62,1)
  const hanger = part('lantern-bail',[away,open])
  ring(hanger,'brass',[0,1132.5,811],18,3,'z')
  const cap = part('lantern-hood',[away,open,travel([0,-38,0],.63,1)])
  add(cap,turn([[0,1080],[65,1080],[68,1083],[68,1087],[61,1089],[30,1105],[29,1108],[16,1111.2],[0,1111.2]],6),'brass',[0,0,811])
  for (const [across,out] of circle(6,1)) rod(cap,'gilt',[across * 62,1088,811 + out * 62],[across * 30,1106,811 + out * 30],2.2,10)
  const lampBase = part('oil-reservoir',[away,open,travel([0,-148,0],.63,1)])
  add(lampBase,turn([[0,964],[54,964],[60,967],[60,972],[55,975],[59,979],[59,984],[0,984]],6),'antique',[0,0,811])
  const globe = part('lantern-glass',[away,open,travel([0,-79,0],.63,1)])
  add(globe,turn([[46,984],[48,984],[48,1080],[46,1080]],6),'oldGlass',[0,0,811])
  const wick = part('oil-wick',[away,open,travel([0,-125,0],.63,1)])
  cyl(wick,'brass',[0,993,811],17,18,'y',32,2)
  cyl(wick,'ironDark',[0,1006,811],4,10)
  add(wick,sphere(8,19,8),'flame',[0,1026,811])
  add(wick,turn([[0,1013],[6,1023],[5.3,1037],[.5,1057],[0,1058]],24),'filament',[0,0,811])
  for (const [index,[across,out]] of circle(6,1).entries()) {
    const strut = part(`lantern-mullion-${index}`,[away,open,travel([across * 32,-84,out * 32],.63,1)])
    cyl(strut,'brass',[across * 53,1032,811 + out * 53],3.8,96,'y',16,.6)
  }
}
