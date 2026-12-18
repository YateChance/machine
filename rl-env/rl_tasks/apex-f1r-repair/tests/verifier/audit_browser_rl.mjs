/**
 * Zero-Trust Black-Box Browser Verifier (Layers 0-3, CPU SwiftShader & Hardware GPU)
 *
 * Independently audits ANY offline single-file HTML Three.js CAD / mechanical assembly:
 *   Layer 0 (Confirmed Invalid / Anti-Cheat):
 *     - G0.build_and_load: file exists, < maxBytes (10 MB), 0 external requests, 0 console/page errors
 *     - G0.non_blank_webgl: pre-init WebGL2/WebGL drawElements/drawArrays/*Instanced hook + non-blank canvas
 *     - G0.scene_canvas_binding: hide main assembly root in live scene -> pixel diff meanAbsDiff >= 2.0
 *     - G0.anti_billboard_3d: camera orbit parallax pixel diff >= 2.0 + real 3D AABB volume span
 *     - G0.finite_geometry: 0 NaN/Infinity vertices & world matrices across live scene
 *   Layer 1 & 2 (Live Scene Material/UV0 + Full-Part Dual-BVH Collision/Floating/Explode + Interactive Proof):
 *     - Full-part exact Dual-BVH inter-part penetration scan (static t=0 + explode sweep t in (0, 1])
 *     - Non-penetrating Contact Connectivity & Profile-Aware Support DAG (floating part detection)
 *     - Optional exact `manifold-3d` boolean overlap volume (mm^3) on watertight hit pairs
 *     - Live PBR 6-channel family count, clearcoatMax, transmission, InstancedMesh, real drawCalls
 *     - Live Metric UV0 scan across all physical meshes
 *     - Visual pixel-diff verification of Explode, Roundtrip, Standalone, Section Cut, Quad Ortho, Clay mode
 *   Layer 3 (True Foreground Visibility-Diff Mask + 6-View Contact Sheet + Perceptual Metrics):
 *     - Exact visibility-diff foreground mask (works on ANY gradient, skybox, dark studio, or indoor scene!)
 *     - Border-median fallback check + tonal dynamic range (P98-P02), specular span (P99-P50), Laplacian energy
 *     - 3x2 labeled contact_sheet.png for human or anchored VLM Judge
 *
 * Usage:
 *   node audit_browser_rl.mjs --html /path/to/dist/index.html --profile ground-vehicle --out-dir /tmp/out [--backend swiftshader|auto] [--full-sweep] [--skip-collision]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {
  broadPhasePairs,
  loadProfile,
  runFloatingScan,
  runPenetrationScan,
} from './audit_assembly.mjs';
import {
  buildPartBVHFromTriangles,
  bvhPairMinDist,
  bvhPairPenetration,
  computeManifoldOverlapVolumeMm3,
} from './bvh_geometry.mjs';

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

function round(v, d = 3) {
  if (!Number.isFinite(v)) return null;
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

function launchArgsForBackend(backend) {
  const base = ['--no-sandbox', '--disable-dev-shm-usage'];
  if (backend === 'swiftshader') {
    return [
      ...base,
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ];
  }
  if (backend === 'vulkan') {
    return [...base, '--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist'];
  }
  if (backend === 'metal') {
    return [...base, '--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'];
  }
  // auto
  if (process.platform === 'darwin') return [...base, '--use-gl=angle', '--use-angle=metal', '--ignore-gpu-blocklist'];
  return [...base, '--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist'];
}

async function decodePngToRGBA(page, pngBuffer, w = 320, h = 180) {
  const b64 = pngBuffer.toString('base64');
  const arr = await page.evaluate(async ({ url, w, h }) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    return Array.from(ctx.getImageData(0, 0, w, h).data);
  }, { url: `data:image/png;base64,${b64}`, w, h });
  return new Uint8ClampedArray(arr);
}

function diffRGBA(a, b, pixelThreshold = 10) {
  const n = Math.min(a.length, b.length) / 4;
  let sumAbs = 0;
  let changed = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const d = (Math.abs(a[o] - b[o]) + Math.abs(a[o + 1] - b[o + 1]) + Math.abs(a[o + 2] - b[o + 2])) / 3;
    sumAbs += d;
    if (d > pixelThreshold) changed++;
  }
  return {
    meanAbsDiff: round(sumAbs / Math.max(1, n), 3),
    changedPixels: changed,
    changedRatio: round(changed / Math.max(1, n), 4),
  };
}

function imageStdev(rgba) {
  const n = rgba.length / 4;
  let sum = 0, sumSq = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const Y = 0.2126 * rgba[o] + 0.7152 * rgba[o + 1] + 0.0722 * rgba[o + 2];
    sum += Y; sumSq += Y * Y;
  }
  const mean = sum / Math.max(1, n);
  return round(Math.sqrt(Math.max(0, sumSq / Math.max(1, n) - mean * mean)), 3);
}

/**
 * Exact Foreground Segmentation via Visibility-Diff Mask (fgRgba vs bgOnlyRgba on identical camera).
 * Eliminates gradient/skybox/studio/indoor background contamination completely!
 */
function analyzeForegroundByVisDiff(fgRgba, bgRgba, w, h) {
  const mask = new Uint8Array(w * h);
  const fgLumas = [];
  let minX = w, minY = h, maxX = 0, maxY = 0, fgCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const o = idx * 4;
      const d = Math.abs(fgRgba[o] - bgRgba[o]) + Math.abs(fgRgba[o + 1] - bgRgba[o + 1]) + Math.abs(fgRgba[o + 2] - bgRgba[o + 2]);
      if (d > 24) {
        mask[idx] = 1;
        fgCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        fgLumas.push(0.2126 * fgRgba[o] + 0.7152 * fgRgba[o + 1] + 0.0722 * fgRgba[o + 2]);
      }
    }
  }

  // Laplacian micro-texture energy on foreground pixels
  let lapSum = 0, lapCnt = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (!mask[idx]) continue;
      const lum = (i) => 0.2126 * fgRgba[i * 4] + 0.7152 * fgRgba[i * 4 + 1] + 0.0722 * fgRgba[i * 4 + 2];
      const lap = Math.abs(4 * lum(idx) - lum(idx - 1) - lum(idx + 1) - lum(idx - w) - lum(idx + w));
      lapSum += lap;
      lapCnt++;
    }
  }

  fgLumas.sort((a, b) => a - b);
  const pct = (p) => (fgLumas.length ? fgLumas[Math.min(fgLumas.length - 1, Math.floor(p * fgLumas.length))] : 0);
  const edgeClipped = fgCount > 0 && (minX <= 1 || minY <= 1 || maxX >= w - 2 || maxY >= h - 2);

  return {
    maskMethod: 'visibility_diff_exact',
    fgPixels: fgCount,
    fgCoverage: round(fgCount / Math.max(1, w * h), 4),
    bboxNorm: fgCount > 0
      ? {
          minX: round(minX / w, 3), minY: round(minY / h, 3),
          maxX: round(maxX / w, 3), maxY: round(maxY / h, 3),
          widthFrac: round((maxX - minX + 1) / w, 3),
          heightFrac: round((maxY - minY + 1) / h, 3),
          aspectRatio: round((maxX - minX + 1) / Math.max(1, maxY - minY + 1), 3),
        }
      : null,
    edgeClipped,
    tonalDynamicRange: round(pct(0.98) - pct(0.02), 2),
    specularHighlightSpan: round(pct(0.99) - pct(0.50), 2),
    microTextureLaplacian: round(lapSum / Math.max(1, lapCnt), 2),
  };
}

async function buildContactSheet(page, panels, outPath, title) {
  const encoded = panels.map((p) => ({
    label: p.label,
    sub: p.sub || '',
    dataUrl: `data:image/png;base64,${p.buf.toString('base64')}`,
  }));
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.setContent(`<!doctype html><html><head><style>
    body { margin:0; background:#0e1116; color:#eef2f7; font-family: sans-serif; padding:14px; box-sizing:border-box; }
    h1 { margin:0 0 10px 0; font-size:15px; font-weight:700; }
    .grid { display:grid; grid-template-columns: repeat(3, 1fr); gap:10px; }
    .card { background:#171c24; border:1px solid #2b3240; border-radius:6px; overflow:hidden; }
    .card img { width:100%; height:315px; object-fit:cover; display:block; background:#000; }
    .meta { padding:6px 10px; font-size:12px; display:flex; justify-content:space-between; }
    .sub { color:#94a3b8; }
  </style></head><body>
    <h1>${title}</h1>
    <div class="grid">${encoded.map((e) => `<div class="card"><img src="${e.dataUrl}"/><div class="meta"><b>${e.label}</b><span class="sub">${e.sub}</span></div></div>`).join('')}</div>
  </body></html>`, { waitUntil: 'load' });
  await page.waitForTimeout(100);
  await page.screenshot({ path: outPath });
}

/**
 * Extract all visible physical parts and their world-space triangles (in mm) directly from
 * the live THREE.Scene in the browser, packed into a single base64 Float32Array for fast CDP transfer.
 */
async function extractLiveScenePartsSnapshot(page, { profileUnitToMm = 1, watertightCache = new Map() } = {}) {
  const payload = await page.evaluate((fallbackUnitToMm) => {
    const app = window.__CAD_APP__;
    const model = app?.model;
    const root = model?.root || model?.scene || app?.scene;
    if (!root || typeof root.traverse !== 'function') {
      return { ok: false, reason: 'No live THREE.Scene / model root exposed on window.__CAD_APP__' };
    }
    root.updateMatrixWorld(true);

    const unitToMm = Number.isFinite(model?.unitToMm) && model.unitToMm > 0
      ? model.unitToMm
      : (Number.isFinite(fallbackUnitToMm) && fallbackUnitToMm > 0 ? fallbackUnitToMm : 1);

    const isVisibleChain = (obj) => {
      for (let cur = obj; cur; cur = cur.parent) {
        if (cur.visible === false) return false;
      }
      return true;
    };
    const isPhysicalMesh = (obj) => {
      if (!obj?.isMesh || !obj.geometry?.attributes?.position) return false;
      const ud = obj.userData || {};
      if (ud.isHelper || ud.isGhost || ud.isGuide || ud.isExplodeGuide || ud.isGrid || ud.isBackdrop) return false;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (mat && (mat.visible === false || (typeof mat.opacity === 'number' && mat.opacity <= 0.001))) return false;
      return isVisibleChain(obj);
    };

    // Resolve part descriptors from model.parts, model.registry, or fallback scene grouping
    let partSource = 'none';
    const rawPartEntries = [];
    if (model?.parts) {
      const list = Array.isArray(model.parts)
        ? model.parts
        : (typeof model.parts.values === 'function' ? [...model.parts.values()] : Object.values(model.parts));
      if (list.length > 0) {
        partSource = 'model.parts';
        for (let idx = 0; idx < list.length; idx++) {
          const p = list[idx];
          const obj = p?.object ?? p?.group ?? p?.carrier ?? p;
          if (!obj || p?.removed || p?.hidden || !isVisibleChain(obj)) continue;
          const meshes = Array.isArray(p?.meshes) && p.meshes.length
            ? p.meshes.filter(isPhysicalMesh)
            : (() => {
                const ms = [];
                if (typeof obj.traverse === 'function') obj.traverse((n) => { if (isPhysicalMesh(n)) ms.push(n); });
                else if (isPhysicalMesh(obj)) ms.push(obj);
                return ms;
              })();
          if (!meshes.length) continue;
          const ud = obj.userData || {};
          const meta = p?.meta || p?.info || {};
          rawPartEntries.push({
            id: String(p?.instanceId ?? p?.id ?? meta.instanceId ?? meta.id ?? obj.name ?? `part_${idx}`),
            partNumber: p?.partNumber ?? meta.partNumber ?? null,
            name: String(p?.name ?? meta.name ?? p?.instanceId ?? p?.id ?? obj.name ?? `part_${idx}`),
            subassemblyId: String(p?.subassemblyId ?? meta.subassemblyId ?? ud.subassemblyId ?? 'default'),
            category: String(p?.category ?? meta.category ?? ud.category ?? 'part'),
            parentInstanceId: p?.parentInstanceId ?? meta.parentInstanceId ?? null,
            blockedBy: Array.isArray(p?.blockedBy) ? p.blockedBy : (Array.isArray(meta.blockedBy) ? meta.blockedBy : []),
            tags: Array.isArray(p?.tags) ? p.tags : (Array.isArray(ud.tags) ? ud.tags : []),
            supportRoot: Boolean(ud.supportRoot || p?.userData?.supportRoot || p?.supportRoot),
            meshes,
          });
        }
      }
    }

    if (!rawPartEntries.length && model?.registry && typeof model.registry.entries === 'function') {
      partSource = 'model.registry';
      for (const [key, p] of model.registry.entries()) {
        const obj = p?.object ?? p?.group ?? p?.carrier ?? p;
        if (!obj || p?.removed || p?.hidden || !isVisibleChain(obj)) continue;
        const ms = [];
        if (typeof obj.traverse === 'function') obj.traverse((n) => { if (isPhysicalMesh(n)) ms.push(n); });
        else if (isPhysicalMesh(obj)) ms.push(obj);
        if (!ms.length) continue;
        const ud = obj.userData || {};
        rawPartEntries.push({
          id: String(p?.instanceId ?? p?.id ?? key),
          partNumber: p?.partNumber ?? null,
          name: String(p?.name ?? key),
          subassemblyId: String(p?.subassemblyId ?? ud.subassemblyId ?? 'default'),
          category: String(p?.category ?? ud.category ?? 'part'),
          parentInstanceId: p?.parentInstanceId ?? null,
          blockedBy: Array.isArray(p?.blockedBy) ? p.blockedBy : [],
          tags: Array.isArray(p?.tags) ? p.tags : (Array.isArray(ud.tags) ? ud.tags : []),
          supportRoot: Boolean(ud.supportRoot || p?.supportRoot),
          meshes: ms,
        });
      }
    }

    if (!rawPartEntries.length) {
      partSource = 'scene.traverse_grouped';
      const grouped = new Map();
      let anonIdx = 0;
      root.traverse((obj) => {
        if (!isPhysicalMesh(obj)) return;
        const ud = obj.userData || {};
        if (ud.isStudio || ud.isEnvironment || ud.isGroundPlane) return;
        const key = String(ud.partId || ud.instanceId || obj.parent?.userData?.partId || obj.name || `mesh_${anonIdx++}`);
        if (!grouped.has(key)) {
          grouped.set(key, {
            id: key,
            partNumber: ud.partNumber ?? null,
            name: String(obj.name || key),
            subassemblyId: String(ud.subassemblyId || obj.parent?.userData?.subassemblyId || 'default'),
            category: String(ud.category || 'part'),
            parentInstanceId: ud.parentInstanceId ?? null,
            blockedBy: Array.isArray(ud.blockedBy) ? ud.blockedBy : [],
            tags: Array.isArray(ud.tags) ? ud.tags : [],
            supportRoot: Boolean(ud.supportRoot),
            meshes: [],
          });
        }
        grouped.get(key).meshes.push(obj);
      });
      for (const v of grouped.values()) rawPartEntries.push(v);
    }

    // Ensure unique part IDs
    const idCounts = new Map();
    for (const p of rawPartEntries) {
      const c = idCounts.get(p.id) || 0;
      idCounts.set(p.id, c + 1);
      if (c > 0) p.id = `${p.id}#${c}`;
    }

    // Count total triangles first so we allocate one flat Float32Array
    let totalTriCapacity = 0;
    const partTriCaps = new Int32Array(rawPartEntries.length);
    for (let pi = 0; pi < rawPartEntries.length; pi++) {
      let cap = 0;
      for (const mesh of rawPartEntries[pi].meshes) {
        const pos = mesh.geometry.attributes.position;
        const idx = mesh.geometry.index;
        const tCnt = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
        const iCnt = mesh.isInstancedMesh ? mesh.count : 1;
        cap += tCnt * iCnt;
      }
      partTriCaps[pi] = cap;
      totalTriCapacity += cap;
    }

    const allTris = new Float32Array(totalTriCapacity * 9);
    const instMat = new Float64Array(16);
    const comb = new Float64Array(16);
    const mul4 = (a, b, out) => {
      for (let col = 0; col < 4; col++) {
        const b0 = b[col * 4], b1 = b[col * 4 + 1], b2 = b[col * 4 + 2], b3 = b[col * 4 + 3];
        out[col * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
        out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
        out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
        out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
      }
    };
    const det3 = (m) =>
      m[0] * (m[5] * m[10] - m[9] * m[6]) -
      m[4] * (m[1] * m[10] - m[9] * m[2]) +
      m[8] * (m[1] * m[6] - m[5] * m[2]);

    const partsMeta = [];
    let write = 0;
    for (let pi = 0; pi < rawPartEntries.length; pi++) {
      const p = rawPartEntries[pi];
      const triOffset = write;
      for (const mesh of p.meshes) {
        const pos = mesh.geometry.attributes.position;
        const idx = mesh.geometry.index;
        const mw = mesh.matrixWorld.elements;
        const tCnt = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
        const iCnt = mesh.isInstancedMesh ? mesh.count : 1;

        for (let inst = 0; inst < iCnt; inst++) {
          let m = mw;
          if (mesh.isInstancedMesh && mesh.instanceMatrix) {
            const arr = mesh.instanceMatrix.array;
            const off = inst * 16;
            for (let k = 0; k < 16; k++) instMat[k] = arr[off + k];
            mul4(mw, instMat, comb);
            m = comb;
          }
          const flip = det3(m) < 0;
          for (let t = 0; t < tCnt; t++) {
            const i0 = idx ? idx.getX(t * 3) : t * 3;
            const i1 = idx ? idx.getX(t * 3 + (flip ? 2 : 1)) : t * 3 + (flip ? 2 : 1);
            const i2 = idx ? idx.getX(t * 3 + (flip ? 1 : 2)) : t * 3 + (flip ? 1 : 2);
            const x0 = pos.getX(i0), y0 = pos.getY(i0), z0 = pos.getZ(i0);
            const x1 = pos.getX(i1), y1 = pos.getY(i1), z1 = pos.getZ(i1);
            const x2 = pos.getX(i2), y2 = pos.getY(i2), z2 = pos.getZ(i2);
            allTris[write++] = (m[0] * x0 + m[4] * y0 + m[8] * z0 + m[12]) * unitToMm;
            allTris[write++] = (m[1] * x0 + m[5] * y0 + m[9] * z0 + m[13]) * unitToMm;
            allTris[write++] = (m[2] * x0 + m[6] * y0 + m[10] * z0 + m[14]) * unitToMm;
            allTris[write++] = (m[0] * x1 + m[4] * y1 + m[8] * z1 + m[12]) * unitToMm;
            allTris[write++] = (m[1] * x1 + m[5] * y1 + m[9] * z1 + m[13]) * unitToMm;
            allTris[write++] = (m[2] * x1 + m[6] * y1 + m[10] * z1 + m[14]) * unitToMm;
            allTris[write++] = (m[0] * x2 + m[4] * y2 + m[8] * z2 + m[12]) * unitToMm;
            allTris[write++] = (m[1] * x2 + m[5] * y2 + m[9] * z2 + m[13]) * unitToMm;
            allTris[write++] = (m[2] * x2 + m[6] * y2 + m[10] * z2 + m[14]) * unitToMm;
          }
        }
      }
      partsMeta.push({
        id: p.id,
        partNumber: p.partNumber,
        name: p.name,
        subassemblyId: p.subassemblyId,
        category: p.category,
        parentInstanceId: p.parentInstanceId,
        blockedBy: p.blockedBy,
        tags: p.tags,
        supportRoot: p.supportRoot,
        triOffset,
        triFloatCount: write - triOffset,
      });
    }

    // Encode Float32Array bytes to base64 in safe 24KB chunks (3-byte aligned for clean btoa concat)
    const bytes = new Uint8Array(allTris.buffer, 0, write * 4);
    const CHUNK = 24576;
    const chunks = [];
    for (let i = 0; i < bytes.length; i += CHUNK) {
      const sub = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
      let bin = '';
      for (let j = 0; j < sub.length; j++) bin += String.fromCharCode(sub[j]);
      chunks.push(btoa(bin));
    }

    const coaxialPairs = [];
    for (const m of model?.coaxialInsertPairs || []) {
      if (m?.host && m?.pin) coaxialPairs.push([String(m.host), String(m.pin)]);
    }

    return {
      ok: true,
      unitToMm,
      partSource,
      externalSubassemblies: Array.isArray(model?.externalSubassemblies) ? model.externalSubassemblies.map(String) : [],
      coaxialPairs,
      partsMeta,
      trisBase64: chunks.join(''),
    };
  }, profileUnitToMm);

  if (!payload.ok) return payload;

  const buf = Buffer.from(payload.trisBase64, 'base64');
  const allFloats = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
  const parts = [];
  const bvhs = [];
  let totalTris = 0;
  let watertightParts = 0;
  let openShellParts = 0;

  for (const meta of payload.partsMeta) {
    const slice = allFloats.subarray(meta.triOffset, meta.triOffset + meta.triFloatCount);
    const knownWatertight = watertightCache.has(meta.id) ? watertightCache.get(meta.id) : null;
    const { bvh, stats } = buildPartBVHFromTriangles(slice, { knownWatertight });
    if (knownWatertight === null) watertightCache.set(meta.id, stats.isWatertight);
    if (stats.triangles === 0) continue;
    totalTris += stats.triangles;
    if (stats.isWatertight) watertightParts++;
    else openShellParts++;
    parts.push({ ...meta, stats });
    bvhs.push(bvh);
  }

  return {
    ok: true,
    unitToMm: payload.unitToMm,
    partSource: payload.partSource,
    externalSubassemblies: new Set(payload.externalSubassemblies),
    coaxialPairs: payload.coaxialPairs,
    parts,
    bvhs,
    geometryHealth: {
      partCount: parts.length,
      totalTris,
      watertightParts,
      openShellParts,
    },
  };
}

/**
 * Full-part exact Dual-BVH collision, floating-part Support DAG, and explode-sweep audit on live browser scene.
 */
async function runBrowserFullCollisionAudit(page, forceRender, profile, {
  explodeSteps = [0.15, 0.5, 1.0],
  supportsExplode = true,
  manifoldMaxPairs = 10,
} = {}) {
  const tStart = performance.now();
  const sa = profile.spatialAudit || {};
  const touchEps = 0.015;
  const depthFloorMm = Math.min(0.05, sa.insetMm ?? 0.04);
  const severeFloorMm = Math.max(0.5, (sa.insetMm ?? 0.04) * 2);
  const contactTolMm = sa.contactToleranceMm ?? 0.5;
  const terminalGapMm = sa.terminalGapMm ?? 1.0;
  const watertightCache = new Map();

  // 1. Static assembled pose (t = 0) — ensure clean reset so standalone/section modes cannot hide parts
  await page.evaluate(async () => {
    const app = window.__CAD_APP__;
    try { await app?.reset?.(); } catch {}
    try { await app?.setSection?.({ enabled: false }); } catch {}
    try { await app?.setExplode?.(0); } catch {}
  });
  await forceRender();

  const baseSnap = await extractLiveScenePartsSnapshot(page, {
    profileUnitToMm: profile.unitToMm ?? 1,
    watertightCache,
  });
  if (!baseSnap.ok) {
    return {
      ok: false,
      reason: baseSnap.reason,
      runtimeSec: round((performance.now() - tStart) / 1000, 2),
      collisionGates: {
        extracted_parts_valid: false,
        static_zero_penetration: false,
        zero_floating_parts: false,
        explode_zero_collision: false,
        allCollisionGatesPassed: false,
      },
    };
  }

  const staticPen = runPenetrationScan(baseSnap.parts, baseSnap.bvhs, {
    touchEps,
    depthFloorMm,
    severeFloorMm,
  });

  // Optional exact manifold-3d boolean overlap volume on top watertight hit pairs (if manifold-3d is installed)
  const bvhById = new Map(baseSnap.parts.map((p, idx) => [p.id, baseSnap.bvhs[idx]]));
  let manifoldCheckedPairs = 0;
  let maxOverlapVolumeMm3 = 0;
  for (const col of staticPen.topCollisions.slice(0, manifoldMaxPairs)) {
    const vol = await computeManifoldOverlapVolumeMm3(bvhById.get(col.partA), bvhById.get(col.partB));
    if (vol !== null) {
      col.exactOverlapVolume_mm3 = round(vol, 4);
      manifoldCheckedPairs++;
      if (vol > maxOverlapVolumeMm3) maxOverlapVolumeMm3 = vol;
    }
  }

  const staticFloat = runFloatingScan(baseSnap.parts, baseSnap.bvhs, {
    contactTolMm,
    rootAnchors: sa.rootAnchors || null,
    supportMode: sa.supportMode || 'single_component',
    groundToleranceMm: sa.groundToleranceMm ?? 2.0,
    unitToMm: baseSnap.unitToMm,
    externalSubassemblies: baseSnap.externalSubassemblies,
    penetratingKeys: staticPen.allCollisionKeys,
  });

  // 2. Explode sweep collision check (mid-sweep + final t=1.0)
  let explodeSweep = null;
  if (supportsExplode && explodeSteps.length > 0) {
    const nestedCategories = new Set([
      'fastener', 'pin', 'retainer', 'bearing', 'screw', 'shaft', 'gear', 'pulley', 'piston', 'rod', 'spring', 'guide',
    ]);
    const initialNestedSet = new Set();
    for (const [h, p] of baseSnap.coaxialPairs) {
      initialNestedSet.add(`${h}|${p}`);
      initialNestedSet.add(`${p}|${h}`);
    }
    for (const [i, j] of broadPhasePairs(baseSnap.bvhs, 0.25)) {
      const pA = baseSnap.parts[i], pB = baseSnap.parts[j];
      if (
        pA.parentInstanceId === pB.id ||
        pB.parentInstanceId === pA.id ||
        (pA.blockedBy || []).includes(pB.id) ||
        (pB.blockedBy || []).includes(pA.id) ||
        nestedCategories.has(pA.category) ||
        nestedCategories.has(pB.category)
      ) {
        initialNestedSet.add(`${pA.id}|${pB.id}`);
      }
    }

    const perStepSummary = [];
    const midNonNestedMap = new Map();
    let finalCollisions = [];
    let finalCrowdedPairs = [];
    const explodeDepthFloor = Math.max(depthFloorMm, 0.08);

    for (const t of explodeSteps) {
      await page.evaluate(async (val) => {
        try { await window.__CAD_APP__?.setExplode?.(val); } catch {}
      }, t);
      await forceRender();

      const snap = await extractLiveScenePartsSnapshot(page, {
        profileUnitToMm: baseSnap.unitToMm,
        watertightCache,
      });
      if (!snap.ok) continue;

      const pairs = broadPhasePairs(snap.bvhs, -touchEps * 0.25);
      const stepHits = [];
      let nonNestedCount = 0;
      let nestedCount = 0;
      for (const [i, j] of pairs) {
        const hit = bvhPairPenetration(snap.bvhs[i], snap.bvhs[j], touchEps);
        if (!hit || (hit.penetrationDepth_mm < explodeDepthFloor && !hit.contained)) continue;
        const pA = snap.parts[i], pB = snap.parts[j];
        const key = pA.id < pB.id ? `${pA.id}|${pB.id}` : `${pB.id}|${pA.id}`;
        const isNested = initialNestedSet.has(`${pA.id}|${pB.id}`) || initialNestedSet.has(`${pB.id}|${pA.id}`);
        const item = {
          t,
          partA: pA.id,
          partB: pB.id,
          subA: pA.subassemblyId,
          subB: pB.subassemblyId,
          initiallyNested: isNested,
          contained: hit.contained,
          penetrationDepth_mm: round(hit.penetrationDepth_mm, 3),
          worldPoint: hit.worldPoint.map((x) => round(x, 2)),
        };
        stepHits.push(item);
        if (t < 1.0) {
          if (isNested) nestedCount++;
          else {
            nonNestedCount++;
            const prev = midNonNestedMap.get(key);
            if (!prev || item.penetrationDepth_mm > prev.penetrationDepth_mm) midNonNestedMap.set(key, item);
          }
        }
      }

      if (t >= 0.999) {
        stepHits.sort((a, b) => b.penetrationDepth_mm - a.penetrationDepth_mm);
        finalCollisions = stepHits;
        const collKeys = new Set(stepHits.map((c) => `${c.partA}|${c.partB}`));
        for (const [i, j] of broadPhasePairs(snap.bvhs, terminalGapMm)) {
          const pA = snap.parts[i], pB = snap.parts[j];
          if (collKeys.has(`${pA.id}|${pB.id}`) || collKeys.has(`${pB.id}|${pA.id}`)) continue;
          const d = bvhPairMinDist(snap.bvhs[i], snap.bvhs[j], terminalGapMm);
          if (d < terminalGapMm) {
            finalCrowdedPairs.push({ partA: pA.id, partB: pB.id, gap_mm: round(d, 3) });
          }
        }
        finalCrowdedPairs.sort((a, b) => a.gap_mm - b.gap_mm);
      }

      perStepSummary.push({
        t,
        totalCollisions: stepHits.length,
        nonNestedCollisions: t >= 0.999 ? stepHits.filter((c) => !c.initiallyNested).length : nonNestedCount,
        nestedStillColliding: t >= 0.999 ? stepHits.filter((c) => c.initiallyNested).length : nestedCount,
        maxDepth_mm: stepHits.length ? round(Math.max(...stepHits.map((c) => c.penetrationDepth_mm)), 3) : 0,
      });
    }

    // Restore assembled state
    await page.evaluate(async () => {
      try { await window.__CAD_APP__?.setExplode?.(0); } catch {}
    });
    await forceRender();

    const midNonNested = [...midNonNestedMap.values()].sort((a, b) => b.penetrationDepth_mm - a.penetrationDepth_mm);
    explodeSweep = {
      steps: explodeSteps,
      perStepSummary,
      midNonNestedCollisionCount: midNonNested.length,
      midNonNestedTop: midNonNested.slice(0, 15),
      finalCollisionCount: finalCollisions.length,
      finalTopCollisions: finalCollisions.slice(0, 15),
      finalCrowdedCount: finalCrowdedPairs.length,
      finalCrowdedTop: finalCrowdedPairs.slice(0, 15),
    };
  }

  const extractedPartsValid = baseSnap.geometryHealth.partCount >= 2 && baseSnap.geometryHealth.totalTris > 0;
  const staticZeroPenetration = staticPen.totalPenetratingPairs === 0;
  const staticZeroSevere = staticPen.bySeverity.severe === 0;
  const zeroFloatingParts = staticFloat.floatingCount === 0;
  const explodeZeroCollision = explodeSweep
    ? (explodeSweep.finalCollisionCount === 0 && explodeSweep.midNonNestedCollisionCount === 0)
    : null;
  const allCollisionGatesPassed =
    extractedPartsValid &&
    staticZeroPenetration &&
    zeroFloatingParts &&
    explodeZeroCollision !== false;

  const { allCollisionKeys: _omitKeys, ...staticPenReport } = staticPen;
  return {
    ok: true,
    runtimeSec: round((performance.now() - tStart) / 1000, 2),
    partSource: baseSnap.partSource,
    unitToMm: baseSnap.unitToMm,
    thresholds: { touchEps, depthFloorMm, severeFloorMm, contactTolMm, terminalGapMm },
    geometryHealth: baseSnap.geometryHealth,
    manifoldVolumeRefinement: {
      checkedWatertightPairs: manifoldCheckedPairs,
      maxOverlapVolume_mm3: round(maxOverlapVolumeMm3, 4),
    },
    staticPenetration: staticPenReport,
    staticFloating: staticFloat,
    explodeSweep,
    collisionGates: {
      extracted_parts_valid: extractedPartsValid,
      static_zero_penetration: staticZeroPenetration,
      static_zero_severe_penetration: staticZeroSevere,
      zero_floating_parts: zeroFloatingParts,
      explode_zero_collision: explodeZeroCollision,
      allCollisionGatesPassed,
    },
  };
}

export async function auditBrowserRL({
  htmlPath,
  profileId = 'generic-fallback',
  profilesDir = null,
  outDir = '/tmp/mech-verifier-browser',
  backend = 'swiftshader',
  maxBytes = 10_000_000,
  width = 1280,
  height = 720,
  skipCollision = false,
  fullSweep = false,
  collisionSteps = null,
} = {}) {
  const t0 = performance.now();
  const profile = loadProfile(profileId, path.dirname(path.dirname(htmlPath)), profilesDir);
  fs.mkdirSync(outDir, { recursive: true });
  const evidenceDir = path.join(outDir, 'evidence');
  fs.mkdirSync(evidenceDir, { recursive: true });

  // G0.build_and_load pre-checks
  if (!fs.existsSync(htmlPath)) {
    return { confirmedInvalid: true, reason: `HTML artifact missing: ${htmlPath}` };
  }
  const buf = fs.readFileSync(htmlPath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const offlineBytes = buf.length;
  if (offlineBytes === 0 || offlineBytes >= maxBytes) {
    return {
      confirmedInvalid: true,
      reason: `Offline HTML size out of bounds: ${offlineBytes} bytes (limit ${maxBytes})`,
      offlineBytes,
      sha256,
    };
  }

  // Isolate GPU env when explicitly running CPU SwiftShader (zero-trust RL mode)
  const launchEnv = { ...process.env };
  if (backend === 'swiftshader') {
    launchEnv.CUDA_VISIBLE_DEVICES = '';
    delete launchEnv.VK_DRIVER_FILES;
    delete launchEnv.VK_ICD_FILENAMES;
  }

  const browser = await chromium.launch({
    headless: true,
    args: launchArgsForBackend(backend),
    env: launchEnv,
  });

  const consoleErrors = [];
  const pageErrors = [];
  const externalRequests = [];

  try {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();

    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    page.on('request', (req) => {
      const u = req.url();
      if (!u.startsWith('file://') && !u.startsWith('data:') && !u.startsWith('blob:')) {
        externalRequests.push(u);
      }
    });

    // Layer 0 Pre-Init WebGL2/WebGL Hook (anti-cheat draw & triangle counter)
    await page.addInitScript(() => {
      window.__VERIFIER_GL__ = { drawCalls: 0, instancedCalls: 0, trianglesEst: 0 };
      const wrap = (proto) => {
        if (!proto) return;
        for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
          const orig = proto[fn];
          if (!orig) continue;
          proto[fn] = function (...a) {
            window.__VERIFIER_GL__.drawCalls++;
            if (fn.endsWith('Instanced')) window.__VERIFIER_GL__.instancedCalls++;
            const count = Number(a[1]) || 0;
            const prims = fn.endsWith('Instanced') ? count * (Number(a[fn.startsWith('drawElements') ? 4 : 3]) || 1) : count;
            if (a[0] === 4) window.__VERIFIER_GL__.trianglesEst += Math.floor(prims / 3); // TRIANGLES
            return orig.apply(this, a);
          };
        }
      };
      wrap(window.WebGL2RenderingContext?.prototype);
      wrap(window.WebGLRenderingContext?.prototype);
    });

    await page.goto(`file://${path.resolve(htmlPath)}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => Boolean(window.__CAD_APP__?.ready || document.querySelector('canvas')), { timeout: 30000 });
    // Let shaders warm up & render at least 3 frames
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
    await page.waitForTimeout(300);

    // Helper: pause any live animation loop & trigger one clean deterministic render
    const forceRender = async (directRenderer = false) => {
      await page.evaluate((useDirect) => {
        const app = window.__CAD_APP__;
        try { app?.play?.(false); } catch {}
        try { app?.setPlaying?.(false); } catch {}
        if (useDirect && app?.renderer && app?.scene && app?.camera) {
          app.renderer.render(app.scene, app.camera);
        } else if (app?.studio?.draw) {
          app.studio.draw();
        } else if (app?.renderer && app?.scene && app?.camera) {
          app.renderer.render(app.scene, app.camera);
        }
        return new Promise((r) => requestAnimationFrame(r));
      }, directRenderer);
    };

    // Put in clean hero lab view & pause animation if supported
    await page.evaluate(async () => {
      const app = window.__CAD_APP__;
      if (!app) return;
      try { await app.play?.(false); } catch {}
      try { await app.setPlaying?.(false); } catch {}
      try { await app.reset?.(); } catch {}
      try { await app.setLabView?.(true, true); } catch {}
      try { await app.setExplode?.(0); } catch {}
    });
    await forceRender(false);

    // Inspect GL info + live scene geometry/PBR/UV0/fonts
    const liveInspection = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      const gl = c?.getContext('webgl2') || c?.getContext('webgl');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      const rendererName = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'UNKNOWN';
      const app = window.__CAD_APP__;
      const hasCadApp = Boolean(app);
      const scene = app?.scene;
      const root = app?.model?.root || app?.model?.scene || scene;

      const out = {
        rendererName,
        glHook: window.__VERIFIER_GL__,
        hasCadApp,
        hasScene: Boolean(scene),
        hasRoot: Boolean(root),
        hasCamera: Boolean(app?.camera),
        hasRenderer: Boolean(app?.renderer),
        apiMethods: app ? Object.keys(app).filter((k) => typeof app[k] === 'function').sort() : [],
        rendererDrawCalls: app?.renderer?.info?.render?.calls ?? null,
        rendererTriangles: app?.renderer?.info?.render?.triangles ?? null,
        partsCount: app?.model?.parts?.length ?? (app?.model?.parts?.size ?? null),
        subassemblies: app?.model?.parts
          ? [...new Set((Array.isArray(app.model.parts) ? app.model.parts : [...app.model.parts.values()]).map((p) => p.subassemblyId || p.meta?.subassemblyId || p.info?.subassemblyId).filter(Boolean))]
          : [],
        fontsLoaded: document.fonts ? document.fonts.size : 0,
        canvasSize: c ? [c.width, c.height] : [0, 0],
        finiteGeometry: { meshes: 0, instancedMeshes: 0, nanVertices: 0, nonFiniteMatrices: 0, bboxMin: [Infinity, Infinity, Infinity], bboxMax: [-Infinity, -Infinity, -Infinity] },
        pbrAudit: {
          materialsTotal: 0,
          full6ChFamilies: 0,
          fiveChFamilies: 0,
          scalarOnlyMaterials: 0,
          clearcoatMax: 0,
          transmissionCount: 0,
          doubleSideCount: 0,
        },
        uvAudit: { tris: 0, missing: 0, nonFinite: 0, degenerate: 0 },
      };

      if (root && typeof root.traverse === 'function') {
        root.updateMatrixWorld(true);
        const fam6 = new Set(), fam5 = new Set(), matsSeen = new Set();
        root.traverse((obj) => {
          if (!obj.isMesh || obj.userData?.isHelper || obj.userData?.isGhost) return;
          out.finiteGeometry.meshes++;
          if (obj.isInstancedMesh) out.finiteGeometry.instancedMeshes++;
          const m = obj.matrixWorld?.elements;
          if (!m || !m.every(Number.isFinite)) { out.finiteGeometry.nonFiniteMatrices++; return; }
          const pos = obj.geometry?.attributes?.position;
          const uv = obj.geometry?.attributes?.uv;
          const idx = obj.geometry?.index;
          if (pos) {
            const step = Math.max(1, Math.floor(pos.count / 400));
            for (let i = 0; i < pos.count; i += step) {
              const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
              const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
              const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
              const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
              if (!Number.isFinite(wx + wy + wz)) { out.finiteGeometry.nanVertices++; continue; }
              if (wx < out.finiteGeometry.bboxMin[0]) out.finiteGeometry.bboxMin[0] = wx;
              if (wy < out.finiteGeometry.bboxMin[1]) out.finiteGeometry.bboxMin[1] = wy;
              if (wz < out.finiteGeometry.bboxMin[2]) out.finiteGeometry.bboxMin[2] = wz;
              if (wx > out.finiteGeometry.bboxMax[0]) out.finiteGeometry.bboxMax[0] = wx;
              if (wy > out.finiteGeometry.bboxMax[1]) out.finiteGeometry.bboxMax[1] = wy;
              if (wz > out.finiteGeometry.bboxMax[2]) out.finiteGeometry.bboxMax[2] = wz;
            }
            const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
            const triStep = Math.max(1, Math.floor(triCount / 200));
            for (let t = 0; t < triCount; t += triStep) {
              out.uvAudit.tris++;
              if (!uv) { out.uvAudit.missing++; continue; }
              const i0 = idx ? idx.getX(t * 3) : t * 3;
              const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
              const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
              const u0 = uv.getX(i0), v0 = uv.getY(i0), u1 = uv.getX(i1), v1 = uv.getY(i1), u2 = uv.getX(i2), v2 = uv.getY(i2);
              if (!Number.isFinite(u0 + v0 + u1 + v1 + u2 + v2)) out.uvAudit.nonFinite++;
              else if (Math.abs((u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0)) < 1e-12) out.uvAudit.degenerate++;
            }
          }
          for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
            if (!mat || matsSeen.has(mat.uuid)) continue;
            matsSeen.add(mat.uuid);
            out.pbrAudit.materialsTotal++;
            if (typeof mat.clearcoat === 'number') out.pbrAudit.clearcoatMax = Math.max(out.pbrAudit.clearcoatMax, mat.clearcoat);
            if ((mat.transmission || 0) > 0.05) out.pbrAudit.transmissionCount++;
            if (mat.side === 2) out.pbrAudit.doubleSideCount++;
            const hasBase5 = Boolean(mat.map && mat.normalMap && mat.roughnessMap && mat.metalnessMap && mat.aoMap);
            const hasHeight = Boolean(mat.bumpMap || mat.displacementMap);
            if (hasBase5 && hasHeight) fam6.add(mat.map.source?.uuid || mat.map.uuid);
            else if (hasBase5) fam5.add(mat.map.source?.uuid || mat.map.uuid);
            else if (!mat.map && !mat.normalMap && !mat.roughnessMap) out.pbrAudit.scalarOnlyMaterials++;
          }
        });
        out.pbrAudit.full6ChFamilies = fam6.size;
        out.pbrAudit.fiveChFamilies = fam5.size;
      }
      return out;
    });

    // Measure exact single-frame WebGL draw calls (immune to EffectComposer resetting renderer.info.render.calls)
    const heroFrameGlDraws = await page.evaluate(() => {
      const before = window.__VERIFIER_GL__?.drawCalls || 0;
      const app = window.__CAD_APP__;
      if (app?.studio?.draw) app.studio.draw();
      else if (app?.renderer && app?.scene && app?.camera) app.renderer.render(app.scene, app.camera);
      return (window.__VERIFIER_GL__?.drawCalls || 0) - before;
    });

    // Shot 01: Hero view
    const heroPng = await page.screenshot({ animations: 'disabled' });
    fs.writeFileSync(path.join(evidenceDir, '01_hero.png'), heroPng);
    const W = 320, H = 180;
    const heroRgba = await decodePngToRGBA(page, heroPng, W, H);
    const heroStdev = imageStdev(heroRgba);

    // G0.scene_canvas_binding: Hide assembly root -> re-render -> pixel diff + exact foreground visibility mask!
    await page.evaluate(() => {
      const app = window.__CAD_APP__;
      const root = app?.model?.root || app?.model?.scene;
      if (root) root.visible = false;
    });
    await forceRender();
    const hiddenPng = await page.screenshot({ animations: 'disabled' });
    const hiddenRgba = await decodePngToRGBA(page, hiddenPng, W, H);
    const hideDiff = diffRGBA(heroRgba, hiddenRgba, 8);
    const fgAnalysis = analyzeForegroundByVisDiff(heroRgba, hiddenRgba, W, H);

    // Restore visibility
    await page.evaluate(() => {
      const app = window.__CAD_APP__;
      const root = app?.model?.root || app?.model?.scene;
      if (root) root.visible = true;
    });
    await forceRender();

    // G0.anti_billboard_3d: Orbit camera +35 deg around scene center/target -> render -> pixel diff
    const orbited = await page.evaluate(async () => {
      const app = window.__CAD_APP__;
      if (!app?.camera?.position) return false;
      const cam = app.camera;
      window.__VERIFIER_SAVED_CAM__ = {
        pos: [cam.position.x, cam.position.y, cam.position.z],
        quat: cam.quaternion ? [cam.quaternion.x, cam.quaternion.y, cam.quaternion.z, cam.quaternion.w] : null,
      };
      // Prefer studio/app preview API if available so post-processing & internal orbit state stay in sync
      if (typeof app.preview === 'function') {
        try {
          await app.preview({ azimuth: 95, elevation: 24 });
          return 'preview';
        } catch {}
      }
      const target = app.controls?.target || app.studio?.controls?.target || { x: 0, y: 0, z: 0 };
      const dx = cam.position.x - target.x;
      const dz = cam.position.z - target.z;
      const ang = (35 * Math.PI) / 180;
      const cos = Math.cos(ang), sin = Math.sin(ang);
      cam.position.x = target.x + dx * cos - dz * sin;
      cam.position.z = target.z + dx * sin + dz * cos;
      try { cam.lookAt?.(target.x, target.y, target.z); } catch {}
      try { cam.updateMatrixWorld?.(true); } catch {}
      try { app.controls?.update?.(); } catch {}
      return 'direct';
    });
    await forceRender(orbited === 'direct');
    let orbitPng = await page.screenshot({ animations: 'disabled' });
    let orbitRgba = await decodePngToRGBA(page, orbitPng, W, H);
    let parallaxDiff = diffRGBA(heroRgba, orbitRgba, 8);
    // Fallback: if preview() was a no-op or snapped back, mutate camera directly and invoke renderer.render()
    if (orbited && parallaxDiff.meanAbsDiff < 2.0) {
      await page.evaluate(() => {
        const app = window.__CAD_APP__;
        if (!app?.camera?.position || !app?.renderer?.render || !app?.scene) return;
        const cam = app.camera;
        const root = app.model?.root || app.model?.scene;
        const target = app.controls?.target || app.studio?.controls?.target || { x: 0, y: 0, z: 0 };
        const dx = cam.position.x - target.x;
        const dz = cam.position.z - target.z;
        const ang = (40 * Math.PI) / 180;
        cam.position.x = target.x + dx * Math.cos(ang) - dz * Math.sin(ang);
        cam.position.z = target.z + dx * Math.sin(ang) + dz * Math.cos(ang);
        try { cam.lookAt?.(target.x, target.y, target.z); } catch {}
        try { cam.updateMatrixWorld?.(true); } catch {}
        try { root?.updateMatrixWorld?.(true); } catch {}
        try { app.renderer.render(app.scene, cam); } catch {}
      });
      orbitPng = await page.screenshot({ animations: 'disabled' });
      orbitRgba = await decodePngToRGBA(page, orbitPng, W, H);
      parallaxDiff = diffRGBA(heroRgba, orbitRgba, 8);
    }
    fs.writeFileSync(path.join(evidenceDir, '02_orbit.png'), orbitPng);

    // Reset back to Hero
    await page.evaluate(async () => {
      const app = window.__CAD_APP__;
      try { await app?.play?.(false); } catch {}
      try { await app?.reset?.(); } catch {}
      try { await app?.setLabView?.(true, true); } catch {}
      if (app?.camera && window.__VERIFIER_SAVED_CAM__) {
        const saved = window.__VERIFIER_SAVED_CAM__;
        try {
          if (typeof app.camera.position?.set === 'function') app.camera.position.set(...saved.pos);
          else if (app.camera.position) { [app.camera.position.x, app.camera.position.y, app.camera.position.z] = saved.pos; }
          if (saved.quat && typeof app.camera.quaternion?.set === 'function') app.camera.quaternion.set(...saved.quat);
          app.camera.updateMatrixWorld?.(true);
        } catch {}
      }
    });
    await forceRender(false);

    // Interactive Test 1: Explode 50% & 100% + Roundtrip
    await page.evaluate(async () => { await window.__CAD_APP__?.setExplode?.(0.5); });
    await forceRender();
    const exp50Png = await page.screenshot({ animations: 'disabled' });
    fs.writeFileSync(path.join(evidenceDir, '03_explode50.png'), exp50Png);

    await page.evaluate(async () => { await window.__CAD_APP__?.setExplode?.(1.0); });
    await forceRender();
    const exp100Png = await page.screenshot({ animations: 'disabled' });
    fs.writeFileSync(path.join(evidenceDir, '04_explode100.png'), exp100Png);
    const exp100Rgba = await decodePngToRGBA(page, exp100Png, W, H);
    const explodeVisualDiff = diffRGBA(heroRgba, exp100Rgba, 8);

    await page.evaluate(async () => { await window.__CAD_APP__?.setExplode?.(0); });
    await forceRender();
    const rtPng = await page.screenshot({ animations: 'disabled' });
    const rtRgba = await decodePngToRGBA(page, rtPng, W, H);
    const roundtripVisualDiff = diffRGBA(heroRgba, rtRgba, 8);

    // Interactive Test 2: Section Cut (normalized parameter probing for lowercase/uppercase axis & offset/offset_mm)
    const sectionRes = await page.evaluate(async () => {
      const app = window.__CAD_APP__;
      if (typeof app?.setSection === 'function') {
        try { await app.setSection({ enabled: true, axis: 'x', offset: 0, offset_mm: 0, value: 0, excludeFasteners: true }); } catch {}
        return 'section';
      }
      if (typeof app?.setStandaloneExplode === 'function' && app?.systems?.[0]?.id) {
        await app.setStandaloneExplode(app.systems[0].id, 1);
        return 'standalone';
      }
      return 'none';
    });
    await forceRender(false);
    let secPng = await page.screenshot({ animations: 'disabled' });
    let secRgba = await decodePngToRGBA(page, secPng, W, H);
    let sectionVisualDiff = diffRGBA(heroRgba, secRgba, 8);
    if (sectionRes === 'section' && sectionVisualDiff.meanAbsDiff < 0.5) {
      await page.evaluate(async () => {
        const app = window.__CAD_APP__;
        try { await app.setSection({ enabled: true, axis: 'X', offset_mm: 0, offset: 0, excludeFasteners: true }); } catch {}
        try { if (app.studio?.draw) app.studio.draw(); } catch {}
      });
      await forceRender(false);
      const secPng2 = await page.screenshot({ animations: 'disabled' });
      const secRgba2 = await decodePngToRGBA(page, secPng2, W, H);
      const d2 = diffRGBA(heroRgba, secRgba2, 8);
      if (d2.meanAbsDiff > sectionVisualDiff.meanAbsDiff) {
        secPng = secPng2; secRgba = secRgba2; sectionVisualDiff = d2;
      }
    }
    if (sectionRes === 'section' && sectionVisualDiff.meanAbsDiff < 0.5) {
      await page.evaluate(async () => {
        const app = window.__CAD_APP__;
        try { await app.setSection(true, 'x', 0); } catch {}
      });
      await forceRender(false);
      const secPng3 = await page.screenshot({ animations: 'disabled' });
      const secRgba3 = await decodePngToRGBA(page, secPng3, W, H);
      const d3 = diffRGBA(heroRgba, secRgba3, 8);
      if (d3.meanAbsDiff > sectionVisualDiff.meanAbsDiff) {
        secPng = secPng3; secRgba = secRgba3; sectionVisualDiff = d3;
      }
    }
    fs.writeFileSync(path.join(evidenceDir, '05_section_or_standalone.png'), secPng);

    // Interactive Test 3: Quad / Workbench + Ortho camera check
    const quadCheck = await page.evaluate(async () => {
      const app = window.__CAD_APP__;
      try { await app?.reset?.(); } catch {}
      let used = 'none';
      if (typeof app?.setMode === 'function') {
        await app.setMode('quad');
        used = 'quad';
      } else if (typeof app?.setLabView === 'function') {
        await app.setLabView(false);
        used = 'workbench';
      }
      // Inspect whether any orthographic camera exists on app/studio/viewports
      let hasOrtho = false;
      const scan = (obj, depth = 0) => {
        if (!obj || typeof obj !== 'object' || depth > 3 || hasOrtho) return;
        if (obj.isOrthographicCamera || (obj.projectionMatrix?.elements?.[15] === 1 && obj.isCamera)) {
          hasOrtho = true;
          return;
        }
        for (const k of Object.keys(obj)) {
          if (k === 'parent' || k === 'children' || k === 'scene' || k === 'model') continue;
          const v = obj[k];
          if (v && typeof v === 'object') scan(v, depth + 1);
        }
      };
      scan(app);
      return { used, hasOrtho };
    });
    await forceRender();
    const quadPng = await page.screenshot({ animations: 'disabled' });
    fs.writeFileSync(path.join(evidenceDir, '06_workbench_or_quad.png'), quadPng);
    const quadRgba = await decodePngToRGBA(page, quadPng, W, H);
    const quadVisualDiff = diffRGBA(heroRgba, quadRgba, 8);

    // Interactive Test 4: Clay dual-state check (if setRenderStyle supported)
    let clayCheck = { supported: false, meanAbsDiff: 0 };
    if (liveInspection.apiMethods.includes('setRenderStyle')) {
      await page.evaluate(async () => {
        const app = window.__CAD_APP__;
        try { await app?.reset?.(); } catch {}
        try { await app?.setLabView?.(true, true); } catch {}
        try { await app?.setRenderStyle?.('clay'); } catch {}
      });
      await forceRender();
      const clayPng = await page.screenshot({ animations: 'disabled' });
      fs.writeFileSync(path.join(evidenceDir, '07_clay.png'), clayPng);
      const clayRgba = await decodePngToRGBA(page, clayPng, W, H);
      const d = diffRGBA(heroRgba, clayRgba, 8);
      clayCheck = { supported: true, ...d };
      await page.evaluate(async () => { try { await window.__CAD_APP__?.setRenderStyle?.('pbr_clean'); } catch {} });
    }

    // Full-part exact Dual-BVH collision, Support DAG floating-part & explode-sweep audit
    let spatialCollisionAudit = null;
    if (!skipCollision) {
      const steps = Array.isArray(collisionSteps) && collisionSteps.length
        ? collisionSteps
        : (fullSweep ? [0.05, 0.15, 0.35, 0.55, 0.75, 0.90, 1.0] : [0.15, 0.5, 1.0]);
      spatialCollisionAudit = await runBrowserFullCollisionAudit(page, forceRender, profile, {
        explodeSteps: steps,
        supportsExplode: liveInspection.apiMethods.includes('setExplode'),
      });
    }

    // Build 3x2 contact sheet in an isolated page so app timers/rAF cannot fire against wiped DOM
    const contactSheetPath = path.join(evidenceDir, 'contact_sheet.png');
    const sheetPage = await context.newPage();
    try {
      await buildContactSheet(sheetPage, [
        { label: '01 Hero (Assembled)', sub: `cov=${round((fgAnalysis.fgCoverage || 0) * 100, 1)}% DR=${fgAnalysis.tonalDynamicRange}`, buf: heroPng },
        { label: '02 Orbit +35° (3D Proof)', sub: `Δ=${parallaxDiff.meanAbsDiff}`, buf: orbitPng },
        { label: '03 Explode 50%', sub: `profile=${profile.id}`, buf: exp50Png },
        { label: '04 Explode 100%', sub: `Δ=${explodeVisualDiff.meanAbsDiff}`, buf: exp100Png },
        { label: `05 ${sectionRes === 'section' ? 'Section Cut' : 'Standalone'}`, sub: `Δ=${sectionVisualDiff.meanAbsDiff}`, buf: secPng },
        { label: `06 ${quadCheck.used === 'quad' ? 'Quad Ortho' : 'Workbench'}`, sub: `ortho=${quadCheck.hasOrtho}`, buf: quadPng },
      ], contactSheetPath, `Zero-Trust Verifier Contact Sheet — ${path.basename(htmlPath)} (${liveInspection.rendererName})`);
    } finally {
      await sheetPage.close();
    }

    // Evaluate Layer 0 Anti-Cheat Gates
    const bmin = liveInspection.finiteGeometry.bboxMin;
    const bmax = liveInspection.finiteGeometry.bboxMax;
    const spanX = Number.isFinite(bmax[0] - bmin[0]) ? bmax[0] - bmin[0] : 0;
    const spanY = Number.isFinite(bmax[1] - bmin[1]) ? bmax[1] - bmin[1] : 0;
    const spanZ = Number.isFinite(bmax[2] - bmin[2]) ? bmax[2] - bmin[2] : 0;
    const maxSpan = Math.max(spanX, spanY, spanZ, 1e-9);
    const minSpan = Math.min(spanX, spanY, spanZ);

    const layer0Gates = {
      build_and_load: offlineBytes > 0 && offlineBytes < maxBytes && externalRequests.length === 0 && consoleErrors.length === 0 && pageErrors.length === 0,
      non_blank_webgl: liveInspection.glHook.drawCalls > 0 && heroStdev > 5,
      scene_canvas_binding: hideDiff.meanAbsDiff >= 2.0 && hideDiff.changedPixels >= 200,
      anti_billboard_3d: orbited && parallaxDiff.meanAbsDiff >= 2.0 && (minSpan / maxSpan) > 0.02 && liveInspection.finiteGeometry.meshes >= 5,
      finite_geometry: liveInspection.finiteGeometry.nanVertices === 0 && liveInspection.finiteGeometry.nonFiniteMatrices === 0,
    };
    const confirmedInvalid = Object.values(layer0Gates).some((v) => !v);
    const collisionGates = spatialCollisionAudit?.collisionGates ?? null;
    const allHardGatesPassed = !confirmedInvalid && (collisionGates ? collisionGates.allCollisionGatesPassed : true);

    const report = {
      verifierVersion: 'mech-verifier-browser/v3.1-bvh',
      htmlPath: path.resolve(htmlPath),
      profileId: profile.id,
      backend,
      hardware: !/swiftshader/i.test(liveInspection.rendererName || ''),
      rendererName: liveInspection.rendererName,
      offlineBytes,
      sha256,
      runtimeSec: round((performance.now() - t0) / 1000, 2),
      confirmedInvalid,
      allHardGatesPassed,
      layer0Gates,
      collisionGates,
      consoleErrors,
      pageErrors,
      externalRequests,
      antiCheatProofs: {
        heroStdev,
        heroFrameGlDraws,
        glHook: liveInspection.glHook,
        hideRootDiff: hideDiff,
        orbitParallaxDiff: parallaxDiff,
        sceneSpan3D: [round(spanX, 3), round(spanY, 3), round(spanZ, 3)],
        minToMaxSpanRatio: round(minSpan / maxSpan, 4),
      },
      liveScene: {
        partsCount: liveInspection.partsCount,
        subassemblies: liveInspection.subassemblies,
        meshes: liveInspection.finiteGeometry.meshes,
        instancedMeshes: liveInspection.finiteGeometry.instancedMeshes,
        rendererDrawCalls: liveInspection.rendererDrawCalls,
        rendererTriangles: liveInspection.rendererTriangles,
        drawCallWarnThreshold: profile.visualPolicy.drawCallWarn,
        drawCallExceeded: (liveInspection.rendererDrawCalls || 0) > profile.visualPolicy.drawCallWarn,
        fontsLoaded: liveInspection.fontsLoaded,
        pbrAudit: liveInspection.pbrAudit,
        uvAudit: liveInspection.uvAudit,
      },
      spatialCollisionAudit,
      interactiveProofs: {
        explodeVisualDiff,
        roundtripVisualDiff,
        sectionMode: sectionRes,
        sectionVisualDiff,
        workbenchMode: quadCheck.used,
        hasOrthoCamera: quadCheck.hasOrtho,
        quadVisualDiff,
        clayCheck,
      },
      foregroundVisual: fgAnalysis,
      evidence: {
        contactSheet: contactSheetPath,
        dir: evidenceDir,
      },
    };

    const reportPath = path.join(outDir, 'browser_audit.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    return report;
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = parseArgs(process.argv);
  if (!args.html) {
    console.error('Usage: node audit_browser_rl.mjs --html <dist/index.html> --profile <id> --out-dir <dir> [--backend swiftshader|auto] [--full-sweep] [--skip-collision] [--collision-steps 0.15,0.5,1.0]');
    process.exit(1);
  }
  const collisionSteps = typeof args['collision-steps'] === 'string'
    ? args['collision-steps'].split(',').map(Number).filter((n) => Number.isFinite(n) && n > 0 && n <= 1)
    : null;
  const rep = await auditBrowserRL({
    htmlPath: args.html,
    profileId: args.profile || 'generic-fallback',
    profilesDir: args['profiles-dir'] || null,
    outDir: args['out-dir'] || '/tmp/mech-verifier-browser',
    backend: args.backend || 'swiftshader',
    skipCollision: Boolean(args['skip-collision']),
    fullSweep: Boolean(args['full-sweep']),
    collisionSteps,
  });
  console.log(JSON.stringify({
    html: path.basename(rep.htmlPath || args.html),
    profile: rep.profileId,
    confirmedInvalid: rep.confirmedInvalid,
    allHardGatesPassed: rep.allHardGatesPassed,
    layer0Gates: rep.layer0Gates,
    collisionGates: rep.collisionGates,
    collisionSummary: rep.spatialCollisionAudit?.ok
      ? {
          partSource: rep.spatialCollisionAudit.partSource,
          partsAudited: rep.spatialCollisionAudit.geometryHealth.partCount,
          trisAudited: rep.spatialCollisionAudit.geometryHealth.totalTris,
          staticPenetratingPairs: rep.spatialCollisionAudit.staticPenetration.totalPenetratingPairs,
          staticBySeverity: rep.spatialCollisionAudit.staticPenetration.bySeverity,
          staticMaxDepth_mm: rep.spatialCollisionAudit.staticPenetration.maxPenetrationDepth_mm,
          floatingParts: rep.spatialCollisionAudit.staticFloating.floatingCount,
          explodeMidNonNested: rep.spatialCollisionAudit.explodeSweep?.midNonNestedCollisionCount ?? null,
          explodeFinalCollisions: rep.spatialCollisionAudit.explodeSweep?.finalCollisionCount ?? null,
          collisionRuntimeSec: rep.spatialCollisionAudit.runtimeSec,
        }
      : null,
    drawCalls: rep.liveScene?.rendererDrawCalls,
    pbr6Ch: rep.liveScene?.pbrAudit?.full6ChFamilies,
    clearcoatMax: rep.liveScene?.pbrAudit?.clearcoatMax,
    fgCoverage: rep.foregroundVisual?.fgCoverage,
    edgeClipped: rep.foregroundVisual?.edgeClipped,
    dynamicRange: rep.foregroundVisual?.tonalDynamicRange,
    specularSpan: rep.foregroundVisual?.specularHighlightSpan,
    explodeDiff: rep.interactiveProofs?.explodeVisualDiff?.meanAbsDiff,
    roundtripDiff: rep.interactiveProofs?.roundtripVisualDiff?.meanAbsDiff,
    runtimeSec: rep.runtimeSec,
  }, null, 2));
}
