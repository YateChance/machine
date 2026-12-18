// Fine earth collecting at an uneven stone margin. Deposits taper into the
// flag, with occasional tongues of soil reaching farther than adjacent ones.
import {clamp,smooth,type Context} from './kit.ts'
import {lattice} from './lattice.ts'
export function weatheredMargin(ctx:Context) {
  const amount=ctx.params.deposition??1
  const drainage=lattice(ctx,11,12,1266), pocket=lattice(ctx,43,39,1269)
  const sediment=lattice(ctx,104,113,1272), debris=lattice(ctx,303,278,1276)
  const state={silt:0, bank:0}
  return (u:number,v:number,d:number) => {
    const flow=drainage(u,v), patch=pocket(u+.010*flow,v-.014*flow)
    const fines=sediment(u+.007*patch,v+.005*flow), specks=debris(u,v)
    const basin=smooth(-.30,.29,flow*.78+patch*.76+fines*.30)
    const reach=.0013+amount*(.014*basin*basin+.0026*(.5+fines))
    state.silt=clamp(amount*basin*(1-smooth(-.0008,reach,d))*(.73+.28*fines+.22*specks))
    state.bank=clamp(amount*basin*(.72+.25*patch+.24*fines))
    return state
  }
}
