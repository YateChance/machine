import { createModel } from '../src/model.js'
import { solveKinematics, turn } from '../src/kin.js'
import { auditSpatial } from '../templates/spatial-audit.mjs'
import { writeFileSync } from 'node:fs'
import { sampleFilm } from '../src/film.js'
const model = createModel(), probes = [], hits = new Map(), islands = []
const start = performance.now()
function probe(tag, input, assembled = false) {
  model.update(solveKinematics(input))
  const audit = auditSpatial(model.parts, { profile: 'appliance-thermal', assembled })
  for (const pair of audit.overlapPairs) {
    const key = pair.join('/')
    if (!hits.has(key)) hits.set(key, [])
    hits.get(key).push(tag)
  }
  if (audit.islands.length) islands.push([tag, audit.islands])
  probes.push([tag, audit.candidates, audit.overlapPairs.length, audit.disconnectedParts.length])
}
for (const [tag, input] of Object.entries({ home: {}, early: { leftDoor: .08 }, max: { leftDoor: 1, rightDoor: 1, freezerDrawer: 1, crisperDrawer: 1, shelf: 1, tray: 1 }, soloL: { leftDoor: 1 }, soloR: { rightDoor: 1 } })) probe(tag, input, true)
for (let index = 1; index <= 100; index++) {
  const portion = index / 100
  probe(`coupled:${index}`, { leftDoor: portion, rightDoor: portion, freezerDrawer: portion, crankAngle: turn * portion, damper: portion, iceHarvest: portion, shelf: portion, crisperDrawer: portion, tray: portion })
  probe(`left:${index}`, { leftDoor: portion, rightDoor: 0 })
  probe(`right:${index}`, { rightDoor: portion, leftDoor: 0 })
}
for (let frame = 0; frame < 120; frame++) probe(`film:${frame}`, sampleFilm(frame / 119).input)
for (let index = 1; index <= 20; index++) probe(`latch:${index}`, { leftDoor: index / 200, rightDoor: .003 * (20 - index) })
const report = { probes, count: probes.length, ms: Math.round(performance.now() - start), hits: Object.fromEntries(hits), islands, peakRss: process.resourceUsage().maxRSS * 1024 }
console.log(report.count, report.ms, JSON.stringify(report.hits), JSON.stringify(islands))
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(report))
if (hits.size || islands.length) process.exitCode = 1
