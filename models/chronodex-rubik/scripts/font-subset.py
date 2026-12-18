from pathlib import Path
from shutil import copyfile
from fontTools.fontBuilder import FontBuilder
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen

source = Path('.runtime/fonts/node_modules/@fontsource/noto-sans-sc')
original = TTFont('refs/han.woff2').getBestCmap()
needed = {ord(char) for file in Path('src').glob('*.js') for char in file.read_text() if '\u4e00' <= char <= '\u9fff' and ord(char) not in original}
glyphs = {'.notdef': TTGlyphPen(None).glyph()}
metrics = {'.notdef': (1000, 0)}
mapping = {}
for file in sorted((source / 'files').glob('*-400-normal.woff2')):
    font = TTFont(file)
    cmap = font.getBestCmap()
    for code in needed.intersection(cmap):
        outlines = font.getGlyphSet()
        recorder = DecomposingRecordingPen(outlines)
        outlines[cmap[code]].draw(recorder)
        pen = TTGlyphPen(None)
        recorder.replay(pen)
        name = 'uni%04X' % code
        mapping[code] = name
        glyphs[name] = pen.glyph()
        metrics[name] = font['hmtx'][cmap[code]]
    needed.difference_update(mapping)
    if not needed:
        break
assert not needed, needed
builder = FontBuilder(font['head'].unitsPerEm, isTTF=True)
builder.setupGlyphOrder(list(glyphs))
builder.setupCharacterMap(mapping)
builder.setupGlyf(glyphs)
builder.setupHorizontalMetrics(metrics)
builder.setupHorizontalHeader(ascent=1160, descent=-288)
builder.setupNameTable({'familyName': 'CD5 CJK Supplement', 'styleName': 'Regular'})
builder.setupOS2(sTypoAscender=880, sTypoDescender=-120, usWinAscent=1160, usWinDescent=288)
builder.setupPost()
builder.font.flavor = 'woff2'
builder.save('refs/supplement.woff2')
copyfile(source / 'LICENSE', 'refs/supplement-OFL.txt')
print('Supplement:', len(mapping), 'glyphs')
