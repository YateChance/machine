import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export function loadProfile(profile = 'generic-fallback') {
  if (typeof profile === 'object' && profile !== null) return profile
  const source = profile.endsWith('.json') ? profile : new URL(`../profiles/${profile}.json`, import.meta.url)
  return JSON.parse(readFileSync(source, 'utf8'))
}

export function exportAuditScene(model, solve = input => input) {
  const root = model.root ?? model.scene
  if (!root?.isObject3D || !model.parts?.length) throw Error('Expected a live root and nonempty parts')
  const registry = new Map()
  for (const part of model.parts) {
    const id = part.instanceId ?? part.id
    if (!id || registry.has(id) || !part.object?.isObject3D || !part.subassemblyId) throw Error(`Invalid BOM entry: ${id}`)
    let cursor = part.object
    while (cursor && cursor !== root) cursor = cursor.parent
    if (!cursor) throw Error(`Detached scene node: ${id}`)
    registry.set(id, part)
  }
  return {
    root, parts: model.parts, registry, coaxialInsertPairs: model.coaxialInsertPairs ?? [],
    unitToMm: model.unitToMm, externalSubassemblies: model.externalSubassemblies ?? [],
    pose({ input = {}, standalone = null, explode = 0 } = {}) {
      if (model.pose) model.pose({ input, standalone, explode })
      else if (model.update) model.update(solve(input), { standalone, explode })
      else if (explode || Object.keys(input).length) throw Error('Static model has no pose adapter')
      root.updateMatrixWorld(true)
    }
  }
}

export function parseArgs(argv = process.argv.slice(2)) {
  const args = { positional: [], profile: process.env.CAD_PROFILE ?? 'generic-fallback', model: process.env.CAD_MODEL ?? 'src/model.js' }
  for (let index = 0; index < argv.length; index++) {
    const token = argv[index]
    if (token === '--rl' || token === '--self-test') args[token.slice(2)] = true
    else if (token.startsWith('--')) {
      const [name, value] = token.slice(2).split('=')
      if (!['profile', 'model'].includes(name) || !(args[name] = value ?? argv[++index])) throw Error(`Invalid option ${token}`)
    } else args.positional.push(token)
  }
  return args
}

export async function openAudit(args, scope = 'all') {
  const profile = loadProfile(args.profile), source = resolve(args.model)
  const entry = await import(pathToFileURL(source))
  const model = entry.exportAuditScene ? await entry.exportAuditScene() : await entry.createModel()
  const kin = join(dirname(source), 'kin.js')
  const solve = entry.solveKinematics ?? (!model.pose && existsSync(kin) ? (await import(pathToFileURL(kin))).solveKinematics : undefined)
  const scene = exportAuditScene(model, solve)
  if (scene.unitToMm && scene.unitToMm !== profile.unitToMm) throw Error('Model/profile unit mismatch')
  const ids = [...new Set(scene.parts.map(part => part.subassemblyId))]
  const selected = scope === 'all' ? [] : scope.split(',').map(id => ids.includes(id) ? id : entry.systems?.[Number(id)]?.id ?? id)
  for (const id of selected) if (!ids.includes(id)) throw Error(`Unknown scope ${id}: ${ids.join(',')}`)
  const parts = scene.parts.filter(part => !selected.length || selected.includes(part.subassemblyId))
  const standalone = selected.length === 1 ? selected[0] : null
  const options = { profile, externalSubassemblies: scene.externalSubassemblies }
  const input = JSON.parse(process.env.INPUT || '{}')
  function pose(explode) {
    if (!(explode >= 0 && explode <= 1)) throw Error('Expected normalized progress [0,1]')
    scene.pose({ input, standalone, explode })
  }
  return { scene, profile, options, parts, standalone, pose }
}
