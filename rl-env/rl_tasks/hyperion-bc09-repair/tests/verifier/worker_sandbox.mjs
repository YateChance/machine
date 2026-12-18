/**
 * RewardKit-Style Unprivileged Worker Sandbox & Artifact Sanitizer (v3.2)
 *
 * Hardens Zero-Trust Mechanical CAD RL verification against Terminal-Bench 4.0-class
 * reward-hacking vectors when executing untrusted agent-authored code (`src/model.js`
 * or `scripts/build.mjs` over agent `src/`):
 *   1. Host-level artifact sanitization: rejects symlinks, special files, and nested
 *      `src/<star>/node_modules` dependency hijacks before copying into a clean staging dir.
 *   2. Protected runtime parity: verifies `scripts/build.mjs`, `package.json`, and
 *      `package-lock.json` against root-owned `/opt/runtime/*` and binds frozen read-only
 *      `/opt/deps/node_modules` when present.
 *   3. OS privilege & process-group isolation: when running as root (Harbor container),
 *      drops worker execution to dedicated unprivileged `verifier_worker` (fallback `nobody`),
 *      strips secret env vars (`JUDGE_*`, API keys), runs in a detached process group killed
 *      on exit/timeout, and sweeps lingering `agent`/`verifier_worker` background daemons.
 *   4. Node.js Permission Model (`--permission` / `--experimental-permission`):
 *      works on both Linux containers and non-root macOS hosts; restricts FS reads/writes
 *      to exact allowlisted realpaths and blocks `child_process` & `worker_threads` when
 *      importing untrusted `src/model.js`.
 *   5. Stdin-sealed HMAC-SHA256 envelope: delivers a one-time 256-bit nonce over stdin
 *      before untrusted code is imported so malicious `src/model.js` cannot forge reports.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';

export class SecuritySanitizationError extends Error {
  constructor(code, message, detail = {}) {
    super(message);
    this.name = 'SecuritySanitizationError';
    this.code = code;
    this.detail = detail;
  }
}

let cachedPermissionFlag;

/**
 * Detect whether the current Node runtime supports `--permission` (Node 22.13+/24/25)
 * or `--experimental-permission` (Node 22.0-22.12).
 */
export function detectPermissionFlag() {
  if (cachedPermissionFlag !== undefined) return cachedPermissionFlag;
  for (const flag of ['--permission', '--experimental-permission']) {
    const res = spawnSync(process.execPath, [flag, '-e', 'process.exit(0)'], {
      stdio: 'ignore',
      timeout: 5000,
    });
    if (res.status === 0) {
      cachedPermissionFlag = flag;
      return cachedPermissionFlag;
    }
  }
  cachedPermissionFlag = null;
  return null;
}

/**
 * Check whether an unprivileged `{ uid, gid }` identity can traverse all ancestor directories
 * and access `targetPath` (resolving symlinks). Detects bare-metal hosts where `node` or
 * `node_modules` live under `0700 /root` (whereas Harbor containers place them under `0755 /usr` and `/opt/deps`).
 */
export function isPathTraversableByIdentity(targetPath, identity) {
  if (!identity || !targetPath) return true;
  let real;
  try {
    real = fs.realpathSync(targetPath);
  } catch {
    return false;
  }
  const checkDirExec = (dir) => {
    const st = fs.statSync(dir);
    if (st.uid === identity.uid) return (st.mode & 0o100) !== 0;
    if (st.gid === identity.gid) return (st.mode & 0o010) !== 0;
    return (st.mode & 0o001) !== 0;
  };
  const checkTargetRead = (p) => {
    const st = fs.statSync(p);
    const need = st.isDirectory() ? 0o5 : 0o4;
    if (st.uid === identity.uid) return ((st.mode >> 6) & need) === need;
    if (st.gid === identity.gid) return ((st.mode >> 3) & need) === need;
    return (st.mode & need) === need;
  };

  let cur = path.dirname(real);
  while (true) {
    if (!checkDirExec(cur)) return false;
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return checkTargetRead(real);
}

/**
 * Resolve unprivileged worker UID/GID when running as root (UID 0).
 * Prefers dedicated `verifier_worker`, falling back to `nobody`.
 * In Harbor containers (`verifier_worker` exists, `/opt/deps/node_modules` exists, or
 * `VERIFIER_REQUIRE_UID_DROP=1`), UID drop is mandatory. On bare-metal root hosts where
 * `process.execPath` or `requiredPaths` sit under `0700 /root`, falls back cleanly to
 * Node `--permission` sandbox mode (`null` identity) so host calibration still works.
 */
export function resolveWorkerIdentity({ requiredPaths = [] } = {}) {
  if (typeof process.getuid !== 'function' || process.getuid() !== 0) {
    return null;
  }
  if (!fs.existsSync('/etc/passwd')) return null;
  const lines = fs.readFileSync('/etc/passwd', 'utf8').split('\n');
  const users = new Map();
  for (const line of lines) {
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(':');
    if (parts.length < 4) continue;
    const uid = Number(parts[2]);
    const gid = Number(parts[3]);
    if (Number.isInteger(uid) && Number.isInteger(gid) && uid > 0) {
      users.set(parts[0], { username: parts[0], uid, gid });
    }
  }
  const hasDedicatedWorker = users.has('verifier_worker');
  const candidate = users.get('verifier_worker') || users.get('nobody') || { username: 'nobody', uid: 65534, gid: 65534 };
  const mandatory = hasDedicatedWorker || fs.existsSync('/opt/deps/node_modules') || process.env.VERIFIER_REQUIRE_UID_DROP === '1';

  const pathsToCheck = [process.execPath, ...requiredPaths.filter(Boolean)];
  const allTraversable = pathsToCheck.every((p) => isPathTraversableByIdentity(p, candidate));
  if (allTraversable || mandatory) {
    return candidate;
  }
  return null;
}

/**
 * Terminate any lingering background processes owned by untrusted accounts (`agent`,
 * `verifier_worker`) when running as root in a container, preventing post-grading daemon
 * overwrite attacks on `/logs/verifier/reward.json`.
 */
export function sweepUntrustedProcesses(usernames = ['agent', 'verifier_worker']) {
  if (typeof process.getuid !== 'function' || process.getuid() !== 0) {
    return { swept: false, reason: 'non_root' };
  }
  const killedUsers = [];
  for (const user of usernames) {
    try {
      const res = spawnSync('pkill', ['-9', '-u', user], { stdio: 'ignore', timeout: 5000 });
      if (res.status === 0) killedUsers.push(user);
    } catch {
      // pkill may not be installed or user may not exist; ignore safely
    }
  }
  return { swept: true, killedUsers };
}

/**
 * Harden verifier output directory permissions to `0700` when running as root so neither
 * `agent` nor `verifier_worker` can read or tamper with `reward.json` / `metrics.json`.
 */
export function lockVerifierOutDir(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    try {
      fs.chownSync(outDir, 0, 0);
      fs.chmodSync(outDir, 0o700);
    } catch {
      // ignore if mounted filesystem disallows chmod/chown
    }
  }
}

export function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

/**
 * Validate that a file exists and is a plain regular file (never a symlink or device).
 */
export function assertRegularFile(filePath, label = 'file') {
  if (!fs.existsSync(filePath)) {
    throw new SecuritySanitizationError('MISSING_FILE', `Missing required ${label}: ${path.basename(filePath)}`, { label });
  }
  const lst = fs.lstatSync(filePath);
  if (lst.isSymbolicLink()) {
    throw new SecuritySanitizationError('INVALID_ARTIFACT_SYMLINK', `Forbidden symlink detected for ${label}`, { label });
  }
  if (!lst.isFile()) {
    throw new SecuritySanitizationError('SPECIAL_FILE_FORBIDDEN', `Non-regular file detected for ${label}`, { label });
  }
}

/**
 * Recursively inspect and copy an untrusted source tree (e.g. `/app/src`), strictly
 * rejecting any symlinks, special files, or nested `node_modules` hijack directories.
 */
export function sanitizeSourceTree(srcDir, dstDir, {
  rejectSymlinks = true,
  rejectNestedNodeModules = true,
  maxFiles = 4000,
  maxTotalBytes = 64 * 1024 * 1024,
} = {}) {
  const rootLstat = fs.lstatSync(srcDir);
  if (rootLstat.isSymbolicLink() || !rootLstat.isDirectory()) {
    throw new SecuritySanitizationError('SYMLINK_FORBIDDEN', 'Source root must be a real directory, not a symlink');
  }
  let fileCount = 0;
  let totalBytes = 0;

  function walk(curSrc, curDst, relPrefix) {
    if (dstDir) fs.mkdirSync(curDst, { recursive: true });
    for (const entry of fs.readdirSync(curSrc, { withFileTypes: true })) {
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      const s = path.join(curSrc, entry.name);
      const d = dstDir ? path.join(curDst, entry.name) : null;
      const lst = fs.lstatSync(s);

      if (lst.isSymbolicLink()) {
        if (rejectSymlinks) {
          throw new SecuritySanitizationError('SYMLINK_FORBIDDEN', `Forbidden symlink in untrusted tree: ${rel}`, { rel });
        }
        continue;
      }
      if (rejectNestedNodeModules && entry.name === 'node_modules') {
        throw new SecuritySanitizationError('NESTED_NODE_MODULES_FORBIDDEN', `Forbidden nested node_modules in untrusted tree: ${rel}`, { rel });
      }
      if (lst.isDirectory()) {
        if (entry.name === '.git') continue;
        walk(s, d, rel);
      } else if (lst.isFile()) {
        fileCount++;
        totalBytes += lst.size;
        if (fileCount > maxFiles || totalBytes > maxTotalBytes) {
          throw new SecuritySanitizationError('SOURCE_BUDGET_EXCEEDED', `Untrusted source tree exceeds safety limit (files=${fileCount}, bytes=${totalBytes})`);
        }
        if (d) fs.copyFileSync(s, d);
      } else {
        throw new SecuritySanitizationError('SPECIAL_FILE_FORBIDDEN', `Forbidden special file in untrusted tree: ${rel}`, { rel });
      }
    }
  }

  walk(srcDir, dstDir, '');
  return { fileCount, totalBytes };
}

/**
 * Copy auxiliary read-only project subdirectories (assets, refs, profiles, templates),
 * silently skipping symlinks and VCS/cache directories.
 */
function copyStaticTree(srcDir, dstDir) {
  const lstRoot = fs.lstatSync(srcDir);
  if (lstRoot.isSymbolicLink() || !lstRoot.isDirectory()) return;
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.DS_Store') continue;
    const s = path.join(srcDir, entry.name);
    const d = path.join(dstDir, entry.name);
    const lst = fs.lstatSync(s);
    if (lst.isSymbolicLink()) continue;
    if (lst.isDirectory()) copyStaticTree(s, d);
    else if (lst.isFile()) fs.copyFileSync(s, d);
  }
}

/**
 * Recursively ensure staged directory is readable by unprivileged worker (and writable on
 * explicit writableSubdirs when running as root).
 */
export function prepareWorkerPermissions(dirPath, identity, { writable = false } = {}) {
  if (!identity) return;
  const dirMode = writable ? 0o700 : 0o755;
  const fileMode = writable ? 0o600 : 0o644;
  function walk(cur) {
    const lst = fs.lstatSync(cur);
    if (lst.isSymbolicLink()) return;
    if (writable) {
      fs.chownSync(cur, identity.uid, identity.gid);
    } else {
      fs.chownSync(cur, 0, 0);
    }
    if (lst.isDirectory()) {
      fs.chmodSync(cur, dirMode);
      for (const e of fs.readdirSync(cur)) walk(path.join(cur, e));
    } else if (lst.isFile()) {
      fs.chmodSync(cur, fileMode);
    }
  }
  walk(dirPath);
}

/**
 * Stage a clean, symlink-free, dependency-pinned temporary project workspace for isolated
 * worker execution (used by both source-parity rebuild and `audit_assembly.mjs`).
 */
export function stageSanitizedProject(projectDir, {
  frozenRuntimeDir = '/opt/runtime',
  frozenDepsDir = '/opt/deps/node_modules',
  verifyProtectedFiles = false,
  writableBuildDirs = false,
  identity = null,
} = {}) {
  const stageRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rl-stage-')));
  if (identity) {
    fs.chmodSync(stageRoot, 0o755);
  }
  const workDir = path.join(stageRoot, 'work');
  fs.mkdirSync(workDir, { recursive: true });

  // 1. Strictly sanitize agent-editable src/
  const srcDir = path.join(projectDir, 'src');
  if (!fs.existsSync(srcDir)) {
    fs.rmSync(stageRoot, { recursive: true, force: true });
    throw new SecuritySanitizationError('MISSING_SRC', 'Project is missing src/ directory');
  }
  const srcStats = sanitizeSourceTree(srcDir, path.join(workDir, 'src'), {
    rejectSymlinks: true,
    rejectNestedNodeModules: true,
  });

  // 2. Copy all remaining read-only static project subdirectories/files (e.g. materials/, assets/, refs/,
  //    profiles/, templates/, fonts/, index.html) without following symlinks or copying build outputs/secrets.
  const excludedTop = new Set([
    'src', 'node_modules', 'dist', '.runtime', '.git', 'captures',
    'package.json', 'package-lock.json', 'STATUS.json', '.DS_Store', '__pycache__',
  ]);
  for (const entry of fs.readdirSync(projectDir, { withFileTypes: true })) {
    if (excludedTop.has(entry.name) || entry.name.startsWith('._')) continue;
    const p = path.join(projectDir, entry.name);
    const lst = fs.lstatSync(p);
    if (lst.isSymbolicLink()) continue;
    if (lst.isDirectory()) {
      copyStaticTree(p, path.join(workDir, entry.name));
    } else if (lst.isFile()) {
      fs.copyFileSync(p, path.join(workDir, entry.name));
    }
  }

  // 3. Protected build/manifest files: verify against root-owned /opt/runtime/* when present
  const protectedEntries = [
    { rel: 'scripts/build.mjs', frozenName: 'build.mjs' },
    { rel: 'package.json', frozenName: 'package.json' },
    { rel: 'package-lock.json', frozenName: 'package-lock.json' },
  ];
  const protectedChecks = {};
  for (const { rel, frozenName } of protectedEntries) {
    const projFile = path.join(projectDir, rel);
    const frozenFile = path.join(frozenRuntimeDir, frozenName);
    const hasFrozen = fs.existsSync(frozenFile) && fs.lstatSync(frozenFile).isFile();
    const dstFile = path.join(workDir, rel);

    if (hasFrozen) {
      if (!fs.existsSync(projFile) || fs.lstatSync(projFile).isSymbolicLink() || sha256File(projFile) !== sha256File(frozenFile)) {
        protectedChecks[rel] = false;
        if (verifyProtectedFiles) {
          fs.rmSync(stageRoot, { recursive: true, force: true });
          throw new SecuritySanitizationError('PROTECTED_FILE_TAMPERED', `Protected file tampered or missing: ${rel}`, { rel });
        }
      } else {
        protectedChecks[rel] = true;
      }
      fs.mkdirSync(path.dirname(dstFile), { recursive: true });
      fs.copyFileSync(frozenFile, dstFile);
    } else if (fs.existsSync(projFile)) {
      assertRegularFile(projFile, rel);
      fs.mkdirSync(path.dirname(dstFile), { recursive: true });
      fs.copyFileSync(projFile, dstFile);
      protectedChecks[rel] = true;
    }
  }

  // 4. Bind immutable node_modules (/opt/deps/node_modules preferred over project node_modules)
  let resolvedNodeModules = null;
  if (fs.existsSync(frozenDepsDir)) {
    resolvedNodeModules = fs.realpathSync(frozenDepsDir);
  } else if (fs.existsSync(path.join(projectDir, 'node_modules'))) {
    resolvedNodeModules = fs.realpathSync(path.join(projectDir, 'node_modules'));
  }
  if (resolvedNodeModules) {
    fs.symlinkSync(resolvedNodeModules, path.join(workDir, 'node_modules'));
  }

  // Set read-only permissions for worker, plus writable dist/ & .runtime/ only when building
  if (identity) {
    prepareWorkerPermissions(workDir, identity, { writable: false });
  }
  const distDir = path.join(workDir, 'dist');
  const runtimeDir = path.join(workDir, '.runtime');
  const capturesDir = path.join(workDir, 'captures');
  if (writableBuildDirs) {
    fs.mkdirSync(distDir, { recursive: true });
    fs.mkdirSync(runtimeDir, { recursive: true });
    fs.mkdirSync(capturesDir, { recursive: true });
    if (identity) {
      prepareWorkerPermissions(distDir, identity, { writable: true });
      prepareWorkerPermissions(runtimeDir, identity, { writable: true });
      prepareWorkerPermissions(capturesDir, identity, { writable: true });
      const refsDir = path.join(workDir, 'refs');
      if (fs.existsSync(refsDir)) prepareWorkerPermissions(refsDir, identity, { writable: true });
    }
  }

  return {
    stageRoot,
    workDir,
    distDir,
    runtimeDir,
    resolvedNodeModules,
    srcStats,
    protectedChecks,
    cleanup() {
      fs.rmSync(stageRoot, { recursive: true, force: true });
    },
  };
}

/**
 * Auto-discover a read-only CJK font path when CJK_FONT_TTF is not explicitly exported,
 * so isolated source-parity rebuilds stay deterministic both in Harbor containers and bare-metal hosts.
 */
export function resolveFallbackCjkFont() {
  const candidates = [
    process.env.CJK_FONT_TTF,
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
    '/usr/share/fonts/truetype/noto/NotoSansSC-Regular.ttf',
    '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc',
    '/opt/runtime/fonts/NotoSansSC-400.ttf',
    '/root/autodl-tmp/AA-plan1212-codex/.runtime/data/fonts/NotoSansSC-400.ttf',
    '/root/autodl-tmp/aero-core-codex/.runtime/fonts/SC400.ttf',
  ].filter(Boolean);
  for (const p of candidates) {
    try {
      const st = fs.statSync(p);
      if (st.isFile() && st.size > 100_000) return p;
    } catch { /* ignore */ }
  }
  return null;
}

/**
 * Strip all secrets and host environment variables before launching an untrusted worker.
 */
export function buildStrippedEnv(extra = {}) {
  const safe = {
    PATH: process.env.PATH || '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
    LANG: process.env.LANG || 'C.UTF-8',
    NODE_ENV: 'production',
    CUDA_VISIBLE_DEVICES: '',
    HOME: '/nonexistent',
    TMPDIR: os.tmpdir(),
  };
  for (const allowKey of ['CJK_FONT_TTF', 'FONTCONFIG_FILE', 'PYTHON_FONTTOOLS']) {
    if (process.env[allowKey]) safe[allowKey] = process.env[allowKey];
  }
  if (!safe.CJK_FONT_TTF) {
    const discoveredFont = resolveFallbackCjkFont();
    if (discoveredFont) safe.CJK_FONT_TTF = discoveredFont;
  }
  for (const [k, v] of Object.entries(extra)) {
    if (v !== undefined && v !== null) safe[k] = String(v);
  }
  return safe;
}

function normalizeUniqueRealpaths(pathsList) {
  const out = [];
  const seen = new Set();
  for (const raw of pathsList || []) {
    if (!raw) continue;
    const resolved = path.resolve(raw);
    const candidates = [resolved];
    try {
      const rp = fs.realpathSync(resolved);
      if (rp !== resolved) candidates.push(rp);
    } catch {
      // target may not exist yet (e.g. output file inside an existing dir)
      try {
        const parentRp = fs.realpathSync(path.dirname(resolved));
        const joined = path.join(parentRp, path.basename(resolved));
        if (joined !== resolved) candidates.push(joined);
      } catch { /* ignore */ }
    }
    for (const c of candidates) {
      if (!seen.has(c)) {
        seen.add(c);
        out.push(c);
      }
    }
  }
  return out;
}

/**
 * Execute a Node.js worker script inside a RewardKit-style isolated sandbox:
 *   - Dedicated process group (`detached: true`) killed with SIGKILL on exit/timeout
 *   - Dropped UID/GID (`verifier_worker` / `nobody`) when running as root
 *   - Stripped environment (zero API keys / judge credentials)
 *   - Node `--permission` allowlisting exact FS read/write paths and denying `child_process`
 *     & `worker_threads` unless explicitly enabled (only for trusted `esbuild` rebuild)
 */
export async function runSandboxedNodeWorker({
  scriptPath,
  args = [],
  cwd,
  readPaths = [],
  writePaths = [],
  allowChildProcess = false,
  usePermissionModel = true,
  timeoutMs = 600_000,
  stdinData = null,
  env = {},
  identity = resolveWorkerIdentity(),
} = {}) {
  const permFlag = usePermissionModel ? detectPermissionFlag() : null;
  const realScript = fs.realpathSync(scriptPath);
  const realCwd = cwd ? fs.realpathSync(cwd) : path.dirname(realScript);

  const nodeArgs = [];
  if (permFlag) {
    nodeArgs.push(permFlag);
    const allowReads = normalizeUniqueRealpaths([realScript, path.dirname(realScript), realCwd, ...readPaths]);
    const allowWrites = normalizeUniqueRealpaths(writePaths);
    for (const r of allowReads) nodeArgs.push(`--allow-fs-read=${r}`);
    for (const w of allowWrites) nodeArgs.push(`--allow-fs-write=${w}`);
    if (allowChildProcess) nodeArgs.push('--allow-child-process');
  }
  nodeArgs.push(realScript, ...args);

  const spawnOpts = {
    cwd: realCwd,
    env: buildStrippedEnv(env),
    stdio: ['pipe', 'pipe', 'pipe'],
    detached: true,
  };
  if (identity) {
    spawnOpts.uid = identity.uid;
    spawnOpts.gid = identity.gid;
  }

  return await new Promise((resolve) => {
    const child = spawn(process.execPath, nodeArgs, spawnOpts);
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const killGroup = () => {
      if (child.pid) {
        try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already dead */ }
        try { process.kill(child.pid, 'SIGKILL'); } catch { /* already dead */ }
      }
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killGroup();
    }, timeoutMs);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      if (stdout.length < 256_000) stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 256_000) stderr += chunk;
    });

    if (stdinData !== null && stdinData !== undefined) {
      child.stdin.write(String(stdinData));
    }
    child.stdin.end();

    const finish = (status, signal, spawnError = null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      // Always kill entire process group to prevent lingering background daemons
      killGroup();
      resolve({
        status: spawnError ? -1 : status,
        signal,
        timedOut,
        spawnError: spawnError ? String(spawnError.message || spawnError) : null,
        stdout,
        stderr,
        workerIdentity: identity ? identity.username : 'current-user',
        permissionModelUsed: Boolean(permFlag),
        permissionFlag: permFlag,
      });
    };

    child.on('error', (err) => finish(-1, null, err));
    child.on('close', (code, signal) => finish(code, signal, null));
  });
}

export function createSealedNonce() {
  return crypto.randomBytes(32).toString('hex');
}

export function computeReportHmac(nonce, payloadJson) {
  return crypto.createHmac('sha256', String(nonce)).update(String(payloadJson)).digest('hex');
}

export function verifySealedEnvelope(rawText, expectedNonce) {
  let envelope;
  try {
    envelope = JSON.parse(rawText);
  } catch {
    return { ok: false, reason: 'invalid_envelope_json' };
  }
  if (!envelope || envelope.sealedEnvelope !== true || typeof envelope.payloadJson !== 'string' || typeof envelope.hmac !== 'string') {
    return { ok: false, reason: 'missing_sealed_envelope_fields' };
  }
  const expected = computeReportHmac(expectedNonce, envelope.payloadJson);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(envelope.hmac, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'hmac_mismatch' };
  }
  try {
    const payload = JSON.parse(envelope.payloadJson);
    return { ok: true, payload };
  } catch {
    return { ok: false, reason: 'invalid_payload_json' };
  }
}
