import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import * as THREE from 'three'
import sharp from 'sharp'
import { exportAuditScene } from '../templates/audit-adapter.mjs'
import { auditSpatial, auditTopology, clearGeometryCache, inspectPair, loadProfile, trackWithdrawal, validateCoaxialPairs, worldParts } from '../templates/spatial-audit.mjs'
import { applyMetricBoxUV0, applyPrincipalAxisUV0, auditSceneMetricUV0, probeHostSurfaceOffset } from '../templates/check-metric-uv.mjs'
import { checkFontCoverage, subsetFont, verifyGifLoop } from '../templates/check-fonts-and-gif.mjs'
import { backendArgs } from '../templates/browser.mjs'
import { foregroundCoverage, planShots, visibilityDiffCoverage } from '../templates/verify-gpu.mjs'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { build } from 'esbuild'
import { runInNewContext } from 'node:vm'
import manifoldPlugin from '../templates/esbuild-manifold-plugin.mjs'
import * as kit from '../templates/kit/hs/index.js'
import { checkGeometryIntegrity } from '../templates/kit/qa/verifier.js'

const local = fileURLToPath(new URL('..', import.meta.url))
const canonical = realpathSync(process.env.SKILL_CANONICAL_DIR ?? local)
const workspace = '/root/autodl-tmp'
const regression = process.env.CAD_REGRESSION_DIR ?? join(workspace, 'apex-v12-supercar-v3-codex')
const script = name => join(local, 'templates', name)
const read = path => readFileSync(join(canonical, path), 'utf8')
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const words = text => text.split(' ')
const ids = words('generic-fallback precision-mechanism ground-vehicle aircraft-rotorcraft appliance-thermal furniture-joinery indoor-architecture')
const gameIds = words('spacecraft-starship mech-weapon-gear hero-prop-kit')
const core = words('architecture-and-sot staged-sculpting spatial-audit-spec kinematics-and-physics interaction-and-ui pbr-uv-and-gates hardsurface-and-lookdev')
const primitives = words('revolute_1dof prismatic screw four_bar slider_crank spherical piecewise_latch tendon_wrap closed_loop_track com_tipping beam_deflection rigid_body')
const traits = [...read('profiles/traits.md').matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map(match => match[1])
const node = (file, args, env = {}) => execFileSync(process.execPath, [script(file), ...args], {
  encoding: 'utf8', env: { ...process.env, NODE_OPTIONS: '', ...env }, timeout: 150000
}).trim()

function scratch(context) {
  const directory = mkdtempSync(join(resolve(local, '..'), '.skill-check-'))
  context.after(() => rmSync(directory, { recursive: true, force: true }))
  return directory
}

function keys(record, required, optional = '') {
  assert.ok(record && typeof record === 'object' && !Array.isArray(record))
  for (const field of words(required)) assert.ok(Object.hasOwn(record, field), `Missing ${field}`)
  const allowed = words(`${required} ${optional}`)
  for (const field of Object.keys(record)) assert.ok(allowed.includes(field), `Unexpected ${field}`)
}
function list(items, allowed) {
  assert.ok(Array.isArray(items) && items.length && items.length === new Set(items).size)
  for (const item of items) {
    assert.ok(typeof item === 'string' && item.trim().length)
    if (allowed) assert.ok(allowed.includes(item), item)
  }
}
function positiveInt(value) { assert.ok(Number.isSafeInteger(value) && value > 0) }
function nonnegative(value) { assert.ok(Number.isFinite(value) && value >= 0) }
function range(values, check = nonnegative) {
  assert.ok(Array.isArray(values) && values.length === 2 && values[0] <= values[1])
  values.forEach(check)
}

const overrideFields = words('insetMm minInsetMm adaptiveInsetThicknessRatio contactToleranceMm terminalGapMm coaxialGapRangeMm')
function checkTolerances(record) {
  for (const field of overrideFields.slice(0, -1)) nonnegative(record[field])
  assert.ok(record.minInsetMm <= record.insetMm && record.adaptiveInsetThicknessRatio > 0 && record.adaptiveInsetThicknessRatio < .5)
  assert.ok(record.maxGapSearchMm >= record.terminalGapMm)
  range(record.coaxialGapRangeMm)
}

function validateProfile(profile, id) {
  keys(profile, 'id version displayName unit unitToMm typicalScaleMm partCountRange stagedSculpting spatialAudit explodeMode motionPrimitives uvPolicy visualPolicy defaultTraits requiredSubsystems requiredFaultInjections')
  assert.equal(profile.id, id)
  assert.equal(profile.version, gameIds.includes(id) ? '4.5' : '4.0')
  list([profile.displayName])
  assert.ok(['m', 'mm'].includes(profile.unit))
  assert.equal(profile.unitToMm, profile.unit === 'm' ? 1000 : 1)
  range(profile.typicalScaleMm)
  assert.ok(profile.typicalScaleMm[0] > 0)
  keys(profile.partCountRange, 'compact standard flagship')
  for (const values of Object.values(profile.partCountRange)) range(values, positiveInt)
  keys(profile.stagedSculpting, 'autoTwoStageAboveParts defaultStages')
  positiveInt(profile.stagedSculpting.autoTwoStageAboveParts)
  assert.ok([1, 2].includes(profile.stagedSculpting.defaultStages))
  const audit = profile.spatialAudit
  keys(audit, 'insetMm adaptiveInsetThicknessRatio minInsetMm contactToleranceMm terminalGapMm groundToleranceMm coaxialGapRangeMm supportMode rootAnchors sweepStepsDev sweepStepsRL maxGapSearchMm', 'subassemblyOverrides')
  nonnegative(audit.groundToleranceMm); nonnegative(audit.maxGapSearchMm)
  checkTolerances(audit)
  assert.ok(['single_component', 'multi_root'].includes(audit.supportMode))
  assert.ok(Array.isArray(audit.rootAnchors) && audit.rootAnchors.length)
  for (const anchor of audit.rootAnchors) {
    if (anchor.type === 'ground_y') {
      keys(anchor, 'type y', 'tolMm'); assert.ok(Number.isFinite(anchor.y))
      if ('tolMm' in anchor) nonnegative(anchor.tolMm)
    } else if (anchor.type === 'part_ids') {
      keys(anchor, 'type ids'); list(anchor.ids)
    } else {
      assert.ok(['wall_tag', 'ceiling_tag', 'anchor_tag'].includes(anchor.type))
      keys(anchor, 'type tag'); list([anchor.tag])
    }
  }
  positiveInt(audit.sweepStepsDev); positiveInt(audit.sweepStepsRL)
  assert.ok(audit.sweepStepsDev >= audit.sweepStepsRL)
  if ('subassemblyOverrides' in audit) {
    assert.equal(Object.getPrototypeOf(audit.subassemblyOverrides), Object.prototype)
    for (const [group, override] of Object.entries(audit.subassemblyOverrides)) {
      assert.ok(group.trim() && Object.getPrototypeOf(override) === Object.prototype)
      assert.ok(Object.keys(override).length && Object.keys(override).every(field => overrideFields.includes(field)))
      checkTolerances({ ...audit, ...override })
    }
  }
  assert.ok(['axial_5stage', 'interlock_flatpack', 'architectural_cutaway'].includes(profile.explodeMode))
  list(profile.motionPrimitives, primitives)
  const uv = profile.uvPolicy, visual = profile.visualPolicy
  keys(uv, 'defaultMode directionalCategories defaultTileMm')
  assert.ok(['triplanar', 'principal_axis'].includes(uv.defaultMode))
  list(uv.directionalCategories)
  assert.ok(Number.isFinite(uv.defaultTileMm) && uv.defaultTileMm > 0)
  keys(visual, 'defaultTheme foregroundMaskMode requireClearcoat clearcoatMin pbrFamiliesMin drawCallWarn', 'requireClayDualState closeupDistanceMm flatPanelDistortionMaxDeg')
  if ('requireClayDualState' in visual) assert.equal(typeof visual.requireClayDualState, 'boolean')
  if ('closeupDistanceMm' in visual) range(visual.closeupDistanceMm, value => assert.ok(Number.isFinite(value) && value >= 100 && value <= 300))
  if ('flatPanelDistortionMaxDeg' in visual) assert.ok(Number.isFinite(visual.flatPanelDistortionMaxDeg) && visual.flatPanelDistortionMaxDeg > 0 && visual.flatPanelDistortionMaxDeg <= 180)
  assert.ok(['dark_lab', 'light_study'].includes(visual.defaultTheme))
  assert.ok(['border_median', 'id_mask_or_none'].includes(visual.foregroundMaskMode))
  assert.equal(typeof visual.requireClearcoat, 'boolean')
  nonnegative(visual.clearcoatMin); assert.ok(visual.clearcoatMin <= 1)
  positiveInt(visual.pbrFamiliesMin); positiveInt(visual.drawCallWarn)
  list(profile.defaultTraits, traits); list(profile.requiredSubsystems); list(profile.requiredFaultInjections)
}

test('entry, routing, Markdown links, canonical mirror and clean install', () => {
  const entry = read('SKILL.md'), summary = entry.match(/^---\nname: mechanical-assembly-cad\ndescription: (.+)\n---/u)?.[1]
  assert.ok(entry.trimEnd().split('\n').length <= 80 && entry.includes('v4.5') && entry.includes('v4.0'))
  for (const keyword of words('精密机械 轮式 履带 航空 直升机 冰箱 烤炉 HVAC 榫卯 板式家具 室内空间 建筑工位 通用内核 Profile Trait')) assert.ok(summary.includes(keyword), keyword)
  const content = [entry, ...core.map(name => read(`core/${name}.md`))].join('\n')
  assert.doesNotMatch(content, /v3\.0|150[–-](?:550|950)\+|8 部件独立取出|journal\.system\s*===\s*4|卡钳|翼子板|阿克曼|变速箱/)
  for (const phrase of ['OEM 爆炸图', 'Hero + Macro', '双重归属', '多段折线', '初开', 'Float64Array', '深孔', 'cmap', 'decodedFirstLastRgbEqual', 'InstancedMesh', 'tmux', 'offlineBytes']) assert.ok(content.includes(phrase), phrase)
  assert.deepEqual(readdirSync(join(canonical, 'core')).sort(), core.map(name => `${name}.md`).sort())
  const files = readdirSync(canonical, { recursive: true, withFileTypes: true })
  for (const file of files) {
    assert.ok(!['.runtime', 'node_modules'].includes(file.name) && !file.isSymbolicLink(), file.name)
    if (!file.isFile()) continue
    const path = join(file.parentPath, file.name), relative = path.slice(canonical.length + 1)
    assert.ok(readFileSync(path).equals(readFileSync(join(local, relative))), relative)
    if (file.name.endsWith('.md')) for (const [, target] of read(relative).matchAll(/\[[^\]\n]+\]\(([^)]+)\)/g)) {
      if (/^https?:/.test(target)) continue
      const link = resolve(file.parentPath, target.split('#')[0])
      assert.ok(link.startsWith(canonical + sep) && existsSync(link), `${relative}: ${target}`)
    }
  }
  for (const name of words('spatial-audit.mjs audit-adapter.mjs trace-sweep.mjs inspect-spatial.mjs verify-mechanics.test.mjs check-metric-uv.mjs check-fonts-and-gif.mjs browser.mjs compose.mjs verify-gpu.mjs env.sh run-codex-task.sh pbr-generate.template.ts')) {
    const source = read(`templates/${name}`)
    assert.doesNotMatch(source, /journal\.system\s*===\s*4|item\.system\s*!==\s*5|roots\.slice\(0,\s*1\)|git add -A|--max-old-space-size/)
    if (name.endsWith('.mjs')) execFileSync(process.execPath, ['--check', script(name)])
    if (name.endsWith('.sh')) execFileSync('bash', ['-n', script(name)])
  }
  const link = join(workspace, '.agents/skills/mechanical-assembly-cad/SKILL.md')
  if (process.env.SKILL_CANONICAL_DIR && existsSync(join(workspace, '.agents/skills'))) assert.equal(realpathSync(link), join(canonical, 'SKILL.md'))
})

test('seven complete profiles, documented traits and schema rejection tests', () => {
  assert.deepEqual(readdirSync(join(canonical, 'profiles')).filter(name => name.endsWith('.json')).sort(), [...ids, ...gameIds].map(id => `${id}.json`).sort())
  list(traits)
  for (const trait of words('thermal-loop high-temp-insulation sheet-metal-enclosure tracked-drivetrain turret-gimbal rotor-swashplate appliance-hinge-mullion fluid-hydraulic gear-train joinery-fastener room-topology electronics-harness')) assert.ok(traits.includes(trait))
  for (const id of ids) {
    const profile = JSON.parse(read(`profiles/${id}.json`))
    validateProfile(profile, id)
    assert.ok(read('SKILL.md').includes(`profiles/${id}.md`) && read(`profiles/${id}.md`).includes(`${id}.json`))
    for (const key of Object.keys(profile)) {
      const bad = structuredClone(profile)
      delete bad[key]
      assert.throws(() => validateProfile(bad, id))
    }
  }
  assert.equal(loadProfile('furniture-joinery').partCountRange.compact[0], 25)
  assert.equal(loadProfile('indoor-architecture').spatialAudit.supportMode, 'multi_root')
  assert.ok(loadProfile('aircraft-rotorcraft').spatialAudit.subassemblyOverrides.swashplate.contactToleranceMm < .5)
  for (const change of [{ unitToMm: 10 }, { defaultTraits: ['undefined-trait'] }, { motionPrimitives: ['fake'] }]) {
    assert.throws(() => validateProfile({ ...loadProfile(), ...change }, 'generic-fallback'))
  }
})

test('domain and verifier checklists identify observable interfaces', () => {
  for (const [id, terms] of Object.entries({
    'ground-vehicle': '阿克曼 卡钳 钟形 扭杆 诱导轮 闭合双销履带链 炮塔座圈 导电滑环 驻退机 复进机 炮闩 泄压板 NERA',
    'aircraft-rotorcraft': '静止下倾斜盘 旋转上倾斜盘 3D 球铰变距拉杆 剪刀臂 作动筒 NACA 自由涡轮 行星主减速器 反扭矩 滑撬',
    'appliance-thermal': '双蒸发器 变频压缩机 干燥过滤器 三通阀 mullion 磁性门封 制冰机 变频板 搪瓷内胆 陶瓷纤维隔热棉 罩极电机 贯流冷却风机 三层玻璃 陶瓷接线柱',
    'precision-mechanism': '灵巧手 机械臂 擒纵 差速器 起落架 缝纫机 步行兽',
    'indoor-architecture': '真开洞 净空 平面图 锚固', 'furniture-joinery': '偏心轮 杯状铰链 12.7 燕尾榫 透榫 闷榫'
  })) for (const term of words(terms)) assert.ok(read(`profiles/${id}.md`).includes(term), term)
  const verifier = read('references/verifier-and-fault-injection.md')
  for (const term of words('G0.scene_canvas_binding Controlled verifier_fault.json training_mask id_mask_or_none sweepStepsRL')) assert.ok(verifier.includes(term))
})

function block(instanceId, location, subassemblyId = 'group') {
  const object = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
  object.position.set(...location)
  return { instanceId, object, subassemblyId }
}

test('profile CLI self-test, metric thresholds, anchors and multi-level support forest', () => {
  const sample = JSON.parse(node('spatial-audit.mjs', ['--self-test', '--profile', 'indoor-architecture']))
  assert.ok(sample.passed && sample.parts >= 300 && sample.triangles >= 60000 && sample.elapsedMs < 3000 && sample.rss < 1024 ** 3)
  const parts = [block('foot', [0, .5, 0]), block('plate', [0, 1.501, 0]), block('top', [0, 2.502, 0]),
    block('wall-fix', [3, 3, 0]), block('hanger', [6, 3, 0], 'fixture'), block('free', [9, 3, 0])]
  parts[3].tags = ['wall']
  const config = { profile: 'indoor-architecture', externalSubassemblies: ['fixture'] }
  const report = auditSpatial(parts, config)
  assert.deepEqual(report.disconnectedParts, ['free'])
  assert.equal(report.supports.top.parentInstanceId, 'plate')
  assert.ok(Math.abs(report.supports.top.supportGapMm - 1) < 1e-8)
  assert.deepEqual(auditSpatial(parts, { ...config, contactToleranceMm: .5 }).disconnectedParts, ['plate', 'top', 'free'])
  assert.equal(auditSpatial(parts, { ...config, rootAnchors: [{ type: 'part_ids', ids: ['top'] }] }).supports.foot.parentInstanceId, 'plate')
  const tiny = block('tiny', [0, 0, 0], 'swashplate')
  assert.equal(worldParts([tiny], { profile: 'aircraft-rotorcraft' })[0].effInset, .03)
  tiny.spatialAudit = { effectiveInsetMm: .006 }
  assert.equal(worldParts([tiny], { profile: 'aircraft-rotorcraft' })[0].effInset, .006)
  assert.throws(() => auditSpatial([tiny, tiny]), /duplicate/)
  const touching = [block('a', [0, .5, 0]), block('b', [0, 1.5, 0])]
  assert.equal(auditSpatial(touching, { contactToleranceMm: 0 }).contacts.length, 1)
  const tilted = new THREE.Mesh(new THREE.BoxGeometry(200, .4, 40))
  tilted.name = 'tilted'; tilted.rotation.z = Math.PI / 3
  assert.ok(Math.abs(worldParts([tilted])[0].effInset - .1) < 1e-6)
})

test('bounded final sweep prunes distant pairs; cache reuses translations and invalidates edits', () => {
  const far = Array.from({ length: 100 }, (_, index) => block(`part${index}`, [100 * index, 0, 0]))
  const final = { assembled: false, final: true, maxGapSearchMm: 12, terminalGapMm: 3 }
  assert.equal(auditSpatial(far, final).candidates, 0)
  far[1].object.position.x = 3.5
  far[2].object.position.x = 6.5
  const report = auditSpatial(far, final)
  assert.equal(report.gapViolations.length, 2)
  assert.equal(report.minGapMm, 2)
  const current = () => worldParts([far[1]])[0].meshes[0].tree
  const initial = current()
  assert.ok(initial.raw instanceof Float64Array && initial.nodes instanceof Float64Array && initial.links instanceof Int32Array)
  far[1].object.position.z = 10
  assert.equal(current(), initial)
  far[1].object.geometry.attributes.position.needsUpdate = true
  assert.notEqual(current(), initial)
  const changed = current()
  clearGeometryCache()
  assert.notEqual(current(), changed)
  const pair = [block('first', [0, 0, 0]), block('second', [1, 0, 0])]
  assert.deepEqual(auditSpatial(pair, { assembled: false }).overlapPairs, [])
  pair[1].object.position.x = .5
  assert.equal(auditSpatial(pair, { assembled: false }).overlapPairs.length, 1)
})

test('actual coaxial surfaces, callback axis, changed fit limits, eccentricity and real scene binding', () => {
  const root = new THREE.Group(), ring = new THREE.Shape(), hole = new THREE.Path()
  ring.absarc(0, 0, 7, 0, 2 * Math.PI, false); hole.absarc(0, 0, 3, 0, 2 * Math.PI, true); ring.holes.push(hole)
  const host = new THREE.Mesh(new THREE.ExtrudeGeometry(ring, { depth: 5, bevelEnabled: false }))
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, 7, 64))
  pin.rotation.x = Math.PI / 2; pin.position.z = 2.5; pin.userData.turning = { outer: 2.9, axis: 'y' }
  const parts = [host, pin].map((mesh, index) => {
    const object = new THREE.Group(); root.add(object); object.add(mesh)
    return { instanceId: ['host', 'pin'][index], subassemblyId: 'group', frame: object, object }
  })
  const mate = { host: 'host', pin: 'pin', boreRadius: 3, pinRadius: 2.9, insertionDepth: 6, getAxisWorld: () => [0, 0, 1] }
  const scene = exportAuditScene({ root, parts, coaxialInsertPairs: [mate] })
  assert.deepEqual(validateCoaxialPairs(scene, { coaxialGapRangeMm: [.09, .11] }), [])
  assert.match(validateCoaxialPairs(scene, { coaxialGapRangeMm: [.2, .4] })[0], /dimensions/)
  assert.equal(inspectPair(...worldParts(parts)).overlap, false)
  parts[1].object.position.x = 1
  assert.match(validateCoaxialPairs(scene)[0], /eccentric/)
  assert.match(trackWithdrawal(scene, new Map())[0], /lateral/)
  root.remove(parts[1].object)
  assert.throws(() => exportAuditScene({ root, parts }), /Detached/)
})

test('focused sweep includes stationary obstacles; FILTER, DETAIL, poses and scope behave independently', context => {
  const folder = scratch(context), model = join(folder, 'model.mjs')
  writeFileSync(model, `
    import { Group, Mesh, BoxGeometry } from 'three'
    export function exportAuditScene() {
      const root = new Group()
      const parts = ['mover','stop','remote'].map((instanceId, index) => {
        const object = new Mesh(new BoxGeometry(2, 2, 2))
        root.add(object)
        object.position.set(index * 5, 1, 0)
        return { instanceId, object, subassemblyId: index === 2 ? 'other' : 'pair' }
      })
      return { root, parts, pose({input, explode}) { parts[0].object.position.x = explode * (input.travel ?? 10) } }
    }`)
  const args = ['--model', model, '--profile', 'ground-vehicle']
  const sweep = JSON.parse(node('trace-sweep.mjs', ['^mov', 'pair', '45', '55', ...args]))
  assert.equal(sweep.samples, 11)
  assert.deepEqual(sweep.hits['mover/stop'], Array.from({ length: 11 }, (_, index) => 45 + index))
  assert.equal(sweep.focused, 1)
  const fast = JSON.parse(node('trace-sweep.mjs', ['.', 'all', '0', '100', '--rl', ...args]))
  assert.equal(fast.samples, loadProfile('ground-vehicle').spatialAudit.sweepStepsRL + 1)
  const lines = node('inspect-spatial.mjs', ['all', '0', '1', ...args], { FILTER: 'mover|stop', DETAIL: 'mover/stop', INPUT: '{"travel":5}' })
  const [initial, final] = lines.split('\n').map(line => JSON.parse(line))
  assert.equal(initial.parts, 2); assert.equal(initial.details[0].distanceMm, 3)
  assert.deepEqual(final.overlapPairs, [['mover', 'stop']]); assert.deepEqual(final.details[0].overlaps, [[0, 0]])
})

test('rotated wood grain, explicit grain, curved arms, planar caps and a corrupted UV', () => {
  const geometry = new THREE.BoxGeometry(12, 160, 8).rotateZ(.78).rotateX(.3)
  const direction = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), .78).applyAxisAngle(new THREE.Vector3(1, 0, 0), .3)
  const mapped = applyPrincipalAxisUV0(geometry)
  assert.ok(Math.abs(direction.dot(new THREE.Vector3().fromArray(mapped.userData.grainAxis))) > 1 - 1e-10)
  const { position, uv } = mapped.attributes
  let lengthwise = 0
  for (let start = 0; start < position.count; start += 3) for (let corner = 0; corner < 3; corner++) {
    const first = start + corner, second = start + (corner + 1) % 3
    const edge = new THREE.Vector3().fromBufferAttribute(position, first).sub(new THREE.Vector3().fromBufferAttribute(position, second))
    if (Math.abs(Math.abs(edge.normalize().dot(direction)) - 1) < 1e-8) {
      lengthwise++
      assert.ok(Math.abs(Math.abs(uv.getX(first) - uv.getX(second)) - 1.6) < 1e-5)
      assert.ok(Math.abs(uv.getY(first) - uv.getY(second)) < 1e-5)
    }
  }
  assert.ok(lengthwise > 0)
  const scene = new THREE.Group(), box = new THREE.BoxGeometry(40, 60, 100)
  scene.add(new THREE.Mesh(mapped), new THREE.Mesh(applyPrincipalAxisUV0(box, { grainAxis: [0, 0, 1] })),
    new THREE.Mesh(applyMetricBoxUV0(box)), new THREE.Mesh(applyPrincipalAxisUV0(new THREE.TorusGeometry(44, 3, 12, 60, 1.2))))
  assert.ok(auditSceneMetricUV0(scene).ok)
  assert.equal(probeHostSurfaceOffset(box, new THREE.Vector3(0, 1, 0), () => true), 30)
  assert.throws(() => probeHostSurfaceOffset(box, direction, () => false))
  uv.setX(0, NaN)
  assert.equal(auditSceneMetricUV0(scene).ok, false)
  assert.throws(() => applyPrincipalAxisUV0(box, { grainAxis: [0, 0, 0] }))
})

function detected(context) {
  const directory = scratch(context)
  const env = { ...process.env, PROJ: directory }
  const values = execFileSync('bash', ['-ec', 'source "$1"; printf "%s\\n" "$PBR_ROOT" "$PBR_NODE" "$PYTHON_FONTTOOLS" "$CJK_FONT_TTF"', 'env', script('env.sh')], { encoding: 'utf8', env })
  const [pbrRoot, pbrNode, pythonBin, sourceTtf] = values.trim().split('\n')
  return { directory, pbrRoot, pbrNode, pythonBin, sourceTtf }
}

test('fontTools subsets real CJK WOFF2, merges cmaps and exposes missing astral characters', context => {
  const { directory, pythonBin, sourceTtf } = detected(context)
  const first = join(directory, 'first.woff2'), second = join(directory, 'second.woff2')
  for (const [outWoff2, texts] of [[first, ['装配']], [second, ['空间']]]) {
    assert.ok(subsetFont({ sourceTtf, outWoff2, texts, pythonBin }).ok)
    assert.equal(readFileSync(outWoff2).subarray(0, 4).toString(), 'wOF2')
  }
  assert.deepEqual(checkFontCoverage({ woff2Files: [first], texts: ['装配空'], pythonBin }).missingChars, ['空'])
  const combined = { woff2Files: [first, second], texts: ['装配\n空间'], pythonBin }
  assert.ok(checkFontCoverage(combined).ok)
  const report = checkFontCoverage({ ...combined, texts: ['空间🪐'] })
  assert.deepEqual(report.missingCodePoints, [0x1fa90]); assert.deepEqual(report.missingChars, ['🪐'])
})

test('animated GIF is decoded: layout, delay, rgb24 and differing loop endpoints', async () => {
  const makeGif = last => sharp(Buffer.concat([Buffer.alloc(48), Buffer.alloc(48, 255), Buffer.alloc(48, last)]),
    { raw: { width: 4, height: 12, channels: 3, pageHeight: 4 } }).gif({ loop: 0, delay: [50, 50, 50] }).toBuffer()
  const request = { gifPath: await makeGif(0), expectedFrames: 3, expectedFps: 20, width: 4, height: 4 }
  const report = await verifyGifLoop(request)
  assert.ok(report.decodedFirstLastRgbEqual && report.pixelFormat === 'rgb24')
  await assert.rejects(verifyGifLoop({ ...request, expectedFrames: 4 }))
  await assert.rejects(verifyGifLoop({ ...request, expectedFps: 25 }), /delay/)
  await assert.rejects(verifyGifLoop({ ...request, gifPath: await makeGif(120) }), /seam/)
})

test('hardware and CPU backend routing; nonuniform scenes never use a fabricated foreground score', async () => {
  for (const name of ['metal', 'vulkan', 'swiftshader']) assert.ok(backendArgs(name).args.includes(`--use-angle=${name}`))
  assert.notEqual(backendArgs('auto').backend, 'swiftshader')
  assert.throws(() => backendArgs('bogus'))
  const data = Buffer.alloc(12 * 12 * 3)
  data[3 * (6 * 12 + 6)] = 255
  const image = await sharp(data, { raw: { width: 12, height: 12, channels: 3 } }).png().toBuffer()
  assert.equal(await foregroundCoverage(image, 'border_median'), 1 / 144)
  assert.equal(await foregroundCoverage(image, 'id_mask_or_none'), null)
  assert.equal(await foregroundCoverage(image, 'id_mask_or_none', image), 1 / 144)
  data.fill(230, data.length / 2)
  const gradient = await sharp(data, { raw: { width: 12, height: 12, channels: 3 } }).png().toBuffer()
  assert.equal(await foregroundCoverage(gradient, 'border_median'), null)
})

test('procedural-pbr 2.1 CPU bake: every family emits six deterministic masters', context => {
  const { directory, pbrRoot, pbrNode } = detected(context)
  assert.match(JSON.parse(readFileSync(join(pbrRoot, 'package.json'))).version, /^2\.1\./)
  assert.match(execFileSync(pbrNode, ['-v'], { encoding: 'utf8' }), /^v24\./)
  const program = `
    import { emit } from ${JSON.stringify(join(pbrRoot, 'src/bake.ts'))}
    import generate, { families } from ${JSON.stringify(script('pbr-generate.template.ts'))}
    import assert from 'node:assert/strict'
    const colors = new Set()
    for (const [family] of families.entries()) {
      const params = { width: 24, height: 24, seed: 329, sizeM: [.08, .08], params: { family } }
      const first = emit('first', params, generate(params), false)
      const second = emit('second', params, generate(params), false)
      assert.deepEqual(first.files, second.files)
      for (const channel of ['basecolor','roughness','metallic','height','normal','ao']) assert.ok(first.files['master/' + channel + '.png'])
      colors.add(first.files['master/basecolor.png'])
    }
    assert.ok(colors.size === families.length && colors.size >= 11)
  `
  execFileSync(pbrNode, ['--input-type=module', '-e', program], { cwd: directory, encoding: 'utf8' })
})

test('launcher: isolated relay fixture, all files, two image arguments, lock, manifest and failure propagation', context => {
  const folder = scratch(context), bin = join(folder, 'bin'), project = join(folder, 'project with spaces')
  mkdirSync(bin)
  const stub = (name, body) => writeFileSync(join(bin, name), `#!/usr/bin/env bash\nset -eu\n${body}\n`, { mode: 0o700 })
  stub('node', `exec "${process.execPath}" "$@"`)
  stub('codex', `test "$1" = exec && test -n "$RELAY_8082_KEY" || exit 80
printf '%s\\n' "$@" > .runtime/arguments
cat > .runtime/input
exit "$STUB_CODEX"`)
  stub('npm', `test -z "\${RELAY_8082_KEY:-}"
if [[ $1 == test ]]; then exit 0; fi
test "$*" = 'run verify:gpu'
if flock -n "$CAD_GPU_LOCK" true; then exit 81; fi
mkdir -p dist captures/final
printf 'fixture' > dist/index.html
printf '{"hardware":true,"offlineBytes":7,"sha256":"${sha('fixture')}"}' > captures/final/verification.json
if [[ $STUB_GPU == mismatch ]]; then printf x >> dist/index.html; exit 0; fi
exit "$STUB_GPU"`)
  const relay = join(folder, 'config'), order = join(folder, 'order.md')
  writeFileSync(relay, 'url: http://localhost:8082\nkey: local-fixture-only\n')
  writeFileSync(order, 'Example order')
  const images = ['first image.png', 'second.png'].map(name => join(folder, name))
  for (const image of images) writeFileSync(image, 'fixture')
  const env = { ...process.env, NODE_BIN: join(bin, 'node'), PATH: `${bin}:${process.env.PATH}`, CAD_RELAY_FILE: relay,
    CAD_GPU_LOCK: join(folder, 'lock'), STUB_CODEX: '0', STUB_GPU: '0' }
  function launch(overrides, expected) {
    const run = spawnSync('bash', [script('run-codex-task.sh'), project, 'generic-fallback', order, ...images],
      { env: { ...env, ...overrides }, encoding: 'utf8', timeout: 20000 })
    assert.doesNotMatch(run.stdout + run.stderr, /local-fixture-only|localhost:8082/)
    assert.equal(run.status, expected, run.stderr)
    return JSON.parse(readFileSync(join(project, 'STATUS.json')))
  }
  const status = launch({}, 0)
  assert.deepEqual([status.state, status.codex_rc, status.verify_rc, status.offlineBytes, status.sha256], ['done', 0, 0, 7, sha('fixture')])
  assert.ok(Date.parse(status.finished))
  const prompt = readFileSync(join(project, '.runtime/input'), 'utf8')
  for (const path of ['SKILL.md', ...core.map(name => `core/${name}.md`), 'profiles/traits.md', 'profiles/generic-fallback.md', 'profiles/generic-fallback.json']) assert.ok(prompt.includes(read(path)), path)
  assert.ok(prompt.includes('Example order') && !prompt.includes('local-fixture-only'))
  const args = readFileSync(join(project, '.runtime/arguments'), 'utf8').trim().split('\n')
  assert.deepEqual(args.flatMap((arg, index) => arg === '-i' ? [args[index + 1]] : []), images)
  assert.ok(args.includes('model="gpt-6.3-astra"') && args.includes('model_reasoning_effort="persistent"'))
  const ignored = readFileSync(join(project, '.gitignore'), 'utf8')
  assert.match(ignored, /^\.runtime\/$/m); assert.match(ignored, /^node_modules\/$/m)
  assert.equal(launch({ STUB_GPU: '7' }, 7).verify_rc, 7)
  assert.equal(launch({ STUB_GPU: 'mismatch' }, 1).state, 'failed')
  const failed = launch({ STUB_CODEX: '13' }, 13)
  assert.deepEqual([failed.state, failed.codex_rc, failed.verify_rc], ['failed', 13, -1])
  assert.ok(!readdirSync(project).some(name => name.endsWith('.tmp')))
})

test('966-part assembled regression on the unmodified project, default Node heap', context => {
  const model = join(regression, 'src/model.js')
  if (!existsSync(model) && !process.env.SKILL_CANONICAL_DIR) return context.skip('External regression fixture unavailable')
  const report = JSON.parse(node('spatial-audit.mjs', ['--profile', 'ground-vehicle', '--model', model]))
  context.diagnostic(JSON.stringify(report))
  assert.deepEqual([report.parts, report.partNumbers, report.subassemblies], [966, 370, 11])
  assert.deepEqual(report.overlaps, []); assert.deepEqual(report.floating, []); assert.deepEqual(report.coaxialErrors, [])
  assert.equal(report.totalPairs, 966 * 965 / 2)
  assert.ok(report.triangles > 1000000 && report.candidates < report.totalPairs / 10 && report.coaxialPairs > 100)
  assert.ok(report.contacts >= report.parts - 1 && report.roots.length === 4 && report.peakRssBytes < 1024 ** 3)
})

test('ten profiles, AA visual policy and ground vehicle variants', () => {
  for (const id of [...ids, ...gameIds]) {
    const profile = loadProfile(id)
    validateProfile(profile, id)
    assert.equal(profile.visualPolicy.requireClayDualState ?? false, gameIds.includes(id))
    assert.ok(read('SKILL.md').includes(`profiles/${id}.md`) && read(`profiles/${id}.md`).includes(`${id}.json`))
    for (const change of [{ requireClayDualState: 1 }, { closeupDistanceMm: [301, 100] }, { flatPanelDistortionMaxDeg: NaN }]) {
      assert.throws(() => validateProfile({ ...profile, visualPolicy: { ...profile.visualPolicy, ...change } }, id))
    }
  }
  for (const term of words('F1 Halo DRS Kit Studio 推杆双叉臂 赛博超跑 废土越野 蒸汽机车 重型摩托 反光碗')) assert.ok(read('profiles/ground-vehicle.md').includes(term))
  for (const id of words('starship-greeble-field picatinny-optics f1-aero-wing hero-prop-showcase cyber-neon-optics manifold-boolean')) assert.ok(traits.includes(id))
})

test('400 × 40 × 250 plate: 1 mm bevel, weighted normals and inverted winding in both units', context => {
  for (const unitScale of [1000, 1]) {
    const plate = new RoundedBoxGeometry(.4 * unitScale, .04 * unitScale, .25 * unitScale, 3, .001 * unitScale)
    const metrics = areaPower => kit.measureFlatPanelDistortion(kit.weightedCreasedNormals(plate, { unitScale, areaPower }), { unitScale })
    const baseline = metrics(0), weighted = metrics(1.8)
    context.diagnostic(JSON.stringify({ unitScale, baseline, weighted }))
    assert.ok(weighted.checkedFaces > 0 && weighted.maxPullDeg < 1 && baseline.maxPullDeg > weighted.maxPullDeg + 3)
    const inverted = plate.clone().scale(-1, 1, 1)
    assert.ok(kit.signedVolume(inverted) < 0)
    const fixed = kit.ensureOutwardWinding(inverted)
    assert.ok(kit.signedVolume(fixed) > 0)
    const gate = areaPower => checkGeometryIntegrity(kit.weightedCreasedNormals(fixed, { unitScale, areaPower }), { unitScale, flatPanelDistortionMaxDeg: 1 })
    assert.equal(gate(1.8).status, 'PASS')
    assert.equal(gate(0).status, 'FAIL')
  }
})

test('manifold 3.5.5: six rail grooves, side bore, WASM cleanup and offline browser bundle', async context => {
  const runtime = fileURLToPath(import.meta.resolve('manifold-3d'))
  assert.equal(JSON.parse(readFileSync(resolve(runtime, '../package.json'))).version, '3.5.5')
  const wasm = await kit.initManifold()
  for (const unitScale of [1000, 1]) {
    const scale = unitScale / 1000
    const base = new THREE.BoxGeometry(80, 16, 20)
    const cutters = Array.from({ length: 6 }, (_, index) => new THREE.BoxGeometry(5, 6, 24).translate(index * 10 - 25, 8, 0))
    cutters.push(new THREE.CylinderGeometry(2, 2, 24, 32).rotateX(Math.PI / 2).translate(0, -2, 0))
    for (const geometry of [base, ...cutters]) geometry.scale(scale, scale, scale)
    const result = await kit.manifoldSubtract(base, cutters, { wasm, unitScale })
    const gate = checkGeometryIntegrity(result, { unitScale })
    context.diagnostic(JSON.stringify(gate.metrics))
    assert.equal(gate.status, 'PASS')
    assert.equal(gate.metrics.openBoundaryEdges, 0)
    assert.ok(gate.metrics.closedManifold && kit.signedVolume(result) > 0)
    assert.equal(result.userData.manifoldStats.genus, 1)
    const expected = 80 * 16 * 20 - 6 * 5 * 3 * 20 - 16 * 4 * Math.sin(Math.PI / 16) * 20
    assert.ok(Math.abs(kit.signedVolume(result) / scale ** 3 - expected) < .01)
    for (const attr of Object.values(result.attributes)) assert.ok(attr.array.every(Number.isFinite))
    await assert.rejects(kit.manifoldSubtract(base, [cutters[0], new THREE.PlaneGeometry()], { wasm, unitScale }), /solid/)
  }
  const bundle = await build({ stdin: { resolveDir: local, contents: `import Module from 'manifold-3d'; globalThis.ready = Module().then(api => { api.setup(); const cube = api.Manifold.cube([2,3,4]); try { return cube.volume() } finally { cube.delete() } })` },
    platform: 'browser', bundle: true, format: 'iife', write: false, minify: true, plugins: [manifoldPlugin()] })
  assert.equal(bundle.outputFiles.length, 1)
  const [{ text, contents }] = bundle.outputFiles
  assert.ok(contents.length < 10000000 && text.includes('AGFzbQ'))
  const browser = { atob, TextDecoder, TextEncoder, console, performance, URL, setTimeout, clearTimeout, window: {} }
  runInNewContext(text, browser)
  assert.equal(await browser.ready, 24)
  context.diagnostic(`Inline browser JS: ${contents.length} bytes`)
})

test('surface kernels, pipe diagnostics, cable, AO, batch defaults and quiet armor', () => {
  const point = (across, height, depth = 0) => new THREE.Vector3(across, height, depth)
  const patch = kit.coonsPatch(value => point(value, 0), value => point(value, 1), value => point(0, value), value => point(1, value), { segU: 4, segV: 4, thickness: .02 })
  const profile2D = kit.naca4Airfoil('0012', 24, .3)
  assert.equal(profile2D.length, 48)
  const loft = kit.multiSectionLoft([0, .5, 1].map(depth => ({ point: point(0, 0, depth), profile2D, twist: depth * .15 })))
  for (const geometry of [patch, loft]) assert.equal(checkGeometryIntegrity(geometry).status, 'PASS')
  const subdiv = kit.subdivCatmullClark({ verts: [[0,0,0],[1,0,0],[1,1,0],[0,1,0]], faces: [[0,1,2,3]] }, { iterations: 1 })
  assert.equal(subdiv.attributes.position.count, 24)
  const baked = kit.bakeCurvatureAndCavity(patch, { cavityRays: 4 })
  const batch = kit.packBatchedMesh([{ name: 'bare', geometry: subdiv }, { name: 'baked', geometry: baked }], new THREE.MeshStandardMaterial())
  assert.equal(batch.handles.size, 2)
  assert.equal(batch.mesh.geometry.attributes.aCavityAO.getX(0), 1)
  assert.equal(batch.mesh.geometry.attributes.aCurvature.getX(0), 0)
  const panel = new THREE.PlaneGeometry(2, 1)
  const sites = kit.densityGreeble(panel, across => across < 0 ? .1 : 1)
  assert.ok(sites.length > 0 && sites.every(site => site.position.x >= 0 && site.normal.z === 1 && site.tangent.clone().cross(site.bitangent).dot(site.normal) > .999))
  assert.deepEqual(kit.densityGreeble(panel, () => 0), [])
  for (const unitScale of [1, 1000]) {
    const ports = { unitScale, start: { pos: [0,0,0], dir: [1,0,0] }, end: { pos: [unitScale,0,0], dir: [-1,0,0] } }
    const straight = kit.pipeRoute(ports).userData.pipeDiagnostics
    assert.ok(!straight.bendViolation && Math.abs(straight.length_m - 1) < 1e-8 && straight.radius_m === .015)
    const tight = kit.pipeRoute({ ...ports, strict: false, guides: [[.06 * unitScale, .01 * unitScale, 0]] })
    assert.equal(tight.userData.pipeDiagnostics.bendViolation, true)
    const cable = kit.catenaryCable(ports)
    assert.ok(cable.boundingBox.min.y < -.1 * unitScale && kit.signedVolume(cable) > 0)
  }
})

test('multi-root zero-g fleet detects only floating armor; prop filters are independent', () => {
  const fleet = [block('keel-a', [0, 10, 0], 'a'), block('turret-a', [0, 11, 0], 'a'),
    block('keel-b', [20, 10, 0], 'b'), block('turret-b', [20, 11, 0], 'b'), block('armor', [20, 14, 0], 'b')]
  const options = { profile: 'spacecraft-starship' }
  for (const index of [0, 2]) fleet[index].object.userData.supportRoot = true
  const report = auditSpatial(fleet, options)
  assert.deepEqual(report.roots, ['keel-a', 'keel-b'])
  assert.deepEqual(report.disconnectedParts, ['armor'])
  assert.equal(report.supports['turret-b'].parentInstanceId, 'keel-b')
  fleet[0].object.userData.supportRoot = false
  fleet[0].tags = ['keel']
  assert.deepEqual(auditSpatial(fleet, { ...options, filterSubassemblies: ['a'] }).disconnectedParts, [])
  for (const part of fleet.slice(2)) part.propId = 'second'
  assert.equal(auditSpatial(fleet, { ...options, activePropId: 'second' }).totalPairs, 3)
  assert.throws(() => auditSpatial(fleet, { ...options, activePropId: 'missing' }), /Empty/)
})

test('turntable and closeup matrix preserves legacy shots and rejects invalid styles and distances', () => {
  for (const profile of gameIds) {
    const matrix = planShots({ profile })
    assert.equal(matrix.length, 18)
    for (const style of ['pbr_clean', 'clay']) {
      const views = matrix.map(([, shot]) => shot).filter(shot => shot.renderStyle === style)
      assert.deepEqual(views.slice(0,8).map(shot => shot.azimuth), [0,45,90,135,180,225,270,315])
      assert.equal(views[8].distanceMm, 100)
      assert.equal(views[8].unitToMm, loadProfile(profile).unitToMm)
    }
  }
  assert.equal(planShots({ shots: [['legacy', {}]] })[0][0], 'legacy')
  assert.equal(planShots({ shots: [['paint', {renderStyle:'zebra'}], ['shape', {renderStyle:'matcap'}]] }).length, 2)
  for (const invalid of [{ renderStyle: 'fake' }, { distanceMm: 99 }, { distanceMm: 301 }]) assert.throws(() => planShots({ shots: [['bad', invalid]] }))
})

test('auditTopology catches inverted winding, open shells and degenerate tris; visibilityDiffCoverage works on gradients', async () => {
  const good = block('good', [0, 0, 0])
  const invertedGeo = new THREE.BoxGeometry(2, 2, 2)
  const idx = invertedGeo.index.array
  for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
  invertedGeo.index.needsUpdate = true
  const inverted = { instanceId: 'inverted', object: new THREE.Mesh(invertedGeo), subassemblyId: 'group' }
  const openShell = { instanceId: 'open-sheet', object: new THREE.Mesh(new THREE.PlaneGeometry(4, 4)), subassemblyId: 'group' }
  const degGeo = new THREE.BufferGeometry()
  degGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0,0,0, 1,0,0, 0,1,0, 2,2,2, 2,2,2, 2,2,2]), 3))
  const withDeg = { instanceId: 'with-deg', object: new THREE.Mesh(degGeo), subassemblyId: 'group' }
  const topo = auditTopology([good, inverted, openShell, withDeg])
  assert.deepEqual(topo.invertedWindingParts, ['inverted'])
  assert.ok(topo.openShellParts.includes('open-sheet'))
  assert.equal(topo.degenerateTris, 1)
  assert.equal(topo.watertightParts, 2)

  // Gradient background where border_median returns null -> visibilityDiffCoverage yields exact foreground fraction
  const bgData = Buffer.alloc(12 * 12 * 3)
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
    const o = (y * 12 + x) * 3
    bgData[o] = y * 20; bgData[o + 1] = 80; bgData[o + 2] = 160
  }
  const fgData = Buffer.from(bgData)
  for (let y = 4; y < 8; y++) for (let x = 4; x < 8; x++) {
    const o = (y * 12 + x) * 3
    fgData[o] = 250; fgData[o + 1] = 250; fgData[o + 2] = 250
  }
  const bgPng = await sharp(bgData, { raw: { width: 12, height: 12, channels: 3 } }).png().toBuffer()
  const fgPng = await sharp(fgData, { raw: { width: 12, height: 12, channels: 3 } }).png().toBuffer()
  assert.equal(await foregroundCoverage(fgPng, 'border_median'), null)
  assert.ok(Math.abs(await visibilityDiffCoverage(fgPng, bgPng) - 16 / 144) < 1e-6)
})

test('diagnostic shaders (zebra, matcap, curvature) support InstancedMesh and BatchedMesh', async () => {
  const { createZebraMaterial, createMatCapMaterial, createCurvatureDebugMaterial } = await import('../templates/kit/diag/shaders.js')
  const expand = src => src.replace(/#include <([a-zA-Z0-9_]+)>/g, (_, name) => {
    assert.ok(name in THREE.ShaderChunk, `Unknown ShaderChunk: ${name}`)
    return THREE.ShaderChunk[name]
  })
  for (const mat of [createZebraMaterial(), createMatCapMaterial(), createCurvatureDebugMaterial()]) {
    const expanded = expand(mat.vertexShader)
    assert.match(expanded, /#ifdef\s+USE_INSTANCING[\s\S]*instanceMatrix/)
    assert.match(expanded, /#ifdef\s+USE_BATCHING[\s\S]*batchingMatrix/)
  }
})

if (process.env.CAD_FULL_SWEEP === '1') test('all global and standalone trajectories plus coupled extremes', async context => {
  const { createModel, systems } = await import(pathToFileURL(join(regression, 'src/model.js')))
  const { solveKinematics } = await import(pathToFileURL(join(regression, 'src/kin.js')))
  const model = createModel(), profile = loadProfile('ground-vehicle'), nominal = solveKinematics()
  const steps = profile.spatialAudit.sweepStepsDev
  let totalPairs = 0, minimum = Infinity
  for (const standalone of [null, ...systems.map(system => system.id)]) {
    const progress = new Map(), parts = model.parts.filter(part => !standalone || part.subassemblyId === standalone)
    for (let step = 1; step <= steps; step++) {
      model.update(nominal, { standalone, explode: step / steps })
      const sample = auditSpatial(parts, { profile, assembled: false, final: step === steps })
      totalPairs += sample.totalPairs
      assert.deepEqual(trackWithdrawal(model, progress, standalone), [])
      assert.deepEqual(sample.overlapPairs, [], `${standalone ?? 'ALL'} ${step}: ${JSON.stringify(sample.overlapPairs)}`)
      if (step === steps) {
        assert.deepEqual(sample.gapViolations, [])
        assert.ok(Number.isFinite(sample.minGapMm))
        minimum = Math.min(minimum, sample.minGapMm)
        context.diagnostic(`${standalone ?? 'ALL'}: ${steps} samples, minGapMm=${sample.minGapMm}`)
      }
    }
    for (const [mate, distance] of progress) assert.ok(distance >= mate.insertionDepth, mate.pin)
  }
  for (const [steer, bump, crank, door] of [[1, 28, 1.8, 1], [-1, -28, 2.4, .5], [-1, 28, 3.9, .1], [1, -28, 4.8, .8]]) {
    model.update(solveKinematics({ steer, bump, crank, door, wing: door }))
    assert.deepEqual(auditSpatial(model.parts, { profile, assembled: false }).overlapPairs, [])
  }
  context.diagnostic(JSON.stringify({ totalPairs, minimum, coupledExtremes: 4, peakRssBytes: process.resourceUsage().maxRSS * 1024 }))
})
