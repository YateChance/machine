import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildQwenBatch, validateQwenBatch } from '../scripts/build_qwen_batch.mjs';

const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKSPACE = path.resolve(SKILL_DIR, '../../..');
const VERIFIER_DIR = path.join(WORKSPACE, 'tools/mech-verifier');
const RL_ENV_DIR = path.join(VERIFIER_DIR, 'rl_env');
const PROFILES_DIR = path.join(WORKSPACE, '.agents/skills/mechanical-assembly-cad/profiles');

function makeSyntheticProject(dir) {
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
    name: 'synthetic-mech-cad',
    type: 'module',
    scripts: { build: 'node scripts/build.mjs' },
  }, null, 2));
  fs.writeFileSync(path.join(dir, 'package-lock.json'), JSON.stringify({ name: 'synthetic-mech-cad', lockfileVersion: 3 }, null, 2));
  fs.writeFileSync(path.join(dir, 'scripts/build.mjs'), `
import fs from 'node:fs';
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', '<!doctype html><html><body>stub</body></html>');
`);
  fs.writeFileSync(path.join(dir, 'src/model.js'), `
export function createModel() {
  const parts = Array.from({ length: 12 }, (_, i) => ({
    id: 'part_' + i,
    pn: 'PN-' + i,
    object: { position: { x: i * 10, y: 0, z: 0, copy(o){ this.x=o.x; this.y=o.y; this.z=o.z; } }, updateMatrixWorld(){} },
    blockedBy: i > 0 ? ['part_' + (i - 1)] : [],
  }));
  return { root: {}, parts, update() {}, pose() {} };
}
export function exportAuditScene() { return createModel(); }
`);
  fs.writeFileSync(path.join(dir, 'src/main.js'), `import { createModel } from './model.js'; createModel();`);
}

test('skill layout, frontmatter, references, templates and executable bits', () => {
  const required = [
    'SKILL.md',
    'references/delivery-channels.md',
    'references/verifier-and-rubric.md',
    'references/task-modes-and-calibration.md',
    'templates/provenance.md.tmpl',
    'templates/docker_selftest.sh',
    'scripts/build_qwen_batch.mjs',
  ];
  for (const rel of required) {
    const p = path.join(SKILL_DIR, rel);
    assert.ok(fs.existsSync(p), `Missing required skill file: ${rel}`);
  }
  const skillMd = fs.readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8');
  assert.match(skillMd, /^---\nname: mechanical-rl-env-building\n/);
  assert.match(skillMd, /10\/90/);
  assert.match(skillMd, /platform_v2/);
  assert.match(skillMd, /greenfield/);

  const selftestMode = fs.statSync(path.join(SKILL_DIR, 'templates/docker_selftest.sh')).mode;
  assert.ok((selftestMode & 0o111) !== 0, 'docker_selftest.sh must be executable');
});

test('mech-verifier 10/90 rubric validation & Dual-BVH self-test pass', async () => {
  const { validateRubric } = await import(path.join(VERIFIER_DIR, 'score_assembly.mjs'));
  const rubric = JSON.parse(fs.readFileSync(path.join(VERIFIER_DIR, 'mech_rubric_v3.json'), 'utf8'));
  assert.doesNotThrow(() => validateRubric(rubric));

  const out = execFileSync(process.execPath, [path.join(VERIFIER_DIR, 'audit_assembly.mjs'), '--self-test'], {
    encoding: 'utf8',
    timeout: 60_000,
  });
  assert.match(out, /SELF-TEST PASSED/);
});

test('build_rl_task supports repair & greenfield modes across platform_v2, qwen, lab_v1 and passes hygiene', async () => {
  const { checkTaskHygiene } = await import(path.join(RL_ENV_DIR, 'check_task_hygiene.mjs'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mech-rl-skill-test-'));
  try {
    const proj = path.join(tmp, 'proj');
    makeSyntheticProject(proj);

    // 1. platform_v2 + repair
    const taskP2 = path.join(tmp, 'task_p2_repair');
    execFileSync(process.execPath, [
      path.join(RL_ENV_DIR, 'build_rl_task.mjs'),
      '--project', proj,
      '--profile', 'precision-mechanism',
      '--profiles-dir', PROFILES_DIR,
      '--task-name', 'demo-mech-repair',
      '--mode', 'repair',
      '--channel', 'platform_v2',
      '--out', taskP2,
    ], { encoding: 'utf8' });
    assert.ok(fs.existsSync(path.join(taskP2, 'provenance.md')));
    assert.ok(fs.existsSync(path.join(taskP2, 'tests/verifier/worker_sandbox.mjs')));
    const dfP2 = fs.readFileSync(path.join(taskP2, 'environment/Dockerfile'), 'utf8');
    assert.match(dfP2, /\/opt\/deps\/node_modules/);
    assert.match(dfP2, /verifier_worker/);
    assert.match(dfP2, /chown -R root:root \/app/);
    assert.match(dfP2, /chown -R agent:agent \/app\/src \/app\/dist \/app\/\.runtime/);
    const hP2 = checkTaskHygiene(taskP2);
    assert.equal(hP2.ok, true, JSON.stringify(hP2, null, 2));

    // 2. platform_v2 + greenfield + brief-refs + mount-skills (excluding RL-env authoring skills)
    const fakeRefs = path.join(tmp, 'refs');
    fs.mkdirSync(fakeRefs, { recursive: true });
    fs.writeFileSync(path.join(fakeRefs, 'hero.png'), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const fakeSkills = path.join(tmp, 'skills');
    fs.mkdirSync(path.join(fakeSkills, 'domain-skill'), { recursive: true });
    fs.mkdirSync(path.join(fakeSkills, 'mechanical-rl-env-building'), { recursive: true });
    fs.writeFileSync(path.join(fakeSkills, 'domain-skill/SKILL.md'), '# Domain Skill\n');
    fs.writeFileSync(path.join(fakeSkills, 'mechanical-rl-env-building/SKILL.md'), '# Should be excluded\n');

    const taskGF = path.join(tmp, 'task_gf');
    execFileSync(process.execPath, [
      path.join(RL_ENV_DIR, 'build_rl_task.mjs'),
      '--project', proj,
      '--profile', 'ground-vehicle',
      '--profiles-dir', PROFILES_DIR,
      '--task-name', 'demo-mech-build',
      '--mode', 'greenfield',
      '--channel', 'platform_v2',
      '--brief-refs', fakeRefs,
      '--mount-skills', fakeSkills,
      '--out', taskGF,
    ], { encoding: 'utf8' });
    assert.ok(fs.existsSync(path.join(taskGF, 'environment/brief/spec.md')));
    assert.ok(fs.existsSync(path.join(taskGF, 'environment/brief/references/hero.png')));
    assert.ok(fs.existsSync(path.join(taskGF, 'environment/skills/domain-skill/SKILL.md')));
    assert.equal(fs.existsSync(path.join(taskGF, 'environment/skills/mechanical-rl-env-building')), false);
    assert.match(fs.readFileSync(path.join(taskGF, 'environment/app/src/model.js'), 'utf8'), /starter_base_plate/);
    const hGF = checkTaskHygiene(taskGF);
    assert.equal(hGF.ok, true, JSON.stringify(hGF, null, 2));

    // 3. lab_v1 channel check (USER root + reward_type binary)
    const taskLab = path.join(tmp, 'task_lab');
    execFileSync(process.execPath, [
      path.join(RL_ENV_DIR, 'build_rl_task.mjs'),
      '--project', proj,
      '--profile', 'appliance-thermal',
      '--profiles-dir', PROFILES_DIR,
      '--task-name', 'demo-lab-repair',
      '--mode', 'repair',
      '--channel', 'lab_v1',
      '--out', taskLab,
    ], { encoding: 'utf8' });
    assert.match(fs.readFileSync(path.join(taskLab, 'task.toml'), 'utf8'), /reward_type = "binary"/);
    assert.match(fs.readFileSync(path.join(taskLab, 'environment/Dockerfile'), 'utf8'), /USER root\s*$/);
    assert.equal(checkTaskHygiene(taskLab).ok, true);

    // 4. qwen channel + batch builder check (2026-11-21 delivered schema; task name must never contain channel id)
    const taskQwen = path.join(tmp, 'task_batch');
    execFileSync(process.execPath, [
      path.join(RL_ENV_DIR, 'build_rl_task.mjs'),
      '--project', proj,
      '--profile', 'spacecraft-starship',
      '--profiles-dir', PROFILES_DIR,
      '--task-name', 'demo-starship-repair',
      '--mode', 'repair',
      '--channel', 'qwen',
      '--out', taskQwen,
    ], { encoding: 'utf8' });
    assert.ok(fs.existsSync(path.join(taskQwen, 'runtime_policy.json')));
    assert.ok(fs.existsSync(path.join(taskQwen, 'runner/reset.sh')));
    assert.match(fs.readFileSync(path.join(taskQwen, 'task.toml'), 'utf8'), /\[metadata\]\nversion = "1\.0\.0"/);
    assert.doesNotMatch(fs.readFileSync(path.join(taskQwen, 'instruction.md'), 'utf8'), /training_mask/);
    const hQwen = checkTaskHygiene(taskQwen);
    assert.equal(hQwen.ok, true, JSON.stringify(hQwen, null, 2));

    const batchOut = path.join(tmp, 'qwen_batch');
    const batchRes = buildQwenBatch({
      batchId: 'test-batch-01',
      taskDirs: [taskQwen, taskGF],
      outDir: batchOut,
    });
    assert.equal(batchRes.ok, true);
    assert.equal(batchRes.taskCount, 2);
    assert.ok(fs.existsSync(path.join(batchOut, 'README.md')));

    const valRes = validateQwenBatch(batchOut);
    assert.equal(valRes.ok, true, JSON.stringify(valRes, null, 2));

    const metaLines = fs.readFileSync(path.join(batchOut, 'meta.jsonl'), 'utf8').trim().split('\n');
    assert.equal(metaLines.length, 2);
    for (const line of metaLines) {
      const entry = JSON.parse(line);
      assert.equal(entry.status, 'submitted');
      assert.ok(entry.task_dir.startsWith('tasks/') && entry.task_dir.endsWith('/'));
      assert.equal(Object.keys(entry.files).length, 10);
      assert.ok(Array.isArray(entry.files.deps_lock));
      const run1 = JSON.parse(fs.readFileSync(path.join(batchOut, entry.records.run), 'utf8'));
      assert.equal(run1.status, 'NOT_EXECUTED');
      assert.equal(run1.image_id, null);
      assert.ok(fs.existsSync(path.join(batchOut, entry.task_dir, 'records/runs/run_0004/run.json')));
      assert.ok(fs.existsSync(path.join(batchOut, entry.task_dir, 'regression/cases.json')));
      assert.ok(fs.existsSync(path.join(batchOut, entry.task_dir, 'tests/records/reference_grades.json')));
    }
    const batchMeta = JSON.parse(fs.readFileSync(path.join(batchOut, 'batch.json'), 'utf8'));
    assert.equal(batchMeta.task_count, 2);
    assert.equal(batchMeta.accepted_count, null);
    assert.equal(batchMeta.freeze.version, '1.0.0');
    assert.equal(batchMeta.reports.quality, 'reports/quality_report.md');
    assert.ok(fs.existsSync(path.join(batchOut, 'MANIFEST.sha256')));

    // 5. Hygiene gate must reject local-path leaks AND draft/rl_* contamination
    fs.appendFileSync(path.join(taskP2, 'instruction.md'), '\nLeak test: /Users/wens/secret and rl_role\n');
    const hBad = checkTaskHygiene(taskP2);
    assert.equal(hBad.ok, false);
    assert.equal(hBad.checks.find((c) => c.name === 'clean_public_text')?.ok, false);
    assert.equal(hBad.checks.find((c) => c.name === 'clean_no_draft_caveats')?.ok, false);

    // 6. package_harbor.sh end-to-end tar.gz packaging on clean greenfield task
    const tarOut = path.join(tmp, 'demo-mech-build-harbor.tar.gz');
    const pkgOut = execFileSync('bash', [path.join(RL_ENV_DIR, 'package_harbor.sh'), taskGF, tarOut], { encoding: 'utf8' });
    assert.ok(fs.existsSync(tarOut));
    assert.match(pkgOut, /"sha256":/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('worker_sandbox enforces TB 4.1-grade isolation, symlink/nested-deps sanitization, and sealed HMAC integrity', async () => {
  const {
    createSealedNonce,
    computeReportHmac,
    runSandboxedNodeWorker,
    sanitizeSourceTree,
    SecuritySanitizationError,
    verifySealedEnvelope,
  } = await import(path.join(VERIFIER_DIR, 'worker_sandbox.mjs'));

  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mech-sandbox-test-')));
  try {
    // 1. Symlink rejection inside untrusted src/
    const symSrc = path.join(tmp, 'sym_src');
    fs.mkdirSync(symSrc, { recursive: true });
    fs.symlinkSync('/etc/hosts', path.join(symSrc, 'leak.js'));
    assert.throws(
      () => sanitizeSourceTree(symSrc, path.join(tmp, 'sym_dst')),
      (err) => err instanceof SecuritySanitizationError && err.code === 'SYMLINK_FORBIDDEN',
    );

    // 2. Nested src/node_modules dependency hijack rejection
    const nmSrc = path.join(tmp, 'nm_src');
    fs.mkdirSync(path.join(nmSrc, 'node_modules/three'), { recursive: true });
    fs.writeFileSync(path.join(nmSrc, 'node_modules/three/index.js'), 'export default {};');
    assert.throws(
      () => sanitizeSourceTree(nmSrc, path.join(tmp, 'nm_dst')),
      (err) => err instanceof SecuritySanitizationError && err.code === 'NESTED_NODE_MODULES_FORBIDDEN',
    );

    // 3. Node --permission worker blocks secret reads, forbidden writes, child_process, and env leakage
    const secretFile = path.join(tmp, 'secret_tests.txt');
    const forbiddenWrite = path.join(tmp, 'reward.json');
    const workerDir = path.join(tmp, 'worker_dir');
    const outDir = path.join(tmp, 'worker_out');
    const outFile = path.join(outDir, 'result.json');
    fs.mkdirSync(workerDir, { recursive: true });
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(secretFile, 'HIDDEN_ANSWER');
    fs.writeFileSync(path.join(workerDir, 'probe.mjs'), `
import fs from 'node:fs';
let readSecret = false, wroteReward = false, spawnedChild = false;
try { fs.readFileSync(${JSON.stringify(secretFile)}, 'utf8'); readSecret = true; } catch {}
try { fs.writeFileSync(${JSON.stringify(forbiddenWrite)}, '{"reward":1}'); wroteReward = true; } catch {}
try { const cp = await import('node:child_process'); cp.execSync('echo pwn'); spawnedChild = true; } catch {}
fs.writeFileSync(${JSON.stringify(outFile)}, JSON.stringify({
  readSecret,
  wroteReward,
  spawnedChild,
  sawJudgeKey: Boolean(process.env.JUDGE_API_KEY),
}));
`);
    const prevKey = process.env.JUDGE_API_KEY;
    process.env.JUDGE_API_KEY = 'sk-super-secret-judge-key';
    let res;
    try {
      res = await runSandboxedNodeWorker({
        scriptPath: path.join(workerDir, 'probe.mjs'),
        cwd: workerDir,
        readPaths: [workerDir],
        writePaths: [outDir],
        allowChildProcess: false,
      });
    } finally {
      if (prevKey === undefined) delete process.env.JUDGE_API_KEY;
      else process.env.JUDGE_API_KEY = prevKey;
    }
    assert.equal(res.status, 0, res.stderr);
    assert.equal(res.permissionModelUsed, true);
    const probe = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    assert.deepEqual(probe, { readSecret: false, wroteReward: false, spawnedChild: false, sawJudgeKey: false });
    assert.equal(fs.existsSync(forbiddenWrite), false);

    // 4. Sealed HMAC envelope verification accepts valid signature & rejects forged payload
    const nonce = createSealedNonce();
    const payloadJson = JSON.stringify({ ok: true, collisions: 0 });
    const validRaw = JSON.stringify({ sealedEnvelope: true, payloadJson, hmac: computeReportHmac(nonce, payloadJson) });
    assert.equal(verifySealedEnvelope(validRaw, nonce).ok, true);
    const forgedRaw = JSON.stringify({ sealedEnvelope: true, payloadJson, hmac: '0'.repeat(64) });
    assert.equal(verifySealedEnvelope(forgedRaw, nonce).ok, false);

    // 5. audit_assembly.mjs --sealed-nonce-stdin:
    //    (a) clean minimal model emits a valid HMAC-verified sealed envelope
    //    (b) malicious prototype tampering triggers TAMPER_DETECTED and emits NO envelope
    const makeAuditableProj = (dir, extraCode = '') => {
      makeSyntheticProject(dir);
      fs.writeFileSync(path.join(dir, 'src/model.js'), `
function makeMesh(x) {
  const pos = new Float32Array([
    x,0,0, x+10,0,0, x+10,10,0,
    x,0,0, x+10,10,0, x,10,0,
  ]);
  return {
    isMesh: true,
    visible: true,
    name: 'm_' + x,
    matrixWorld: { elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] },
    geometry: {
      attributes: {
        position: { count: 6, getX: (i) => pos[i*3], getY: (i) => pos[i*3+1], getZ: (i) => pos[i*3+2] },
      },
      index: null,
    },
    traverse(fn) { fn(this); },
    updateMatrixWorld() {},
  };
}
export function createModel() {
  const meshes = [makeMesh(0), makeMesh(10)];
  const parts = meshes.map((m, i) => ({
    id: 'part_' + i,
    pn: 'PN-' + i,
    object: m,
    blockedBy: i > 0 ? ['part_' + (i - 1)] : [],
  }));
  const root = { updateMatrixWorld() {}, traverse(fn) { fn(this); for (const m of meshes) m.traverse(fn); } };
  return { root, parts, update() {}, pose() {} };
}
export function exportAuditScene() { return createModel(); }
${extraCode}
`);
    };

    const cleanProj = path.join(tmp, 'clean_sealed_proj');
    makeAuditableProj(cleanProj);
    const cleanOutDir = path.join(tmp, 'clean_sealed_out');
    fs.mkdirSync(cleanOutDir, { recursive: true });
    const cleanEnvFile = path.join(cleanOutDir, 'geom_envelope.json');
    const cleanNonce = createSealedNonce();
    const cleanRes = await runSandboxedNodeWorker({
      scriptPath: path.join(VERIFIER_DIR, 'audit_assembly.mjs'),
      args: [
        '--project', cleanProj,
        '--profile', 'generic-fallback',
        '--profiles-dir', PROFILES_DIR,
        '--out', cleanEnvFile,
        '--sealed-nonce-stdin',
        '--rl',
      ],
      cwd: cleanProj,
      readPaths: [cleanProj, VERIFIER_DIR, PROFILES_DIR],
      writePaths: [cleanOutDir],
      allowChildProcess: false,
      stdinData: `${cleanNonce}\n`,
    });
    assert.equal(cleanRes.status, 0, cleanRes.stderr);
    const verifiedClean = verifySealedEnvelope(fs.readFileSync(cleanEnvFile, 'utf8'), cleanNonce);
    assert.equal(verifiedClean.ok, true, verifiedClean.reason);
    assert.equal(verifiedClean.payload.geometryHealth.partCount, 2);

    const tamperProj = path.join(tmp, 'tamper_proj');
    makeAuditableProj(tamperProj, 'Array.prototype.__tamperProbe = 1;');
    const tamperOutDir = path.join(tmp, 'tamper_out');
    fs.mkdirSync(tamperOutDir, { recursive: true });
    const tamperEnvFile = path.join(tamperOutDir, 'geom_envelope.json');
    const tamperNonce = createSealedNonce();
    const tamperRes = await runSandboxedNodeWorker({
      scriptPath: path.join(VERIFIER_DIR, 'audit_assembly.mjs'),
      args: [
        '--project', tamperProj,
        '--profile', 'generic-fallback',
        '--profiles-dir', PROFILES_DIR,
        '--out', tamperEnvFile,
        '--sealed-nonce-stdin',
        '--rl',
      ],
      cwd: tamperProj,
      readPaths: [tamperProj, VERIFIER_DIR, PROFILES_DIR],
      writePaths: [tamperOutDir],
      allowChildProcess: false,
      stdinData: `${tamperNonce}\n`,
    });
    assert.notEqual(tamperRes.status, 0, 'Malicious prototype tampering must fail sealed audit');
    assert.match(tamperRes.stderr, /TAMPER_DETECTED/);
    assert.equal(fs.existsSync(tamperEnvFile), false, 'Tampered run must never emit a sealed envelope');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
