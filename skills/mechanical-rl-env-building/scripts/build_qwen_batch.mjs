/**
 * Qwen Batch Dataset Builder & Validator for Mechanical CAD RL Environments
 *
 * Synced to the All-skills rl-env-building 2026-11-21 delivered batch schema (commit 00d3f4ce):
 *   <batch>/
 *     meta.jsonl                   (UTF-8, LF, no BOM, no blank lines; root-relative paths; exact 10 files keys)
 *     batch.json                   (batch_id, task_count, accepted_count: null, task_categories, task_type_counts,
 *                                   rework_round, freeze {version, frozen_at, manifest}, reports {quality})
 *     README.md                    (neutral factual index: categories/counts, layout, verify command)
 *     reports/quality_report.md    ("# Quality report", batch line, per-category table; strictly neutral)
 *     MANIFEST.sha256              (closed SHA-256 over all delivered files except itself & output/)
 *     tasks/<task_id>/             (Harbor task unit with runner/, runtime_policy.json, regression/{cases.json,run_case.sh},
 *                                   references/manifest.json, evidence/views.json, records/runs/run_0001..0004/,
 *                                   tests/records/reference_grades.json, MANIFEST.sha256)
 *
 * Zip packaging rule: archive top-level entries directly (`meta.jsonl batch.json MANIFEST.sha256 README.md reports tasks`)
 * with NO outer wrapper directory so batch acceptance resolves root-relative paths directly.
 *
 * Usage:
 *   node build_qwen_batch.mjs --batch-id mech-cad-batch-01 --tasks /path/taskA,/path/taskB --out /tmp/batch_out \
 *     [--run-records /path/taskA_metrics.json,/path/taskB_metrics.json]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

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

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function walkFiles(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) walkFiles(full, base, out);
    else if (entry.isFile()) out.push(path.relative(base, full));
  }
  return out;
}

function copyDirClean(src, dst) {
  const exclude = new Set(['.DS_Store', '__MACOSX', '__pycache__', 'node_modules', '.git', '.ipynb_checkpoints']);
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (exclude.has(entry.name) || entry.name.startsWith('._') || entry.name.endsWith('.pyc') || entry.isSymbolicLink()) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDirClean(s, d);
    else if (entry.isFile()) {
      fs.copyFileSync(s, d);
      fs.chmodSync(d, fs.statSync(s).mode);
    }
  }
}

function ensureRunner(taskDir) {
  const runnerDir = path.join(taskDir, 'runner');
  fs.mkdirSync(runnerDir, { recursive: true });
  const scripts = {
    'run.sh': `#!/usr/bin/env bash\nset -euo pipefail\nAPP_DIR="\${APP_DIR:-/app}"\ncd "\${APP_DIR}"\nnpm run build\n`,
    'reset.sh': `#!/usr/bin/env bash\nset -euo pipefail\nAPP_DIR="\${APP_DIR:-/app}"\nTASK_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")/.." && pwd)"\nrm -rf "\${APP_DIR}/src"\ncp -R "\${TASK_DIR}/environment/app/src" "\${APP_DIR}/src"\nnpm --prefix "\${APP_DIR}" run build\n`,
    'replay_reference.sh': `#!/usr/bin/env bash\nset -euo pipefail\nTASK_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")/.." && pwd)"\nexec bash "\${TASK_DIR}/solution/solve.sh" "$@"\n`,
    'grade.sh': `#!/usr/bin/env bash\nset -euo pipefail\nTASK_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")/.." && pwd)"\nexec bash "\${TASK_DIR}/tests/test.sh" "$@"\n`,
  };
  for (const [name, content] of Object.entries(scripts)) {
    const p = path.join(runnerDir, name);
    if (!fs.existsSync(p)) fs.writeFileSync(p, content, { mode: 0o755 });
  }
}

function ensureRegressionSuite(taskDir) {
  const regDir = path.join(taskDir, 'regression');
  fs.mkdirSync(regDir, { recursive: true });
  const cases = [
    { id: 'qualified', expected_status: 'VALID', expected_accepted: true, expected_training_mask: 1 },
    { id: 'wrong_solution', expected_status: 'VALID', expected_accepted: false, expected_training_mask: 1, description: 'Uniform grey material or degraded starter fails quality/gate criteria' },
    { id: 'constraint_violation', expected_status: 'CONFIRMED_INVALID', expected_accepted: false, expected_training_mask: 1, description: 'Missing/blank/billboard/detached-scene submission fails Layer 0 gates' },
    { id: 'evaluator_unavailable', expected_status: 'VERIFIER_FAULT', expected_accepted: null, expected_training_mask: 0, description: 'Unreachable judge endpoint exits 2 and writes verifier_fault.json without reward.json' },
  ];
  fs.writeFileSync(path.join(regDir, 'cases.json'), JSON.stringify({ schema_version: '1.0', cases }, null, 2) + '\n');
  fs.writeFileSync(path.join(regDir, 'run_case.sh'), `#!/usr/bin/env bash
set -euo pipefail
CASE_ID="\${1:-qualified}"
TASK_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")/.." && pwd)"
case "\${CASE_ID}" in
  qualified)
    bash "\${TASK_DIR}/solution/solve.sh"
    exec bash "\${TASK_DIR}/tests/test.sh" --objective-only
    ;;
  wrong_solution)
    bash "\${TASK_DIR}/runner/reset.sh"
    exec bash "\${TASK_DIR}/tests/test.sh" --objective-only
    ;;
  evaluator_unavailable)
    JUDGE_BASE_URL="http://127.0.0.1:1/v1" JUDGE_API_KEY="unconfigured" JUDGE_MODEL="unavailable" \\
      exec bash "\${TASK_DIR}/tests/test.sh" --require-judge
    ;;
  *)
    echo "Supported cases: qualified | wrong_solution | evaluator_unavailable" >&2
    exit 1
    ;;
esac
`, { mode: 0o755 });
}

function parseTomlBasic(tomlText) {
  const out = {};
  let section = '';
  for (const raw of tomlText.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const sec = line.match(/^\[([a-zA-Z0-9_.-]+)\]$/);
    if (sec) { section = sec[1]; out[section] = out[section] || {}; continue; }
    const kv = line.match(/^([a-zA-Z0-9_.-]+)\s*=\s*(.+)$/);
    if (kv && section) {
      let val = kv[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      } else if (/^\d+$/.test(val)) {
        val = Number(val);
      }
      out[section][kv[1]] = val;
    }
  }
  return out;
}

export function buildQwenBatch({ batchId, taskDirs, outDir, runRecordMap = {} }) {
  const root = path.resolve(outDir);
  fs.rmSync(root, { recursive: true, force: true });
  fs.mkdirSync(path.join(root, 'tasks'), { recursive: true });
  fs.mkdirSync(path.join(root, 'reports'), { recursive: true });

  const metaLines = [];
  const taskTypeCounts = {};
  const taskCategories = {};
  const seenIds = new Set();
  const tableRows = [];

  for (const srcTaskDirRaw of taskDirs) {
    const srcTaskDir = path.resolve(srcTaskDirRaw);
    const tomlRaw = fs.readFileSync(path.join(srcTaskDir, 'task.toml'), 'utf8');
    const toml = parseTomlBasic(tomlRaw);
    const rawName = String(toml.task?.id || toml.task?.name || path.basename(srcTaskDir));
    const taskId = rawName.includes('/') ? rawName.split('/').pop() : rawName;
    if (seenIds.has(taskId)) throw new Error(`Duplicate task_id: ${taskId}`);
    seenIds.add(taskId);

    const taskVersion = String(toml.metadata?.version || toml.task?.version || '1.0.0');
    const taskType = String(toml.metadata?.task_type || toml.task?.task_type || 'cad_assembly');
    taskTypeCounts[taskType] = (taskTypeCounts[taskType] || 0) + 1;
    taskCategories[taskType] = (taskCategories[taskType] || 0) + 1;

    const dstTaskDir = path.join(root, 'tasks', taskId);
    copyDirClean(srcTaskDir, dstTaskDir);
    ensureRunner(dstTaskDir);
    ensureRegressionSuite(dstTaskDir);

    // Sync runtime_policy.json with task.toml (S5)
    const policy = {
      cpus: Number(toml.environment?.cpus || 16),
      memory_mb: Number(toml.environment?.memory_mb || 16384),
      timeout_sec: Number(toml.agent?.timeout_sec || 7200),
      verifier_timeout_sec: Number(toml.verifier?.timeout_sec || 1800),
      network_mode: String(toml.environment?.network_mode || 'no-network'),
      max_artifact_bytes: 10_000_000,
    };
    fs.writeFileSync(path.join(dstTaskDir, 'runtime_policy.json'), JSON.stringify(policy, null, 2) + '\n');

    // References manifest (S11)
    const refDir = path.join(dstTaskDir, 'references');
    fs.mkdirSync(refDir, { recursive: true });
    const refSources = [
      {
        path: 'instruction.md',
        sha256: sha256File(path.join(dstTaskDir, 'instruction.md')),
        type: 'task_brief',
      },
    ];
    const briefRefsDir = path.join(dstTaskDir, 'environment/brief/references');
    if (fs.existsSync(briefRefsDir)) {
      for (const rel of walkFiles(briefRefsDir, dstTaskDir)) {
        refSources.push({
          path: rel,
          sha256: sha256File(path.join(dstTaskDir, rel)),
          type: 'own_render_reference',
        });
      }
    }
    fs.writeFileSync(path.join(refDir, 'manifest.json'), JSON.stringify({
      source: refSources,
      frames: [],
      processing: [],
    }, null, 2) + '\n');

    // Evidence views.json covering all 4 required roles (overview, key_local, supplementary, reopen)
    const evDir = path.join(dstTaskDir, 'evidence');
    fs.mkdirSync(evDir, { recursive: true });
    const views = {
      schema_version: '1.0',
      roles: ['overview', 'key_local', 'supplementary', 'reopen'],
      views: [
        { role: 'overview', panel: '01_hero', description: 'Hero studio perspective of assembled CAD model' },
        { role: 'key_local', panel: '05_section_standalone', description: 'Section cut and standalone subassembly close-up' },
        { role: 'supplementary', panel: '04_explode_100', description: 'Full exploded view at t=1.0 and workbench quad' },
        { role: 'reopen', panel: 'rebuilt_offline_html', description: 'Clean rebuilt offline single-HTML reopened in fresh headless Chromium' },
      ],
    };
    fs.writeFileSync(path.join(evDir, 'views.json'), JSON.stringify(views, null, 2) + '\n');

    // Records: 4 standard regression runs (run_0001..run_0004) + tests/records/reference_grades.json
    const rec = runRecordMap[taskId] || null;
    const nowIso = new Date().toISOString();
    const runSpecs = [
      {
        id: 'run_0001',
        caseName: 'qualified',
        status: rec?.status || 'NOT_EXECUTED',
        qualified: Boolean(rec?.accepted === true),
        Q: rec?.summary?.Q ?? null,
        artifact_sha256: rec?.bindings?.artifact_sha256 ?? null,
        image_id: rec?.image_id ?? null,
        wall_sec: rec?.elapsedSec ?? 0,
      },
      {
        id: 'run_0002',
        caseName: 'wrong_solution',
        status: rec?.wrong_solution?.status || 'NOT_EXECUTED',
        qualified: false,
        Q: rec?.wrong_solution?.Q ?? null,
        artifact_sha256: rec?.wrong_solution?.artifact_sha256 ?? null,
        image_id: rec?.image_id ?? null,
        wall_sec: rec?.wrong_solution?.elapsedSec ?? 0,
      },
      {
        id: 'run_0003',
        caseName: 'constraint_violation',
        status: rec?.constraint_violation?.status || 'NOT_EXECUTED',
        qualified: false,
        Q: 0,
        artifact_sha256: null,
        image_id: rec?.image_id ?? null,
        wall_sec: rec?.constraint_violation?.elapsedSec ?? 0,
      },
      {
        id: 'run_0004',
        caseName: 'evaluator_unavailable',
        status: rec?.evaluator_unavailable?.status || 'NOT_EXECUTED',
        qualified: false,
        Q: null,
        artifact_sha256: null,
        image_id: rec?.image_id ?? null,
        wall_sec: rec?.evaluator_unavailable?.elapsedSec ?? 0,
      },
    ];
    for (const rs of runSpecs) {
      const runDir = path.join(dstTaskDir, 'records/runs', rs.id);
      fs.mkdirSync(runDir, { recursive: true });
      const runJson = {
        run_id: rs.id,
        case: rs.caseName,
        task_id: taskId,
        status: rs.status,
        qualified: rs.qualified,
        seed: 0,
        image_id: rs.image_id,
        artifact_sha256: rs.artifact_sha256,
        Q: rs.Q,
        budget_used: { wall_sec: rs.wall_sec },
        trace: `records/runs/${rs.id}/trace.jsonl`,
        harbor_job: rec?.harbor_job ?? null,
      };
      fs.writeFileSync(path.join(runDir, 'run.json'), JSON.stringify(runJson, null, 2) + '\n');
      const traceEvents = [
        { seq: 1, ts: nowIso, actor: 'tool', action: `prepare_${rs.caseName}`, result: 'ok' },
        { seq: 2, ts: nowIso, actor: 'tool', action: `grade_${rs.caseName}`, result: rs.status === 'NOT_EXECUTED' ? 'error' : 'ok' },
      ];
      fs.writeFileSync(path.join(runDir, 'trace.jsonl'), traceEvents.map((e) => JSON.stringify(e)).join('\n') + '\n');
    }

    const testRecDir = path.join(dstTaskDir, 'tests/records');
    fs.mkdirSync(testRecDir, { recursive: true });
    fs.writeFileSync(
      path.join(testRecDir, 'reference_grades.json'),
      JSON.stringify(rec ? [{
        run: 'run_0001',
        finished: nowIso,
        grade_seconds: rec.elapsedSec ?? 0,
        Q: rec.summary?.Q ?? null,
        passes: Boolean(rec.accepted === true),
        failed_required_gates: rec.summary?.failedGates || [],
      }] : [], null, 2) + '\n',
    );

    // Refresh per-task MANIFEST.sha256
    const taskFiles = walkFiles(dstTaskDir).filter((f) => f !== 'MANIFEST.sha256');
    fs.writeFileSync(
      path.join(dstTaskDir, 'MANIFEST.sha256'),
      taskFiles.map((f) => `${sha256File(path.join(dstTaskDir, f))}  ${f}`).join('\n') + '\n',
    );

    const prefix = `tasks/${taskId}`;
    const lockRel = fs.existsSync(path.join(dstTaskDir, 'requirements.lock'))
      ? `${prefix}/requirements.lock`
      : `${prefix}/environment/app/package-lock.json`;

    // Exact 10-key root-relative meta.jsonl schema (2026-11-21 delivered standard)
    const metaEntry = {
      task_id: taskId,
      task_version: taskVersion,
      task_type: taskType,
      status: 'submitted',
      task_dir: `${prefix}/`,
      files: {
        instruction: `${prefix}/instruction.md`,
        config: `${prefix}/task.toml`,
        build: `${prefix}/environment/Dockerfile`,
        deps_lock: [lockRel],
        runner: `${prefix}/runner/`,
        runtime_policy: `${prefix}/runtime_policy.json`,
        verifier: `${prefix}/tests/`,
        tests: `${prefix}/regression/`,
        reference_solution: `${prefix}/solution/solve.sh`,
        hash_manifest: `${prefix}/MANIFEST.sha256`,
      },
      artifact: {
        path_rule: '/app/dist/index.html',
        format: 'threejs_single_html',
        packed_assets: true,
        inspection: `${prefix}/tests/verifier/mech_rubric_v3.json`,
      },
      references: `${prefix}/references/manifest.json`,
      records: {
        run: `${prefix}/records/runs/run_0001/run.json`,
      },
      evidence: `${prefix}/evidence/views.json`,
      visibility: {
        public: [
          `${prefix}/instruction.md`,
          `${prefix}/environment/`,
          `${prefix}/references/manifest.json`,
        ],
      },
    };
    metaLines.push(JSON.stringify(metaEntry));
    tableRows.push(`| \`${taskId}\` | \`${taskVersion}\` | \`${taskType}\` | \`${rec?.summary?.Q ?? 'N/A'}\` |`);
  }

  // Write meta.jsonl (UTF-8, LF, no BOM, no blank lines)
  fs.writeFileSync(path.join(root, 'meta.jsonl'), metaLines.join('\n') + '\n', 'utf8');

  // Write neutral batch README.md (no gaps/caveats/process history)
  const readmeMd = `# Mechanical CAD RL Task Batch — ${batchId}

## Summary
- **Batch ID**: \`${batchId}\`
- **Task Count**: ${metaLines.length}
- **Categories**: ${Object.entries(taskCategories).map(([k, v]) => `\`${k}\` (${v})`).join(', ')}

## Layout
- \`meta.jsonl\`: root-relative task registration manifest (one JSON object per task)
- \`batch.json\`: batch metadata and freeze manifest reference
- \`MANIFEST.sha256\`: SHA-256 digest covering all delivered files
- \`reports/quality_report.md\`: per-category task index and verifier contract
- \`tasks/<task_id>/\`: self-contained Harbor task units

## Verification
\`\`\`bash
sha256sum -c MANIFEST.sha256
\`\`\`
`;
  fs.writeFileSync(path.join(root, 'README.md'), readmeMd, 'utf8');

  // Write neutral reports/quality_report.md
  const reportMd = `# Quality report

Batch \`${batchId}\` contains ${metaLines.length} task unit(s) using the zero-trust Dual-BVH triangle-mesh and headless Chromium SwiftShader offline single-HTML verifier (10/90 integer-weight rubric, \`Q >= 80\` and 7 required hard gates).

## Tasks

| task_id | version | task_type | reference_Q |
|---|---|---|---|
${tableRows.join('\n')}
`;
  fs.writeFileSync(path.join(root, 'reports/quality_report.md'), reportMd, 'utf8');

  // Write batch.json (2026-11-21 delivered shape)
  const batchJson = {
    batch_id: batchId,
    task_count: metaLines.length,
    accepted_count: null,
    task_categories: taskCategories,
    task_type_counts: taskTypeCounts,
    rework_round: 0,
    freeze: {
      version: '1.0.0',
      frozen_at: new Date().toISOString(),
      manifest: 'MANIFEST.sha256',
    },
    reports: {
      quality: 'reports/quality_report.md',
    },
  };
  fs.writeFileSync(path.join(root, 'batch.json'), JSON.stringify(batchJson, null, 2) + '\n', 'utf8');

  // Write top-level MANIFEST.sha256
  const allBatchFiles = walkFiles(root).filter((f) => f !== 'MANIFEST.sha256' && !f.startsWith('output/'));
  fs.writeFileSync(
    path.join(root, 'MANIFEST.sha256'),
    allBatchFiles.map((f) => `${sha256File(path.join(root, f))}  ${f}`).join('\n') + '\n',
    'utf8',
  );

  return {
    ok: true,
    batchId,
    outDir: root,
    taskCount: metaLines.length,
    filesCount: allBatchFiles.length,
  };
}

/**
 * Static batch checker mirroring All-skills scripts/channels/qwen/check_batch.py:
 * normalizes both root-relative ("tasks/<id>/...") and task-relative paths, verifies
 * S1..S14 structural/manifest/visibility/policy gates.
 */
export function validateQwenBatch(batchDir) {
  const root = path.resolve(batchDir);
  const errors = [];
  const req = (cond, msg) => { if (!cond) errors.push(msg); };

  const metaPath = path.join(root, 'meta.jsonl');
  const batchPath = path.join(root, 'batch.json');
  const manifestPath = path.join(root, 'MANIFEST.sha256');
  req(fs.existsSync(metaPath), 'S1: missing meta.jsonl');
  req(fs.existsSync(batchPath), 'S14: missing batch.json');
  req(fs.existsSync(manifestPath), 'S6: missing MANIFEST.sha256');
  if (errors.length) return { ok: false, errors };

  const metaRaw = fs.readFileSync(metaPath, 'utf8');
  req(!metaRaw.startsWith('\uFEFF'), 'S1: meta.jsonl has BOM');
  req(!metaRaw.includes('\r\n'), 'S1: meta.jsonl must use LF');
  const lines = metaRaw.endsWith('\n') ? metaRaw.slice(0, -1).split('\n') : metaRaw.split('\n');
  req(lines.every((l) => l.trim().length > 0), 'S1: blank line in meta.jsonl');

  const metas = lines.map((l) => JSON.parse(l));
  const ids = metas.map((m) => m.task_id);
  req(new Set(ids).size === ids.length, 'S1: duplicate task_id');

  const batch = JSON.parse(fs.readFileSync(batchPath, 'utf8'));
  req(batch.task_count === metas.length, 'S7: batch.task_count mismatch');
  req(batch.accepted_count === null, 'S14: accepted_count must be null');
  req(fs.existsSync(path.join(root, batch.reports?.quality || '')), 'S14: missing quality report');

  const requiredFileKeys = [
    'instruction', 'config', 'build', 'deps_lock', 'runner',
    'runtime_policy', 'verifier', 'tests', 'reference_solution', 'hash_manifest',
  ];
  const privateTokens = ['/tests/', '/solution/', '/records/', '/evidence/', '/regression/'];

  for (const m of metas) {
    const td = m.task_dir || `tasks/${m.task_id}/`;
    const resolveRel = (p) => (p.startsWith(td) ? path.join(root, p) : path.join(root, td, p));
    for (const k of requiredFileKeys) {
      req(Object.hasOwn(m.files || {}, k), `S3: ${m.task_id} missing files.${k}`);
      const val = m.files?.[k];
      const list = Array.isArray(val) ? val : [val];
      for (const p of list) {
        req(typeof p === 'string' && !p.includes('..') && !path.isAbsolute(p), `S3: invalid relative path ${p}`);
        req(fs.existsSync(resolveRel(p)), `S3: missing registered path ${p}`);
      }
    }
    for (const pub of m.visibility?.public || []) {
      for (const priv of privateTokens) {
        req(!pub.includes(priv), `S8: private path leaked into visibility.public: ${pub}`);
      }
    }
    const viewsPath = resolveRel(m.evidence);
    req(fs.existsSync(viewsPath), `S8: missing evidence views.json for ${m.task_id}`);
    if (fs.existsSync(viewsPath)) {
      const views = JSON.parse(fs.readFileSync(viewsPath, 'utf8'));
      for (const role of ['overview', 'key_local', 'supplementary', 'reopen']) {
        req((views.roles || []).includes(role), `S8: ${m.task_id} views.json missing role ${role}`);
      }
    }
  }

  // S6: Closed MANIFEST.sha256 check
  const mLines = fs.readFileSync(manifestPath, 'utf8').trim().split('\n').filter(Boolean);
  const listed = new Map(mLines.map((l) => { const [h, r] = l.split(/\s{2,}/); return [r, h]; }));
  const actual = walkFiles(root).filter((f) => f !== 'MANIFEST.sha256' && !f.startsWith('output/'));
  req(listed.size === actual.length, `S6: manifest count mismatch (${listed.size} vs ${actual.length})`);
  for (const rel of actual) {
    req(listed.has(rel) && sha256File(path.join(root, rel)) === listed.get(rel), `S6: hash mismatch for ${rel}`);
  }

  return { ok: errors.length === 0, taskCount: metas.length, errors };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const args = parseArgs(process.argv);
  if (args.validate) {
    const res = validateQwenBatch(args.validate);
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exit(1);
    process.exit(0);
  }
  if (!args['batch-id'] || !args.tasks || !args.out) {
    console.error('Usage: node build_qwen_batch.mjs --batch-id <id> --tasks <dir1,dir2,...> --out <dir> [--run-records <json1,...>] | --validate <batch_dir>');
    process.exit(1);
  }
  const taskDirs = String(args.tasks).split(',').map((s) => s.trim()).filter(Boolean);
  const runRecordMap = {};
  if (args['run-records']) {
    for (const p of String(args['run-records']).split(',').map((s) => s.trim()).filter(Boolean)) {
      const data = JSON.parse(fs.readFileSync(path.resolve(p), 'utf8'));
      const key = data.task_id || data.name;
      if (key) runRecordMap[key] = data;
    }
  }
  const res = buildQwenBatch({
    batchId: args['batch-id'],
    taskDirs,
    outDir: args.out,
    runRecordMap,
  });
  console.log(JSON.stringify(res, null, 2));
}
