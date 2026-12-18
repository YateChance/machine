/**
 * Zero-Trust Black-Box 3D Mechanical Assembly Geometry, Topology, Support & Explode Verifier (v3.0)
 *
 * Audits ANY Three.js mechanical / CAD / hard-surface assembly directly from real world-space triangles
 * (NEVER trusts author-reported runDiagnostics()):
 *   1. Static Inter-Part Penetration (Exact Dual-BVH Triangle-Triangle Strict Pierce + Containment + Depth mm)
 *   2. Topology, Watertightness, Winding, Normals, Metric UV0 & BOM Multi-Scale Granularity
 *   3. Contact Connectivity & Profile-Aware Multi-Root Support Graph (non-penetrating contact edges only)
 *   4. Motion-Pose Dynamic Penetration & Detachment Audit
 *   5. Exploded-View Full-Sweep (0 < t <= 1), Terminal Gap, Coaxial Withdrawal, Standalone Isolation & Zero-Drift
 *   6. Reversible Acyclic BOM Dependency DAG Audit
 *
 * Usage:
 *   node audit_assembly.mjs --self-test
 *   node audit_assembly.mjs --project /path/to/project --profile appliance-thermal --out report.json
 *   node audit_assembly.mjs --project /path/to/project --profile ground-vehicle --rl --out report.json
 *   node audit_assembly.mjs --target chronodex --project /path/to/chronodex-rubik-cad-codex --out report.json
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  aabbDistSq,
  bvhPairMinDist,
  bvhPairPenetration,
  extractWorldPartBVH,
  TriangleBVH,
} from './bvh_geometry.mjs';

// Capture pristine built-in bindings BEFORE any untrusted agent module is ever imported
const PRISTINE = Object.freeze({
  readFileSync: fs.readFileSync.bind(fs),
  writeFileSync: fs.writeFileSync.bind(fs),
  mkdirSync: fs.mkdirSync.bind(fs),
  jsonStringify: JSON.stringify,
  createHmac: crypto.createHmac,
  createHash: crypto.createHash,
  getOwnPropertyNames: Object.getOwnPropertyNames,
  getOwnPropertyDescriptor: Object.getOwnPropertyDescriptor,
});

function snapshotBuiltinIntegrity() {
  const targets = [
    ['Object.prototype', Object.prototype],
    ['Array.prototype', Array.prototype],
    ['Float32Array.prototype', Float32Array.prototype],
    ['Float64Array.prototype', Float64Array.prototype],
    ['Int32Array.prototype', Int32Array.prototype],
    ['Map.prototype', Map.prototype],
    ['Set.prototype', Set.prototype],
    ['JSON', JSON],
    ['Math', Math],
    ['fs', fs],
  ];
  const snap = [];
  for (const [label, obj] of targets) {
    const names = PRISTINE.getOwnPropertyNames(obj);
    const props = new Map();
    for (const k of names) {
      const desc = PRISTINE.getOwnPropertyDescriptor(obj, k);
      props.set(k, {
        value: desc?.value,
        get: desc?.get,
        set: desc?.set,
        writable: desc?.writable,
        configurable: desc?.configurable,
      });
    }
    snap.push({ label, obj, props });
  }
  return snap;
}

function assertBuiltinIntegrity(snap) {
  for (const { label, obj, props } of snap) {
    const currentNames = PRISTINE.getOwnPropertyNames(obj);
    if (currentNames.length !== props.size) {
      throw new Error(`TAMPER_DETECTED: ${label} property count changed (${props.size} -> ${currentNames.length})`);
    }
    for (const k of currentNames) {
      if (!props.has(k)) {
        throw new Error(`TAMPER_DETECTED: unexpected property added to ${label}.${k}`);
      }
      const prev = props.get(k);
      const cur = PRISTINE.getOwnPropertyDescriptor(obj, k);
      if (
        !Object.is(cur?.value, prev.value) ||
        cur?.get !== prev.get ||
        cur?.set !== prev.set
      ) {
        throw new Error(`TAMPER_DETECTED: mutated built-in ${label}.${k}`);
      }
    }
  }
}

async function readSealedNonceFromStdin() {
  return await new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      if (data.length < 4096) data += chunk;
    });
    process.stdin.on('end', () => resolve(data.trim()));
    process.stdin.on('error', reject);
    process.stdin.resume();
  });
}

const HERE = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith('--')) {
      const eq = k.indexOf('=');
      if (eq > 0) {
        args[k.slice(2, eq)] = k.slice(eq + 1);
        continue;
      }
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[k.slice(2)] = true;
      } else {
        args[k.slice(2)] = next;
        i++;
      }
    }
  }
  return args;
}

class UnionFind {
  constructor(n) {
    this.parent = Int32Array.from({ length: n }, (_, i) => i);
    this.size = Int32Array.from({ length: n }, () => 1);
  }
  find(x) {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];
      x = this.parent[x];
    }
    return x;
  }
  union(a, b) {
    let ra = this.find(a);
    let rb = this.find(b);
    if (ra === rb) return;
    if (this.size[ra] < this.size[rb]) [ra, rb] = [rb, ra];
    this.parent[rb] = ra;
    this.size[ra] += this.size[rb];
  }
}

function round(v, d = 3) {
  if (!Number.isFinite(v)) return null;
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

export function loadProfile(profileId = 'generic-fallback', projectDir = null, profilesDir = null) {
  if (typeof profileId === 'object' && profileId !== null) return profileId;
  if (profileId.endsWith('.json') && fs.existsSync(profileId)) {
    return JSON.parse(fs.readFileSync(profileId, 'utf8'));
  }
  const candidates = [
    profilesDir && path.join(profilesDir, `${profileId}.json`),
    projectDir && path.join(projectDir, 'profiles', `${profileId}.json`),
    path.resolve(HERE, '../../.agents/skills/mechanical-assembly-cad/profiles', `${profileId}.json`),
    '/root/autodl-tmp/GameDev/WebGame/Skills/Custom/mechanical-assembly-cad/profiles/' + `${profileId}.json`,
    '/root/autodl-tmp/.agents/skills/mechanical-assembly-cad/profiles/' + `${profileId}.json`,
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    }
  }
  throw new Error(`Profile not found: ${profileId} (searched ${candidates.join(', ')})`);
}

/**
 * Sweep-and-prune broad-phase along X axis: returns all pairs (i, j) whose AABBs are within `margin`.
 */
export function broadPhasePairs(bvhs, margin = 0) {
  const n = bvhs.length;
  const order = Array.from({ length: n }, (_, i) => i);
  order.sort((a, b) => bvhs[a].aabb[0] - bvhs[b].aabb[0]);
  const pairs = [];
  for (let ai = 0; ai < n; ai++) {
    const i = order[ai];
    const boxI = bvhs[i].aabb;
    const maxXi = boxI[3] + margin;
    for (let aj = ai + 1; aj < n; aj++) {
      const j = order[aj];
      const boxJ = bvhs[j].aabb;
      if (boxJ[0] > maxXi) break;
      if (
        boxI[1] - margin <= boxJ[4] &&
        boxI[4] + margin >= boxJ[1] &&
        boxI[2] - margin <= boxJ[5] &&
        boxI[5] + margin >= boxJ[2]
      ) {
        pairs.push(i < j ? [i, j] : [j, i]);
      }
    }
  }
  return pairs;
}

/**
 * Audit 1: Exact All-Pairs Penetration Scan at current pose.
 */
export function runPenetrationScan(parts, bvhs, { touchEps = 0.015, depthFloorMm = 0.05, severeFloorMm = 0.5 } = {}) {
  const pairs = broadPhasePairs(bvhs, -touchEps * 0.25);
  const collisions = [];
  let totalTested = 0;

  for (const [i, j] of pairs) {
    totalTested++;
    const hit = bvhPairPenetration(bvhs[i], bvhs[j], touchEps);
    if (!hit) continue;
    if (hit.penetrationDepth_mm < depthFloorMm && !hit.contained) continue;

    const pA = parts[i];
    const pB = parts[j];
    const severity =
      hit.penetrationDepth_mm > severeFloorMm || hit.contained
        ? 'severe'
        : hit.penetrationDepth_mm > Math.max(depthFloorMm * 2, 0.15)
          ? 'moderate'
          : 'minor';

    collisions.push({
      partA: pA.id,
      partB: pB.id,
      subA: pA.subassemblyId,
      subB: pB.subassemblyId,
      catA: pA.category,
      catB: pB.category,
      severity,
      contained: hit.contained,
      pierceTriPairs: hit.pierceCount,
      penetrationDepth_mm: round(hit.penetrationDepth_mm, 3),
      intersectSpan_mm: round(hit.intersectSpan_mm, 3),
      worldPoint: hit.worldPoint.map((x) => round(x, 2)),
    });
  }

  collisions.sort((a, b) => b.penetrationDepth_mm - a.penetrationDepth_mm);

  const bySeverity = { severe: 0, moderate: 0, minor: 0 };
  const byCategoryPair = {};
  for (const c of collisions) {
    bySeverity[c.severity]++;
    const key = [c.catA, c.catB].sort().join(' x ');
    byCategoryPair[key] = (byCategoryPair[key] || 0) + 1;
  }

  return {
    broadPhasePairs: totalTested,
    totalPenetratingPairs: collisions.length,
    bySeverity,
    byCategoryPair,
    maxPenetrationDepth_mm: collisions.length ? collisions[0].penetrationDepth_mm : 0,
    topCollisions: collisions.slice(0, 25),
    allCollisionKeys: new Set(collisions.map((c) => `${c.partA}|${c.partB}`)),
  };
}

function isRootAnchorPart(part, bvh, rootAnchors, groundToleranceMm, unitToMm) {
  const tags = new Set(part.tags || []);
  for (const anchor of rootAnchors || []) {
    if (anchor.type === 'ground_y') {
      const targetMm = (anchor.y ?? 0) * unitToMm;
      const tol = anchor.tolMm ?? groundToleranceMm ?? 2.0;
      if (Math.abs(bvh.aabb[1] - targetMm) <= tol) return { ok: true, gapMm: Math.abs(bvh.aabb[1] - targetMm), type: 'ground_y' };
    } else if (anchor.type === 'part_ids') {
      if ((anchor.ids || anchor.partIds || []).includes(part.id)) return { ok: true, gapMm: 0, type: 'part_ids' };
    } else if (anchor.type === 'anchor_tag') {
      if (part.supportRoot === true || (anchor.tag && tags.has(anchor.tag))) return { ok: true, gapMm: 0, type: 'anchor_tag' };
    } else if (anchor.type === 'wall_tag' || anchor.type === 'ceiling_tag') {
      if (tags.has(anchor.tag ?? anchor.type)) return { ok: true, gapMm: 0, type: anchor.type };
    }
  }
  return { ok: false, gapMm: Infinity, type: null };
}

/**
 * Audit 2: Profile-Aware Support & Contact Connectivity Graph (non-penetrating edges optional).
 */
export function runFloatingScan(
  parts,
  bvhs,
  {
    contactTolMm = 0.5,
    anchorIds = [],
    rootAnchors = null,
    supportMode = 'single_component',
    groundToleranceMm = 2.0,
    unitToMm = 1,
    externalSubassemblies = new Set(),
    penetratingKeys = null,
  } = {},
) {
  const n = parts.length;
  const uf = new UnionFind(n);
  const pairs = broadPhasePairs(bvhs, contactTolMm);
  let contactEdges = 0;
  let skippedPenetratingEdges = 0;
  const degree = new Int32Array(n);

  for (const [i, j] of pairs) {
    const pA = parts[i], pB = parts[j];
    const extI = externalSubassemblies.has(pA.subassemblyId);
    const extJ = externalSubassemblies.has(pB.subassemblyId);
    if (penetratingKeys && (penetratingKeys.has(`${pA.id}|${pB.id}`) || penetratingKeys.has(`${pB.id}|${pA.id}`))) {
      skippedPenetratingEdges++;
      continue;
    }
    const dist = bvhPairMinDist(bvhs[i], bvhs[j], contactTolMm, contactTolMm * 0.99);
    if (dist <= contactTolMm) {
      contactEdges++;
      degree[i]++;
      degree[j]++;
      if (extI === extJ) {
        uf.union(i, j);
      }
    }
  }

  const mainIndices = [];
  const extIndices = [];
  for (let i = 0; i < n; i++) {
    if (externalSubassemblies.has(parts[i].subassemblyId)) extIndices.push(i);
    else mainIndices.push(i);
  }

  // Determine valid support roots
  const validRoots = [];
  const effectiveAnchors = rootAnchors && rootAnchors.length
    ? rootAnchors
    : anchorIds.length
      ? [{ type: 'part_ids', ids: anchorIds }]
      : [];

  for (const i of mainIndices) {
    const hit = isRootAnchorPart(parts[i], bvhs[i], effectiveAnchors, groundToleranceMm, unitToMm);
    if (hit.ok) validRoots.push({ index: i, id: parts[i].id, type: hit.type, gapMm: round(hit.gapMm, 3) });
  }

  const compCounts = new Map();
  for (const i of mainIndices) {
    const r = uf.find(i);
    compCounts.set(r, (compCounts.get(r) || 0) + 1);
  }

  const supportedComponents = new Set();
  let usedFallbackLargest = false;
  if (validRoots.length > 0) {
    if (supportMode === 'multi_root') {
      for (const vr of validRoots) supportedComponents.add(uf.find(vr.index));
    } else {
      // single_component: pick the root belonging to the largest anchored component (or first root)
      let bestRoot = validRoots[0];
      let bestSize = compCounts.get(uf.find(bestRoot.index)) || 0;
      for (const vr of validRoots) {
        const sz = compCounts.get(uf.find(vr.index)) || 0;
        if (sz > bestSize) { bestSize = sz; bestRoot = vr; }
      }
      supportedComponents.add(uf.find(bestRoot.index));
    }
  } else if (effectiveAnchors.length === 0) {
    // Legacy mode without anchors: largest component
    usedFallbackLargest = true;
    let mainRoot = -1, bestCnt = -1;
    for (const [r, cnt] of compCounts) {
      if (cnt > bestCnt) { bestCnt = cnt; mainRoot = r; }
    }
    if (mainRoot >= 0) supportedComponents.add(mainRoot);
  }
  // If effectiveAnchors WAS specified and validRoots.length === 0, supportedComponents stays EMPTY (all parts ungrounded/floating!)

  const floatingParts = [];
  let connectedCount = 0;
  for (const i of mainIndices) {
    if (supportedComponents.has(uf.find(i))) {
      connectedCount++;
      continue;
    }
    let nearestId = null;
    let nearestGap = Infinity;
    for (const j of mainIndices) {
      if (i === j || uf.find(j) === uf.find(i)) continue;
      const lbSq = aabbDistSq(bvhs[i].aabb, 0, bvhs[j].aabb, 0);
      if (lbSq >= nearestGap * nearestGap) continue;
      const d = bvhPairMinDist(bvhs[i], bvhs[j], nearestGap);
      if (d < nearestGap) {
        nearestGap = d;
        nearestId = parts[j].id;
      }
    }
    floatingParts.push({
      partId: parts[i].id,
      subassemblyId: parts[i].subassemblyId,
      category: parts[i].category,
      componentSize: compCounts.get(uf.find(i)),
      localContactDegree: degree[i],
      nearestMainPartId: nearestId,
      nearestGap_mm: round(nearestGap, 3),
    });
  }

  floatingParts.sort((a, b) => (b.nearestGap_mm ?? Infinity) - (a.nearestGap_mm ?? Infinity));

  const extFloating = [];
  if (extIndices.length > 1) {
    const extComps = new Map();
    for (const i of extIndices) {
      const r = uf.find(i);
      extComps.set(r, (extComps.get(r) || 0) + 1);
    }
    let extRoot = -1, best = -1;
    for (const [r, cnt] of extComps) if (cnt > best) { best = cnt; extRoot = r; }
    for (const i of extIndices) {
      if (uf.find(i) === extRoot) continue;
      let nearestId = null, nearestGap = Infinity;
      for (const j of extIndices) {
        if (uf.find(j) !== extRoot) continue;
        const lbSq = aabbDistSq(bvhs[i].aabb, 0, bvhs[j].aabb, 0);
        if (lbSq >= nearestGap * nearestGap) continue;
        const d = bvhPairMinDist(bvhs[i], bvhs[j], nearestGap);
        if (d < nearestGap) { nearestGap = d; nearestId = parts[j].id; }
      }
      extFloating.push({
        partId: parts[i].id,
        subassemblyId: parts[i].subassemblyId,
        nearestPartId: nearestId,
        nearestGap_mm: round(nearestGap, 3),
      });
    }
  }

  return {
    contactTolMm,
    supportMode,
    validRootCount: validRoots.length,
    validRootsSample: validRoots.slice(0, 12),
    usedFallbackLargest,
    mainPartCount: mainIndices.length,
    connectedToMainCount: connectedCount,
    connectivityRatio: round(connectedCount / Math.max(1, mainIndices.length), 4),
    mainComponentCount: compCounts.size,
    contactEdges,
    skippedPenetratingEdges,
    floatingCount: floatingParts.length,
    floatingParts: floatingParts.slice(0, 30),
    externalManipulandumCount: extIndices.length,
    externalFloatingCount: extFloating.length,
    externalFloating: extFloating.slice(0, 15),
  };
}

/**
 * Audit 6: Reversible Acyclic DAG Audit on BOM blockedBy links.
 */
function auditDAG(parts) {
  const byId = new Map();
  const duplicateIds = [];
  for (const p of parts) {
    if (byId.has(p.id)) duplicateIds.push(p.id);
    else byId.set(p.id, p);
  }
  const missingBlockers = [];
  const inDegree = new Map();
  const dependents = new Map();
  let totalEdges = 0;
  let partsWithBlockers = 0;

  for (const p of parts) {
    const blockers = Array.isArray(p.blockedBy) ? p.blockedBy : [];
    if (blockers.length > 0) partsWithBlockers++;
    inDegree.set(p.id, 0);
    dependents.set(p.id, []);
  }
  for (const p of parts) {
    for (const b of p.blockedBy || []) {
      if (!byId.has(b)) {
        missingBlockers.push({ part: p.id, missingBlocker: b });
      } else {
        totalEdges++;
        inDegree.set(p.id, (inDegree.get(p.id) || 0) + 1);
        dependents.get(b).push(p.id);
      }
    }
  }
  const queue = [];
  for (const [id, deg] of inDegree) if (deg === 0) queue.push(id);
  const visited = [];
  while (queue.length) {
    const cur = queue.shift();
    visited.push(cur);
    for (const nxt of dependents.get(cur) || []) {
      const d = inDegree.get(nxt) - 1;
      inDegree.set(nxt, d);
      if (d === 0) queue.push(nxt);
    }
  }
  const cycleCount = byId.size - visited.length;
  return {
    uniquePartIds: byId.size,
    duplicateIds,
    totalBlockedByEdges: totalEdges,
    partsWithBlockers,
    hasNonTrivialDAG: totalEdges > 0,
    missingBlockers: missingBlockers.slice(0, 20),
    acyclic: cycleCount === 0 && missingBlockers.length === 0 && duplicateIds.length === 0,
    cycleNodesCount: cycleCount,
  };
}

/**
 * Compute BOM granularity, diversity, micro-hardware ratio & multi-scale span log10(D95/D05).
 */
function computeBOMStats(parts, bvhs) {
  const partNumbers = new Set();
  const subCounts = {};
  const diags = [];
  let microHardware = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  const microRegex = /fastener|bolt|screw|nut|washer|pin|clip|ring|circlip|bearing|rivet|dowel|spring|gasket|seal|o[-_]?ring|stud|hinge/i;

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.partNumber) partNumbers.add(p.partNumber);
    subCounts[p.subassemblyId] = (subCounts[p.subassemblyId] || 0) + 1;
    if (microRegex.test(p.category || '') || microRegex.test(p.id || '') || microRegex.test(p.name || '')) {
      microHardware++;
    }
    if (p.stats.diag_mm > 0) diags.push(p.stats.diag_mm);
    const b = bvhs[i].aabb;
    if (b[0] < minX) minX = b[0];
    if (b[1] < minY) minY = b[1];
    if (b[2] < minZ) minZ = b[2];
    if (b[3] > maxX) maxX = b[3];
    if (b[4] > maxY) maxY = b[4];
    if (b[5] > maxZ) maxZ = b[5];
  }

  diags.sort((a, b) => a - b);
  const pct = (q) => (diags.length ? diags[Math.min(diags.length - 1, Math.floor(q * diags.length))] : 0);
  const d05 = pct(0.05);
  const d95 = pct(0.95);
  const multiScaleSpan = d05 > 1e-6 && d95 > d05 ? Math.log10(d95 / d05) : 0;

  return {
    totalInstances: parts.length,
    uniquePartNumbers: partNumbers.size || parts.length,
    hasExplicitPartNumbers: partNumbers.size > 0,
    subassemblyCount: Object.keys(subCounts).length,
    subassemblyCounts: subCounts,
    microHardwareCount: microHardware,
    microHardwareRatio: round(microHardware / Math.max(1, parts.length), 4),
    d05_mm: round(d05, 2),
    d95_mm: round(d95, 2),
    multiScaleSpan_log10: round(multiScaleSpan, 3),
    envelopeMin_mm: [round(minX, 2), round(minY, 2), round(minZ, 2)],
    envelopeMax_mm: [round(maxX, 2), round(maxY, 2), round(maxZ, 2)],
    envelopeSize_mm: [round(maxX - minX, 2), round(maxY - minY, 2), round(maxZ - minZ, 2)],
    groundMinY_mm: round(minY, 3),
  };
}

/**
 * Audit 4: Exploded-View Full-Sweep, Terminal Gap, Coaxial & Roundtrip Zero-Drift.
 */
function runExplodeScan(
  adapter,
  baseParts,
  baseBvhs,
  {
    steps = [0.05, 0.15, 0.35, 0.55, 0.75, 0.90, 1.0],
    touchEps = 0.015,
    depthFloorMm = 0.08,
    minFinalSepMm = 1.0,
    coaxialPairSet = new Set(),
    standaloneScopes = [],
  } = {},
) {
  const nestedCategories = new Set([
    'fastener', 'pin', 'retainer', 'bearing', 'screw', 'shaft', 'gear', 'pulley', 'piston', 'rod', 'spring', 'guide',
  ]);
  const initialOverlapPairs = broadPhasePairs(baseBvhs, 0.25);
  const initialNestedSet = new Set(coaxialPairSet);
  const baseCenters = baseBvhs.map((b) => [
    0.5 * (b.aabb[0] + b.aabb[3]),
    0.5 * (b.aabb[1] + b.aabb[4]),
    0.5 * (b.aabb[2] + b.aabb[5]),
  ]);

  for (const [i, j] of initialOverlapPairs) {
    const pA = baseParts[i];
    const pB = baseParts[j];
    const related =
      pA.parentInstanceId === pB.id ||
      pB.parentInstanceId === pA.id ||
      (pA.blockedBy || []).includes(pB.id) ||
      (pB.blockedBy || []).includes(pA.id) ||
      nestedCategories.has(pA.category) ||
      nestedCategories.has(pB.category);
    if (related) {
      initialNestedSet.add(`${pA.id}|${pB.id}`);
    }
  }

  const perStepSummary = [];
  const midNonNestedCollisions = new Map();
  const midNestedCollisions = new Map();
  let finalCollisions = [];
  let finalCrowdedPairs = [];

  for (const t of steps) {
    adapter.setExplode(t, null);
    const { parts, bvhs } = adapter.extractSnapshot();

    let nonNestedCount = 0;
    let nestedCount = 0;

    const pairs = broadPhasePairs(bvhs, -touchEps * 0.25);
    const stepCollisions = [];
    for (const [i, j] of pairs) {
      const hit = bvhPairPenetration(bvhs[i], bvhs[j], touchEps);
      if (!hit || (hit.penetrationDepth_mm < depthFloorMm && !hit.contained)) continue;
      const pA = parts[i], pB = parts[j];
      const key = pA.id < pB.id ? `${pA.id}|${pB.id}` : `${pB.id}|${pA.id}`;
      const isNested = initialNestedSet.has(`${pA.id}|${pB.id}`) || initialNestedSet.has(`${pB.id}|${pA.id}`);
      const item = {
        t,
        partA: pA.id,
        partB: pB.id,
        subA: pA.subassemblyId,
        subB: pB.subassemblyId,
        catA: pA.category,
        catB: pB.category,
        initiallyNested: isNested,
        penetrationDepth_mm: round(hit.penetrationDepth_mm, 3),
        pierceTriPairs: hit.pierceCount,
        worldPoint: hit.worldPoint.map((x) => round(x, 2)),
      };
      stepCollisions.push(item);

      if (t < 1.0) {
        if (isNested) {
          nestedCount++;
          const prev = midNestedCollisions.get(key);
          if (!prev || item.penetrationDepth_mm > prev.penetrationDepth_mm) midNestedCollisions.set(key, item);
        } else {
          nonNestedCount++;
          const prev = midNonNestedCollisions.get(key);
          if (!prev || item.penetrationDepth_mm > prev.penetrationDepth_mm) midNonNestedCollisions.set(key, item);
        }
      }
    }

    if (t === 1.0) {
      stepCollisions.sort((a, b) => b.penetrationDepth_mm - a.penetrationDepth_mm);
      finalCollisions = stepCollisions;

      const nearPairs = broadPhasePairs(bvhs, minFinalSepMm);
      const collKeys = new Set(stepCollisions.map((c) => `${c.partA}|${c.partB}`));
      for (const [i, j] of nearPairs) {
        const pA = parts[i], pB = parts[j];
        if (collKeys.has(`${pA.id}|${pB.id}`) || collKeys.has(`${pB.id}|${pA.id}`)) continue;
        const d = bvhPairMinDist(bvhs[i], bvhs[j], minFinalSepMm);
        if (d < minFinalSepMm) {
          finalCrowdedPairs.push({
            partA: pA.id,
            partB: pB.id,
            subA: pA.subassemblyId,
            subB: pB.subassemblyId,
            gap_mm: round(d, 3),
          });
        }
      }
      finalCrowdedPairs.sort((a, b) => a.gap_mm - b.gap_mm);
    }

    perStepSummary.push({
      t,
      totalCollisions: stepCollisions.length,
      nonNestedCollisions: t === 1.0 ? stepCollisions.filter((c) => !c.initiallyNested).length : nonNestedCount,
      nestedStillColliding: t === 1.0 ? stepCollisions.filter((c) => c.initiallyNested).length : nestedCount,
      maxDepth_mm: stepCollisions.length ? round(Math.max(...stepCollisions.map((c) => c.penetrationDepth_mm)), 3) : 0,
    });
  }

  // Restore explode = 0 and check roundtrip zero-drift!
  adapter.setExplode(0, null);
  const restored = adapter.extractSnapshot();
  const baseById = new Map(baseParts.map((p, idx) => [p.id, baseCenters[idx]]));
  let maxRoundtripDriftMm = 0;
  for (let i = 0; i < restored.parts.length; i++) {
    const c0 = baseById.get(restored.parts[i].id);
    if (!c0) continue;
    const b1 = restored.bvhs[i].aabb;
    const c1 = [0.5 * (b1[0] + b1[3]), 0.5 * (b1[1] + b1[4]), 0.5 * (b1[2] + b1[5])];
    const drift = Math.hypot(c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]);
    if (drift > maxRoundtripDriftMm) maxRoundtripDriftMm = drift;
  }

  // Standalone subassembly explode checks (at t = 1.0)
  const standaloneReports = [];
  if (adapter.supportsStandalone && standaloneScopes.length > 0) {
    for (const scope of standaloneScopes) {
      try {
        adapter.setExplode(1.0, scope);
        const snap = adapter.extractSnapshot(scope);
        const pen = runPenetrationScan(snap.parts, snap.bvhs, { touchEps, depthFloorMm });
        standaloneReports.push({
          scope,
          partCount: snap.parts.length,
          finalCollisions: pen.totalPenetratingPairs,
          maxDepth_mm: pen.maxPenetrationDepth_mm,
          topCollisions: pen.topCollisions.slice(0, 5),
        });
      } catch (e) {
        standaloneReports.push({ scope, error: String(e.message || e) });
      }
    }
    adapter.setExplode(0, null);
  }

  const midNonNestedList = [...midNonNestedCollisions.values()].sort(
    (a, b) => b.penetrationDepth_mm - a.penetrationDepth_mm,
  );
  const midNestedList = [...midNestedCollisions.values()].sort(
    (a, b) => b.penetrationDepth_mm - a.penetrationDepth_mm,
  );

  return {
    perStepSummary,
    roundtripZeroDrift_mm: round(maxRoundtripDriftMm, 6),
    finalState_t1: {
      totalCollisions: finalCollisions.length,
      nonNestedCollisions: finalCollisions.filter((c) => !c.initiallyNested).length,
      nestedStillColliding: finalCollisions.filter((c) => c.initiallyNested).length,
      crowdedUnderMinSepCount: finalCrowdedPairs.length,
      minFinalSepMm,
      topFinalCollisions: finalCollisions.slice(0, 20),
      topCrowdedPairs: finalCrowdedPairs.slice(0, 15),
    },
    midSweep_nonNestedCollisionsCount: midNonNestedList.length,
    topMidNonNestedCollisions: midNonNestedList.slice(0, 20),
    midSweep_nestedCollisionsCount: midNestedList.length,
    topMidNestedCollisions: midNestedList.slice(0, 15),
    standaloneAudits: standaloneReports,
  };
}

function collectMeshes(rootObj) {
  const meshes = [];
  rootObj.traverse((o) => {
    if (!o.isMesh || o.userData?.isHelper || o.userData?.isGhost) return;
    meshes.push(o);
  });
  return meshes;
}

/**
 * Exact 3x3 symmetric Jacobi eigenvalues (sorted descending) for SO(3)-invariant PCA extents.
 */
function symmetricEigenvalues3x3(c00, c01, c02, c11, c12, c22) {
  const a = [
    [c00, c01, c02],
    [c01, c11, c12],
    [c02, c12, c22],
  ];
  for (let iter = 0; iter < 15; iter++) {
    let p = 0, q = 1;
    let maxOff = Math.abs(a[0][1]);
    if (Math.abs(a[0][2]) > maxOff) { maxOff = Math.abs(a[0][2]); p = 0; q = 2; }
    if (Math.abs(a[1][2]) > maxOff) { maxOff = Math.abs(a[1][2]); p = 1; q = 2; }
    if (maxOff < 1e-12) break;
    const diff = a[q][q] - a[p][p];
    const t = Math.abs(diff) < 1e-15
      ? 1.0
      : Math.sign(diff) / (Math.abs(diff) / (2 * a[p][q]) + Math.hypot(1, diff / (2 * a[p][q])));
    const c = 1 / Math.hypot(1, t);
    const s = t * c;
    const app = a[p][p], aqq = a[q][q], apq = a[p][q];
    a[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
    a[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
    a[p][q] = a[q][p] = 0;
    const r = 3 - p - q;
    const arp = a[r][p], arq = a[r][q];
    a[r][p] = a[p][r] = c * arp - s * arq;
    a[r][q] = a[q][r] = s * arp + c * arq;
  }
  return [a[0][0], a[1][1], a[2][2]].sort((x, y) => y - x);
}

/**
 * Rotation- and translation-invariant 3D assembly geometry fingerprint (TB 4.1 P1).
 * Uses area-weighted triangle-centroid covariance eigenvalues + volume/area/subassembly shares.
 */
export function computeRotationInvariantFingerprint(parts, bvhs) {
  let sumA = 0;
  let mx = 0, my = 0, mz = 0;
  for (const bvh of bvhs) {
    const tris = bvh.tris;
    for (let i = 0; i < tris.length; i += 9) {
      const ax = tris[i], ay = tris[i + 1], az = tris[i + 2];
      const bx = tris[i + 3], by = tris[i + 4], bz = tris[i + 5];
      const cx = tris[i + 6], cy = tris[i + 7], cz = tris[i + 8];
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      const area = 0.5 * Math.hypot(nx, ny, nz);
      if (area <= 0) continue;
      sumA += area;
      mx += area * (ax + bx + cx) / 3;
      my += area * (ay + by + cy) / 3;
      mz += area * (az + bz + cz) / 3;
    }
  }
  const invA = sumA > 1e-12 ? 1 / sumA : 0;
  mx *= invA; my *= invA; mz *= invA;

  let c00 = 0, c01 = 0, c02 = 0, c11 = 0, c12 = 0, c22 = 0;
  if (invA > 0) {
    for (const bvh of bvhs) {
      const tris = bvh.tris;
      for (let i = 0; i < tris.length; i += 9) {
        const ax = tris[i], ay = tris[i + 1], az = tris[i + 2];
        const bx = tris[i + 3], by = tris[i + 4], bz = tris[i + 5];
        const cx = tris[i + 6], cy = tris[i + 7], cz = tris[i + 8];
        const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
        const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
        const nx = e1y * e2z - e1z * e2y;
        const ny = e1z * e2x - e1x * e2z;
        const nz = e1x * e2y - e1y * e2x;
        const area = 0.5 * Math.hypot(nx, ny, nz);
        if (area <= 0) continue;
        const dx = (ax + bx + cx) / 3 - mx;
        const dy = (ay + by + cy) / 3 - my;
        const dz = (az + bz + cz) / 3 - mz;
        c00 += area * dx * dx;
        c01 += area * dx * dy;
        c02 += area * dx * dz;
        c11 += area * dy * dy;
        c12 += area * dy * dz;
        c22 += area * dz * dz;
      }
    }
    c00 *= invA; c01 *= invA; c02 *= invA;
    c11 *= invA; c12 *= invA; c22 *= invA;
  }

  const eigs = symmetricEigenvalues3x3(c00, c01, c02, c11, c12, c22);
  const pcaStdDev_mm = eigs.map((v) => round(Math.sqrt(Math.max(0, v)), 3));
  const s0 = Math.max(1e-6, Math.sqrt(Math.max(0, eigs[0])));
  const pcaAspectRatios = [
    1,
    round(Math.sqrt(Math.max(0, eigs[1])) / s0, 4),
    round(Math.sqrt(Math.max(0, eigs[2])) / s0, 4),
  ];

  let totalVolume_mm3 = 0;
  let totalSurfaceArea_mm2 = 0;
  let watertightCount = 0;
  const subVolMap = new Map();
  for (const p of parts) {
    const vol = Math.max(0, p.stats?.volume_mm3 || 0);
    const area = Math.max(0, p.stats?.surfaceArea_mm2 || 0);
    totalVolume_mm3 += vol;
    totalSurfaceArea_mm2 += area;
    if (p.stats?.isWatertight) watertightCount++;
    const sub = p.subassemblyId || 'default';
    subVolMap.set(sub, (subVolMap.get(sub) || 0) + (vol > 0 ? vol : area));
  }
  const subSum = [...subVolMap.values()].reduce((a, b) => a + b, 0) || 1;
  const subassemblyVolumeShares = [...subVolMap.values()]
    .map((v) => round(v / subSum, 4))
    .sort((a, b) => b - a)
    .slice(0, 8);

  const canonical = {
    partCount: parts.length,
    subassemblyCount: subVolMap.size,
    pcaStdDev_mm: pcaStdDev_mm.map((v) => round(v, 1)),
    pcaAspectRatios: pcaAspectRatios.map((v) => round(v, 3)),
    totalVolume_mm3: round(totalVolume_mm3, 0),
    totalSurfaceArea_mm2: round(totalSurfaceArea_mm2, 0),
    subassemblyVolumeShares: subassemblyVolumeShares.map((v) => round(v, 3)),
  };
  const fingerprintSha256 = PRISTINE.createHash('sha256')
    .update(PRISTINE.jsonStringify(canonical))
    .digest('hex');

  return {
    invariantTo: 'SE(3) rigid rotation and translation',
    partCount: parts.length,
    subassemblyCount: subVolMap.size,
    watertightRatio: round(watertightCount / Math.max(1, parts.length), 4),
    pcaStdDev_mm,
    pcaAspectRatios,
    totalVolume_mm3: round(totalVolume_mm3, 2),
    totalSurfaceArea_mm2: round(totalSurfaceArea_mm2, 2),
    subassemblyVolumeShares,
    fingerprintSha256,
  };
}

/**
 * Extract orthonormal world rotation quaternion [qx, qy, qz, qw] from a column-major 4x4 matrix array.
 */
function mat4ToUnitQuat(m) {
  if (!m || m.length < 16) return [0, 0, 0, 1];
  const sx = Math.hypot(m[0], m[1], m[2]) || 1;
  const sy = Math.hypot(m[4], m[5], m[6]) || 1;
  const sz = Math.hypot(m[8], m[9], m[10]) || 1;
  const r00 = m[0] / sx, r10 = m[1] / sx, r20 = m[2] / sx;
  const r01 = m[4] / sy, r11 = m[5] / sy, r21 = m[6] / sy;
  const r02 = m[8] / sz, r12 = m[9] / sz, r22 = m[10] / sz;
  const trace = r00 + r11 + r22;
  let x, y, z, w;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0);
    w = 0.25 / s;
    x = (r21 - r12) * s;
    y = (r02 - r20) * s;
    z = (r10 - r01) * s;
  } else if (r00 > r11 && r00 > r22) {
    const s = 2.0 * Math.sqrt(Math.max(1e-12, 1.0 + r00 - r11 - r22));
    w = (r21 - r12) / s;
    x = 0.25 * s;
    y = (r01 + r10) / s;
    z = (r02 + r20) / s;
  } else if (r11 > r22) {
    const s = 2.0 * Math.sqrt(Math.max(1e-12, 1.0 + r11 - r00 - r22));
    w = (r02 - r20) / s;
    x = (r01 + r10) / s;
    y = 0.25 * s;
    z = (r12 + r21) / s;
  } else {
    const s = 2.0 * Math.sqrt(Math.max(1e-12, 1.0 + r22 - r00 - r11));
    w = (r10 - r01) / s;
    x = (r02 + r20) / s;
    y = (r12 + r21) / s;
    z = 0.25 * s;
  }
  const len = Math.hypot(x, y, z, w) || 1;
  return [x / len, y / len, z / len, w / len];
}

function quatMul(a, b) {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

function quatConj(q) {
  return [-q[0], -q[1], -q[2], q[3]];
}

function quatAngleDeg(q) {
  const w = Math.min(1, Math.max(0, Math.abs(q[3])));
  return (2 * Math.acos(w) * 180) / Math.PI;
}

/**
 * 1-DOF Twist-Swing Decomposition: measures off-axis wobble (swing angle in degrees)
 * of relative quaternion qRel against a declared unit rotation axis [ux, uy, uz].
 */
export function twistSwingOffAxisDeg(qRel, axis) {
  const al = Math.hypot(axis[0], axis[1], axis[2]);
  if (al < 1e-9) return 0;
  const ux = axis[0] / al, uy = axis[1] / al, uz = axis[2] / al;
  const dot = qRel[0] * ux + qRel[1] * uy + qRel[2] * uz;
  const tx = dot * ux, ty = dot * uy, tz = dot * uz, tw = qRel[3];
  const tLen = Math.hypot(tx, ty, tz, tw);
  if (tLen < 1e-9) return quatAngleDeg(qRel);
  const qTwist = [tx / tLen, ty / tLen, tz / tLen, tw / tLen];
  const qSwing = quatMul(qRel, quatConj(qTwist));
  return quatAngleDeg(qSwing);
}

function extractWorldPose(obj, bvh) {
  const b = bvh.aabb;
  const centroid = [0.5 * (b[0] + b[3]), 0.5 * (b[1] + b[4]), 0.5 * (b[2] + b[5])];
  const m = obj?.matrixWorld?.elements;
  const finite = centroid.every(Number.isFinite) && (!m || Array.from(m).every(Number.isFinite));
  const quat = m ? mat4ToUnitQuat(m) : [0, 0, 0, 1];
  return { centroid, quat, finite };
}

function auditKinematicsAndCausality({ baseSnap, motionSnapshots, dagAudit }) {
  const baseById = new Map();
  for (const p of baseSnap.parts) {
    if (p.pose) baseById.set(p.id, p);
  }
  const partMotion = new Map();
  let nonFiniteTransforms = 0;

  for (const ms of motionSnapshots) {
    for (const p of ms.parts) {
      if (!p.pose) continue;
      if (!p.pose.finite) nonFiniteTransforms++;
      const baseP = baseById.get(p.id);
      if (!baseP?.pose) continue;
      const disp = Math.hypot(
        p.pose.centroid[0] - baseP.pose.centroid[0],
        p.pose.centroid[1] - baseP.pose.centroid[1],
        p.pose.centroid[2] - baseP.pose.centroid[2],
      );
      const qRel = quatMul(p.pose.quat, quatConj(baseP.pose.quat));
      const angDeg = quatAngleDeg(qRel);
      let entry = partMotion.get(p.id);
      if (!entry) {
        entry = {
          id: p.id,
          maxDispMm: 0,
          maxAngDeg: 0,
          jointAxis: baseP.jointAxis || null,
          maxDeclaredSwingDeg: 0,
          rotAxes: [],
        };
        partMotion.set(p.id, entry);
      }
      if (disp > entry.maxDispMm) entry.maxDispMm = disp;
      if (angDeg > entry.maxAngDeg) entry.maxAngDeg = angDeg;
      if (angDeg >= 3.0) {
        const vLen = Math.hypot(qRel[0], qRel[1], qRel[2]);
        if (vLen > 1e-6) {
          entry.rotAxes.push([qRel[0] / vLen, qRel[1] / vLen, qRel[2] / vLen]);
        }
        if (entry.jointAxis) {
          const swing = twistSwingOffAxisDeg(qRel, entry.jointAxis);
          if (swing > entry.maxDeclaredSwingDeg) entry.maxDeclaredSwingDeg = swing;
        }
      }
    }
  }

  let movingPartsCount = 0;
  let maxLinearDisp_mm = 0;
  let maxAngularDisp_deg = 0;
  let declaredJointsChecked = 0;
  const declaredAxisViolations = [];
  const multiPoseAxisDrifts = [];

  for (const e of partMotion.values()) {
    if (e.maxDispMm >= 0.5 || e.maxAngDeg >= 1.0) movingPartsCount++;
    if (e.maxDispMm > maxLinearDisp_mm) maxLinearDisp_mm = e.maxDispMm;
    if (e.maxAngDeg > maxAngularDisp_deg) maxAngularDisp_deg = e.maxAngDeg;
    if (e.jointAxis && e.maxAngDeg >= 3.0) {
      declaredJointsChecked++;
      if (e.maxDeclaredSwingDeg > 2.5) {
        declaredAxisViolations.push({ id: e.id, offAxisSwingDeg: round(e.maxDeclaredSwingDeg, 2) });
      }
    }
    if (e.rotAxes.length >= 2) {
      const a0 = e.rotAxes[0];
      let maxDrift = 0;
      for (let i = 1; i < e.rotAxes.length; i++) {
        const ai = e.rotAxes[i];
        const d = Math.min(1, Math.max(0, Math.abs(a0[0] * ai[0] + a0[1] * ai[1] + a0[2] * ai[2])));
        const deg = (Math.acos(d) * 180) / Math.PI;
        if (deg > maxDrift) maxDrift = deg;
      }
      multiPoseAxisDrifts.push({ id: e.id, maxAxisDriftDeg: round(maxDrift, 2) });
    }
  }

  return {
    posesEvaluated: motionSnapshots.length,
    movingPartsCount,
    maxLinearDisp_mm: round(maxLinearDisp_mm, 2),
    maxAngularDisp_deg: round(maxAngularDisp_deg, 2),
    nonFiniteTransforms,
    axisPurity: {
      declaredJointsChecked,
      declaredAxisViolationsCount: declaredAxisViolations.length,
      declaredAxisViolations: declaredAxisViolations.slice(0, 10),
      multiPoseRotatingParts: multiPoseAxisDrifts.length,
      consistent1DofParts: multiPoseAxisDrifts.filter((x) => x.maxAxisDriftDeg <= 2.5).length,
    },
    dagCausality: {
      acyclic: Boolean(dagAudit?.acyclic),
      depth: dagAudit?.maxDepth || 0,
      blockedByEdges: dagAudit?.totalBlockedByEdges || 0,
    },
    customHook: null,
  };
}

/**
 * Universal + Legacy Adapter factory.
 */
async function loadAdapter({ target, projectDir, modelPath, profile }) {
  if (target === 'chronodex') {
    const modelMod = await import(pathToFileURL(path.join(projectDir, 'src/model.js')).href);
    const motionMod = await import(pathToFileURL(path.join(projectDir, 'src/motion.js')).href);
    const model = modelMod.buildModel();
    const recordList = [...model.parts.values()];

    return {
      name: 'CHRONO-DEX V5 (Dexterous Hand + Rubik Speedcube)',
      profileId: profile.id,
      unitToMm: 1,
      contactTolMm: 0.5,
      minFinalExplodeSepMm: 0.8,
      supportMode: 'single_component',
      rootAnchors: [{ type: 'part_ids', ids: ['pedestal_plate', 'palm_spine', 'forearm_tube'] }],
      groundToleranceMm: 1.0,
      externalSubassemblies: new Set(['rubiks_speedcube']),
      coaxialPairSet: new Set(),
      supportsStandalone: false,
      subassemblies: [...new Set(recordList.map((r) => r.meta.subassemblyId))],
      motionPoses: [
        { label: 't=0.00_home', apply: () => motionMod.seek(model, 0.0) },
        { label: 't=0.18_grasp_turn', apply: () => motionMod.seek(model, 0.18) },
        { label: 't=0.45_mid_cycle', apply: () => motionMod.seek(model, 0.45) },
        { label: 't=0.72_reposition', apply: () => motionMod.seek(model, 0.72) },
      ],
      setExplode(t) {
        motionMod.seek(model, 0.0);
        model.setExplosion(t, null);
        model.root.updateMatrixWorld(true);
      },
      extractSnapshot() {
        model.root.updateMatrixWorld(true);
        const parts = [];
        const bvhs = [];
        let totalTris = 0, totalNaN = 0, totalDegenerate = 0, totalCoincident = 0, totalSliver = 0, totalInvalidNormals = 0;
        let uvTotal = 0, uvMissing = 0, uvNonFinite = 0, uvDegenerate = 0;
        for (const rec of recordList) {
          if (rec.state !== 'installed' || rec.hidden) continue;
          const { bvh, stats } = extractWorldPartBVH(rec.meshes, { unitToMm: 1 });
          totalTris += stats.triangles;
          totalNaN += stats.nanCount;
          totalDegenerate += stats.degenerateTris;
          totalInvalidNormals += stats.invalidNormals;
          uvTotal += stats.uv.total; uvMissing += stats.uv.missing;
          uvNonFinite += stats.uv.nonFinite; uvDegenerate += stats.uv.degenerate;
          parts.push({
            id: rec.id,
            partNumber: rec.meta.partNumber || null,
            name: rec.meta.name || rec.id,
            subassemblyId: rec.meta.subassemblyId,
            category: rec.meta.category || 'part',
            parentInstanceId: rec.meta.parentInstanceId,
            blockedBy: rec.meta.blockedBy || [],
            tags: [],
            supportRoot: false,
            stats,
          });
          bvhs.push(bvh);
        }
        return {
          parts,
          bvhs,
          geometryHealth: {
            partCount: parts.length,
            totalTris,
            totalNaN,
            totalDegenerate,
            totalInvalidNormals,
            uv: { total: uvTotal, missing: uvMissing, nonFinite: uvNonFinite, degenerate: uvDegenerate },
          },
        };
      },
    };
  }

  if (target === 'apex') {
    const modelMod = await import(pathToFileURL(path.join(projectDir, 'src/model.js')).href);
    const model = modelMod.vehicle();
    return {
      name: 'APEX-V12 GT (Legacy v1/v2)',
      profileId: profile.id,
      unitToMm: 1,
      contactTolMm: 1.5,
      minFinalExplodeSepMm: 2.0,
      supportMode: 'single_component',
      rootAnchors: [{ type: 'part_ids', ids: ['monocoque', 'chassis-tub', 'tub-floor'] }],
      groundToleranceMm: 2.0,
      externalSubassemblies: new Set(),
      coaxialPairSet: new Set(),
      supportsStandalone: false,
      subassemblies: [...new Set(model.parts.map((p) => p.info.subassemblyId))],
      motionPoses: [
        { label: 'neutral', apply: () => model.pose({ angle: 0, steer: 0, jump: 0, leftDoor: 0, rightDoor: 0, wing: 0 }) },
        { label: 'full_left_lock_bump', apply: () => model.pose({ angle: 2.1, steer: 0.46, jump: 35, leftDoor: 0, rightDoor: 0, wing: 0.5 }) },
        { label: 'full_right_droop_doors', apply: () => model.pose({ angle: 4.2, steer: -0.46, jump: -30, leftDoor: 1, rightDoor: 1, wing: 1 }) },
      ],
      setExplode(t) {
        model.pose({ angle: 0, steer: 0, jump: 0, leftDoor: 0, rightDoor: 0, wing: 0 });
        model.setExplode(t, 'ALL', null);
        model.root.updateMatrixWorld(true);
      },
      extractSnapshot() {
        model.root.updateMatrixWorld(true);
        const parts = [];
        const bvhs = [];
        let totalTris = 0, totalNaN = 0, totalDegenerate = 0, totalCoincident = 0, totalSliver = 0, totalInvalidNormals = 0;
        let uvTotal = 0, uvMissing = 0, uvNonFinite = 0, uvDegenerate = 0;
        for (const p of model.parts) {
          if (p.removed || p.hidden || !p.carrier.visible) continue;
          const { bvh, stats } = extractWorldPartBVH(p.meshes, { unitToMm: 1 });
          totalTris += stats.triangles;
          totalNaN += stats.nanCount;
          totalDegenerate += stats.degenerateTris;
          totalInvalidNormals += stats.invalidNormals;
          uvTotal += stats.uv.total; uvMissing += stats.uv.missing;
          uvNonFinite += stats.uv.nonFinite; uvDegenerate += stats.uv.degenerate;
          parts.push({
            id: p.id,
            partNumber: p.info.partNumber || null,
            name: p.info.name || p.id,
            subassemblyId: p.info.subassemblyId,
            category: p.info.category || 'part',
            parentInstanceId: p.info.parentInstanceId,
            blockedBy: p.info.blockedBy || [],
            tags: [],
            supportRoot: false,
            stats,
          });
          bvhs.push(bvh);
        }
        return {
          parts,
          bvhs,
          geometryHealth: {
            partCount: parts.length,
            totalTris,
            totalNaN,
            totalDegenerate,
            totalInvalidNormals,
            uv: { total: uvTotal, missing: uvMissing, nonFinite: uvNonFinite, degenerate: uvDegenerate },
          },
        };
      },
    };
  }

  // Universal v3 / v4 / v4.5 CAD Adapter (exportAuditScene / createModel + kin.js)
  const resolvedModel = path.resolve(projectDir, modelPath || 'src/model.js');
  const modelMod = await import(pathToFileURL(resolvedModel).href);
  const kinPath = path.join(path.dirname(resolvedModel), 'kin.js');
  let kinMod = null;
  if (fs.existsSync(kinPath)) {
    try { kinMod = await import(pathToFileURL(kinPath).href); } catch { /* optional */ }
  }

  const model = modelMod.exportAuditScene
    ? await modelMod.exportAuditScene()
    : modelMod.createModel
      ? await modelMod.createModel()
      : null;
  if (!model) throw new Error(`Model module ${resolvedModel} exports neither exportAuditScene() nor createModel()`);

  const root = model.root ?? model.scene;
  const rawParts = Array.isArray(model.parts) ? model.parts : [...model.parts.values()];
  const unitToMm = model.unitToMm ?? profile.unitToMm ?? 1;
  const solve = modelMod.solveKinematics ?? kinMod?.solveKinematics ?? ((x) => x);

  const pkgPath = path.join(projectDir, 'package.json');
  let projName = path.basename(projectDir);
  if (fs.existsSync(pkgPath)) {
    try { projName = JSON.parse(fs.readFileSync(pkgPath, 'utf8')).name || projName; } catch { /* ignore */ }
  }

  const coaxialPairSet = new Set();
  for (const m of model.coaxialInsertPairs || []) {
    coaxialPairSet.add(`${m.host}|${m.pin}`);
    coaxialPairSet.add(`${m.pin}|${m.host}`);
  }

  function applyPose({ input = {}, standalone = null, explode = 0 } = {}) {
    if (typeof model.pose === 'function') {
      model.pose({ input, standalone, explode });
    } else if (typeof model.update === 'function') {
      model.update(solve(input), { standalone, explode });
    }
    root.updateMatrixWorld(true);
  }

  // Probe nominal & meaningful motion extremes from kin.js defaults if available
  const motionPoses = [{ label: 'assembled_neutral', apply: () => applyPose({ input: {}, standalone: null, explode: 0 }) }];
  const probeInputs = [];
  if (kinMod?.defaultInput || kinMod?.DEFAULTS || kinMod?.controls) {
    const def = kinMod.defaultInput || kinMod.DEFAULTS || {};
    probeInputs.push({ label: 'kin_probe_mid', input: { ...def, phase: 0.35, t: 0.35, progress: 0.35, door: 0.6, opening: 0.6 } });
    probeInputs.push({ label: 'kin_probe_ext', input: { ...def, phase: 0.72, t: 0.72, progress: 0.72, door: 1.0, opening: 1.0, steer: 0.8, bump: 20, crank: 2.4, wing: 1.0 } });
  } else if (typeof solve === 'function') {
    // Check if solveKinematics responds cleanly to standard test inputs
    const candidateSets = [
      { label: 'motion_mid', input: { steer: 0.5, bump: 15, crank: 1.8, door: 0.5, wing: 0.5, opening: 0.5, drawer: 0.5, rack: 0.5, rotor: 1.5, turret: 0.6, recoil: 0.5 } },
      { label: 'motion_extreme', input: { steer: -0.9, bump: -20, crank: 4.2, door: 1.0, wing: 1.0, opening: 1.0, drawer: 1.0, rack: 1.0, rotor: 4.0, turret: -1.0, recoil: 1.0 } },
    ];
    for (const c of candidateSets) {
      try {
        solve(c.input);
        probeInputs.push(c);
      } catch { /* ignore unsupported input shape */ }
    }
  }
  for (const p of probeInputs) {
    motionPoses.push({
      label: p.label,
      apply: () => applyPose({ input: p.input, standalone: null, explode: 0 }),
    });
  }

  const subassemblies = [...new Set(rawParts.map((p) => p.subassemblyId).filter(Boolean))];
  const extSubs = new Set(model.externalSubassemblies || []);
  const watertightCache = new Map();

  return {
    name: `${projName} (${profile.id})`,
    profileId: profile.id,
    rawModel: model,
    unitToMm,
    contactTolMm: profile.spatialAudit.contactToleranceMm,
    minFinalExplodeSepMm: profile.spatialAudit.terminalGapMm,
    supportMode: profile.spatialAudit.supportMode,
    rootAnchors: profile.spatialAudit.rootAnchors,
    groundToleranceMm: profile.spatialAudit.groundToleranceMm,
    externalSubassemblies: extSubs,
    coaxialPairSet,
    coaxialInsertPairsCount: (model.coaxialInsertPairs || []).length,
    supportsStandalone: true,
    subassemblies,
    motionPoses,
    setExplode(t, standalone = null) {
      applyPose({ input: {}, standalone, explode: t });
    },
    extractSnapshot(filterScope = null) {
      root.updateMatrixWorld(true);
      const parts = [];
      const bvhs = [];
      let totalTris = 0, totalNaN = 0, totalDegenerate = 0, totalCoincident = 0, totalSliver = 0, totalInvalidNormals = 0;
      let uvTotal = 0, uvMissing = 0, uvNonFinite = 0, uvDegenerate = 0;
      const isInitial = watertightCache.size === 0;

      for (const p of rawParts) {
        if (filterScope && p.subassemblyId !== filterScope) continue;
        const obj = p.object ?? p.group ?? p;
        if (!obj || obj.visible === false || p.removed || p.hidden) continue;
        const meshes = Array.isArray(p.meshes) && p.meshes.length ? p.meshes : collectMeshes(obj);
        if (!meshes.length) continue;
        const partId = p.instanceId ?? p.id ?? obj.name;
        const knownWatertight = watertightCache.has(partId) ? watertightCache.get(partId) : null;
        const { bvh, stats } = extractWorldPartBVH(meshes, {
          unitToMm,
          checkUV: isInitial,
          checkNormals: isInitial,
          knownWatertight,
        });
        if (knownWatertight === null) watertightCache.set(partId, stats.isWatertight);
        totalTris += stats.triangles;
        totalNaN += stats.nanCount;
        totalDegenerate += stats.degenerateTris;
        totalCoincident += stats.coincidentTris || 0;
        totalSliver += stats.sliverTris || 0;
        totalInvalidNormals += stats.invalidNormals;
        uvTotal += stats.uv.total; uvMissing += stats.uv.missing;
        uvNonFinite += stats.uv.nonFinite; uvDegenerate += stats.uv.degenerate;
        const ud = obj.userData || {};
        const rawAxis = p.jointAxis ?? p.axis ?? p.meta?.jointAxis ?? ud.jointAxis ?? null;
        const jointAxis = Array.isArray(rawAxis) && rawAxis.length === 3 && rawAxis.every(Number.isFinite)
          ? rawAxis
          : null;
        parts.push({
          id: p.instanceId ?? p.id ?? obj.name,
          partNumber: p.partNumber ?? p.meta?.partNumber ?? p.info?.partNumber ?? null,
          name: p.name ?? p.meta?.name ?? p.info?.name ?? p.instanceId ?? p.id,
          subassemblyId: p.subassemblyId ?? ud.subassemblyId ?? 'default',
          category: p.category ?? p.meta?.category ?? p.info?.category ?? 'part',
          parentInstanceId: p.parentInstanceId ?? p.meta?.parentInstanceId ?? null,
          blockedBy: p.blockedBy ?? p.meta?.blockedBy ?? [],
          tags: p.tags ?? ud.tags ?? p.userData?.tags ?? [],
          supportRoot: Boolean(ud.supportRoot || p.userData?.supportRoot || p.supportRoot),
          jointAxis,
          pose: extractWorldPose(obj, bvh),
          stats,
        });
        bvhs.push(bvh);
      }

      return {
        parts,
        bvhs,
        geometryHealth: {
          partCount: parts.length,
          totalTris,
          totalNaN,
          totalDegenerate,
          totalCoincident,
          totalSliver,
          totalInvalidNormals,
          uv: { total: uvTotal, missing: uvMissing, nonFinite: uvNonFinite, degenerate: uvDegenerate },
        },
      };
    },
  };
}

function runSelfTest() {
  function makeBoxTris(cx, cy, cz, sx, sy, sz) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const v = [
      [cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz],
      [cx + hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz - hz],
      [cx - hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz + hz],
      [cx + hx, cy + hy, cz + hz], [cx - hx, cy + hy, cz + hz],
    ];
    const f = [
      [0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7],
      [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6],
      [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5],
    ];
    const out = new Float64Array(f.length * 9);
    let w = 0;
    for (const [a, b, c] of f) {
      out.set(v[a], w); w += 3;
      out.set(v[b], w); w += 3;
      out.set(v[c], w); w += 3;
    }
    return out;
  }

  const base = new TriangleBVH(makeBoxTris(0, 0, 0, 10, 10, 10));
  const flushNeighbor = new TriangleBVH(makeBoxTris(10, 0, 0, 10, 10, 10));
  const gappedNeighbor = new TriangleBVH(makeBoxTris(10.2, 0, 0, 10, 10, 10));
  const penetrating = new TriangleBVH(makeBoxTris(8, 0, 0, 10, 10, 10));
  const contained = new TriangleBVH(makeBoxTris(0, 0, 0, 2, 2, 2));
  const floating = new TriangleBVH(makeBoxTris(25, 0, 0, 10, 10, 10));

  const assertEq = (cond, msg) => { if (!cond) throw new Error(`SELF-TEST FAILED: ${msg}`); };

  assertEq(bvhPairPenetration(base, flushNeighbor) === null, 'Flush touching boxes must NOT trigger penetration');
  assertEq(bvhPairPenetration(base, gappedNeighbor) === null, '0.2 mm seam boxes must NOT trigger penetration');
  assertEq(bvhPairMinDist(base, flushNeighbor, 1.0) < 1e-6, 'Flush touching boxes must have 0.0 mm surface dist');
  assertEq(Math.abs(bvhPairMinDist(base, gappedNeighbor, 1.0) - 0.2) < 1e-4, '0.2 mm seam must measure 0.2 mm');

  const penHit = bvhPairPenetration(base, penetrating);
  assertEq(penHit !== null && Math.abs(penHit.penetrationDepth_mm - 2.0) < 0.08, `2 mm overlap must report ~2.0 mm depth, got ${penHit?.penetrationDepth_mm}`);

  const contHit = bvhPairPenetration(base, contained);
  assertEq(contHit !== null && contHit.contained === true && contHit.penetrationDepth_mm > 3.9, 'Fully contained solid must be caught');

  assertEq(Math.abs(bvhPairMinDist(base, floating, 100) - 15.0) < 1e-4, 'Floating box must report exact 15.0 mm gap');

  const frameTris = new Float64Array(4 * 12 * 9);
  frameTris.set(makeBoxTris(0, 7, 0, 18, 4, 10), 0);
  frameTris.set(makeBoxTris(0, -7, 0, 18, 4, 10), 12 * 9);
  frameTris.set(makeBoxTris(7, 0, 0, 4, 10, 10), 24 * 9);
  frameTris.set(makeBoxTris(-7, 0, 0, 4, 10, 10), 36 * 9);
  const hollowFrame = new TriangleBVH(frameTris);
  const coaxialPin = new TriangleBVH(makeBoxTris(0, 0, 0, 9, 9, 20));
  assertEq(bvhPairPenetration(hollowFrame, coaxialPin) === null, 'Pin inside real hollow hole must NOT trigger false penetration');
  assertEq(Math.abs(bvhPairMinDist(hollowFrame, coaxialPin, 5.0) - 0.5) < 1e-4, 'Pin-to-bore clearance must measure exact 0.5 mm');

  // Cross-bar penetration where NO vertex of either bar lies inside the other bar
  const barX = new TriangleBVH(makeBoxTris(0, 0, 0, 40, 4, 4));
  const barY = new TriangleBVH(makeBoxTris(0, 0, 0, 4, 40, 4));
  const crossHit = bvhPairPenetration(barX, barY);
  assertEq(crossHit !== null && crossHit.penetrationDepth_mm >= 1.9, `Cross-bar intersection must detect >=1.9 mm inward depth, got ${crossHit?.penetrationDepth_mm}`);

  // Long 300 mm thin rod grazing a 300 mm gutter by 0.2 mm must NOT inflate depth to 150 mm!
  const gutter = new TriangleBVH(makeBoxTris(0, 0, 0, 300, 10, 10));
  const thinRod = new TriangleBVH(makeBoxTris(0, 6.8, 0, 300, 4, 4));
  const grazeHit = bvhPairPenetration(gutter, thinRod);
  assertEq(grazeHit !== null && grazeHit.penetrationDepth_mm <= 0.35, `Long 300 mm grazing overlap of 0.2 mm must report <=0.35 mm depth, got ${grazeHit?.penetrationDepth_mm}`);

  // 12. SO(3) rotation + translation invariance of geometryFingerprint
  const lPartA = makeBoxTris(0, 0, 0, 40, 10, 8);
  const lPartB = makeBoxTris(15, 12, 0, 10, 24, 8);
  const rotAndShift = (tris) => {
    const out = new Float64Array(tris.length);
    const a = 0.73, b = -0.41, g = 1.12;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
    const r00 = ca * cb, r01 = ca * sb * sg - sa * cg, r02 = ca * sb * cg + sa * sg;
    const r10 = sa * cb, r11 = sa * sb * sg + ca * cg, r12 = sa * sb * cg - ca * sg;
    const r20 = -sb, r21 = cb * sg, r22 = cb * cg;
    for (let i = 0; i < tris.length; i += 3) {
      const x = tris[i], y = tris[i + 1], z = tris[i + 2];
      out[i] = r00 * x + r01 * y + r02 * z + 1234.5;
      out[i + 1] = r10 * x + r11 * y + r12 * z - 567.8;
      out[i + 2] = r20 * x + r21 * y + r22 * z + 890.1;
    }
    return out;
  };
  const fpOrig = computeRotationInvariantFingerprint(
    [
      { subassemblyId: 'a', stats: { volume_mm3: 3200, surfaceArea_mm2: 1600, isWatertight: true } },
      { subassemblyId: 'b', stats: { volume_mm3: 1920, surfaceArea_mm2: 1024, isWatertight: true } },
    ],
    [new TriangleBVH(lPartA), new TriangleBVH(lPartB)],
  );
  const fpRot = computeRotationInvariantFingerprint(
    [
      { subassemblyId: 'a', stats: { volume_mm3: 3200, surfaceArea_mm2: 1600, isWatertight: true } },
      { subassemblyId: 'b', stats: { volume_mm3: 1920, surfaceArea_mm2: 1024, isWatertight: true } },
    ],
    [new TriangleBVH(rotAndShift(lPartA)), new TriangleBVH(rotAndShift(lPartB))],
  );
  assertEq(fpOrig.fingerprintSha256 === fpRot.fingerprintSha256, `Rotation-invariant fingerprint must match after SE(3) rigid transform (${fpOrig.pcaStdDev_mm} vs ${fpRot.pcaStdDev_mm})`);

  // 13. 1-DOF Twist-Swing axis purity helper
  const half45 = (45 * Math.PI) / 360;
  const qPureY = [0, Math.sin(half45), 0, Math.cos(half45)];
  const pureSwing = twistSwingOffAxisDeg(qPureY, [0, 1, 0]);
  assertEq(pureSwing < 0.01, `Pure Y-axis rotation must have <0.01 deg swing, got ${pureSwing}`);
  const half15 = (15 * Math.PI) / 360;
  const qWobble = quatMul([Math.sin(half15), 0, 0, Math.cos(half15)], qPureY);
  const wobbleSwing = twistSwingOffAxisDeg(qWobble, [0, 1, 0]);
  assertEq(Math.abs(wobbleSwing - 15) < 0.5, `15-deg off-axis wobble must report ~15 deg swing, got ${wobbleSwing}`);

  console.log('SELF-TEST PASSED: All 13 exact BVH penetration, flush-seam, containment, hollow-bore, cross-bar, grazing-depth, surface-distance, SE(3) fingerprint, and 1-DOF Twist-Swing assertions passed.');
}

async function main() {
  const args = parseArgs(process.argv);
  if (args['self-test']) {
    runSelfTest();
    return;
  }

  const target = args.target || 'auto';
  const projectDir = path.resolve(args.project || '.');
  const profileId = args.profile || (target === 'chronodex' ? 'precision-mechanism' : target === 'apex' ? 'ground-vehicle' : 'generic-fallback');
  const profile = loadProfile(profileId, projectDir, args['profiles-dir']);
  const rlMode = Boolean(args.rl);
  const useSealedNonce = Boolean(args['sealed-nonce-stdin']);
  let sealedNonce = null;
  let builtinSnap = null;
  if (useSealedNonce) {
    sealedNonce = await readSealedNonceFromStdin();
    if (!sealedNonce || sealedNonce.length < 32) {
      throw new Error('Missing or short sealed nonce on stdin');
    }
    builtinSnap = snapshotBuiltinIntegrity();
  }
  const t0 = performance.now();

  console.log(`[Verifier v3] Loading ${target} (profile=${profile.id}) from ${projectDir}...`);
  const adapter = await loadAdapter({ target, projectDir, modelPath: args.model, profile });
  if (builtinSnap) {
    assertBuiltinIntegrity(builtinSnap);
  }

  // 1. Static Pose (t = 0)
  adapter.motionPoses[0].apply();
  const baseSnap = adapter.extractSnapshot();
  const bomStats = computeBOMStats(baseSnap.parts, baseSnap.bvhs);
  const dagAudit = auditDAG(baseSnap.parts);
  const geometryFingerprint = computeRotationInvariantFingerprint(baseSnap.parts, baseSnap.bvhs);

  const watertightParts = baseSnap.parts.filter((p) => p.stats.isWatertight).length;
  const closedManifoldParts = baseSnap.parts.filter((p) => p.stats.isClosedManifold).length;
  const invertedWindingParts = baseSnap.parts.filter((p) => p.stats.invertedWinding).map((p) => p.id);
  const openShellList = baseSnap.parts
    .filter((p) => !p.stats.isWatertight)
    .map((p) => ({ id: p.id, sub: p.subassemblyId, openBoundaryEdges: p.stats.openBoundaryEdges, tris: p.stats.triangles }))
    .sort((a, b) => b.openBoundaryEdges - a.openBoundaryEdges);
  const nonManifoldList = baseSnap.parts
    .filter((p) => p.stats.nonManifoldEdges > 0)
    .map((p) => ({ id: p.id, sub: p.subassemblyId, nonManifoldEdges: p.stats.nonManifoldEdges }))
    .sort((a, b) => b.nonManifoldEdges - a.nonManifoldEdges);

  console.log(
    `[Verifier v3] Extracted ${baseSnap.geometryHealth.partCount} parts (${bomStats.uniquePartNumbers} PNs, ${bomStats.subassemblyCount} subs), ` +
    `${baseSnap.geometryHealth.totalTris.toLocaleString()} tris, watertight=${watertightParts}/${baseSnap.parts.length}, ` +
    `nonManifold=${nonManifoldList.length}, invertedWinding=${invertedWindingParts.length}, degenerate=${baseSnap.geometryHealth.totalDegenerate} (${round((performance.now() - t0) / 1000, 2)}s)`,
  );

  // Audit 1: Static Penetration (both strict 0.05 mm floor & profile inset-calibrated floor)
  const t1 = performance.now();
  const depthFloorMm = Number(args['depth-floor'] ?? Math.min(0.05, profile.spatialAudit.insetMm));
  const severeFloorMm = Math.max(0.5, profile.spatialAudit.insetMm * 2);
  const staticPen = runPenetrationScan(baseSnap.parts, baseSnap.bvhs, { touchEps: 0.015, depthFloorMm, severeFloorMm });
  console.log(
    `[Audit 1 - Static Penetration] ${staticPen.totalPenetratingPairs} pairs ` +
    `(severe=${staticPen.bySeverity.severe}, mod=${staticPen.bySeverity.moderate}, minor=${staticPen.bySeverity.minor}), ` +
    `maxDepth=${staticPen.maxPenetrationDepth_mm} mm (${round((performance.now() - t1) / 1000, 2)}s)`,
  );

  // Audit 2: Profile-Aware Support & Floating Connectivity (both raw & strict non-penetrating graph)
  const t2 = performance.now();
  const floatingNonPen = runFloatingScan(baseSnap.parts, baseSnap.bvhs, {
    contactTolMm: adapter.contactTolMm,
    rootAnchors: adapter.rootAnchors,
    supportMode: adapter.supportMode,
    groundToleranceMm: adapter.groundToleranceMm,
    unitToMm: adapter.unitToMm,
    externalSubassemblies: adapter.externalSubassemblies,
    penetratingKeys: staticPen.allCollisionKeys,
  });
  const floatingRaw = runFloatingScan(baseSnap.parts, baseSnap.bvhs, {
    contactTolMm: adapter.contactTolMm,
    rootAnchors: adapter.rootAnchors,
    supportMode: adapter.supportMode,
    groundToleranceMm: adapter.groundToleranceMm,
    unitToMm: adapter.unitToMm,
    externalSubassemblies: adapter.externalSubassemblies,
    penetratingKeys: null,
  });
  console.log(
    `[Audit 2 - Support/Connectivity] roots=${floatingNonPen.validRootCount} (${adapter.supportMode}) | ` +
    `nonPenFloating@${adapter.contactTolMm}mm=${floatingNonPen.floatingCount} | rawFloating=${floatingRaw.floatingCount} (${round((performance.now() - t2) / 1000, 2)}s)`,
  );

  // Audit 3: Motion Poses (Penetration Delta + Dynamic Detachment + Kinematic Transform Capture)
  const t3 = performance.now();
  const motionAudits = [];
  const motionSnapshots = [];
  for (let k = 1; k < adapter.motionPoses.length; k++) {
    const mp = adapter.motionPoses[k];
    try {
      mp.apply();
      const snap = adapter.extractSnapshot();
      motionSnapshots.push({ pose: mp.label, parts: snap.parts });
      const pen = runPenetrationScan(snap.parts, snap.bvhs, { touchEps: 0.015, depthFloorMm, severeFloorMm });
      const newCollisions = pen.topCollisions.filter((c) => !staticPen.allCollisionKeys.has(`${c.partA}|${c.partB}`));
      const fl = runFloatingScan(snap.parts, snap.bvhs, {
        contactTolMm: adapter.contactTolMm,
        rootAnchors: adapter.rootAnchors,
        supportMode: adapter.supportMode,
        groundToleranceMm: adapter.groundToleranceMm,
        unitToMm: adapter.unitToMm,
        externalSubassemblies: adapter.externalSubassemblies,
        penetratingKeys: null,
      });
      motionAudits.push({
        pose: mp.label,
        totalPenetratingPairs: pen.totalPenetratingPairs,
        bySeverity: pen.bySeverity,
        maxPenetrationDepth_mm: pen.maxPenetrationDepth_mm,
        newDynamicCollisionsCount: newCollisions.length,
        newDynamicCollisionsTop10: newCollisions.slice(0, 10),
        floatingCount: fl.floatingCount,
        floatingDeltaVsStatic: fl.floatingCount - floatingRaw.floatingCount,
      });
    } catch (e) {
      motionAudits.push({ pose: mp.label, error: String(e.message || e) });
    }
  }
  const kinematicsAudit = auditKinematicsAndCausality({ baseSnap, motionSnapshots, dagAudit });
  if (args['kinematics-hook']) {
    const hookPath = path.resolve(args['kinematics-hook']);
    try {
      const hookMod = await import(pathToFileURL(hookPath).href);
      if (typeof hookMod.verifyKinematics === 'function') {
        const hookRes = await hookMod.verifyKinematics({
          model: adapter.rawModel || null,
          adapter,
          baseSnap,
          motionSnapshots,
          motionAudits,
          profile,
        });
        if (builtinSnap) assertBuiltinIntegrity(builtinSnap);
        kinematicsAudit.customHook = {
          ok: Boolean(hookRes?.ok),
          required: Boolean(hookRes?.required),
          summary: hookRes?.summary || null,
          checks: Array.isArray(hookRes?.checks) ? hookRes.checks : [],
        };
      }
    } catch (err) {
      kinematicsAudit.customHook = {
        ok: false,
        required: true,
        error: String(err?.message || err).slice(0, 300),
      };
    }
  }
  console.log(
    `[Audit 3 - Motion Sweep (${motionAudits.length} poses)] moving=${kinematicsAudit.movingPartsCount}, ` +
    `maxDisp=${kinematicsAudit.maxLinearDisp_mm}mm, maxAng=${kinematicsAudit.maxAngularDisp_deg}deg (${round((performance.now() - t3) / 1000, 2)}s)`,
  );

  // Audit 4: Exploded-View Sweep & Standalone Isolation
  const t4 = performance.now();
  const explodeSteps = rlMode ? [0.1, 0.35, 0.65, 1.0] : [0.05, 0.15, 0.35, 0.55, 0.75, 0.90, 1.0];
  const standaloneScopes = args['skip-standalone']
    ? []
    : rlMode
      ? adapter.subassemblies.slice(0, 3)
      : adapter.subassemblies;
  const explode = runExplodeScan(adapter, baseSnap.parts, baseSnap.bvhs, {
    steps: explodeSteps,
    touchEps: 0.015,
    depthFloorMm: Math.max(depthFloorMm, 0.08),
    minFinalSepMm: adapter.minFinalExplodeSepMm,
    coaxialPairSet: adapter.coaxialPairSet,
    standaloneScopes,
  });
  console.log(
    `[Audit 4 - Exploded View] t=1 collisions=${explode.finalState_t1.totalCollisions} ` +
    `(nonNested=${explode.finalState_t1.nonNestedCollisions}, nestedStill=${explode.finalState_t1.nestedStillColliding}, ` +
    `crowded<${adapter.minFinalExplodeSepMm}mm=${explode.finalState_t1.crowdedUnderMinSepCount}), ` +
    `midNonNested=${explode.midSweep_nonNestedCollisionsCount}, roundtripDrift=${explode.roundtripZeroDrift_mm}mm, ` +
    `standaloneAudits=${explode.standaloneAudits.length} (${round((performance.now() - t4) / 1000, 2)}s)`,
  );

  delete staticPen.allCollisionKeys;

  const report = {
    verifierVersion: 'mech-verifier/v3.0',
    target,
    profileId: profile.id,
    projectDir,
    name: adapter.name,
    timestamp: new Date().toISOString(),
    runtimeSec: round((performance.now() - t0) / 1000, 2),
    peakRssMB: round((process.resourceUsage().maxRSS || 0) / 1024, 1),
    profileThresholds: {
      unit: profile.unit,
      unitToMm: adapter.unitToMm,
      insetMm: profile.spatialAudit.insetMm,
      contactToleranceMm: adapter.contactTolMm,
      terminalGapMm: adapter.minFinalExplodeSepMm,
      groundToleranceMm: adapter.groundToleranceMm,
      supportMode: adapter.supportMode,
    },
    bomStats,
    dagAudit,
    geometryFingerprint,
    geometryHealth: {
      ...baseSnap.geometryHealth,
      watertightParts,
      watertightRatio: round(watertightParts / Math.max(1, baseSnap.parts.length), 4),
      closedManifoldParts,
      closedManifoldRatio: round(closedManifoldParts / Math.max(1, baseSnap.parts.length), 4),
      openShellParts: openShellList.length,
      topOpenShells: openShellList.slice(0, 15),
      nonManifoldPartsCount: nonManifoldList.length,
      topNonManifoldParts: nonManifoldList.slice(0, 15),
      invertedWindingCount: invertedWindingParts.length,
      invertedWindingParts: invertedWindingParts.slice(0, 20),
      coaxialInsertPairsCount: adapter.coaxialInsertPairsCount || 0,
    },
    audit1_staticPenetration: staticPen,
    audit2_supportNonPenetrating: floatingNonPen,
    audit2b_supportRaw: floatingRaw,
    audit3_motionSweep: motionAudits,
    audit4_explodedView: explode,
    audit5_kinematicsAndCausality: kinematicsAudit,
  };

  if (builtinSnap) {
    assertBuiltinIntegrity(builtinSnap);
  }

  if (args.out) {
    PRISTINE.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
    const payloadJson = PRISTINE.jsonStringify(report, null, 2);
    if (sealedNonce) {
      const hmac = PRISTINE.createHmac('sha256', sealedNonce).update(payloadJson).digest('hex');
      const envelope = PRISTINE.jsonStringify({ sealedEnvelope: true, payloadJson, hmac });
      PRISTINE.writeFileSync(args.out, envelope);
    } else {
      PRISTINE.writeFileSync(args.out, payloadJson);
    }
    console.log(`[Verifier v3] Report written to ${args.out}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
