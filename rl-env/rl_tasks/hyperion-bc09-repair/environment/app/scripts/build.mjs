import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { checkFontCoverage, subsetFont } from '../templates/check-fonts-and-gif.mjs'
import manifoldPlugin from '../templates/esbuild-manifold-plugin.mjs'
import { bake } from './bake.mjs'
import { sourceHash } from './source-hash.mjs'

await mkdir('dist', { recursive: true })
await mkdir('captures/final', { recursive: true })
await bake()
const read = path => readFile(path, 'utf8')
const [markup, styles, labels, main, views] = await Promise.all(['src/index.html', 'src/styles.css', 'src/ui.js', 'src/main.js', 'src/studio.js'].map(read))
const texts = [markup, labels, main, views].join('').match(/[\p{Script=Han}，。：“”（）·°×–—−±]/gu)?.join('') || ''
const glyphs = Array.from(new Set(' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~' + texts)).join('')
const fonts = ['refs/inter.woff2']
const missing = checkFontCoverage({ woff2Files: fonts, texts: glyphs }).missingChars
if (missing.length) {
  const subsetFile = '.runtime/controls.woff2'
  subsetFont({ texts: missing.join(''), sourceTtf: process.env.CJK_FONT_TTF, outWoff2: subsetFile })
  fonts.push(subsetFile)
}
const coverage = checkFontCoverage({ woff2Files: fonts, texts: glyphs })
if (!coverage.ok) throw Error(`Missing glyphs ${coverage.missingChars}`)
const embedded = await Promise.all(fonts.map(async (file, index) => `@font-face{font-family:${index ? 'Han' : 'Inter'};src:url(data:font/woff2;base64,${(await readFile(file)).toString('base64')}) format('woff2');font-display:block;font-weight:100 950}`))
const pack = {}, materials = JSON.parse(await read('materials/manifest.json'))
if (!materials.pbrRebuildDeterministic) throw Error('Run npm run pbr before building')
for (const [name, recipe] of Object.entries(materials.materials)) {
  pack[name] = { color: recipe.color, tile: recipe.sizeM[0], roughness: recipe.params.rough, metalness: recipe.params.metal }
  for (const [channel, digest] of Object.entries(recipe.hashes)) {
    const bytes = await readFile(`materials/${name}/${channel}.png`)
    if (createHash('sha256').update(bytes).digest('hex') !== digest) throw Error(`Rebuild ${name}/${channel}`)
  }
  for (const channel of ['basecolor', 'normal', 'orm', 'height']) {
    pack[name][channel] = `data:image/webp;base64,${(await readFile(`materials/${name}/${channel}.webp`)).toString('base64')}`
  }
}
const result = await build({ entryPoints: ['src/main.js'], bundle: true, write: false, minify: true, legalComments: 'none', define: { PBR_PACK: JSON.stringify(pack) },
  platform: 'browser', format: 'iife', target: 'es2022', plugins: [manifoldPlugin()] })
const script = result.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script')
const html = markup.replace('/*STYLES*/', () => embedded.join('') + styles).replace('/*MODULE*/', () => script)
const offlineBytes = Buffer.byteLength(html)
if (offlineBytes >= 10000000) throw Error(`Bundle too large: ${offlineBytes}`)
await writeFile('dist/index.html', html)
const sha256 = createHash('sha256').update(html).digest('hex')
const report = { offlineBytes, sha256, coverage, pbrRebuildDeterministic: materials.pbrRebuildDeterministic, modelSourceHash: await sourceHash() }
await writeFile('captures/final/build.json', JSON.stringify(report, null, 2))
console.log(report)
