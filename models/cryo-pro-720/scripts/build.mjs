import { build } from 'esbuild'
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { checkFontCoverage, subsetFont } from '../templates/check-fonts-and-gif.mjs'
import { createModel, systems } from '../src/model.js'

mkdirSync('dist', { recursive: true })
const read = file => readFileSync(file, 'utf8')
const encode = file => readFileSync(file).toString('base64')
const families = ['brushed_stainless_steel', 'dark_anodized_titanium', 'raw_brazed_copper', 'machined_brass_alloy', 'galvanized_chassis_steel', 'matte_rubber_foam']
const assets = families.map(family => Object.fromEntries(['basecolor', 'normal', 'roughness', 'metallic', 'height', 'ao'].map(file => [file, `data:image/png;base64,${encode(`pbr/${family}/master/${file}.png`)}`])))
const model = createModel(), bom = model.bom()
writeFileSync('dist/bom.json', JSON.stringify({ systems, parts: bom, insertions: model.coaxialInsertPairs }, null, 2))
const files = readdirSync('src', { recursive: true }).filter(path => /\.(js|css|html)$/.test(path))
const copy = files.map(file => read('src/' + file)).join('') + JSON.stringify(bom)
const texts = [...new Set([...copy].filter(char => /[\u0020-\u007e\u00b0\u00b7\u00b2\u00b3\u00d7\u2013\u2014\u2026\u2212\u3000-\u9fff\uff00-\uffef]/u.test(char)))].join('')
const fonts = ['inter', 'han', 'technical', 'mechanical', 'additional', 'supplement']
const check = () => checkFontCoverage({ woff2Files: fonts.map(name => `refs/${name}.woff2`), texts })
const missing = check().missingChars.join('')
if (missing) {
  fonts.push('appliance')
  if (!existsSync('refs/appliance.woff2') || !check().ok) {
    const sourceTtf = [process.env.CJK_FONT_TTF, '/root/autodl-tmp/aero-core-codex/.runtime/fonts/SC400.ttf', '/root/autodl-tmp/dactyl-rubik-cad-codex/.runtime/noto.ttf'].find(file => file && existsSync(file))
    subsetFont({ sourceTtf, outWoff2: 'refs/appliance.woff2', texts: missing })
  }
}
const coverage = check()
assert.ok(coverage.ok, coverage.missingChars.join(''))
writeFileSync('dist/fonts.json', JSON.stringify({ fonts, texts, ...coverage }, null, 2))
const faces = fonts.map(name => `@font-face{font-family:${name};src:url(data:font/woff2;base64,${encode(`refs/${name}.woff2`)}) format('woff2');font-style:normal;font-weight:100 900;font-display:block}`).join('')
const { outputFiles } = await build({ entryPoints: ['src/main.js'], minify: true, bundle: true, write: false, target: 'es2022', format: 'iife', legalComments: 'none', define: { TEXTURE_DATA: JSON.stringify(assets) } })
const script = outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script')
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CRYO–PRO 720 · 制冷工程实验室</title><style>${faces}${read('src/studio.css')}</style></head><body><main id="stage"><canvas id="view"></canvas></main><div id="interface"></div><script>${script}</script></body></html>`
const bytes = Buffer.byteLength(html), sha256 = createHash('sha256').update(html).digest('hex')
assert.ok(bytes < 10_000_000)
writeFileSync('dist/index.html', html)
console.log({ bytes, sha256, glyphs: coverage.requiredCount, parts: bom.length, partNumbers: new Set(bom.map(row => row.partNumber)).size })
