import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const finishes = ['glacier_white_lacquer', 'forged_carbon_weave', 'cnc_brushed_aluminum', 'champagne_gold_anodize', 'inconel_heat_exhaust', 'dark_rubber_alcantara']
const families = ['inter', 'technical', 'han', 'supplement', 'automotive']
const script = fileURLToPath(import.meta.url)

export async function bundle(root) {
  const read = (name, encoding = 'utf8') => readFile(join(root, name), encoding)
  const maps = await Promise.all(finishes.map(name => Promise.all(['basecolor', 'normal', 'orm'].map(async channel =>
    'data:image/png;base64,' + await read(`assets/pbr/${name}/game/${channel}.png`, 'base64')))))
  const fonts = await Promise.all(families.map(async name =>
    `@font-face{font-family:${name};src:url(data:font/woff2;base64,${await read(`refs/${name}.woff2`, 'base64')}) format('woff2');font-display:swap}`))
  const result = await build({
    absWorkingDir: root, entryPoints: ['src/app.js'], bundle: true, minify: true, legalComments: 'none',
    format: 'iife', target: 'es2022', write: false, logLevel: 'silent', tsconfigRaw: {},
    define: {__TEXTURES__: JSON.stringify(maps)},
    plugins: [{name: 'offline', setup(builder) {
      builder.onResolve({filter: /^three(\/|$)/}, args => ({path: fileURLToPath(import.meta.resolve(args.path))}))
      builder.onLoad({filter: /.*/}, args => {
        if (!args.path.startsWith(join(root, 'src') + '/') && !args.path.startsWith(resolve(dirname(fileURLToPath(import.meta.resolve('three'))), '..') + '/')) throw Error('Import outside the source tree')
      })
    }}]
  })
  const css = (await read('src/style.css') + await read('src/workbench.css')).replaceAll('supplement,sans-serif', 'supplement,automotive,technical,sans-serif')
  const code = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><meta name="theme-color" content="#181a1e"><title>APEX V12 GT · 三维装配实验室</title><style>${fonts.join('')}${css}</style></head><body><canvas id="view" aria-label="APEX V12 GT 三维装配"></canvas><div id="ui"></div><script>${code}</script></body></html>`
  if (Buffer.byteLength(html) >= 10_000_000) throw Error('Offline size limit')
  return Buffer.from(html)
}

if (process.argv[1] && resolve(process.argv[1]) === script) {
  const root = resolve(dirname(script), '..')
  const data = await bundle(root)
  await mkdir(join(root, 'dist'), {recursive: true})
  await writeFile(join(root, 'dist/index.html'), data)
  console.log(`dist/index.html · ${(data.length / 1e6).toFixed(2)} MB`)
}
