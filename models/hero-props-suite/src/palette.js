import * as THREE from 'three'

const finishes = {
  iron: [0x343332, .71, .49], ironEdge: [0x504b44, .76, .42], ironDark: [0x211f1e, .68, .57],
  steel: [0x938e83, .84, .38], tin: [0x645e54, .76, .52], blackened: [0x343332, .8, .45],
  rim: [0x726255, .78, .43], polished: [0xafaba1, .87, .29], can: [0x858680, .89, .39],
  blue: [0x3c5669, .49, .54], blueEdge: [0x324d62, .55, .47], blueTop: [0x506a7b, .55, .47],
  cabinet: [0x41464a, .64, .5], edge: [0x4d555c, .69, .41], cavity: [0x151719, .36, .65],
  olive: [0x4c5137, .49, .56], oliveLight: [0x585d40, .53, .5], oliveDark: [0x41462d, .45, .56],
  zinc: [0x858786, .67, .47], zincDark: [0x50565a, .73, .51], gunmetal: [0x474641, .75, .49],
  cast: [0x79766f, .79, .51], red: [0xa01f19, .49, .38], brass: [0xb58d4e, .81, .35],
  copper: [0xb3653b, .75, .34], braid: [0x4c4b47, .8, .47], hose: [0x292a29, .36, .62],
  rubber: [0x171819, .04, .75], ceramic: [0xc5bca4, .1, .39], enamel: [0xe1d5b1, .09, .47],
  abs: [0xb6b3a5, .08, .54], breaker: [0x2c3439, .14, .46], cableRed: [0xad4032, .03, .57],
  cableBlue: [0x326782, .04, .51], cableGold: [0xcd8d32, .1, .54], ink: [0x151514, .13, .56],
  oak: [0x66442f, .02, .61], oakHoney: [0x79533a, .02, .59], oakWarm: [0x6c4b34, .01, .6], oakDeep: [0x4b3020, .02, .65], oakEnd: [0x60412f, .01, .62],
  canvas: [0xc8b598, 0, .86], lining: [0x9c866b, 0, .89], hemp: [0x886746, .01, .87], velvet: [0x57141c, 0, .91],
  beeswax: [0xf3c989, .01, .48], waxLight: [0xffda9c, .01, .5], flame: [0xffe1a5, 0, .3, 1, 0xffa031, 4.8],
  gilt: [0xd6ad68, .78, .33], antique: [0xa77c40, .78, .45], forged: [0x47413b, .74, .51], nail: [0x88796a, .8, .39],
  glass: [0x345261, .22, .17, .235], oldGlass: [0x738389, .13, .16, .078], screen: [0x101b20, .42, .17],
  glassTube: [0xaae3ee, .18, .13, .2], bulb: [0xffdc96, .1, .21, .35, 0xffb65a, 1.55],
  filament: [0xffcf7a, .01, .2, 1, 0xffcf7a, 5], neon: [0xffffff, .12, .24, 1, 0xffffff, 1.8],
  lightStrip: [0x98e9fa, .05, .23, 1, 0x60d8ff, 1.65]
}

export function palette() {
  return Object.fromEntries(Object.entries(finishes).map(([name, [color, metalness, roughness, opacity = 1, emissive = 0, emissiveIntensity = 0]]) => {
    const material = new THREE.MeshStandardMaterial({ name, color, metalness, roughness, opacity, transparent: opacity < 1, depthWrite: opacity === 1, emissive, emissiveIntensity })
    return [name, material]
  }))
}
