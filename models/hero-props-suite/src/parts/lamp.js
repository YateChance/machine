import { turn, circle, tube, pane, sphere, spiral, disc, cut, tau } from '../solids.js'
import { travel } from '../kin.js'
import { SplineCurve, Vector2 } from 'three'

export async function lamp({ part, add, cyl, hex, ring, rod, box }) {
  const ground = part('anchor-octagon', [0, 0, 0], null, true)
  const seats = circle(8, 147, Math.PI / 8)
  const plate = turn([[0, 0], [175, 0], [179, 4], [179, 31], [175, 35], [0, 35]], 8, Math.PI / 8)
  add(ground, await cut(plate, seats.map(([across, depth]) => disc(8.3, 70, 24).clone().translate(across, 17, depth))), 'iron')
  for (const [index, [across, depth]] of seats.entries()) {
    const stud = part(`foundation-stud-${index}`, [0, 78, 0])
    cyl(stud, 'blackened', [across, 17.5, depth], 8, 35, 'y', 24)
    hex(stud, [across, 35, depth], 15, 17, 'y', 'rim')
    cyl(stud, 'tin', [across, 54, depth], 8, 4, 'y', 24)
  }
  function tier(name, shift, profile, sides = 8, color = 'iron') {
    const body = part(name, [0, shift, 0])
    add(body, turn([[0, profile[0][1]], ...profile, [0, profile.at(-1)[1]]], sides, sides === 8 ? Math.PI / sides : 0), color)
    return body
  }
  tier('plinth', 15, [[125, 35], [130, 39], [130, 52], [124, 57], [119, 58], [119, 111], [122, 113], [122, 123], [118, 127]])
  tier('base-fillet', 36, [[118, 127], [119, 131], [119, 137], [112, 141], [108, 147], [107, 153], [101, 157]], 8, 'ironEdge')
  const base = tier('battered-pedestal', 64, [[100, 157], [99, 168], [80, 399], [84, 406], [84, 419]])
  for (const [, , phase] of circle(8, 1)) {
    for (const sign of [-1, 1]) {
      const at = (radius, height) => [Math.sin(phase) * radius + sign * Math.cos(phase) * 21, height, Math.cos(phase) * radius - sign * Math.sin(phase) * 21]
      rod(base, 'ironEdge', at(90, 187), at(75, 383), 3.3, 10)
    }
    add(base, pane(40, 40, 196, -14.9, 3), 'ironDark', [Math.sin(phase) * 91, 187, Math.cos(phase) * 91], [0, phase, 0])
    for (const [height, out] of [[187, 90], [383, 75]]) box(base, 'ironEdge', [Math.sin(phase) * out, height, Math.cos(phase) * out], [47, 6, 6], 2, 1, 0, [0, phase, 0])
  }
  tier('pedestal-crown', 85, [[87, 419], [94, 426], [96, 438], [90, 444], [83, 449], [77, 456], [77, 463]])
  tier('bell-transition', 103, [[73, 463], [75, 467], [75, 475], [69, 479], [57, 483], [50, 491], [48, 498], [49, 504], [57, 508], [58, 516]], 64, 'ironEdge')
  const urn = tier('acanthus-vase', 132, [[55, 516], [51, 526], [54, 536], [62, 550], [63, 567], [59, 590], [47, 620], [44, 632], [46, 644]], 64)
  for (const [, , phase] of circle(14, 1)) {
    const leaf = [[39, 524], [60, 547], [65, 565], [57, 597], [44, 630]].map(([radius, height]) => [Math.cos(phase) * radius, height, Math.sin(phase) * radius])
    add(urn, tube(leaf, 4.1, 18, 9), 'ironEdge')
  }
  tier('shaft-ferrule', 152, [[47, 644], [55, 647], [56, 654], [53, 659], [45, 662], [43, 670]], 64, 'ironEdge')
  const shaft = part('fluted-column', [0, 204, 0])
  add(shaft, turn([[0, 670], [41, 670], [39, 685], [31, 1410], [31, 1660], [0, 1660]], 128, 0, 1.7), 'iron')
  for (const [height, radius] of [[689, 41], [1437, 36], [1451, 35], [1628, 36]]) {
    ring(shaft, 'ironEdge', [0, height, 0], radius, 4.5)
    ring(shaft, 'rim', [0, height + 6, 0], radius - 1, 1.7)
  }
  tier('arm-clamp', 228, [[36, 1660], [42, 1665], [42, 1671], [37, 1676], [37, 1779], [44, 1784], [44, 1792], [38, 1796]], 64)
  for (const sign of [-1, 1]) {
    const arm = part(`crossarm-${sign + 1}`, [sign * 98, 228, 0])
    cyl(arm, 'iron', [sign * 138.5, 1760, 0], 9, 203, 'x')
    for (const across of [49, 197, 209]) cyl(arm, 'ironEdge', [sign * across, 1760, 0], 12, 6, 'x')
    add(arm, sphere(13), 'iron', [sign * 231, 1760, 0])
    add(arm, turn([[0, 0], [10, 0], [8, 10], [0, 29]], 12), 'ironEdge', [sign * 238, 1760, 0], [0, 0, -sign * Math.PI / 2])
    const scroll = [[43.5, 1727], [47, 1693], [70, 1676], [110, 1688], [143, 1724], [162, 1744], [187, 1747], [203, 1730], [196, 1714], [180, 1712], [175, 1722], [183, 1728]]
    const inside = [[42, 1713], [61, 1738], [79, 1743], [94, 1730], [91, 1714], [77, 1709], [70, 1719], [76, 1725]]
    for (const curve of [scroll, inside]) add(arm, tube(curve.map(([across, height]) => [sign * across, height, 0]), 4.8, 66), 'ironEdge')
    add(arm, sphere(6), 'rim', [sign * 138, 1719, 0])
  }
  tier('lower-knop', 253, [[35, 1796], [42, 1803], [48, 1814], [49, 1821], [45, 1826], [36, 1831], [31, 1837], [35, 1850], [42, 1859], [43, 1872]], 56, 'ironEdge')
  const nest = tier('lantern-cradle', 279, [[44, 1872], [62, 1880], [87, 1886], [112, 1891], [123, 1896], [123, 1908]], 6)
  for (const [across, depth] of circle(6, 1, Math.PI / 6)) {
    const curve = [[49, 1876], [66, 1860], [81, 1879], [104, 1889], [119, 1884], [119, 1874], [110, 1873]].map(([radius, height]) => [radius * across, height, radius * depth])
    add(nest, tube(curve, 4.5, 32, 9), 'ironEdge')
  }
  tier('porcelain-socket', 311, [[41, 1908], [41, 1920], [33, 1924], [28, 1934], [28, 1958]], 48, 'ceramic')
  const meridian = new SplineCurve([[22, 1958], [22, 1972], [20, 1987], [22, 2006], [30, 2029], [43, 2054], [48, 2074], [47, 2093], [40, 2111], [29, 2123], [12, 2131], [3, 2132]].map(point => new Vector2(...point)))
  const bulb = tier('tungsten-lamp', 353, meridian.getPoints(55).map(point => point.toArray()), 80, 'bulb')
  for (const sign of [-1, 1]) rod(bulb, 'filament', [sign * 9, 1960, 0], [sign * 17, 2101, 0], 1.8)
  add(bulb, spiral(16, 6, 11, 1.45), 'filament', [0, 2035, 0])
  const start = 1908, end = 2182, slope = 61
  for (const [index, [, , phase]] of circle(6, 1).entries()) {
    const normal = phase + Math.PI / 6
    const strut = part(`mullion-${index}`, [travel([Math.sin(normal) * 98, 0, Math.cos(normal) * 98], .1, .64), travel([0, 339, 0])])
    const at = (theta, radius, height) => [Math.sin(theta) * radius, height, Math.cos(theta) * radius]
    add(strut, pane(16, 20, end - start, slope, 15), 'iron', at(normal, 119, start), [0, normal, 0])
    add(strut, pane(5, 7, end - start, slope, 3), 'ironEdge', at(normal, 121, start), [0, normal, 0])
    const glass = part(`glass-light-${index}`, [travel([0, 309, 0]), travel(at(phase, 68, 0), .5, 1)])
    add(glass, pane(90, 146, end - start, slope * Math.cos(Math.PI / 6), 3), 'oldGlass', at(phase, 98.4, start), [0, phase, 0])
  }
  const cornice = tier('rain-gutter', 427, [[185, end], [190, 2186], [190, 2196], [197, 2198], [197, 2207], [189, 2209]], 6, 'ironEdge')
  for (const [across, depth] of circle(6, 187, Math.PI / 6)) add(cornice, turn([[0, 2205], [9, 2205], [6, 2216], [0, 2238]], 6), 'iron', [across, 0, depth])
  const roof = tier('hipped-roof', 464, [[174, 2209], [174, 2214], [165, 2218], [102, 2291], [94, 2296], [86, 2298], [62, 2329], [54, 2333]], 6)
  for (const [across, depth] of circle(6, 1, Math.PI / 6)) {
    rod(roof, 'ironEdge', [across * 166, 2215, depth * 166], [across * 99, 2293, depth * 99], 4.2, 10)
    rod(roof, 'ironEdge', [across * 89, 2296, depth * 89], [across * 58, 2330, depth * 58], 2.8, 10)
  }
  tier('vent-lip', 489, [[52, 2333], [64, 2338], [64, 2344], [52, 2347], [44, 2354], [32, 2358]], 48, 'ironEdge')
  tier('finial', 520, [[29, 2358], [24, 2366], [16, 2372], [15, 2382], [22, 2388], [22, 2393], [17, 2396], [3, 2447], [0, 2450]], 32)
}
