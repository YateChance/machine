import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'

const python = process.env.PYTHON_FONTTOOLS || (existsSync('/root/miniconda3/bin/python3') ? '/root/miniconda3/bin/python3' : 'python3')
const fontTool = `
import json, sys
from fontTools.ttLib import TTFont
args = json.load(sys.stdin)
def coverage(paths):
    result = set()
    for path in paths:
        with TTFont(path, lazy=True) as font:
            for table in font['cmap'].tables:
                if table.isUnicode():
                    result.update(code for code, name in table.cmap.items() if name != '.notdef')
    return result
required = {ord(char) for text in args['texts'] for char in text if char not in '\\n\\t\\r'}
if 'sourceTtf' in args:
    from fontTools import subset
    missing = required - coverage([args['sourceTtf']])
    if not missing:
        with TTFont(args['sourceTtf'], recalcTimestamp=False) as font:
            options = subset.Options()
            options.flavor = 'woff2'
            tool = subset.Subsetter(options=options)
            tool.populate(unicodes=required)
            tool.subset(font)
            font.flavor = 'woff2'
            font.save(args['outWoff2'])
        missing = required - coverage([args['outWoff2']])
else:
    missing = required - coverage(args['woff2Files'])
print(json.dumps(dict(ok=not missing, requiredCount=len(required), missingCodePoints=sorted(missing), missingChars=[chr(code) for code in sorted(missing)])))
`

function invoke(pythonBin, texts, files) {
  const list = typeof texts === 'string' ? [texts] : texts
  assert.ok(Array.isArray(list) && list.every(text => typeof text === 'string') && list.join('').length, 'Expected UI text')
  return JSON.parse(execFileSync(pythonBin, ['-B', '-c', fontTool], {
    input: JSON.stringify({ texts: list, ...files }), encoding: 'utf8', maxBuffer: 8 * 1024 ** 2
  }))
}

export function checkFontCoverage({ woff2Files, texts, pythonBin = python }) {
  return invoke(pythonBin, texts, { woff2Files })
}

export function subsetFont({ sourceTtf, outWoff2, texts, pythonBin = python }) {
  const report = invoke(pythonBin, texts, { sourceTtf, outWoff2 })
  assert.ok(report.ok, `Uncovered characters: ${report.missingChars.join('')}`)
  return report
}

export async function verifyGifLoop({ gifPath, expectedFrames = 120, expectedFps = 20, width = 1024, height = 576 }) {
  const metadata = await sharp(gifPath, { animated: true }).metadata()
  assert.deepEqual([metadata.format, metadata.width, metadata.pageHeight, metadata.pages, metadata.loop],
    ['gif', width, height, expectedFrames, 0], 'GIF layout, frame count or infinite loop mismatch')
  assert.equal(metadata.delay.length, expectedFrames)
  assert.ok(metadata.delay.every(delay => delay === 1000 / expectedFps), 'Incorrect GIF frame delay')
  async function decode(page) {
    const { data, info } = await sharp(gifPath, { page, pages: 1 }).removeAlpha().toColourspace('srgb').raw({ depth: 'uchar' }).toBuffer({ resolveWithObject: true })
    assert.deepEqual([info.width, info.height, info.channels, data.length], [width, height, 3, width * height * 3])
    return data
  }
  const opening = await decode(0), closing = await decode(expectedFrames - 1)
  const decodedFirstLastRgbEqual = opening.equals(closing)
  assert.ok(decodedFirstLastRgbEqual, 'Decoded GIF loop seam differs')
  return { frames: metadata.pages, fps: expectedFps, delayMs: metadata.delay[0], width, height, pixelFormat: 'rgb24', decodedFirstLastRgbEqual }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [action, source, destination, ...extra] = process.argv.slice(2)
  let result
  if (action === '--subset') result = subsetFont({ sourceTtf: source, outWoff2: destination, texts: extra })
  else if (action === '--check') result = checkFontCoverage({ woff2Files: source.split(','), texts: [destination, ...extra] })
  else if (action === '--gif') {
    const [expectedFrames, expectedFps, width, height] = process.argv.slice(4).map(Number)
    result = await verifyGifLoop({ gifPath: source, expectedFrames, expectedFps, width, height })
  } else throw Error('--check a.woff2,b.woff2 text | --subset source.ttf out.woff2 text | --gif file [frames fps width height]')
  console.log(JSON.stringify(result))
  if (result.ok === false) process.exitCode = 1
}
