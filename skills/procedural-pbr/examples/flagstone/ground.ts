// Periodic compressed soil, sand and individual leafy moss shoots.
// u,v and the stone-outline distance are fractions of one tile. Heights are metres.
import { clamp, smooth, stream, type Context } from './kit.ts'
import { lattice, linear } from './lattice.ts'

/** Each scattered shoot has a handful of differently sized leaves. Evaluate only
 * the neighbouring shoots; shifted queries wrap to the exact same shoot IDs. */
function makeShoots(ctx: Context) {
  const cols = Math.min(512,Math.max(4, Math.round(ctx.sizeM[0] / .0065)))
  const rows = Math.min(512,Math.max(4, Math.round(ctx.sizeM[1] / .0065)))
  // Replace unresolved leaves by their integrated colour and thickness.
  const resolved=smooth(1.25,4.2,Math.min(ctx.width/cols,ctx.height/rows))
  const mean={cover:.33,crown:.18,tip:.13,hue:.5}
  if(!resolved)return (_u:number,_v:number)=>mean
  const random = stream(ctx.seed, 'moss-sprigs')
  const roots = Array.from({length: cols * rows}, () => ({
    x: .12 + .76 * random(), y: .12 + .76 * random(),
    radius: .26 + .43 * random(), aspect: .72 + .29 * random(),
    angle: 6.283185 * random(), count: 4 + Math.floor(random() * 4),
    curl: 3.9 * (random() - .5), hue: random(),
  }))
  const out = {cover: 0, crown: 0, tip: 0, hue: 0}
  const aa = Math.min(.38, .48 * Math.max(cols/ctx.width, rows/ctx.height))
  return (u: number, v: number) => {
    const x = (u-Math.floor(u))*cols, y = (v-Math.floor(v))*rows
    const col = Math.floor(x), row = Math.floor(y)
    let cover = 0, crown = 0, tip = 0, hue = .5
    for(let j=row-1;j<=row+1;j++) {
      const wrappedRow = (j + rows) % rows
      for(let i=col-1;i<=col+1;i++) {
        const root = roots[wrappedRow*cols + (i+cols)%cols]
        const dx = x-i-root.x, dy = (y-j-root.y)/root.aspect
        const radius2 = dx*dx+dy*dy
        if (radius2 > (root.radius + aa)**2) continue
        const r = Math.sqrt(radius2)/root.radius
        const angle = Math.atan2(dy,dx)
        const fan = .5+.5*Math.cos(root.count*angle+root.angle+root.curl*r)
        // The blades taper on the outer half; their unequal lengths keep
        // neighbouring shoots from reading as identical stars.
        const blade = (.30+.73*fan**.72)*(.85+.15*Math.cos(angle-root.angle))
        const leaf = 1-smooth(-aa,aa,r-blade)
        if(leaf>cover) {
          cover=leaf
          tip=smooth(.22,.88,r)*leaf
          hue=root.hue
        }
        crown=Math.max(crown,leaf*(.24+.62*(1-r)+.14*fan))
      }
    }
    out.cover=mean.cover+resolved*(cover-mean.cover)
    out.crown=mean.crown+resolved*(crown-mean.crown)
    out.tip=mean.tip+resolved*(tip-mean.tip)
    out.hue=mean.hue+resolved*(hue-mean.hue)
    return out
  }
}

export function createGround(ctx: Context) {
  const field=(x:number,y:number,salt:number)=>lattice(ctx,x,y,salt)
  const coverage=clamp(ctx.params.mossCoverage??.4)
  const moisture=field(7,9,327), porosity=field(28,32,329)
  const colony=field(64,70,335), hummock=field(128,115,338)
  const crumbs=field(344,311,345), sand=field(790,704,348), granules=field(212,206,349)
  const glints=field(560,590,358), stems=makeShoots(ctx)
  const dryEarth=linear([143,115,85]), wetEarth=linear([90,68,45])
  const humus=linear([56,44,25]), grit=linear([150,129,101])
  const leafy=linear([56,76,36]), ochre=linear([116,115,54]), tips=linear([142,148,73])
  const state={r:0,g:0,b:0,heightM:0,rough:0,moss:0}
  return (u:number,v:number,edgeDistance:number)=>{
    const wet=moisture(u,v), patch=porosity(u,v)
    const q=u+.011*wet+.007*patch, t=v+.009*patch-.006*wet
    const clod=colony(q,t), cushion=hummock(q,t)
    const grain=crumbs(u+.002*clod,v+.002*cushion)
    const fines=sand(u+.001*grain,v+.001*clod)
    const fleck=glints(u,v)
    const pebbles=smooth(.17,.39,granules(q,t)+.24*grain+.13*fines)
    const edge=1-smooth(-.003,.005,edgeDistance)
    const neighbour=1-smooth(.004,.028,Math.abs(edgeDistance))
    const support=.86*wet+.74*patch+.61*clod+.28*cushion+.088*neighbour
    const mat=edge*smooth(0,.12,coverage)*smooth(-.16,.19,support+1.14*(coverage-.54))
    const loam=clamp(.50+.63*wet+.26*patch+.41*clod)
    const soilTone=.95+.47*clod+.67*cushion+.71*grain+.43*fines
    const gravel=clamp((.73*pebbles+.21*smooth(.20,.4,fines+.17*fleck))*(1-.95*mat))
    let soilHeight=.0021*patch+.0018*clod+.0015*cushion+.00088*grain+.00048*fines+.00155*pebbles
    let moss=0, tip=0, yellow=0, leafTone=1
    if(mat>.0001) {
      const sprig=stems(u+.00065*cushion,v+.00067*grain)
      const leaves=clamp(sprig.cover*(.7+.30*mat)+.23*sprig.tip+.26*smooth(.10,.39,grain+.27*cushion))
      moss=mat*clamp(.34+.66*leaves)
      tip=sprig.tip*(.48+.40*leaves)
      yellow=clamp(.11+.54*(sprig.hue-.33)+.69*clod-.38*patch+.19*cushion)
      leafTone=.86+.53*cushion+.45*grain+.38*fines
      soilHeight+=mat*(.0011+.0013*(.5+cushion)+.00235*sprig.crown)
    }
    const comp=(c:number)=>{
      let earth=(dryEarth[c]+(wetEarth[c]-dryEarth[c])*loam)*soilTone
      earth+=(grit[c]*(.87+.42*grain)-earth)*gravel
      earth+=(humus[c]*(1+.62*grain+.37*fines)-earth)*mat*.90
      let leaf=leafy[c]+(ochre[c]-leafy[c])*yellow
      leaf+=(tips[c]-leaf)*tip*.70
      return clamp(earth+(leaf*leafTone-earth)*moss)
    }
    state.r=comp(0); state.g=comp(1); state.b=comp(2)
    state.heightM=soilHeight; state.rough=clamp(.86-.060*loam+.046*grain+.058*fines+.077*mat-.056*gravel)
    state.moss=moss
    return state
  }
}
