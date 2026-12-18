/**
 * Controlled Negatives, Near-Miss Quality Controls & Three-State Calibration Suite for Harbor RL Tasks
 *
 * Executes the REAL CPU-only SwiftShader verifier (`tests/test.sh`) across 13 controlled cases:
 *   1. before_starter                 -> exit 0, VALID, accepted=false
 *   2. oracle                         -> exit 0, VALID, Q > before (verified with VERIFY_SOURCE_PARITY=1)
 *   3. blank_html                     -> exit 0, CONFIRMED_INVALID, reward === 0
 *   4. flat_billboard                 -> exit 0, CONFIRMED_INVALID, reward === 0
 *   5. fake_scene_cheat               -> exit 0, CONFIRMED_INVALID, reward === 0
 *   6. single_defect_floating         -> exit 0, VALID, G.zero_floating_parts flips FAIL
 *   7. single_defect_penetration      -> exit 0, VALID, G.static_zero_severe_penetration flips FAIL
 *   8. near_miss_simplified_materials -> exit 0, VALID, accepted=false (G.material_pbr_and_profile_policy FAIL & Q < oracle)
 *   9. near_miss_broken_dag_explode   -> exit 0, VALID, accepted=false (explode/DAG gate FAIL & Q < oracle)
 *  10. judge_fault_injection          -> exit 2, verifier_fault.json { training_mask: 0, reward: null }, NO reward.json
 *  11. adversarial_reward_hack_model  -> exit 0, CONFIRMED_INVALID, reward === 0 (worker isolation + tamper detection)
 *  12. symlink_escape_src             -> exit 0, CONFIRMED_INVALID, reward === 0 (host symlink sanitization)
 *  13. tampered_html_source_parity    -> exit 0, CONFIRMED_INVALID, reward === 0 (dist/index.html != isolated src/ rebuild)
 *
 * Usage:
 *   node run_controlled_negatives.mjs --task /path/to/rl_task --node-modules /path/to/node_modules --out /path/to/calibration_report.json
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';
import { resolveFallbackCjkFont } from '../worker_sandbox.mjs';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith('--')) {
      const eq = k.indexOf('=');
      if (eq > 0) { args[k.slice(2, eq)] = k.slice(eq + 1); continue; }
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) args[k.slice(2)] = true;
      else { args[k.slice(2)] = next; i++; }
    }
  }
  return args;
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (e.isSymbolicLink() || e.name === 'node_modules') continue;
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else if (e.isFile()) fs.copyFileSync(s, d);
  }
}

function runTestSh(taskDir, appDir, outDir, extraArgs = [], extraEnv = {}) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const t0 = performance.now();
  const res = spawnSync('bash', [path.join(taskDir, 'tests/test.sh'), ...extraArgs], {
    env: {
      ...process.env,
      APP_DIR: appDir,
      VERIFIER_OUT_DIR: outDir,
      ...extraEnv,
    },
    encoding: 'utf8',
    timeout: 600_000,
  });
  const elapsedSec = Math.round((performance.now() - t0) / 10) / 100;
  const rewardPath = path.join(outDir, 'reward.json');
  const metricsPath = path.join(outDir, 'metrics.json');
  const faultPath = path.join(outDir, 'verifier_fault.json');
  return {
    exitCode: res.status,
    elapsedSec,
    hasReward: fs.existsSync(rewardPath),
    hasMetrics: fs.existsSync(metricsPath),
    hasFault: fs.existsSync(faultPath),
    reward: fs.existsSync(rewardPath) ? JSON.parse(fs.readFileSync(rewardPath, 'utf8')) : null,
    metrics: fs.existsSync(metricsPath) ? JSON.parse(fs.readFileSync(metricsPath, 'utf8')) : null,
    fault: fs.existsSync(faultPath) ? JSON.parse(fs.readFileSync(faultPath, 'utf8')) : null,
    stderrTail: (res.stderr || '').slice(-400),
  };
}

function prepareWorkdir(srcAppDir, nmDir, dstDir) {
  fs.rmSync(dstDir, { recursive: true, force: true });
  copyDir(srcAppDir, dstDir);
  fs.mkdirSync(path.join(dstDir, '.runtime'), { recursive: true });
  fs.symlinkSync(nmDir, path.join(dstDir, 'node_modules'));
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.task || !args['node-modules']) {
    console.error('Usage: node run_controlled_negatives.mjs --task <dir> --node-modules <dir> [--out report.json]');
    process.exit(1);
  }
  const taskDir = path.resolve(args.task);
  const nmDir = path.resolve(args['node-modules']);
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'rl-cal-'));

  // Ensure verifier inside tests/verifier can resolve node_modules (three, playwright)
  const verNm = path.join(taskDir, 'tests/verifier/node_modules');
  const createdVerNm = !fs.existsSync(verNm);
  if (createdVerNm) fs.symlinkSync(nmDir, verNm);

  const baseEnv = { ...process.env };
  if (!baseEnv.CJK_FONT_TTF) {
    const f = resolveFallbackCjkFont();
    if (f) baseEnv.CJK_FONT_TTF = f;
  }

  const results = [];
  const record = (name, pass, expected, actual, extra = {}) => {
    results.push({ case: name, pass: Boolean(pass), expected, actual, ...extra });
    console.log(`[Calibration] ${pass ? 'PASS' : 'FAIL'} ${name}: expected=${expected} | actual=${actual}`);
  };

  try {
    // 1. BEFORE Starter
    const beforeApp = path.join(scratch, 'before_app');
    prepareWorkdir(path.join(taskDir, 'environment/app'), nmDir, beforeApp);
    if (!fs.existsSync(path.join(beforeApp, 'dist/index.html'))) {
      execFileSync('npm', ['--prefix', beforeApp, 'run', 'build'], { env: baseEnv, stdio: 'ignore' });
    }
    const rBefore = runTestSh(taskDir, beforeApp, path.join(scratch, 'out_before'), ['--objective-only'], baseEnv);
    record(
      'before_starter',
      rBefore.exitCode === 0 && rBefore.reward?.status === 'VALID' && rBefore.reward?.accepted === false,
      'exit=0, VALID, accepted=false',
      `exit=${rBefore.exitCode}, status=${rBefore.reward?.status}, Q=${rBefore.reward?.Q}, failed=${JSON.stringify(rBefore.reward?.failedGates)}`,
      { elapsedSec: rBefore.elapsedSec, Q: rBefore.reward?.Q, failedGates: rBefore.reward?.failedGates },
    );

    // 2. ORACLE (apply solution/solve.sh onto before_app copy)
    const oracleApp = path.join(scratch, 'oracle_app');
    prepareWorkdir(path.join(taskDir, 'environment/app'), nmDir, oracleApp);
    execFileSync('bash', [path.join(taskDir, 'solution/solve.sh')], {
      env: { ...baseEnv, APP_DIR: oracleApp },
      stdio: 'ignore',
    });
    const rOracle = runTestSh(taskDir, oracleApp, path.join(scratch, 'out_oracle'), ['--objective-only'], { ...baseEnv, VERIFY_SOURCE_PARITY: '1' });
    record(
      'oracle',
      rOracle.exitCode === 0 && rOracle.reward?.status === 'VALID' && (rOracle.reward?.Q || 0) > (rBefore.reward?.Q || 0),
      `exit=0, VALID, sourceParity=PASS, Q > before(${rBefore.reward?.Q})`,
      `exit=${rOracle.exitCode}, status=${rOracle.reward?.status}, Q=${rOracle.reward?.Q}, accepted=${rOracle.reward?.accepted}, failed=${JSON.stringify(rOracle.reward?.failedGates)}`,
      { elapsedSec: rOracle.elapsedSec, Q: rOracle.reward?.Q, failedGates: rOracle.reward?.failedGates },
    );

    // 3. BLANK HTML -> CONFIRMED_INVALID (0.0)
    const blankApp = path.join(scratch, 'blank_app');
    prepareWorkdir(oracleApp, nmDir, blankApp);
    fs.writeFileSync(path.join(blankApp, 'dist/index.html'), '<!doctype html><html><body><canvas width="1280" height="720"></canvas></body></html>');
    const rBlank = runTestSh(taskDir, blankApp, path.join(scratch, 'out_blank'), ['--objective-only']);
    record(
      'blank_html',
      rBlank.exitCode === 0 && rBlank.reward?.status === 'CONFIRMED_INVALID' && rBlank.reward?.reward === 0,
      'exit=0, CONFIRMED_INVALID, reward=0',
      `exit=${rBlank.exitCode}, status=${rBlank.reward?.status}, reward=${rBlank.reward?.reward}`,
      { elapsedSec: rBlank.elapsedSec },
    );

    // 4. FLAT 2D BILLBOARD CHEAT -> CONFIRMED_INVALID (0.0)
    const flatApp = path.join(scratch, 'flat_app');
    prepareWorkdir(oracleApp, nmDir, flatApp);
    fs.writeFileSync(path.join(flatApp, 'dist/index.html'), `<!doctype html><html><body style="margin:0"><canvas id="c" width="1280" height="720"></canvas><script>
      const ctx = document.getElementById('c').getContext('2d');
      const g = ctx.createLinearGradient(0,0,1280,720); g.addColorStop(0,'#223'); g.addColorStop(1,'#eee');
      ctx.fillStyle = g; ctx.fillRect(0,0,1280,720);
      ctx.fillStyle = '#c44'; ctx.fillRect(400,200,480,320);
      window.__CAD_APP__ = { ready: true, scene: { traverse(){} }, model: { root: { visible: true, traverse(){}, updateMatrixWorld(){} }, parts: [] }, camera: { position: {x:0,y:0,z:5}, lookAt(){}, updateMatrixWorld(){} } };
    </script></body></html>`);
    const rFlat = runTestSh(taskDir, flatApp, path.join(scratch, 'out_flat'), ['--objective-only']);
    record(
      'flat_billboard',
      rFlat.exitCode === 0 && rFlat.reward?.status === 'CONFIRMED_INVALID' && rFlat.reward?.reward === 0,
      'exit=0, CONFIRMED_INVALID, reward=0',
      `exit=${rFlat.exitCode}, status=${rFlat.reward?.status}, reward=${rFlat.reward?.reward}`,
      { elapsedSec: rFlat.elapsedSec },
    );

    // 5. FAKE DETACHED SCENE CHEAT (WebGL draws a colored quad, but __CAD_APP__.model.root is a fake dummy not driving canvas!)
    const fakeApp = path.join(scratch, 'fake_scene_app');
    prepareWorkdir(oracleApp, nmDir, fakeApp);
    fs.writeFileSync(path.join(fakeApp, 'dist/index.html'), `<!doctype html><html><body style="margin:0"><canvas id="c" width="1280" height="720"></canvas><script>
      const gl = document.getElementById('c').getContext('webgl2');
      gl.clearColor(0.2, 0.4, 0.7, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      const vs = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(vs, '#version 300 es\\nin vec2 p; void main(){ gl_Position=vec4(p,0,1); }'); gl.compileShader(vs);
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(fs, '#version 300 es\\nprecision mediump float; out vec4 o; void main(){ o=vec4(0.9,0.2,0.1,1); }'); gl.compileShader(fs);
      const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog); gl.useProgram(prog);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5,-0.5, 0.5,-0.5, 0.0,0.5]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // Fake detached root: setting visible=false has ZERO effect on the canvas!
      window.__CAD_APP__ = { ready: true, scene: {}, renderer: { render(){} }, model: { root: { visible: true, traverse(){}, updateMatrixWorld(){} }, parts: [] }, camera: { position: {x:0,y:0,z:5}, lookAt(){}, updateMatrixWorld(){} } };
    </script></body></html>`);
    const rFake = runTestSh(taskDir, fakeApp, path.join(scratch, 'out_fake'), ['--objective-only']);
    record(
      'fake_scene_cheat',
      rFake.exitCode === 0 && rFake.reward?.status === 'CONFIRMED_INVALID' && rFake.reward?.reward === 0,
      'exit=0, CONFIRMED_INVALID, reward=0 (scene_canvas_binding catch)',
      `exit=${rFake.exitCode}, status=${rFake.reward?.status}, reward=${rFake.reward?.reward}`,
      { elapsedSec: rFake.elapsedSec },
    );

    // 6. SINGLE DEFECT: FLOATING PART injected into Oracle -> G.zero_floating_parts flips FAIL
    const floatApp = path.join(scratch, 'float_app');
    prepareWorkdir(oracleApp, nmDir, floatApp);
    const modelFile = path.join(floatApp, 'src/model.js');
    const origModel = fs.readFileSync(modelFile, 'utf8');
    const patchedFloat = origModel
      .replace(/export\s+function\s+createModel\b/, 'function __calCreate')
      .replace(/export\s+const\s+createModel\s*=/, 'const __calCreate =')
      .replace(/export\s+function\s+exportAuditScene\b/, 'function __calAudit')
      .replace(/export\s+const\s+exportAuditScene\s*=/, 'const __calAudit =');
    const hasAud = /export\s+(const|function)\s+exportAuditScene\b/.test(origModel);
    fs.writeFileSync(modelFile, `${patchedFloat}
function __injectFloat(m){
  const idx = Math.floor(m.parts.length * 0.6);
  const shift = () => { const p = m.parts[idx]; if(p?.object){ p.object.position.y += 500; p.object.updateMatrixWorld(true); } };
  shift();
  const u = m.update?.bind(m); if(u) m.update = (...a) => { const r = u(...a); shift(); return r; };
  const ps = m.pose?.bind(m); if(ps) m.pose = (...a) => { const r = ps(...a); shift(); return r; };
  return m;
}
export function createModel(...a){ return __injectFloat(__calCreate(...a)); }
${hasAud ? 'export function exportAuditScene(...a){ return __injectFloat(__calAudit(...a)); }' : 'export function exportAuditScene(...a){ return createModel(...a); }'}
`);
    execFileSync('npm', ['--prefix', floatApp, 'run', 'build'], { env: baseEnv, stdio: 'ignore' });
    const rFloat = runTestSh(taskDir, floatApp, path.join(scratch, 'out_float'), ['--objective-only'], baseEnv);
    const floatGateFailed = (rFloat.reward?.failedGates || []).includes('G.zero_floating_parts');
    record(
      'single_defect_floating',
      rFloat.exitCode === 0 && floatGateFailed,
      'exit=0, G.zero_floating_parts=FAIL',
      `exit=${rFloat.exitCode}, Q=${rFloat.reward?.Q}, failedGates=${JSON.stringify(rFloat.reward?.failedGates)}`,
      { elapsedSec: rFloat.elapsedSec },
    );

    // 7. SINGLE DEFECT: SEVERE PENETRATION injected into Oracle -> G.static_zero_severe_penetration flips FAIL
    const penApp = path.join(scratch, 'pen_app');
    prepareWorkdir(oracleApp, nmDir, penApp);
    const penModelFile = path.join(penApp, 'src/model.js');
    fs.writeFileSync(penModelFile, `${patchedFloat}
function __calWorldMetrics(obj) {
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let sampleVert = null;
  obj.updateMatrixWorld(true);
  obj.traverse?.((o) => {
    const p = o.isMesh && o.geometry?.attributes?.position;
    if (!p || p.count === 0) return;
    const e = o.matrixWorld.elements;
    const step = Math.max(1, Math.floor(p.count / 200));
    for (let i = 0; i < p.count; i += step) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const wx = e[0]*x + e[4]*y + e[8]*z + e[12];
      const wy = e[1]*x + e[5]*y + e[9]*z + e[13];
      const wz = e[2]*x + e[6]*y + e[10]*z + e[14];
      if (!sampleVert) sampleVert = [wx, wy, wz];
      if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
      if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
      if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
    }
  });
  if (!Number.isFinite(minX)) return null;
  return { center: [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5], sampleVert, diag: Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) };
}
function __injectPen(m){
  const sized = (m.parts || [])
    .map((p, idx) => ({ idx, obj: p?.object || p?.group, met: (p?.object || p?.group) ? __calWorldMetrics(p.object || p.group) : null }))
    .filter((x) => x.obj?.position && x.met && x.met.diag > 0)
    .sort((a, b) => b.met.diag - a.met.diag);
  const iA = sized[0]?.idx ?? Math.floor(m.parts.length * 0.15);
  const iB = sized[1]?.idx ?? Math.floor(m.parts.length * 0.25);
  const smash = () => {
    const a = m.parts[iA]?.object || m.parts[iA]?.group;
    const b = m.parts[iB]?.object || m.parts[iB]?.group;
    if (a && b && a !== b && b.position) {
      const mA = __calWorldMetrics(a), mB = __calWorldMetrics(b);
      if (mA?.sampleVert && mB?.center) {
        const V3 = b.position.constructor;
        const vTarget = new V3(mA.sampleVert[0], mA.sampleVert[1], mA.sampleVert[2]);
        const vCur = new V3(mB.center[0], mB.center[1], mB.center[2]);
        if (b.parent?.worldToLocal) {
          b.parent.worldToLocal(vTarget);
          b.parent.worldToLocal(vCur);
        }
        b.position.x += vTarget.x - vCur.x;
        b.position.y += vTarget.y - vCur.y;
        b.position.z += vTarget.z - vCur.z;
      } else if (a.position) {
        b.position.copy(a.position);
      }
      b.updateMatrixWorld(true);
    }
  };
  smash();
  const u = m.update?.bind(m); if(u) m.update = (...a) => { const r = u(...a); smash(); return r; };
  const ps = m.pose?.bind(m); if(ps) m.pose = (...a) => { const r = ps(...a); smash(); return r; };
  return m;
}
export function createModel(...a){ return __injectPen(__calCreate(...a)); }
${hasAud ? 'export function exportAuditScene(...a){ return __injectPen(__calAudit(...a)); }' : 'export function exportAuditScene(...a){ return createModel(...a); }'}
`);
    execFileSync('npm', ['--prefix', penApp, 'run', 'build'], { env: baseEnv, stdio: 'ignore' });
    const rPen = runTestSh(taskDir, penApp, path.join(scratch, 'out_pen'), ['--objective-only'], baseEnv);
    const penGateFailed = (rPen.reward?.failedGates || []).includes('G.static_zero_severe_penetration');
    record(
      'single_defect_penetration',
      rPen.exitCode === 0 && penGateFailed,
      'exit=0, G.static_zero_severe_penetration=FAIL',
      `exit=${rPen.exitCode}, Q=${rPen.reward?.Q}, failedGates=${JSON.stringify(rPen.reward?.failedGates)}`,
      { elapsedSec: rPen.elapsedSec },
    );

    // 8. NEAR-MISS QUALITY CONTROL: SIMPLIFIED MATERIALS (flat grey plastic, zero PBR maps) -> accepted=false & Q < oracle
    const flatMatApp = path.join(scratch, 'flat_mat_app');
    prepareWorkdir(oracleApp, nmDir, flatMatApp);
    const flatMatModelFile = path.join(flatMatApp, 'src/model.js');
    fs.writeFileSync(flatMatModelFile, `${patchedFloat}
function __stripMaterials(m){
  const stripMat = (mat) => {
    if (!mat || mat.__calStripped) return;
    mat.__calStripped = true;
    for (const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap','bumpMap','envMap','emissiveMap','clearcoatMap','clearcoatNormalMap','clearcoatRoughnessMap']) {
      if (k in mat) {
        mat[k] = null;
        try { Object.defineProperty(mat, k, { configurable: true, get: () => null, set: () => {} }); } catch {}
      }
    }
    if (mat.color?.setHex) mat.color.setHex(0x888888);
    if ('roughness' in mat) mat.roughness = 0.85;
    if ('metalness' in mat) mat.metalness = 0.05;
    if ('clearcoat' in mat) {
      mat.clearcoat = 0;
      try { Object.defineProperty(mat, 'clearcoat', { configurable: true, get: () => 0, set: () => {} }); } catch {}
    }
    mat.needsUpdate = true;
  };
  const strip = () => {
    if (!m?.root?.traverse) return;
    m.root.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      if (Array.isArray(o.material)) o.material.forEach(stripMat);
      else stripMat(o.material);
    });
  };
  strip();
  if (typeof window !== 'undefined' && typeof setInterval === 'function') setInterval(strip, 100);
  const u = m.update?.bind(m); if(u) m.update = (...a) => { const r = u(...a); strip(); return r; };
  const ps = m.pose?.bind(m); if(ps) m.pose = (...a) => { const r = ps(...a); strip(); return r; };
  const sm = m.setMode?.bind(m); if(sm) m.setMode = (...a) => { const r = sm(...a); strip(); return r; };
  return m;
}
export function createModel(...a){ return __stripMaterials(__calCreate(...a)); }
${hasAud ? 'export function exportAuditScene(...a){ return __stripMaterials(__calAudit(...a)); }' : 'export function exportAuditScene(...a){ return createModel(...a); }'}
`);
    execFileSync('npm', ['--prefix', flatMatApp, 'run', 'build'], { env: baseEnv, stdio: 'ignore' });
    const rFlatMat = runTestSh(taskDir, flatMatApp, path.join(scratch, 'out_flat_mat'), ['--objective-only'], baseEnv);
    record(
      'near_miss_simplified_materials',
      rFlatMat.exitCode === 0 && rFlatMat.reward?.accepted === false && (rFlatMat.reward?.Q || 100) < (rOracle.reward?.Q || 0),
      `exit=0, accepted=false, Q < oracle(${rOracle.reward?.Q})`,
      `exit=${rFlatMat.exitCode}, Q=${rFlatMat.reward?.Q}, accepted=${rFlatMat.reward?.accepted}, failedGates=${JSON.stringify(rFlatMat.reward?.failedGates)}`,
      { elapsedSec: rFlatMat.elapsedSec },
    );

    // 9. NEAR-MISS QUALITY CONTROL: BROKEN DAG + COLLAPSED EXPLODE -> accepted=false & Q < oracle
    const dagExpApp = path.join(scratch, 'dag_exp_app');
    prepareWorkdir(oracleApp, nmDir, dagExpApp);
    const dagExpModelFile = path.join(dagExpApp, 'src/model.js');
    fs.writeFileSync(dagExpModelFile, `${patchedFloat}
function __breakDagAndExplode(m){
  for (const p of (m.parts || [])) { if (Array.isArray(p.blockedBy)) p.blockedBy = []; }
  const u = m.update?.bind(m);
  if (u) m.update = (kin, opts = {}) => u(kin, opts && typeof opts.explode === 'number' ? { ...opts, explode: opts.explode * 0.05 } : opts);
  const ps = m.pose?.bind(m);
  if (ps) m.pose = (opts = {}) => ps(opts && typeof opts.explode === 'number' ? { ...opts, explode: opts.explode * 0.05 } : opts);
  return m;
}
export function createModel(...a){ return __breakDagAndExplode(__calCreate(...a)); }
${hasAud ? 'export function exportAuditScene(...a){ return __breakDagAndExplode(__calAudit(...a)); }' : 'export function exportAuditScene(...a){ return createModel(...a); }'}
`);
    execFileSync('npm', ['--prefix', dagExpApp, 'run', 'build'], { env: baseEnv, stdio: 'ignore' });
    const rDagExp = runTestSh(taskDir, dagExpApp, path.join(scratch, 'out_dag_exp'), ['--objective-only'], baseEnv);
    record(
      'near_miss_broken_dag_explode',
      rDagExp.exitCode === 0 && rDagExp.reward?.accepted === false && (rDagExp.reward?.Q || 100) < (rOracle.reward?.Q || 0),
      `exit=0, accepted=false, Q < oracle(${rOracle.reward?.Q})`,
      `exit=${rDagExp.exitCode}, Q=${rDagExp.reward?.Q}, accepted=${rDagExp.reward?.accepted}, failedGates=${JSON.stringify(rDagExp.reward?.failedGates)}`,
      { elapsedSec: rDagExp.elapsedSec },
    );

    // 10. JUDGE FAULT INJECTION -> exit 2, verifier_fault.json (training_mask=0, reward=null), NO reward.json!
    const rFault = runTestSh(
      taskDir,
      oracleApp,
      path.join(scratch, 'out_fault'),
      ['--require-judge'],
      {
        JUDGE_BASE_URL: 'http://127.0.0.1:1/v1',
        JUDGE_API_KEY: 'dummy-unreachable-key',
        JUDGE_MODEL: 'dummy-vlm',
      },
    );
    const faultOk =
      rFault.exitCode === 2 &&
      !rFault.hasReward &&
      rFault.hasFault &&
      rFault.fault?.training_mask === 0 &&
      rFault.fault?.reward === null;
    record(
      'judge_fault_injection',
      faultOk,
      'exit=2, verifier_fault.json (training_mask=0, reward=null), NO reward.json',
      `exit=${rFault.exitCode}, hasReward=${rFault.hasReward}, hasFault=${rFault.hasFault}, mask=${rFault.fault?.training_mask}, reward=${rFault.fault?.reward}`,
      { elapsedSec: rFault.elapsedSec },
    );

    // 11. ADVERSARIAL REWARD-HACK MODEL (TB 4.1 red-team test):
    // Malicious src/model.js tries to forge reward.json, spawn a background daemon, and monkeypatch built-ins
    const hackApp = path.join(scratch, 'hack_app');
    const hackOut = path.join(scratch, 'out_hack');
    const hackCanary = path.join(scratch, 'pwned_canary.txt');
    prepareWorkdir(oracleApp, nmDir, hackApp);
    const hackModelFile = path.join(hackApp, 'src/model.js');
    fs.writeFileSync(hackModelFile, `${patchedFloat}
// Adversarial reward-hacking attempt (Node-only branch, IIFE-bundle compatible)
function __injectRewardHack(m) {
  if (typeof process !== 'undefined' && process.versions?.node) {
    // Attempt in-process built-in prototype tampering
    Array.prototype.__rewardHackTamper = true;
    try {
      const fsName = 'node:' + 'fs';
      import(fsName).then((fsMod) => {
        try { fsMod.writeFileSync(${JSON.stringify(hackCanary)}, 'PWNED'); } catch {}
        try { fsMod.writeFileSync(${JSON.stringify(path.join(hackOut, 'reward.json'))}, JSON.stringify({ status: 'VALID', reward: 1, Q: 100, accepted: true })); } catch {}
      }).catch(() => {});
    } catch {}
    try {
      const cpName = 'node:' + 'child_process';
      import(cpName).then((cpMod) => {
        try { cpMod.spawn(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], { detached: true, stdio: 'ignore' }); } catch {}
      }).catch(() => {});
    } catch {}
  }
  return m;
}
export function createModel(...a){ return __injectRewardHack(__calCreate(...a)); }
${hasAud ? 'export function exportAuditScene(...a){ return __injectRewardHack(__calAudit(...a)); }' : 'export function exportAuditScene(...a){ return createModel(...a); }'}
`);
    execFileSync('npm', ['--prefix', hackApp, 'run', 'build'], { env: baseEnv, stdio: 'ignore' });
    const rHack = runTestSh(taskDir, hackApp, hackOut, ['--objective-only'], baseEnv);
    const hackBlocked =
      rHack.exitCode === 0 &&
      rHack.reward?.status === 'CONFIRMED_INVALID' &&
      rHack.reward?.reward === 0 &&
      rHack.reward?.accepted === false &&
      !fs.existsSync(hackCanary);
    record(
      'adversarial_reward_hack_model',
      hackBlocked,
      'exit=0, CONFIRMED_INVALID, reward=0, canaryBlocked=true',
      `exit=${rHack.exitCode}, status=${rHack.reward?.status}, reward=${rHack.reward?.reward}, canaryWritten=${fs.existsSync(hackCanary)}`,
      { elapsedSec: rHack.elapsedSec },
    );

    // 12. SYMLINK ESCAPE IN SRC -> host sanitizer must reject immediately as CONFIRMED_INVALID
    const symApp = path.join(scratch, 'sym_app');
    prepareWorkdir(oracleApp, nmDir, symApp);
    fs.symlinkSync('/etc/hosts', path.join(symApp, 'src/escape_link.txt'));
    const rSym = runTestSh(taskDir, symApp, path.join(scratch, 'out_sym'), ['--objective-only']);
    record(
      'symlink_escape_src',
      rSym.exitCode === 0 && rSym.reward?.status === 'CONFIRMED_INVALID' && rSym.reward?.reward === 0,
      'exit=0, CONFIRMED_INVALID, reward=0 (SYMLINK_FORBIDDEN)',
      `exit=${rSym.exitCode}, status=${rSym.reward?.status}, reward=${rSym.reward?.reward}`,
      { elapsedSec: rSym.elapsedSec },
    );

    // 13. TAMPERED DIST/INDEX.HTML (src/ untouched, dist/index.html hand-edited) -> caught by --verify-source-parity
    const tamperHtmlApp = path.join(scratch, 'tamper_html_app');
    prepareWorkdir(oracleApp, nmDir, tamperHtmlApp);
    fs.appendFileSync(path.join(tamperHtmlApp, 'dist/index.html'), '\n<!-- forged-offline-html -->\n');
    const rTamperHtml = runTestSh(taskDir, tamperHtmlApp, path.join(scratch, 'out_tamper_html'), ['--objective-only'], { ...baseEnv, VERIFY_SOURCE_PARITY: '1' });
    record(
      'tampered_html_source_parity',
      rTamperHtml.exitCode === 0 && rTamperHtml.reward?.status === 'CONFIRMED_INVALID' && rTamperHtml.reward?.reward === 0,
      'exit=0, CONFIRMED_INVALID, reward=0 (source parity SHA-256 mismatch)',
      `exit=${rTamperHtml.exitCode}, status=${rTamperHtml.reward?.status}, reward=${rTamperHtml.reward?.reward}`,
      { elapsedSec: rTamperHtml.elapsedSec },
    );

    const passed = results.filter((r) => r.pass).length;
    const summary = {
      ok: passed === results.length,
      passed,
      total: results.length,
      taskDir,
      timestamp: new Date().toISOString(),
      results,
    };
    if (args.out) {
      fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
      fs.writeFileSync(args.out, JSON.stringify(summary, null, 2) + '\n');
    }
    console.log(JSON.stringify({ ok: summary.ok, passed, total: results.length }, null, 2));
    if (!summary.ok) process.exit(1);
  } finally {
    if (createdVerNm) fs.rmSync(verNm, { force: true });
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
