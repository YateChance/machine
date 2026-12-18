import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
import sharp from 'sharp'
import { geometryHash } from './evidence.mjs'
import manifoldPlugin from '../templates/esbuild-manifold-plugin.mjs'
import { subsetFont, checkFontCoverage } from '../templates/check-fonts-and-gif.mjs'

const read = source => readFileSync(source, 'utf8')
const inline = path => readFileSync(path).toString('base64')
const shell = read('src/index.html'), style = read('src/viewer.css')
const symbols = [...new Set([shell, style, read('src/main.js'), read('src/kin.js')].join('').match(/[\p{Script=Han}，。！？、：；（）·°×]/gu))].join('')
const font = 'refs/viewer.woff2'
subsetFont({ sourceTtf: process.env.CJK_FONT_TTF, outWoff2: font, texts: symbols })
const coverage = checkFontCoverage({ woff2Files: [font, 'refs/inter.woff2'], texts: [symbols, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz 0123456789% /:._-()'] })
assert(coverage.ok)
const images = {}
for (const family of Object.keys(JSON.parse(read('materials/manifest.json')).records)) for (const channel of ['orm', 'normal', 'basecolor']) {
  const bytes = await sharp(`materials/${family}/game/${channel}.png`).webp({ quality: channel === 'normal' ? 94 : 90, effort: 5 }).toBuffer()
  images[`${family}.${channel}`] = 'data:image/webp;base64,' + bytes.toString('base64')
}
const compiled = await build({ entryPoints: ['src/main.js'], platform: 'browser', bundle: true, format: 'iife', target: 'es2022', minify: true, write: false, plugins: [manifoldPlugin()], define: { MAPS: JSON.stringify(images) }, legalComments: 'none' })
const script = compiled.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script')
const css = style.replace('$inter', inline('refs/inter.woff2')).replace('$cjk', inline(font))
const html = shell.replace('/*CSS*/', () => css).replace('/*APP*/', () => script)
const offlineBytes = Buffer.byteLength(html), sha256 = createHash('sha256').update(html).digest('hex')
assert(offlineBytes < 10000000)
mkdirSync('dist', { recursive: true })
writeFileSync('dist/index.html', html)
writeFileSync('dist/build.json', JSON.stringify({offlineBytes, sha256, coverage, geometryHash: geometryHash(), materialHash: createHash('sha256').update(read('materials/manifest.json')).digest('hex')}, null, 2))
console.log({ offlineBytes, sha256, coverage })
