import { createModel } from '../src/model.js'
import { auditSpatial, validateCoaxialPairs } from '../templates/spatial-audit.mjs'
import { auditSceneMetricUV0 } from '../templates/check-metric-uv.mjs'
const model = createModel()
const options = { profile: 'appliance-thermal', terminalGapMm: 3 }
console.log(model.parts.length, new Set(model.parts.map(part => part.partNumber)).size, validateCoaxialPairs(model, options))
console.log(auditSceneMetricUV0(model.root))
const modes = { initial: { leftDoor: .08 }, full: { leftDoor: 1, rightDoor: 1, crisperDrawer: 1, freezerDrawer: 1, iceHarvest: .36, crankAngle: 2.1, shelf: 1, tray: .75 }, quarter: { crankAngle: Math.PI / 2, leftDoor: .25, rightDoor: .27, freezerDrawer: .25 } }
for (const state of process.argv.slice(2).length ? process.argv.slice(2) : ['0']) {
  const start = performance.now(), explode = modes[state] ? 0 : +state
  model.pose({ input: modes[state], explode })
  const audit = auditSpatial(model.parts, { ...options, assembled: explode === 0, final: explode === 1 })
  console.log(state, Math.round(performance.now() - start), audit.candidates, 'pairs', audit.triangles, 'triangles', 'min', audit.minGapMm, 'roots', audit.roots)
  console.log('hits', JSON.stringify(audit.overlapPairs), 'gaps', JSON.stringify(audit.gapViolations.map(row => row.slice(0, 2))))
  console.log('islands', JSON.stringify(audit.islands.map(group => group.length > 7 ? [group.slice(0, 3), group.length] : group)))
}
