import type { Context } from './kit.ts'
import { fibers } from './signals.ts'

export function sample(ctx: Context) {
  // Frayed ends project in all directions over short stretches of the cloth.
  return fibers(ctx,{angle:0,spread:Math.PI,lengthM:.006,widthM:.00025,
    bendM:.00045,density:930000,seed:ctx.seed+41})
}
