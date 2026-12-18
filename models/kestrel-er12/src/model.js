import { exportAuditScene as adapt } from '../templates/audit-adapter.mjs'
import { assemble } from './assembly.js'
import { inventory } from './parts/tools.js'
import { buildStand } from './parts/stand.js'
import { buildReceivers } from './parts/receivers.js'
import { buildGuard } from './parts/guard.js'
import { buildCore } from './parts/core.js'
import { buildFront } from './parts/front.js'
import { buildBipod } from './parts/bipod.js'
import { buildScope } from './parts/optics.js'
import { buildMount } from './parts/mount.js'
import { buildFurniture } from './parts/furniture.js'
export { systems } from './assembly.js'

export async function generate() {
  const data = inventory()
  await buildStand(data)
  await buildReceivers(data)
  await buildFurniture(data)
  await buildGuard(data)
  await buildCore(data)
  await buildFront(data)
  await buildBipod(data)
  await buildMount(data)
  await buildScope(data)
  return data
}
export const createModel = async () => assemble(await generate())
export const exportAuditScene = async () => adapt(await createModel())
