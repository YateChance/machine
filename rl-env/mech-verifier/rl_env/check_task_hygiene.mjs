/**
 * Harbor RL Task Hygiene & Integrity Validator (aligned with platform_v2 / qwen / lab_v1 gates)
 *
 * Checks:
 *   1. Required layout: task.toml, instruction.md, environment/Dockerfile, solution/solve.sh, tests/test.sh, rubric, MANIFEST.sha256
 *   2. Zero symlinks & zero junk artifacts (.DS_Store, __MACOSX, __pycache__, *.pyc, node_modules, .git, *.blend1)
 *   3. Exact SHA-256 verification of every file listed in MANIFEST.sha256 (closed file identity)
 *   4. Executable bits on solution/solve.sh, tests/test.sh (and runner/*.sh when present)
 *   5. Clean English-only public text (instruction.md, task.toml, environment/brief/**) with zero credential/local-path/internal-tool/channel leakage
 *   6. Rubric 10/90 integer weight validation
 *   7. Size budgets: non-environment/ < 10 MiB (P-Z1), total unpacked < 200 MiB (P-Z2), task.toml < 1 MiB (P-Z4)
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { validateRubric } from '../score_assembly.mjs';

function walkAll(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(base, full);
    out.push({ rel, full, entry });
    if (entry.isDirectory() && !entry.isSymbolicLink()) walkAll(full, base, out);
  }
  return out;
}

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

export function checkTaskHygiene(taskDir) {
  const root = path.resolve(taskDir);
  const checks = [];
  const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });

  for (const req of ['task.toml', 'instruction.md', 'environment/Dockerfile', 'solution/solve.sh', 'tests/test.sh', 'tests/verifier/mech_rubric_v3.json', 'MANIFEST.sha256']) {
    check(`exists:${req}`, fs.existsSync(path.join(root, req)));
  }

  const all = walkAll(root);
  const symlinks = all.filter((x) => x.entry.isSymbolicLink()).map((x) => x.rel);
  check('no_symlinks', symlinks.length === 0, symlinks.join(', '));

  // Forbidden junk / cache / build leftovers (P-S4 / S9)
  const junkRe = /(^|[\\/])(\.DS_Store|__MACOSX|__pycache__|node_modules|\.git|\.ipynb_checkpoints)($|[\\/])|\.(pyc|blend1)$/;
  const junkHits = all.filter((x) => junkRe.test(x.rel)).map((x) => x.rel);
  check('no_junk_artifacts', junkHits.length === 0, junkHits.slice(0, 10).join(', '));

  // Executable bits
  const execTargets = ['solution/solve.sh', 'tests/test.sh'];
  for (const r of ['runner/run.sh', 'runner/reset.sh', 'runner/replay_reference.sh', 'runner/grade.sh', 'regression/run_case.sh']) {
    if (fs.existsSync(path.join(root, r))) execTargets.push(r);
  }
  for (const sh of execTargets) {
    const p = path.join(root, sh);
    if (fs.existsSync(p)) {
      const mode = fs.statSync(p).mode;
      check(`executable:${sh}`, (mode & 0o111) !== 0, `mode=${mode.toString(8)}`);
    }
  }

  // Manifest closed identity
  const manifestPath = path.join(root, 'MANIFEST.sha256');
  if (fs.existsSync(manifestPath)) {
    const lines = fs.readFileSync(manifestPath, 'utf8').trim().split('\n').filter(Boolean);
    const listed = new Map();
    for (const line of lines) {
      const [hash, rel] = line.split(/\s{2,}/);
      listed.set(rel, hash);
    }
    const actualFiles = all.filter((x) => x.entry.isFile() && x.rel !== 'MANIFEST.sha256').map((x) => x.rel);
    const missing = [...listed.keys()].filter((k) => !actualFiles.includes(k));
    const extra = actualFiles.filter((k) => !listed.has(k));
    const mismatches = [];
    for (const [rel, expected] of listed) {
      const p = path.join(root, rel);
      if (fs.existsSync(p) && sha256File(p) !== expected) mismatches.push(rel);
    }
    check('manifest_closed_identity', missing.length === 0 && extra.length === 0 && mismatches.length === 0,
      `missing=${missing.length}, extra=${extra.length}, mismatches=${mismatches.length}`);
  }

  // Clean public text & English-only check (P-C4 / P-C5 / P-C6)
  const pubFiles = ['instruction.md', 'task.toml'];
  const briefDir = path.join(root, 'environment/brief');
  if (fs.existsSync(briefDir)) {
    for (const x of walkAll(briefDir, root)) {
      if (x.entry.isFile() && /\.(md|txt|json|toml)$/i.test(x.rel)) pubFiles.push(x.rel);
    }
  }
  const pubText = pubFiles.map((f) => fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f), 'utf8') : '').join('\n');
  const leakMatch = pubText.match(
    /sk-[a-zA-Z0-9]{16,}|RELAY_8082|autodl-tmp|\/Users\/|\/home\/[a-z0-9_-]+\/|\/root\/|Toolbox-free|PolyHaven|ambientCG|All-skills|GameDev|mechanical-assembly-cad|mechanical-rl-env-building|CHANNEL:|platform_v2|lab_v1|\bqwen\b/i,
  );
  check('clean_public_text', !leakMatch, leakMatch ? `matched: ${leakMatch[0]}` : 'clean');
  const draftMatch = pubText.match(/\b(TODO|TBD|REWORK_LOG|KNOWN_LIMITATIONS|self-rating|author ratings|rl_role|rl_class|rl_assembly)\b/i);
  check('clean_no_draft_caveats', !draftMatch, draftMatch ? `matched: ${draftMatch[0]}` : 'clean');
  const cjkMatch = pubText.match(/[\u4e00-\u9fff]/);
  check('english_public_text', !cjkMatch, cjkMatch ? `non-ASCII CJK found: ${cjkMatch[0]}` : 'english');

  // Rubric 10/90 validation
  const rubricPath = path.join(root, 'tests/verifier/mech_rubric_v3.json');
  if (fs.existsSync(rubricPath)) {
    try {
      validateRubric(JSON.parse(fs.readFileSync(rubricPath, 'utf8')));
      check('rubric_10_90_valid', true);
    } catch (e) {
      check('rubric_10_90_valid', false, e.message);
    }
  }

  // Size budgets (P-Z1, P-Z2, P-Z4)
  let nonEnvBytes = 0;
  let totalBytes = 0;
  for (const x of all) {
    if (x.entry.isFile()) {
      const sz = fs.statSync(x.full).size;
      totalBytes += sz;
      if (!x.rel.startsWith('environment' + path.sep) && x.rel !== 'environment') {
        nonEnvBytes += sz;
      }
    }
  }
  const tomlBytes = fs.existsSync(path.join(root, 'task.toml')) ? fs.statSync(path.join(root, 'task.toml')).size : 0;
  check('non_env_under_10mb', nonEnvBytes < 10_485_760, `bytes=${nonEnvBytes}`);
  check('total_unpacked_under_200mb', totalBytes < 209_715_200, `bytes=${totalBytes}`);
  check('task_toml_under_1mb', tomlBytes < 1_048_576, `bytes=${tomlBytes}`);

  const passed = checks.filter((c) => c.ok).length;
  return { ok: passed === checks.length, passed, total: checks.length, nonEnvBytes, totalBytes, checks };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const taskDir = process.argv[2];
  if (!taskDir) {
    console.error('Usage: node check_task_hygiene.mjs <task_dir>');
    process.exit(1);
  }
  const rep = checkTaskHygiene(taskDir);
  console.log(JSON.stringify(rep, null, 2));
  if (!rep.ok) process.exit(1);
}
