/**
 * Unified Zero-Trust 4-Layer Mechanical / CAD RL Verifier Orchestrator (v3.2)
 *
 * Implements the strict 3-state Harbor / RL verifier contract + Terminal-Bench 4.1-grade
 * RewardKit-style process/privilege isolation:
 *   - Exit 0 + reward.json { status: "VALID", reward: Q/100, accepted, training_mask: 1 } + metrics.json
 *   - Exit 0 + reward.json { status: "CONFIRMED_INVALID", reward: 0, accepted: false, training_mask: 1 } + metrics.json
 *   - Exit 2 + verifier_fault.json { status: "VERIFIER_FAULT", reward: null, training_mask: 0 } (NO reward.json!)
 *
 * Usage:
 *   node run_verifier.mjs --project /app --profile appliance-thermal --out-dir /logs/verifier [--objective-only|--require-judge] [--backend swiftshader] [--rl]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadProfile } from './audit_assembly.mjs';
import { auditBrowserRL } from './audit_browser_rl.mjs';
import { evaluateAndScore, writeAtomicJson } from './score_assembly.mjs';
import {
  assertRegularFile,
  createSealedNonce,
  lockVerifierOutDir,
  prepareWorkerPermissions,
  resolveWorkerIdentity,
  runSandboxedNodeWorker,
  SecuritySanitizationError,
  sha256File,
  stageSanitizedProject,
  sweepUntrustedProcesses,
  verifySealedEnvelope,
} from './worker_sandbox.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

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

function writeFaultAndExit(outDir, reason, phase, details = {}) {
  for (const f of ['reward.json', 'metrics.json']) {
    fs.rmSync(path.join(outDir, f), { force: true });
  }
  const fault = {
    schemaVersion: 'mech-rl-fault/v3.0',
    status: 'VERIFIER_FAULT',
    training_mask: 0,
    reward: null,
    phase,
    error: String(reason).replace(/\/[^\s:]+/g, '[path]').slice(0, 400),
    timestamp: new Date().toISOString(),
    ...details,
  };
  writeAtomicJson(outDir, 'verifier_fault.json', fault);
  console.error(JSON.stringify(fault));
  process.exit(2);
}

async function callAnchoredVLMJudge({ contactSheetPath, rubric, profile, maxRetries = 3 }) {
  const baseUrl = process.env.JUDGE_BASE_URL;
  const apiKey = process.env.JUDGE_API_KEY;
  const model = process.env.JUDGE_MODEL;
  if (!baseUrl || !apiKey || !model) {
    throw new Error('Judge endpoint unconfigured (requires JUDGE_BASE_URL, JUDGE_API_KEY, JUDGE_MODEL)');
  }

  const judgeCriteria = rubric.criteria.filter((c) => c.method === 'judge');
  const b64 = fs.readFileSync(contactSheetPath).toString('base64');
  const prompt = [
    `You are an objective 3D CAD / mechanical assembly visual reviewer for domain profile "${profile.id}" (${profile.displayName}).`,
    'Inspect the 3x2 contact sheet (01 Hero, 02 Orbit +35°, 03 Explode 50%, 04 Explode 100%, 05 Section/Standalone, 06 Workbench/Quad).',
    'Score EACH criterion strictly as an integer 0, 1, 2, 3, or 4 matching the anchors below.',
    'Return ONLY valid JSON of the form { "<id>": { "score": <0..4>, "evidence": "<concise observation>" }, ... }.',
    '',
    ...judgeCriteria.map((c) => `${c.id}:\n${Object.entries(c.anchors).map(([k, v]) => `  ${k}: ${v}`).join('\n')}`),
  ].join('\n');

  const url = baseUrl.replace(/\/$/, '') + '/chat/completions';
  let lastErr = null;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45_000);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: `data:image/png;base64,${b64}` } },
              ],
            },
          ],
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const text = json?.choices?.[0]?.message?.content;
      if (!text) throw new Error('Empty judge response content');
      const parsed = JSON.parse(text);
      for (const c of judgeCriteria) {
        const item = parsed[c.id];
        const s = typeof item === 'object' ? item.score : item;
        if (!Number.isInteger(s) || s < 0 || s > 4) {
          throw new Error(`Invalid judge score for ${c.id}: ${s}`);
        }
      }
      return { scores: parsed, model, attempts: attempt };
    } catch (e) {
      lastErr = e;
      if (attempt < maxRetries) await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
  throw new Error(`VLM judge failed after ${maxRetries} attempts: ${lastErr?.message || lastErr}`);
}

async function main() {
  const args = parseArgs(process.argv);
  const projectDir = path.resolve(args.project || process.env.APP_DIR || '/app');
  const outDir = path.resolve(args['out-dir'] || process.env.VERIFIER_OUT_DIR || '/logs/verifier');
  const htmlPath = path.resolve(args.html || path.join(projectDir, 'dist/index.html'));
  const profileId = args.profile || process.env.CAD_PROFILE || 'generic-fallback';
  const backend = args.backend || 'swiftshader';
  const rlMode = args.rl !== undefined ? Boolean(args.rl) : true;
  const requireJudge = Boolean(args['require-judge']);
  const objectiveOnlyFlag = Boolean(args['objective-only']);

  if (requireJudge && objectiveOnlyFlag) {
    throw new Error('Conflicting flags: --objective-only and --require-judge');
  }

  // Harden verifier output dir (0700 root:root in container) & kill any lingering agent daemons
  lockVerifierOutDir(outDir);
  sweepUntrustedProcesses(['agent', 'verifier_worker']);
  for (const f of ['reward.json', 'metrics.json', 'verifier_fault.json']) {
    fs.rmSync(path.join(outDir, f), { force: true });
  }

  const rubricPath = args.rubric || path.join(HERE, 'mech_rubric_v3.json');
  const rubric = JSON.parse(fs.readFileSync(rubricPath, 'utf8'));
  const profile = loadProfile(profileId, projectDir, args['profiles-dir']);

  const judgeConfigured = Boolean(process.env.JUDGE_BASE_URL && process.env.JUDGE_API_KEY && process.env.JUDGE_MODEL);
  const useJudge = requireJudge || (!objectiveOnlyFlag && judgeConfigured);

  const candidateDeps = fs.existsSync('/opt/deps/node_modules')
    ? '/opt/deps/node_modules'
    : (fs.existsSync(path.join(projectDir, 'node_modules')) ? path.join(projectDir, 'node_modules') : null);
  const workerIdentity = resolveWorkerIdentity({
    requiredPaths: [HERE, candidateDeps, args['profiles-dir'] ? path.resolve(args['profiles-dir']) : null],
  });
  const workerIsolation = {
    workerIdentity: workerIdentity
      ? workerIdentity.username
      : (typeof process.getuid === 'function' && process.getuid() === 0 ? 'root-permission-sandbox' : 'current-user'),
    sanitizationPassed: false,
    protectedRuntimeVerified: false,
    permissionModelUsed: false,
    sealedNonceVerified: false,
    sourceBrowserParityOk: null,
    securityError: null,
  };

  let staged = null;
  let sourceParityOk = true;
  let securityFailureReason = null;

  try {
    // Step 0: Host-style Artifact Sanitization & Isolated Source-to-HTML Parity Gate
    try {
      assertRegularFile(htmlPath, 'dist/index.html');
    } catch (err) {
      sourceParityOk = false;
      securityFailureReason = err?.message || 'dist/index.html missing or forbidden symlink';
    }

    const needSourceStage = !args['browser-only'] || Boolean(args['verify-source-parity']);
    if (sourceParityOk && needSourceStage) {
      try {
        staged = stageSanitizedProject(projectDir, {
          verifyProtectedFiles: Boolean(args['verify-source-parity']),
          writableBuildDirs: Boolean(args['verify-source-parity']),
          identity: workerIdentity,
        });
        workerIsolation.sanitizationPassed = true;
        workerIsolation.protectedRuntimeVerified = Object.values(staged.protectedChecks).every(Boolean);
      } catch (err) {
        sourceParityOk = false;
        securityFailureReason = err instanceof SecuritySanitizationError
          ? `${err.code}: ${err.message}`
          : String(err?.message || err);
      }
    } else if (sourceParityOk) {
      workerIsolation.sanitizationPassed = true;
    }

    if (sourceParityOk && args['verify-source-parity'] && staged && fs.existsSync(path.join(staged.workDir, 'scripts/build.mjs'))) {
      const buildReadPaths = [
        staged.workDir,
        staged.resolvedNodeModules,
        fs.existsSync('/opt/runtime') ? '/opt/runtime' : null,
      ].filter(Boolean);
      const buildRes = await runSandboxedNodeWorker({
        scriptPath: path.join(staged.workDir, 'scripts/build.mjs'),
        args: [],
        cwd: staged.workDir,
        readPaths: buildReadPaths,
        writePaths: [staged.distDir, staged.runtimeDir],
        allowChildProcess: true,
        // scripts/build.mjs is SHA-256 verified against /opt/runtime/build.mjs and esbuild never executes src/*.js;
        // build scripts may inspect system font/tool paths, while OS UID drop + stripped env + pgroup kill still apply.
        usePermissionModel: false,
        timeoutMs: 180_000,
        identity: workerIdentity,
      });
      workerIsolation.permissionModelUsed = workerIsolation.permissionModelUsed || buildRes.permissionModelUsed;
      const rebuiltPath = path.join(staged.distDir, 'index.html');
      if (
        buildRes.status !== 0 ||
        buildRes.timedOut ||
        !fs.existsSync(rebuiltPath) ||
        fs.lstatSync(rebuiltPath).isSymbolicLink() ||
        sha256File(rebuiltPath) !== sha256File(htmlPath)
      ) {
        sourceParityOk = false;
        securityFailureReason = buildRes.status !== 0
          ? `Isolated source rebuild failed (exit=${buildRes.status}): ${(buildRes.stderr || '').slice(0, 240)}`
          : 'Submitted dist/index.html does not match clean isolated rebuild of src/';
      }
    }

    if (!sourceParityOk) {
      workerIsolation.securityError = securityFailureReason;
    }

    // Step 1: Layer 0-3 Browser Audit (CPU SwiftShader default)
    let browserReport;
    if (!sourceParityOk) {
      browserReport = {
        confirmedInvalid: true,
        offlineBytes: fs.existsSync(htmlPath) && !fs.lstatSync(htmlPath).isSymbolicLink() ? fs.statSync(htmlPath).size : 0,
        sha256: fs.existsSync(htmlPath) && !fs.lstatSync(htmlPath).isSymbolicLink() && fs.lstatSync(htmlPath).isFile() ? sha256File(htmlPath) : null,
        layer0Gates: { build_and_load: false, non_blank_webgl: false, scene_canvas_binding: false, anti_billboard_3d: false, finite_geometry: false },
        sourceParityError: securityFailureReason || 'Submitted dist/index.html failed sanitization or source parity check',
      };
    } else {
      try {
        browserReport = await auditBrowserRL({
          htmlPath,
          profileId: profile.id,
          profilesDir: args['profiles-dir'] || null,
          outDir,
          backend,
          skipCollision: !args['browser-only'],
        });
      } catch (err) {
        const msg = String(err?.message || err);
        // Distinguish true browser infra failure (missing binary / launch crash) from submitted page JS/contract error
        if (/Executable doesn't exist|Failed to launch|browserType\.launch|ENOENT.*chrom/i.test(msg)) {
          writeFaultAndExit(outDir, msg, 'browser_infrastructure');
        }
        browserReport = {
          confirmedInvalid: true,
          offlineBytes: fs.existsSync(htmlPath) ? fs.statSync(htmlPath).size : 0,
          sha256: fs.existsSync(htmlPath) ? sha256File(htmlPath) : null,
          layer0Gates: { build_and_load: false, non_blank_webgl: false, scene_canvas_binding: false, anti_billboard_3d: false, finite_geometry: false },
          runtimeContractError: msg.slice(0, 400),
        };
      }
    }

    // Step 2: Independent Source/Model Dual-BVH Audit inside Unprivileged RewardKit-Style Worker
    let geomReport = null;
    if (!browserReport.confirmedInvalid && !args['browser-only'] && staged) {
      const workerOutDir = path.join(staged.stageRoot, 'worker_out');
      fs.mkdirSync(workerOutDir, { recursive: true });
      if (workerIdentity) {
        prepareWorkerPermissions(workerOutDir, workerIdentity, { writable: true });
      }
      const workerEnvelopePath = path.join(workerOutDir, 'geom_envelope.json');
      const sealedNonce = createSealedNonce();

      const auditArgs = [
        '--project', staged.workDir,
        '--profile', profile.id,
        '--out', workerEnvelopePath,
        '--sealed-nonce-stdin',
      ];
      if (args.model) auditArgs.push('--model', args.model);
      if (args['profiles-dir']) auditArgs.push('--profiles-dir', path.resolve(args['profiles-dir']));
      const kinematicsHookPath = args['kinematics-hook']
        ? path.resolve(args['kinematics-hook'])
        : (fs.existsSync(path.join(HERE, 'kinematics_hook.mjs')) ? path.join(HERE, 'kinematics_hook.mjs') : null);
      if (kinematicsHookPath) auditArgs.push('--kinematics-hook', kinematicsHookPath);
      if (rlMode) auditArgs.push('--rl');

      const skillProfilesFallback = path.resolve(HERE, '../../.agents/skills/mechanical-assembly-cad/profiles');
      const auditReadPaths = [
        staged.workDir,
        staged.resolvedNodeModules,
        HERE,
        args['profiles-dir'] ? path.resolve(args['profiles-dir']) : null,
        kinematicsHookPath ? path.dirname(kinematicsHookPath) : null,
        fs.existsSync(skillProfilesFallback) ? skillProfilesFallback : null,
      ].filter(Boolean);

      const workerRes = await runSandboxedNodeWorker({
        scriptPath: path.join(HERE, 'audit_assembly.mjs'),
        args: auditArgs,
        cwd: staged.workDir,
        readPaths: auditReadPaths,
        writePaths: [workerOutDir],
        allowChildProcess: false, // Strictly deny child_process & worker_threads for untrusted src/model.js
        timeoutMs: 600_000,
        stdinData: `${sealedNonce}\n`,
        identity: workerIdentity,
      });
      workerIsolation.permissionModelUsed = workerIsolation.permissionModelUsed || workerRes.permissionModelUsed;

      if (workerRes.status !== 0 || workerRes.timedOut || !fs.existsSync(workerEnvelopePath)) {
        browserReport.confirmedInvalid = true;
        browserReport.sourceLoadError = (
          workerRes.timedOut
            ? 'Sandboxed source audit timed out'
            : (workerRes.stderr || workerRes.stdout || workerRes.spawnError || `worker exit=${workerRes.status}`)
        ).slice(0, 400);
        workerIsolation.securityError = browserReport.sourceLoadError;
      } else {
        const verified = verifySealedEnvelope(fs.readFileSync(workerEnvelopePath, 'utf8'), sealedNonce);
        if (!verified.ok) {
          browserReport.confirmedInvalid = true;
          browserReport.sourceLoadError = `Worker sealed envelope verification failed (${verified.reason})`;
          workerIsolation.securityError = browserReport.sourceLoadError;
        } else {
          workerIsolation.sealedNonceVerified = true;
          geomReport = verified.payload;
          // Persist clean unwrapped geom_audit.json from the trusted verifier process only
          fs.writeFileSync(path.join(outDir, 'geom_audit.json'), JSON.stringify(geomReport, null, 2));

          // Cross-check source audit vs live browser scene to defeat `typeof window` split-brain cheating
          const browserParts = browserReport.liveScene?.partsCount || 0;
          const geomParts = geomReport.geometryHealth?.partCount || 0;
          const zeroMismatch = (browserParts >= 10 && geomParts === 0) || (geomParts >= 10 && browserParts === 0);
          const ratioMismatch =
            browserParts >= 5 &&
            geomParts >= 5 &&
            Math.max(browserParts, geomParts) / Math.min(browserParts, geomParts) > 2.5;
          if (zeroMismatch || ratioMismatch) {
            workerIsolation.sourceBrowserParityOk = false;
            browserReport.confirmedInvalid = true;
            browserReport.sourceParityError = `Source-vs-Browser split-brain mismatch (browserParts=${browserParts}, geomParts=${geomParts})`;
            workerIsolation.securityError = browserReport.sourceParityError;
          } else {
            workerIsolation.sourceBrowserParityOk = true;
          }
        }
      }
    }

    // Step 3: Optional Anchored VLM Judge (strict fail-closed -> exit 2 + verifier_fault.json)
    let judgeResult = null;
    if (useJudge && !browserReport.confirmedInvalid) {
      try {
        judgeResult = await callAnchoredVLMJudge({
          contactSheetPath: browserReport.evidence.contactSheet,
          rubric,
          profile,
        });
      } catch (err) {
        writeFaultAndExit(outDir, err?.message || err, 'vlm_judge');
      }
    }

    // Pre-finalize sweep: guarantee no lingering untrusted process can overwrite reward.json
    sweepUntrustedProcesses(['agent', 'verifier_worker']);

    // Step 4: Deterministic 10/90 Rubric Scoring & Atomic Output
    const scored = evaluateAndScore({
      name: args.name || geomReport?.name || path.basename(projectDir),
      geom: geomReport,
      browser: browserReport,
      profile,
      rubric,
      judgeScores: judgeResult?.scores || null,
      objectiveOnly: !useJudge,
    });

    scored.workerIsolation = workerIsolation;
    scored.bindings = {
      rubric_sha256: sha256File(rubricPath),
      artifact_sha256: browserReport.sha256 || null,
      contact_sheet_sha256: browserReport.evidence?.contactSheet && fs.existsSync(browserReport.evidence.contactSheet)
        ? sha256File(browserReport.evidence.contactSheet)
        : null,
      judge_model: judgeResult?.model || null,
    };

    writeAtomicJson(outDir, 'reward.json', {
      status: scored.status,
      reward: scored.summary.reward,
      Q: scored.summary.Q,
      accepted: scored.summary.accepted,
      training_mask: scored.summary.training_mask,
      failedGates: scored.summary.failedGates,
      profileId: scored.profileId,
      mode: scored.mode,
      bindings: scored.bindings,
    });
    writeAtomicJson(outDir, 'metrics.json', scored);

    console.log(JSON.stringify({
      name: scored.name,
      profileId: scored.profileId,
      status: scored.status,
      Q: scored.summary.Q,
      reward: scored.summary.reward,
      accepted: scored.summary.accepted,
      gatesPassed: scored.summary.gatesPassed,
      failedGates: scored.summary.failedGates,
      workerIsolation,
      topChannelLoss: scored.channelReport.slice(0, 3),
    }, null, 2));
  } finally {
    if (staged) staged.cleanup();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
