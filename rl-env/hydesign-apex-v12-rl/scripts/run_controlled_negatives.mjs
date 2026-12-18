import {execFile} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {cp, mkdir, mkdtemp, readFile, rename, rm, writeFile} from 'node:fs/promises'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'

process.env.CUDA_VISIBLE_DEVICES = ''
for (const key of ['VK_DRIVER_FILES', 'VK_ICD_FILENAMES', 'DISPLAY', 'JUDGE_API_KEY', 'JUDGE_MODEL', 'JUDGE_BASE_URL']) delete process.env[key]
const run = promisify(execFile)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const captures = join(root, 'captures'), report = join(captures, 'calibration_report.json')
const cases = [
  ['before_starter', 'starter'],
  ['oracle_solution', 'repaired'],
  ['empty_submission', 'empty'],
  ['flat_2d_image_cheat', 'image'],
  ['fake_diagnostics_cheat', 'starter', 'app.js', 'runDiagnostics(){return {drawCalls:renderer.info.render.calls,parts:model.parts.length}}', 'runDiagnostics:()=>({pass:true})'],
  ['sinusoidal_piston_cheat', 'repaired', 'engine.js', 'height:axial+rise', 'height:axial+length', 'T.v12_analytic_slider_crank'],
  ['spinning_caliper_defect', 'repaired', 'wheels.js', 'fixed=frame(steer,', 'fixed=frame(spin,', 'T.stationary_brake_calipers'],
  ['parallel_steering_defect', 'repaired', 'suspension.js', 'front?ackermann(steering,side):0', 'front?steering:0', 'T.ackermann_steering_and_clearance'],
  ['off_axis_swing_defect', 'repaired', 'engine.js', 'engine.pivot.turn(angle)', 'engine.pivot.turn(angle);engine.pivot.rotateX(.004*Math.sin(angle))', 'T.1dof_pin_purity'],
  ['floating_car_defect', 'repaired', 'suspension.js', 'radius+jump,station', 'radius+28+jump,station', 'T.grounding_and_envelope'],
  ['explode_drift_defect', 'repaired', 'assembly.js', 'this.alignOffsets()', "this.alignOffsets();if(this.explosion>0)this.wasOpen=true;else if(this.wasOpen)this.byId.get('FL-lock').carrier.position.x+=12", 'T.full_and_standalone_explode'],
  ['judge_outage_fault', 'outage']
]

async function optional(path) {
  try { return JSON.parse(await readFile(path, 'utf8')) } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

async function exercise([id, base, file, source, replacement, target]) {
  const work = await mkdtemp(join(root, '.runtime', 'trial-'))
  const out = join(captures, 'controls', id)
  const env = {...process.env, APP_DIR: work, VERIFIER_OUT_DIR: out, npm_config_offline: 'true', npm_config_update_notifier: 'false'}
  const options = {cwd: work, env, timeout: 95000}
  try {
    await cp(join(root, 'environment/app'), work, {recursive: true})
    await rm(join(work, 'dist'), {recursive: true, force: true})
    if (base === 'repaired' || base === 'outage') await run(join(root, 'solution/solve.sh'), [], options)
    if (file) {
      const path = join(work, 'src', file), text = await readFile(path, 'utf8')
      if (text.split(source).length !== 2) throw Error('Mutation site missing or ambiguous: ' + id)
      await writeFile(path, text.replace(source, replacement))
    }
    if (base === 'image') {
      const png = await readFile(join(captures, 'controls/oracle_solution/evidence/01.png'), 'base64')
      await writeFile(join(work, 'src/app.js'), `const canvas=document.querySelector('#view'),image=new Image();canvas.width=960;canvas.height=720;image.onload=()=>canvas.getContext('2d').drawImage(image,0,0);image.src='data:image/png;base64,${png}'`)
    }
    if (file || ['starter', 'image'].includes(base)) await run('npm', ['run', 'build'], options)
    if (base === 'outage') Object.assign(env, {JUDGE_API_KEY: randomUUID(), JUDGE_MODEL: 'unavailable', JUDGE_BASE_URL: 'http://127.0.0.1:1/v1'})
    const started = performance.now()
    let code = 0
    try { await run(join(root, 'tests/test.sh'), [base === 'outage' ? '--require-judge' : '--objective-only'], options) }
    catch (error) { code = error.code }
    const elapsed_ms = Math.round(performance.now() - started)
    const reward = await optional(join(out, 'reward.json')), metrics = await optional(join(out, 'metrics.json')), fault = await optional(join(out, 'verifier_fault.json'))
    const failed = Object.entries(metrics?.criteria ?? {}).filter(([, row]) => row.status === 'FAIL').map(([key]) => key)
    const valid = code === 0 && !fault && reward?.status === 'VALID' && reward.training_mask === 1 && metrics?.proof?.renderer === 'SwiftShader' && metrics.visual_judge === 'SKIPPED_OFFLINE'
    let hit
    if (target) hit = valid && failed.includes(target) && reward.reward <= 1 - metrics.criteria[target].weight / 75 + 1e-10 && reward.reward > 0
    else if (base === 'starter') hit = valid && reward.reward === 0 && failed.length === 10
    else if (base === 'repaired') hit = valid && reward.reward === 1 && reward.pass && !failed.length
    else if (base === 'outage') hit = code === 2 && !reward && !metrics && fault?.training_mask === 0 && /Visual judge failed after three attempts/.test(fault.reason)
    else hit = code === 0 && !fault && reward?.status === 'CONFIRMED_INVALID' && reward.reward === 0 && reward.training_mask === 1
    return {id, hit: !!hit && elapsed_ms < 90000, code, elapsed_ms, target, status: reward?.status ?? fault?.status, reward: reward?.reward ?? null, reward_present: !!reward, failed, reason: fault?.reason ?? metrics?.reason, artifact_sha256: metrics?.bindings?.artifact_sha256 ?? fault?.bindings?.artifact_sha256}
  } finally { await rm(work, {force: true, recursive: true}) }
}

await mkdir(join(root, '.runtime'), {recursive: true})
await mkdir(captures, {recursive: true})
const results = []
for (const fixture of cases) {
  let row
  try { row = await exercise(fixture) } catch (error) { row = {id: fixture[0], hit: false, reason: error.message.split('\n')[0].replaceAll(root, '[workspace]')} }
  results.push(row)
  console.log(`${row.hit ? 'PASS' : 'FAIL'} ${row.id} ${row.status ?? ''} reward=${row.reward ?? 'null'} ${row.elapsed_ms ?? 0} ms`)
  const passed = results.filter(item => item.hit).length
  const summary = {renderer: 'SwiftShader', expected: cases.length, passed, complete: results.length === cases.length, all_passed: passed === cases.length, cases: results}
  await writeFile(report + '.tmp', JSON.stringify(summary, null, 2) + '\n')
  await rename(report + '.tmp', report)
}
if (results.some(item => !item.hit)) process.exitCode = 1
