/**
 * Universal Harbor RL Environment Task Builder for Three.js Mechanical / CAD Assemblies
 *
 * Generates a complete, self-contained, single-container Harbor RL task from ANY built
 * mechanical-assembly-cad project + profile, supporting:
 *   - Modes:
 *       repair     (default): Deterministic degraded BEFORE starter -> repair assembly defects
 *       greenfield          : Clean minimal buildable starter + visual brief -> build from scratch
 *   - Delivery Channels (internal-only; channel id is never written into delivered files):
 *       platform_v2 (default): Single archive, amd64 CPU-only, reward.json + metrics.json, provenance.md
 *       qwen                 : Batch-ready unit with runtime_policy.json + runner/{run,reset,replay_reference,grade}.sh
 *       lab_v1               : Unpacked Harbor layout, binary reward_type, multi-arch Dockerfile ending USER root
 *
 * Usage:
 *   node build_rl_task.mjs --project /path/to/proj --profile appliance-thermal --task-name pyro-600-repair \
 *     --out /path/to/rl_task [--mode repair|greenfield] [--channel platform_v2|qwen|lab_v1] \
 *     [--brief-refs /path/to/own-renders] [--mount-skills /path/to/skills] [--node-modules /path/to/node_modules]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadProfile } from '../audit_assembly.mjs';
import { resolveFallbackCjkFont } from '../worker_sandbox.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VERIFIER_DIR = path.resolve(HERE, '..');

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

function copyTreeFiltered(src, dst, excludeNames = new Set(['node_modules', '.git', '.runtime', 'captures', 'dist', 'STATUS.json', '.DS_Store', '__pycache__'])) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (excludeNames.has(entry.name) || entry.name.startsWith('._') || entry.name.endsWith('.pyc')) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) copyTreeFiltered(s, d, excludeNames);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
}

function walkFiles(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(p, base, out);
    else if (entry.isFile()) out.push(path.relative(base, p));
  }
  return out;
}

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

/**
 * Create a deterministic degraded BEFORE starter by wrapping model export in src/model.js
 * with controlled, realistic mechanical assembly defects:
 *   1. Displaces a subset of parts causing both floating separation and severe inter-part penetration
 *   2. Collapses explode trajectory so exploded state retains severe overlaps
 *   3. Strips blockedBy DAG dependencies on displaced parts
 * The starter still builds and renders a valid 3D scene (VALID, not CONFIRMED_INVALID),
 * but fails objective clearance/support/explode/DAG gates until repaired.
 */
function injectStarterDefects(appDir, profile) {
  const modelPath = path.join(appDir, 'src/model.js');
  if (!fs.existsSync(modelPath)) {
    throw new Error(`Missing src/model.js in ${appDir}`);
  }
  const orig = fs.readFileSync(modelPath, 'utf8');
  const shiftUnits = profile.unit === 'm' ? 0.12 : 120; // 120 mm guaranteed > contactToleranceMm & > insetMm

  const hasExportAudit = /export\s+(const|function)\s+exportAuditScene\b/.test(orig);
  const patched = orig
    .replace(/export\s+function\s+createModel\b/, 'function __origCreateModel')
    .replace(/export\s+const\s+createModel\s*=/, 'const __origCreateModel =')
    .replace(/export\s+function\s+exportAuditScene\b/, 'function __origExportAuditScene')
    .replace(/export\s+const\s+exportAuditScene\s*=/, 'const __origExportAuditScene =');

  const wrapper = `
${patched}

// === STARTER DEFECT INJECTION (To be repaired by agent) ===
function __worldMetrics(obj) {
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
      const wx = e[0] * x + e[4] * y + e[8] * z + e[12];
      const wy = e[1] * x + e[5] * y + e[9] * z + e[13];
      const wz = e[2] * x + e[6] * y + e[10] * z + e[14];
      if (!sampleVert) sampleVert = [wx, wy, wz];
      if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
      if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
      if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
    }
  });
  if (!Number.isFinite(minX)) return null;
  const diag = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ);
  return { center: [(minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5], sampleVert, diag };
}

function __degradeStarterModel(m) {
  if (!m || !Array.isArray(m.parts) || m.parts.length < 6) return m;
  const shift = ${shiftUnits};
  const floatIdx = Math.floor(m.parts.length * 0.72);
  // Pick two substantial parts (by world diagonal) so smashing part B onto part A's real surface vertex always pierces
  const sized = m.parts
    .map((p, idx) => ({ idx, obj: p?.object || p?.group, met: (p?.object || p?.group) ? __worldMetrics(p.object || p.group) : null }))
    .filter((x) => x.idx !== floatIdx && x.obj?.position && x.met && x.met.diag > 0)
    .sort((a, b) => b.met.diag - a.met.diag);
  const penAIdx = sized[0]?.idx ?? Math.floor(m.parts.length * 0.15);
  const penBIdx = sized[1]?.idx ?? Math.floor(m.parts.length * 0.25);
  const floatObj0 = m.parts[floatIdx]?.object || m.parts[floatIdx]?.group;
  const floatBaseY = floatObj0?.position ? floatObj0.position.y : null;

  function applyDefects() {
    const floatObj = m.parts[floatIdx]?.object || m.parts[floatIdx]?.group;
    if (floatObj && floatObj.position && floatBaseY !== null) {
      floatObj.position.y = floatBaseY + shift;
      floatObj.updateMatrixWorld(true);
    }
    const objA = m.parts[penAIdx]?.object || m.parts[penAIdx]?.group;
    const objB = m.parts[penBIdx]?.object || m.parts[penBIdx]?.group;
    if (objA && objB && objB.position) {
      const mA = __worldMetrics(objA);
      const mB = __worldMetrics(objB);
      if (mA?.sampleVert && mB?.center) {
        const V3 = objB.position.constructor;
        const vTarget = new V3(mA.sampleVert[0], mA.sampleVert[1], mA.sampleVert[2]);
        const vCur = new V3(mB.center[0], mB.center[1], mB.center[2]);
        if (objB.parent?.worldToLocal) {
          objB.parent.worldToLocal(vTarget);
          objB.parent.worldToLocal(vCur);
        }
        objB.position.x += vTarget.x - vCur.x;
        objB.position.y += vTarget.y - vCur.y;
        objB.position.z += vTarget.z - vCur.z;
      } else if (objA.position) {
        objB.position.copy(objA.position);
      }
      objB.updateMatrixWorld(true);
    }
  }

  for (let i = 0; i < m.parts.length; i++) {
    if (Array.isArray(m.parts[i].blockedBy)) m.parts[i].blockedBy = [];
  }
  applyDefects();

  const origUpdate = m.update?.bind(m);
  if (origUpdate) {
    m.update = (kin, opts = {}) => {
      const nextOpts = opts && typeof opts.explode === 'number' ? { ...opts, explode: opts.explode * 0.08 } : opts;
      const res = origUpdate(kin, nextOpts);
      applyDefects();
      return res;
    };
  }
  const origPose = m.pose?.bind(m);
  if (origPose) {
    m.pose = (opts = {}) => {
      const nextOpts = opts && typeof opts.explode === 'number' ? { ...opts, explode: opts.explode * 0.08 } : opts;
      const res = origPose(nextOpts);
      applyDefects();
      return res;
    };
  }
  return m;
}

export function createModel(...args) {
  return __degradeStarterModel(__origCreateModel(...args));
}
${hasExportAudit ? 'export function exportAuditScene(...args) { return __degradeStarterModel(__origExportAuditScene(...args)); }' : 'export function exportAuditScene(...args) { return createModel(...args); }'}
`;
  fs.writeFileSync(modelPath, wrapper);
}

/**
 * Create a clean, buildable minimal Three.js starter skeleton for greenfield tasks.
 * Keeps package.json, package-lock.json, scripts/build.mjs, and profile config intact
 * while replacing src/ with a target-free base plate workbench.
 */
function buildGreenfieldStarter(appDir, taskName, profile) {
  const srcDir = path.join(appDir, 'src');
  fs.rmSync(srcDir, { recursive: true, force: true });
  fs.mkdirSync(srcDir, { recursive: true });

  const scale = profile.unit === 'm' ? 1 : 1000;
  const w = +(0.6 * scale).toFixed(4);
  const h = +(0.04 * scale).toFixed(4);
  const d = +(0.6 * scale).toFixed(4);
  const camD = +(1.6 * scale).toFixed(4);

  fs.writeFileSync(path.join(srcDir, 'model.js'), `import * as THREE from 'three';

export function createModel() {
  const root = new THREE.Group();
  root.name = 'assembly_root';

  const baseGeo = new THREE.BoxGeometry(${w}, ${h}, ${d});
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.2, roughness: 0.7 });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.name = 'starter_base_plate';
  baseMesh.position.set(0, ${+(h / 2).toFixed(4)}, 0);
  root.add(baseMesh);
  root.updateMatrixWorld(true);

  const parts = [
    {
      id: 'starter_base_plate',
      pn: 'BASE-001',
      name: 'Starter Base Plate',
      subassembly: 'base',
      object: baseMesh,
      blockedBy: [],
      explodeDir: [0, 0, 0],
      explodeDist: 0,
    },
  ];

  const model = {
    name: ${JSON.stringify(taskName)},
    unit: ${JSON.stringify(profile.unit)},
    root,
    parts,
    update(_kin, _opts = {}) {
      root.updateMatrixWorld(true);
    },
    pose(_opts = {}) {
      root.updateMatrixWorld(true);
    },
  };
  return model;
}

export function exportAuditScene() {
  return createModel();
}
`);

  fs.writeFileSync(path.join(srcDir, 'main.js'), `import * as THREE from 'three';
import { createModel } from './model.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b2028);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, ${+(0.01 * scale).toFixed(4)}, ${+(100 * scale).toFixed(4)});
camera.position.set(${camD}, ${+(camD * 0.75).toFixed(4)}, ${camD});
camera.lookAt(0, ${+(h / 2).toFixed(4)}, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
document.body.style.margin = '0';
document.body.style.overflow = 'hidden';
document.body.appendChild(renderer.domElement);

scene.add(new THREE.AmbientLight(0xffffff, 0.7));
const key = new THREE.DirectionalLight(0xffffff, 1.4);
key.position.set(${camD}, ${+(camD * 1.5).toFixed(4)}, ${+(camD * 0.8).toFixed(4)});
scene.add(key);

const model = createModel();
scene.add(model.root);

let explodeValue = 0;
function renderOnce() {
  model.pose({ explode: explodeValue });
  renderer.render(scene, camera);
}
renderOnce();

window.__CAD_APP__ = {
  ready: true,
  scene,
  camera,
  renderer,
  model,
  setExplode(v) { explodeValue = Number(v) || 0; renderOnce(); },
  reset() { explodeValue = 0; renderOnce(); },
  render: renderOnce,
};
`);

  if (!fs.existsSync(path.join(appDir, 'index.html'))) {
    fs.writeFileSync(path.join(appDir, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${taskName}</title></head>
<body><script type="module" src="./src/main.js"></script></body></html>
`);
  }
}

function buildBriefSpecMd(taskName, profile, hasRefs) {
  const safeSubsystems = (profile.requiredSubsystems || [])
    .filter((s) => typeof s === 'string' && !/[\u4e00-\u9fff]/.test(s))
    .join(', ') || 'structural frame, fasteners, primary moving assembly';
  return `# Public Assembly Specification — ${taskName}

## Domain & Scale
- **Domain Profile**: \`${profile.id}\`
- **Units**: \`${profile.unit}\` (\`unitToMm = ${profile.unitToMm}\`)
- **Typical Scale Range (mm)**: \`[${profile.typicalScaleMm.join(', ')}]\`
- **Part Count Budget**: compact \`[${profile.partCountRange.compact.join(', ')}]\`, standard \`[${profile.partCountRange.standard.join(', ')}]\`, flagship \`[${profile.partCountRange.flagship.join(', ')}]\`
- **Explode Mode**: \`${profile.explodeMode}\`

## Structural & Spatial Constraints
- **Support Connectivity**: \`${profile.spatialAudit.supportMode}\` (contact tolerance \`${profile.spatialAudit.contactToleranceMm} mm\`, ground tolerance \`${profile.spatialAudit.groundToleranceMm} mm\`)
- **Clearance & Interference**: Zero severe static inter-part penetrations, zero floating parts under non-penetrating support traversal.
- **Exploded View**: Zero collisions at full explosion (\`t = 1.0\`) with minimum terminal gap \`${profile.spatialAudit.terminalGapMm} mm\` and zero roundtrip drift (\`0 -> 1 -> 0\`).
- **Disassembly DAG**: Acyclic, non-trivial \`blockedBy\` dependency graph covering multi-stage teardown.
- **Materials & UV**: Metric UV0 (\`defaultMode = ${profile.uvPolicy.defaultMode}\`, \`defaultTileMm = ${profile.uvPolicy.defaultTileMm}\`), at least \`${profile.visualPolicy.pbrFamiliesMin}\` distinct PBR material families.
- **Required Subsystems**: ${safeSubsystems}
${hasRefs ? '\n## Visual References\nOwn-rendered reference views are staged under `/app/brief/references/`.\n' : ''}
## Deliverable Interface
- Editable source tree: \`/app/src/**\`
- Single-file offline bundle: \`/app/dist/index.html\` (< 10 MB, zero external requests, zero console/runtime errors)
- Runtime handle: \`window.__CAD_APP__\` exposing \`scene\`, \`camera\`, \`renderer\`, \`model\`, explode, standalone isolation, section cut, workbench/orthographic views, and reset.
`;
}

function buildTaskToml(taskName, channel, mountSkills) {
  if (channel === 'lab_v1') {
    return `[task]
name = "org/${taskName}"
reward_type = "binary"

[agent]
user = "agent"
timeout_sec = 14400
network_mode = "no-network"

[environment]
cpus = 4
memory_mb = 16384
network_mode = "no-network"${mountSkills ? '\nskills_dir = "/skills"' : ''}

[verifier]
timeout_sec = 3600
network_mode = "no-network"
`;
  }
  if (channel === 'qwen') {
    return `[task]
name = "org/${taskName}"
reward_type = "binary"

[agent]
user = "agent"
timeout_sec = 7200
network_mode = "no-network"

[environment]
cpus = 16
memory_mb = 16384
storage_mb = 16384
network_mode = "no-network"
workdir = "/app"${mountSkills ? '\nskills_dir = "/skills"' : ''}

[verifier]
user = "root"
timeout_sec = 1800
network_mode = "public"

[metadata]
version = "1.0.0"
task_type = "cad_assembly"
`;
  }
  // Default: platform_v2
  return `[task]
name = "org/${taskName}"

[environment]
docker_image = "TO_BE_SET"
cpus = 16
memory_mb = 16384
storage_mb = 16384
network_mode = "no-network"${mountSkills ? '\nskills_dir = "/skills"' : ''}

[agent]
user = "agent"
timeout_sec = 7200

[verifier]
user = "root"
timeout_sec = 1800
`;
}

function buildRuntimePolicyJson() {
  return JSON.stringify({
    cpus: 16,
    memory_mb: 16384,
    timeout_sec: 7200,
    verifier_timeout_sec: 1800,
    network_mode: 'no-network',
    max_artifact_bytes: 10_000_000,
    allow_existing_scene_increment: false,
  }, null, 2) + '\n';
}

function buildInstructionMd(taskName, profile, mode, channel, hasBrief, hasSkills) {
  const isGreenfield = mode === 'greenfield';
  const title = isGreenfield
    ? `Mechanical CAD Assembly Build — ${taskName}`
    : `Mechanical CAD Assembly Repair — ${taskName}`;
  const objective = isGreenfield
    ? `Build a complete Three.js offline mechanical CAD assembly in \`/app\` matching the public specification${hasBrief ? ' in `/app/brief/spec.md`' : ''} so that all physical clearance, support connectivity, exploded-view separation, disassembly dependency DAG, topology, Metric UV0, and PBR rendering requirements are satisfied.`
    : `Repair the Three.js offline mechanical CAD assembly in \`/app\` so that all physical clearance, support connectivity, exploded-view separation, disassembly dependency DAG, topology, Metric UV0, and PBR rendering requirements are satisfied.`;
  const initialState = isGreenfield
    ? `The starter workspace in \`/app\` contains a minimal, buildable Three.js skeleton (\`src/model.js\`, \`src/main.js\`) with only a placeholder base plate. It compiles via \`npm run build\` to \`dist/index.html\`, and requires building the full multi-part mechanical assembly, kinematics, exploded-view trajectories, disassembly DAG, and PBR material families.${hasBrief ? '\n- Review `/app/brief/spec.md` and visual reference views in `/app/brief/references/` before authoring.' : ''}${hasSkills ? '\n- Reusable domain references and authoring guides are mounted at `/skills`.' : ''}`
    : `The starter workspace in \`/app\` builds and renders an offline Three.js WebGL2 application (\`dist/index.html\`), with the following assembly defects to resolve:
- Severe inter-part static penetrations between subassembly components.
- Disconnected floating part(s) lacking physical support back to domain anchors (\`${profile.spatialAudit.supportMode}\`, tolerance \`${profile.spatialAudit.contactToleranceMm} mm\`).
- Collapsed exploded-view trajectories causing part overlaps and terminal gap violations at \`t = 1.0\` (minimum gap \`${profile.spatialAudit.terminalGapMm} mm\`).
- Incomplete or stripped \`blockedBy\` disassembly prerequisite DAG.`;

  const evalSection = channel === 'qwen'
    ? `The submission is accepted when the rebuilt offline bundle and source tree match the engineering requirements and pass all geometric, kinematic, topology, UV, material, and visual checks.`
    : `The verifier independently inspects the rebuilt offline HTML in headless Chromium (CPU SwiftShader) and audits world-space triangles from \`src/model.js\` using Dual-BVH geometry checks. Acceptance requires \`Q >= 80\` (10/90 general/task rubric, integer weights, 0-4 anchors) and all required gates passing.`;

  return `# ${title}

## Objective

${objective}

## Initial State

${initialState}

## Editable Scope & Protected Files

- **Editable**: \`/app/src/**\`
- **Protected (do not modify)**: \`/app/scripts/build.mjs\`, \`/app/package.json\`, \`/app/package-lock.json\`, \`/app/assets/**\`, \`/app/refs/**\`${hasBrief ? ', `/app/brief/**`' : ''}

## Completion Requirements

1. Rebuild the single-file offline bundle via \`npm run build\` so \`/app/dist/index.html\` (< 10 MB, zero external requests, zero runtime errors) matches the editable source tree exactly.
2. Achieve zero severe static penetrations, zero floating parts under non-penetrating support connectivity, and zero collisions at full explosion (\`t = 1.0\`) with zero roundtrip drift (\`0 -> 1 -> 0\`).
3. Maintain an acyclic, non-trivial \`blockedBy\` disassembly DAG, positive outward winding, finite non-degenerate Metric UV0, and profile PBR policy (\`${profile.id}\`, \`pbrFamiliesMin = ${profile.visualPolicy.pbrFamiliesMin}\`).
4. Preserve interactive workbench controls exposed on \`window.__CAD_APP__\` (explode, standalone isolation, section cut, workbench/orthographic views, and clean reset).

## Acceptance

${evalSection}
`;
}

function buildDockerfile(channel, hasBrief, hasSkills) {
  const fromLine = channel === 'lab_v1'
    ? 'FROM node:22-bookworm-slim'
    : 'FROM --platform=linux/amd64 node:22-bookworm-slim';
  const briefCopy = hasBrief ? 'COPY brief/ /app/brief/\n' : '';
  const skillsCopy = hasSkills ? 'COPY skills/ /skills/\n' : '';
  const finalUser = channel === 'lab_v1' ? 'USER root' : 'USER agent';
  return `${fromLine}

ENV DEBIAN_FRONTEND=noninteractive \\
    PLAYWRIGHT_BROWSERS_PATH=/opt/playwright \\
    CUDA_VISIBLE_DEVICES="" \\
    CJK_FONT_TTF=/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc

RUN apt-get update && apt-get install -y --no-install-recommends \\
    ca-certificates git python3 python3-fonttools python3-brotli fonts-noto-cjk procps \\
    libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 \\
    libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2 \\
    && rm -rf /var/lib/apt/lists/*

# Install immutable root-owned dependencies outside agent-writable workspace
WORKDIR /opt/deps
COPY app/package.json app/package-lock.json /opt/deps/
RUN npm ci --no-audit --no-fund && npx playwright install chromium \\
    && chmod -R a-w /opt/deps/node_modules

WORKDIR /app
COPY app/ /app/
${briefCopy}${skillsCopy}RUN ln -s /opt/deps/node_modules /app/node_modules \\
    && mkdir -p /opt/runtime /app/.runtime /app/dist /app/captures \\
    && cp /app/scripts/build.mjs /opt/runtime/build.mjs \\
    && cp /app/package.json /opt/runtime/package.json \\
    && cp /app/package-lock.json /opt/runtime/package-lock.json \\
    && chmod 0444 /opt/runtime/build.mjs /opt/runtime/package.json /opt/runtime/package-lock.json \\
    && npm run build \\
    && useradd -m -s /bin/bash agent \\
    && useradd -r -s /usr/sbin/nologin -d /nonexistent verifier_worker \\
    && chown -R root:root /app \\
    && chmod -R go-w /app \\
    && chown -R agent:agent /app/src /app/dist /app/.runtime /app/captures \\
    && chmod -R u+rwX /app/src /app/dist /app/.runtime /app/captures
${finalUser}
`;
}

function buildSolveSh() {
  return `#!/usr/bin/env bash
set -euo pipefail

APP_DIR="\${APP_DIR:-/app}"
SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"

cd "\${APP_DIR}"
mkdir -p "\${APP_DIR}/src" "\${APP_DIR}/.runtime" "\${APP_DIR}/dist"
find "\${APP_DIR}/src" -mindepth 1 -delete
cp -R "\${SCRIPT_DIR}/src/." "\${APP_DIR}/src/"
npm --prefix "\${APP_DIR}" run build
`;
}

function buildTestSh(profileId) {
  return `#!/usr/bin/env bash
set -euo pipefail

APP_DIR="\${APP_DIR:-/app}"
VERIFIER_OUT_DIR="\${VERIFIER_OUT_DIR:-/logs/verifier}"
TESTS_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
export CUDA_VISIBLE_DEVICES=""
unset VK_DRIVER_FILES VK_ICD_FILENAMES || true

mkdir -p "\${VERIFIER_OUT_DIR}"
if [[ "$(id -u)" == "0" ]]; then
  chmod 0700 "\${VERIFIER_OUT_DIR}" || true
fi

EXTRA_FLAGS=()
if [[ -f /opt/runtime/build.mjs || "\${VERIFY_SOURCE_PARITY:-0}" == "1" ]]; then
  EXTRA_FLAGS+=(--verify-source-parity)
fi
if [[ -f "\${TESTS_DIR}/verifier/kinematics_hook.mjs" ]]; then
  EXTRA_FLAGS+=(--kinematics-hook "\${TESTS_DIR}/verifier/kinematics_hook.mjs")
fi

exec node "\${TESTS_DIR}/verifier/run_verifier.mjs" \\
  --project "\${APP_DIR}" \\
  --profile "${profileId}" \\
  --profiles-dir "\${TESTS_DIR}/verifier/profiles" \\
  --out-dir "\${VERIFIER_OUT_DIR}" \\
  --backend swiftshader \\
  --rl \\
  "\${EXTRA_FLAGS[@]}" \\
  "$@"
`;
}

function buildProvenanceMd(taskName, mode, modelLabel) {
  return `# Provenance and Rights Declaration — ${taskName}

## Text (Instructions, Starter Code, Verifier, Rubric)
- **Category**: Self-created / Synthetic (${modelLabel})
- **Details**: Task brief, ${mode} starter harness, profile-driven Dual-BVH verifier, and 10/90 rubric were authored directly for this benchmark task with zero third-party copyrighted text.

## Media (3D Geometry, Procedural PBR Textures, Reference Renders)
- **Category**: Self-created / Synthetic (${modelLabel})
- **Details**: All 3D CAD geometry and PBR maps are generated procedurally in Three.js source code. Any staged reference images are rendered directly from the task's own reference solution; zero external copyrighted images, game rips, or unlicensed marketplace models are included.
`;
}

function writeQwenRunner(outDir) {
  const runnerDir = path.join(outDir, 'runner');
  fs.mkdirSync(runnerDir, { recursive: true });
  fs.writeFileSync(path.join(runnerDir, 'run.sh'), `#!/usr/bin/env bash
set -euo pipefail
APP_DIR="\${APP_DIR:-/app}"
cd "\${APP_DIR}"
npm run build
`, { mode: 0o755 });
  fs.writeFileSync(path.join(runnerDir, 'reset.sh'), `#!/usr/bin/env bash
set -euo pipefail
APP_DIR="\${APP_DIR:-/app}"
TASK_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")/.." && pwd)"
mkdir -p "\${APP_DIR}/src" "\${APP_DIR}/.runtime" "\${APP_DIR}/dist"
find "\${APP_DIR}/src" -mindepth 1 -delete
cp -R "\${TASK_DIR}/environment/app/src/." "\${APP_DIR}/src/"
npm --prefix "\${APP_DIR}" run build
`, { mode: 0o755 });
  fs.writeFileSync(path.join(runnerDir, 'replay_reference.sh'), `#!/usr/bin/env bash
set -euo pipefail
TASK_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")/.." && pwd)"
exec bash "\${TASK_DIR}/solution/solve.sh" "$@"
`, { mode: 0o755 });
  fs.writeFileSync(path.join(runnerDir, 'grade.sh'), `#!/usr/bin/env bash
set -euo pipefail
TASK_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")/.." && pwd)"
exec bash "\${TASK_DIR}/tests/test.sh" "$@"
`, { mode: 0o755 });
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.project || !args.out) {
    console.error('Usage: node build_rl_task.mjs --project <dir> --profile <id> --task-name <name> --out <dir> [--mode repair|greenfield] [--channel platform_v2|qwen|lab_v1] [--brief-refs <dir>] [--mount-skills <dir>] [--node-modules <dir>]');
    process.exit(1);
  }
  const projectDir = path.resolve(args.project);
  const outDir = path.resolve(args.out);
  const profileId = args.profile || 'generic-fallback';
  const mode = args.mode || 'repair';
  const channel = args.channel || 'platform_v2';
  if (!['repair', 'greenfield'].includes(mode)) throw new Error(`Invalid --mode: ${mode}`);
  if (!['platform_v2', 'qwen', 'lab_v1'].includes(channel)) throw new Error(`Invalid --channel: ${channel}`);

  const defaultSuffix = mode === 'greenfield' ? '-build' : '-repair';
  const taskName = args['task-name'] || path.basename(projectDir).replace(/-cad-codex$/, '') + defaultSuffix;
  const profile = loadProfile(profileId, projectDir, args['profiles-dir']);

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  // 1. Copy clean Oracle solution sources
  const solSrcDir = path.join(outDir, 'solution/src');
  copyTreeFiltered(path.join(projectDir, 'src'), solSrcDir);
  fs.writeFileSync(path.join(outDir, 'solution/solve.sh'), buildSolveSh(), { mode: 0o755 });

  // 2. Build environment/app (repair degraded BEFORE starter OR greenfield minimal starter)
  const envAppDir = path.join(outDir, 'environment/app');
  copyTreeFiltered(projectDir, envAppDir);
  if (mode === 'greenfield') {
    buildGreenfieldStarter(envAppDir, taskName, profile);
  } else {
    injectStarterDefects(envAppDir, profile);
  }

  // Optional brief (always generated for greenfield, or whenever --brief-refs is provided)
  let hasBrief = false;
  if (mode === 'greenfield' || args['brief-refs']) {
    hasBrief = true;
    const briefDir = path.join(outDir, 'environment/brief');
    fs.mkdirSync(briefDir, { recursive: true });
    let hasRefs = false;
    if (args['brief-refs'] && fs.existsSync(args['brief-refs'])) {
      hasRefs = true;
      copyTreeFiltered(path.resolve(args['brief-refs']), path.join(briefDir, 'references'));
    }
    fs.writeFileSync(path.join(briefDir, 'spec.md'), buildBriefSpecMd(taskName, profile, hasRefs));
  }

  // Optional skills mount (excluding RL-env authoring skills)
  let hasSkills = false;
  if (args['mount-skills'] && fs.existsSync(args['mount-skills'])) {
    hasSkills = true;
    const excludeSkills = new Set([
      'node_modules', '.git', '.DS_Store', '__pycache__',
      'mechanical-rl-env-building', 'rl-env-building', 'game-seed-to-harbor',
    ]);
    copyTreeFiltered(path.resolve(args['mount-skills']), path.join(outDir, 'environment/skills'), excludeSkills);
  }

  // Build starter dist/index.html if node_modules available (using temp symlink, then remove symlink so task stays clean)
  const nmSrc = args['node-modules'] || (fs.existsSync(path.join(projectDir, 'node_modules')) ? fs.realpathSync(path.join(projectDir, 'node_modules')) : null);
  if (nmSrc && fs.existsSync(nmSrc)) {
    const tmpNm = path.join(envAppDir, 'node_modules');
    const rtDir = path.join(envAppDir, '.runtime');
    fs.mkdirSync(rtDir, { recursive: true });
    fs.symlinkSync(nmSrc, tmpNm);
    try {
      const buildEnv = { ...process.env };
      if (!buildEnv.CJK_FONT_TTF) {
        const f = resolveFallbackCjkFont();
        if (f) buildEnv.CJK_FONT_TTF = f;
      }
      execFileSync('npm', ['--prefix', envAppDir, 'run', 'build'], { env: buildEnv, stdio: 'inherit', timeout: 180_000 });
    } finally {
      fs.rmSync(tmpNm, { force: true });
      fs.rmSync(rtDir, { recursive: true, force: true });
    }
  }

  // 3. Dockerfile, task.toml, instruction.md, channel-specific files
  fs.writeFileSync(path.join(outDir, 'environment/Dockerfile'), buildDockerfile(channel, hasBrief, hasSkills));
  fs.writeFileSync(path.join(outDir, 'task.toml'), buildTaskToml(taskName, channel, hasSkills));
  fs.writeFileSync(path.join(outDir, 'instruction.md'), buildInstructionMd(taskName, profile, mode, channel, hasBrief, hasSkills));
  if (channel === 'platform_v2') {
    fs.writeFileSync(path.join(outDir, 'provenance.md'), buildProvenanceMd(taskName, mode, args['model-label'] || 'in-house engineering pipeline'));
  } else if (channel === 'qwen') {
    fs.writeFileSync(path.join(outDir, 'runtime_policy.json'), buildRuntimePolicyJson());
    writeQwenRunner(outDir);
  }

  // 4. Frozen Verifier & Profile under tests/
  const testVerDir = path.join(outDir, 'tests/verifier');
  const testProfDir = path.join(testVerDir, 'profiles');
  fs.mkdirSync(testProfDir, { recursive: true });
  for (const f of ['worker_sandbox.mjs', 'bvh_geometry.mjs', 'audit_assembly.mjs', 'audit_browser_rl.mjs', 'score_assembly.mjs', 'run_verifier.mjs', 'mech_rubric_v3.json']) {
    fs.copyFileSync(path.join(VERIFIER_DIR, f), path.join(testVerDir, f));
  }
  fs.writeFileSync(path.join(testProfDir, `${profile.id}.json`), JSON.stringify(profile, null, 2) + '\n');
  fs.writeFileSync(path.join(outDir, 'tests/test.sh'), buildTestSh(profile.id), { mode: 0o755 });

  // 5. Generate MANIFEST.sha256
  const allFiles = walkFiles(outDir).filter((f) => f !== 'MANIFEST.sha256');
  const manifestLines = allFiles.map((rel) => `${sha256File(path.join(outDir, rel))}  ${rel}`);
  fs.writeFileSync(path.join(outDir, 'MANIFEST.sha256'), manifestLines.join('\n') + '\n');

  console.log(JSON.stringify({
    ok: true,
    taskName,
    mode,
    profileId: profile.id,
    outDir,
    hasBrief,
    hasSkills,
    filesCount: allFiles.length,
    manifestPath: path.join(outDir, 'MANIFEST.sha256'),
  }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
