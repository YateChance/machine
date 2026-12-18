import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function buildManifoldWasmLoader(wasmFile = new URL(import.meta.resolve('manifold-3d/manifold.wasm'))) {
  const base64 = readFileSync(wasmFile).toString('base64')
  return `() => Uint8Array.from(atob('${base64}'), byte => byte.charCodeAt(0))`
}

export function manifoldPlugin({ wasmFile } = {}) {
  const runtime = fileURLToPath(import.meta.resolve('manifold-3d'))
  return {
    name: 'emscripten-node-shim',
    setup(build) {
      build.onResolve({ filter: /^manifold-3d(?:\/manifold(?:\.js)?)?$/ }, () => ({ path: 'factory', namespace: 'inline-manifold' }))
      build.onLoad({ filter: /.*/, namespace: 'inline-manifold' }, () => ({
        loader: 'js',
        resolveDir: process.cwd(),
        contents: `import Module from ${JSON.stringify(runtime)}
          const load = ${buildManifoldWasmLoader(wasmFile)}
          export default function initialize(config = {}) {
            return Module({ locateFile: name => name, ...config, wasmBinary: config.wasmBinary ?? load() })
          }`
      }))
      build.onResolve({ filter: /^(?:node:)?(?:module|fs|path|crypto|url)$/ }, args => {
        if (args.importer === runtime) return { path: 'node-only', namespace: 'emscripten-stub' }
      })
      build.onLoad({ filter: /.*/, namespace: 'emscripten-stub' }, () => ({
        contents: 'export function createRequire() { throw Error("Node branch in browser build") } export default {}'
      }))
      build.onLoad({ filter: /[\\/]manifold\.js$/ }, args => {
        if (args.path === runtime) return { contents: readFileSync(runtime, 'utf8').replaceAll('import.meta.url', 'globalThis.location?.href') }
      })
    }
  }
}

export default manifoldPlugin
