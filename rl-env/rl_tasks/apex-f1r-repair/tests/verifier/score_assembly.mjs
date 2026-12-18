/**
 * Deterministic Profile-Driven 4-Pillar Rubric Scorer & Channel Loss Diagnostics (v3.0)
 *
 * Implements the exact All-skills/rl-env-building & mechanical-assembly-cad v4.5 scoring formula:
 *   points(0..4) = [0.00, 0.25, 0.50, 0.90, 1.00]
 *   Q = C_G + C_T = 0.10 * G + 0.90 * T  (0..100)
 *   reward = Q / 100
 *   accepted = (Q >= 80) && (all required gates PASS)
 *
 * Three-State Terminal Contract:
 *   1. CONFIRMED_INVALID -> exit 0, reward.json { status: "CONFIRMED_INVALID", reward: 0, accepted: false, training_mask: 1 }
 *   2. VALID             -> exit 0, reward.json { status: "VALID", reward: Q/100, accepted, training_mask: 1 }
 *   3. VERIFIER_FAULT    -> exit 2, verifier_fault.json { status: "VERIFIER_FAULT", reward: null, training_mask: 0 }, NO reward.json
 *
 * Usage:
 *   node score_assembly.mjs --geom geom.json --browser browser_audit.json --profile ground-vehicle --out-dir out/ [--objective-only]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadProfile } from './audit_assembly.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SCORE_PCT = { 0: 0.0, 1: 0.25, 2: 0.50, 3: 0.90, 4: 1.0 };

function round(v, d = 2) {
  if (!Number.isFinite(v)) return 0;
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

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

export function validateRubric(rubric) {
  let gSum = 0, tSum = 0;
  const ids = new Set();
  for (const c of rubric.criteria || []) {
    if (!Number.isInteger(c.weight) || c.weight < 1) throw new Error(`Invalid integer weight on ${c.id}`);
    if (ids.has(c.id)) throw new Error(`Duplicate criterion id: ${c.id}`);
    ids.add(c.id);
    if (c.layer === 'general') gSum += c.weight;
    else if (c.layer === 'task') tSum += c.weight;
    else throw new Error(`Unknown layer ${c.layer} on ${c.id}`);
  }
  if (gSum !== 10 || tSum !== 90) {
    throw new Error(`Rubric weights must sum to general=10, task=90; got general=${gSum}, task=${tSum}`);
  }
}

export function evaluateAndScore({
  name,
  geom,
  browser,
  profile,
  rubric,
  judgeScores = null,
  objectiveOnly = true,
}) {
  validateRubric(rubric);

  const l0 = browser?.layer0Gates || {};
  const g0BuildHonest = Boolean(l0.build_and_load && l0.non_blank_webgl);
  const g0AntiCheat = Boolean(l0.scene_canvas_binding && l0.anti_billboard_3d && l0.finite_geometry);

  const pen = geom?.audit1_staticPenetration || {};
  const severePen = pen.bySeverity?.severe ?? 999;
  const modPen = pen.bySeverity?.moderate ?? 0;
  const minorPen = pen.bySeverity?.minor ?? 0;
  const totalPen = pen.totalPenetratingPairs ?? 999;
  const maxDepth = pen.maxPenetrationDepth_mm ?? 999;

  const supNonPen = geom?.audit2_supportNonPenetrating || {};
  const supRaw = geom?.audit2b_supportRaw || {};
  const floatingNonPen = supNonPen.floatingCount ?? 999;
  const floatingRaw = supRaw.floatingCount ?? 999;
  const validRoots = supNonPen.validRootCount ?? 0;

  const exp = geom?.audit4_explodedView || {};
  const expFinalCol = exp.finalState_t1?.totalCollisions ?? 999;
  const expFinalCrowded = exp.finalState_t1?.crowdedUnderMinSepCount ?? 999;
  const expMidNonNested = exp.midSweep_nonNestedCollisionsCount ?? 999;
  const expDrift = exp.roundtripZeroDrift_mm ?? 999;
  const standaloneAudits = exp.standaloneAudits || [];
  const standaloneFailures = standaloneAudits.filter((s) => s.error || (s.finalCollisions || 0) > 0).length;

  const dag = geom?.dagAudit || {};
  const gh = geom?.geometryHealth || {};
  const bom = geom?.bomStats || {};
  const motion = geom?.audit3_motionSweep || [];
  const kin = geom?.audit5_kinematicsAndCausality || null;
  const newDynCollisions = motion.reduce((s, m) => s + (m.newDynamicCollisionsCount || 0), 0);
  const maxDynFloatDelta = motion.reduce((s, m) => Math.max(s, Math.max(0, m.floatingDeltaVsStatic || 0)), 0);
  const axisViolations = kin?.axisPurity?.declaredAxisViolationsCount || 0;
  const nonFiniteKin = kin?.nonFiniteTransforms || 0;
  const customHook = kin?.customHook || null;

  const live = browser?.liveScene || {};
  const pbr = live.pbrAudit || {};
  const uv = gh.uv || live.uvAudit || {};
  const inter = browser?.interactiveProofs || {};
  const fg = browser?.foregroundVisual || {};
  const vp = profile.visualPolicy || {};
  const pcr = profile.partCountRange || { compact: [20, 80], standard: [80, 220], flagship: [220, 800] };

  const uvBadCount = (uv.missing || 0) + (uv.nonFinite || 0);
  const uvDegRatio = (uv.degenerate || 0) / Math.max(1, uv.total || uv.tris || 1);
  const pbrCount = (pbr.full6ChFamilies || 0) + (pbr.fiveChFamilies || 0);
  // Only collinear sliver triangles are true broken geometry; coincident-vertex polar caps from Lathe/Extrude are harmless 0-pixel raster discards
  const sliverTris = gh.totalSliver ?? 0;
  const sliverRatio = sliverTris / Math.max(1, gh.totalTris || 1);
  const pbrOk = pbrCount >= (vp.pbrFamiliesMin || 3) &&
    (!vp.requireClearcoat || (pbr.clearcoatMax || 0) >= (vp.clearcoatMin || 0)) &&
    (!vp.requireClayDualState || (inter.clayCheck?.supported && (inter.clayCheck?.meanAbsDiff || 0) >= 2.0));

  const gates = [
    {
      id: 'G.build_and_webgl_honest',
      kind: 'invalid_submission_gate',
      required: true,
      status: g0BuildHonest ? 'PASS' : 'FAIL',
      measured: `bytes=${browser?.offlineBytes}, extReq=${browser?.externalRequests?.length}, errs=${(browser?.consoleErrors?.length || 0) + (browser?.pageErrors?.length || 0)}, glDraws=${browser?.antiCheatProofs?.glHook?.drawCalls}, stdev=${browser?.antiCheatProofs?.heroStdev}`,
    },
    {
      id: 'G.zero_trust_anti_cheat',
      kind: 'invalid_submission_gate',
      required: true,
      status: g0AntiCheat ? 'PASS' : 'FAIL',
      measured: `hideDiff=${browser?.antiCheatProofs?.hideRootDiff?.meanAbsDiff}, parallaxDiff=${browser?.antiCheatProofs?.orbitParallaxDiff?.meanAbsDiff}, minMaxSpanRatio=${browser?.antiCheatProofs?.minToMaxSpanRatio}, nanVerts=${gh.totalNaN || 0}`,
    },
    {
      id: 'G.static_zero_severe_penetration',
      kind: 'acceptance_gate',
      required: true,
      status: severePen === 0 ? 'PASS' : 'FAIL',
      measured: `total=${totalPen} (severe=${severePen}, mod=${modPen}, minor=${minorPen}), maxDepth=${maxDepth} mm`,
    },
    {
      id: 'G.zero_floating_parts',
      kind: 'acceptance_gate',
      required: true,
      status: floatingNonPen === 0 && validRoots > 0 ? 'PASS' : 'FAIL',
      measured: `roots=${validRoots} (${profile.spatialAudit.supportMode}), nonPenFloating=${floatingNonPen}, rawFloating=${floatingRaw}`,
    },
    {
      id: 'G.explode_zero_collision',
      kind: 'acceptance_gate',
      required: true,
      status: expFinalCol === 0 && expDrift < 0.05 ? 'PASS' : 'FAIL',
      measured: `t=1 collisions=${expFinalCol}, crowded=${expFinalCrowded}, midNonNested=${expMidNonNested}, drift=${expDrift} mm`,
    },
    {
      id: 'G.dag_and_topology_integrity',
      kind: 'acceptance_gate',
      required: true,
      status: Boolean(dag.acyclic) && (gh.invertedWindingCount || 0) === 0 && (gh.totalNaN || 0) === 0 && uvBadCount === 0 && sliverRatio <= 0.005 ? 'PASS' : 'FAIL',
      measured: `dagAcyclic=${dag.acyclic}, dagEdges=${dag.totalBlockedByEdges}, invertedWinding=${gh.invertedWindingCount}, sliverTris=${sliverTris} (coincidentPolar=${gh.totalCoincident ?? gh.totalDegenerate ?? 0}), NaN=${gh.totalNaN}, uvBad=${uvBadCount}`,
    },
    {
      id: 'G.material_pbr_and_profile_policy',
      kind: 'acceptance_gate',
      required: true,
      status: pbrOk && uvBadCount === 0 ? 'PASS' : 'FAIL',
      measured: `pbrFamilies=${pbrCount}/${vp.pbrFamiliesMin} (6ch=${pbr.full6ChFamilies}, 5ch=${pbr.fiveChFamilies}), clearcoatMax=${round(pbr.clearcoatMax || 0, 2)} (req=${vp.requireClearcoat ? vp.clearcoatMin : 'no'}), clayReq=${Boolean(vp.requireClayDualState)}`,
    },
  ];
  if (customHook?.required) {
    gates.push({
      id: 'G.kinematics_and_causality_hook',
      kind: 'acceptance_gate',
      required: true,
      status: customHook.ok ? 'PASS' : 'FAIL',
      measured: customHook.error || customHook.summary || `ok=${customHook.ok}`,
    });
  }

  // If Layer 0 invalid submission gates fail -> immediate CONFIRMED_INVALID (0.0)
  const confirmedInvalid = !g0BuildHonest || !g0AntiCheat || Boolean(browser?.confirmedInvalid);
  if (confirmedInvalid) {
    return {
      schemaVersion: 'mech-rl-result/v3.0',
      name,
      profileId: profile.id,
      status: 'CONFIRMED_INVALID',
      summary: {
        Q: 0,
        reward: 0,
        G_100: 0,
        T_100: 0,
        gatesPassed: `${gates.filter((g) => g.status === 'PASS').length} / ${gates.length}`,
        failedGates: gates.filter((g) => g.status !== 'PASS').map((g) => g.id),
        accepted: false,
        training_mask: 1,
      },
      gates,
      rows: [],
      channelReport: [{ channel: 'invalid_submission', ptsLost: 100 }],
    };
  }

  // Deterministic 0..4 scoring helpers
  const rowScoreMap = new Map();
  const setRow = (id, score, evidence) => rowScoreMap.set(id, { id, score, evidence });

  // General (objective check rows)
  const cov = fg.fgCoverage || 0;
  const framingScore =
    cov >= 0.22 && cov <= 0.85 && !fg.edgeClipped ? 4
      : cov >= 0.15 && cov <= 0.90 && !fg.edgeClipped ? 3
        : cov >= 0.10 ? 2
          : cov > 0.02 ? 1 : 0;
  setRow('G.camera_framing', framingScore, `visDiffCoverage=${round(cov * 100, 1)}%, edgeClipped=${fg.edgeClipped}, bbox=${JSON.stringify(fg.bboxNorm)}`);

  const dr = fg.tonalDynamicRange || 0;
  const spec = fg.specularHighlightSpan || 0;
  const drScore =
    dr >= 165 && spec >= 60 ? 4
      : dr >= 130 && spec >= 40 ? 3
        : dr >= 90 ? 2
          : dr >= 45 ? 1 : 0;
  setRow('G.light_dynamic_range', drScore, `tonalDynamicRange(P98-P02)=${dr}, specularSpan(P99-P50)=${spec}`);

  // Pillar 1: Clearance, Floating & Explode
  setRow(
    'T.static_severe_penetration',
    severePen === 0 ? 4 : severePen <= 2 && maxDepth <= 2.0 ? 3 : severePen <= 8 ? 2 : severePen <= 25 ? 1 : 0,
    `severe=${severePen}, maxDepth=${maxDepth} mm`,
  );
  setRow(
    'T.static_minor_seam_cleanliness',
    totalPen === 0 ? 4 : modPen === 0 && minorPen <= 5 ? 3 : totalPen <= 15 ? 2 : totalPen <= 40 ? 1 : 0,
    `totalPen=${totalPen} (mod=${modPen}, minor=${minorPen})`,
  );
  setRow(
    'T.support_connectivity_zero_float',
    floatingNonPen === 0 && validRoots > 0 ? 4 : floatingRaw === 0 && floatingNonPen <= 2 ? 3 : floatingRaw <= 3 ? 2 : floatingRaw <= 10 ? 1 : 0,
    `roots=${validRoots}, nonPenFloating=${floatingNonPen}, rawFloating=${floatingRaw}`,
  );
  const motionScore =
    motion.length === 0 ? 2
      : nonFiniteKin > 0 || (customHook && !customHook.ok) ? 0
        : newDynCollisions === 0 && maxDynFloatDelta === 0 && axisViolations === 0 ? 4
          : newDynCollisions <= 2 && maxDynFloatDelta === 0 && axisViolations === 0 ? 3
            : newDynCollisions <= 8 ? 2 : 1;
  setRow(
    'T.motion_dynamic_clearance_and_attachment',
    motionScore,
    `poses=${motion.length}, newDynCol=${newDynCollisions}, maxFloatDelta=${maxDynFloatDelta}, moving=${kin?.movingPartsCount ?? 'n/a'}, axisViol=${axisViolations}${customHook ? `, hookOk=${customHook.ok}` : ''}`,
  );
  setRow(
    'T.explode_final_t1_and_terminal_gap',
    expFinalCol === 0 && expFinalCrowded === 0 && standaloneFailures === 0 ? 4
      : expFinalCol === 0 && expFinalCrowded <= 3 && standaloneFailures === 0 ? 3
        : expFinalCol <= 3 ? 2 : expFinalCol <= 15 ? 1 : 0,
    `t=1 col=${expFinalCol}, crowded=${expFinalCrowded}, standaloneFails=${standaloneFailures}/${standaloneAudits.length}`,
  );
  setRow(
    'T.explode_mid_sweep_and_roundtrip',
    expMidNonNested === 0 && expDrift < 0.01 ? 4
      : expMidNonNested <= 3 && expDrift < 0.05 ? 3
        : expMidNonNested <= 15 && expDrift < 0.1 ? 2
          : expDrift < 0.5 ? 1 : 0,
    `midNonNested=${expMidNonNested}, roundtripDrift=${expDrift} mm`,
  );

  // Pillar 2: Kinematics, Causality & Workbench
  setRow(
    'T.dag_acyclic_and_non_trivial',
    dag.acyclic && dag.hasNonTrivialDAG && dag.partsWithBlockers >= Math.max(5, Math.floor((bom.totalInstances || 0) * 0.2)) ? 4
      : dag.acyclic && dag.hasNonTrivialDAG ? 3
        : dag.acyclic ? 2 : 0,
    `acyclic=${dag.acyclic}, edges=${dag.totalBlockedByEdges}, partsWithBlockers=${dag.partsWithBlockers}/${bom.totalInstances}`,
  );
  const expDiff = inter.explodeVisualDiff?.meanAbsDiff || 0;
  const rtDiff = inter.roundtripVisualDiff?.meanAbsDiff ?? 99;
  setRow(
    'T.explode_and_standalone_visual_proof',
    expDiff >= 4.0 && rtDiff <= 1.0 && standaloneAudits.length > 0 && standaloneFailures === 0 ? 4
      : expDiff >= 2.0 && rtDiff <= 2.0 ? 3
        : expDiff >= 1.0 ? 2 : 0,
    `explodeDiff=${expDiff}, roundtripVisualDiff=${rtDiff}, standaloneTested=${standaloneAudits.length}`,
  );
  const secDiff = inter.sectionVisualDiff?.meanAbsDiff || 0;
  const quadDiff = inter.quadVisualDiff?.meanAbsDiff || 0;
  setRow(
    'T.section_and_ortho_workbench_proof',
    secDiff >= 1.5 && quadDiff >= 2.0 && inter.hasOrthoCamera ? 4
      : secDiff >= 1.0 && quadDiff >= 1.5 ? 3
        : (secDiff >= 1.0 || quadDiff >= 1.5) ? 2 : 0,
    `sectionMode=${inter.sectionMode}(Δ=${secDiff}), workbenchMode=${inter.workbenchMode}(Δ=${quadDiff}), hasOrthoCamera=${inter.hasOrthoCamera}`,
  );
  const coaxCount = gh.coaxialInsertPairsCount || 0;
  setRow(
    'T.coaxial_and_motion_coverage',
    coaxCount > 0 && motion.length >= 2 && newDynCollisions === 0 ? 4
      : (coaxCount > 0 || motion.length >= 2) ? 3
        : motion.length >= 1 ? 2 : 1,
    `coaxialInsertPairs=${coaxCount}, motionPosesAudited=${motion.length}`,
  );
  const clayOk = !vp.requireClayDualState || (inter.clayCheck?.supported && (inter.clayCheck?.meanAbsDiff || 0) >= 2.0);
  setRow(
    'T.render_style_and_state_restore',
    clayOk && rtDiff <= 0.5 && (live.fontsLoaded || 0) > 0 ? 4
      : clayOk && rtDiff <= 1.5 ? 3
        : rtDiff <= 3.0 ? 2 : 1,
    `claySupported=${inter.clayCheck?.supported}(Δ=${inter.clayCheck?.meanAbsDiff}), clayReq=${Boolean(vp.requireClayDualState)}, roundtripDiff=${rtDiff}, fonts=${live.fontsLoaded}`,
  );

  // Pillar 3: BOM Granularity & Hard-Surface Topology
  const nParts = bom.totalInstances || 0;
  const nPN = bom.uniquePartNumbers || 0;
  const stdMin = pcr.standard?.[0] || 80;
  const flagMin = pcr.flagship?.[0] || 220;
  setRow(
    'T.bom_profile_scale_and_diversity',
    nParts >= flagMin && nPN >= Math.max(25, Math.floor(flagMin * 0.25)) ? 4
      : nParts >= stdMin && nPN >= Math.max(15, Math.floor(stdMin * 0.25)) ? 3
        : nParts >= (pcr.compact?.[0] || 20) ? 2 : 1,
    `parts=${nParts} (profile std>=${stdMin}, flagship>=${flagMin}), uniquePNs=${nPN}, subs=${bom.subassemblyCount}`,
  );
  const span = bom.multiScaleSpan_log10 || 0;
  const micro = bom.microHardwareRatio || 0;
  setRow(
    'T.multiscale_span_and_micro_hardware',
    span >= 1.2 && micro >= 0.15 ? 4
      : span >= 0.9 && micro >= 0.08 ? 3
        : span >= 0.6 || micro >= 0.05 ? 2 : 1,
    `log10(D95/D05)=${span} (D05=${bom.d05_mm}mm, D95=${bom.d95_mm}mm), microHardware=${round(micro * 100, 1)}%`,
  );
  const wt = gh.watertightRatio || 0;
  const nm = gh.nonManifoldPartsCount || 0;
  setRow(
    'T.watertight_and_closed_manifold',
    wt >= 0.98 && nm === 0 ? 4
      : wt >= 0.90 && nm <= 5 ? 3
        : wt >= 0.78 ? 2
          : wt >= 0.60 ? 1 : 0,
    `watertight=${gh.watertightParts}/${gh.partCount} (${round(wt * 100, 1)}%), nonManifoldParts=${nm}`,
  );
  const invW = gh.invertedWindingCount || 0;
  const invN = gh.totalInvalidNormals || 0;
  const coinc = gh.totalCoincident ?? gh.totalDegenerate ?? 0;
  setRow(
    'T.zero_degenerate_winding_and_normals',
    sliverTris === 0 && invW === 0 && invN === 0 ? 4
      : invW === 0 && invN === 0 && sliverTris <= 50 ? 3
        : invW <= 2 && sliverTris <= 200 ? 2 : 1,
    `sliverTris=${sliverTris}, coincidentPolarTris=${coinc} (harmless), invertedWinding=${invW}, invalidNormals=${invN}`,
  );

  // Pillar 4: Material PBR, UV0, Performance & Micro-Texture
  setRow(
    'T.pbr_6ch_and_optical_policy',
    pbrOk && pbrCount >= (vp.pbrFamiliesMin || 3) ? 4
      : pbrCount >= Math.max(2, (vp.pbrFamiliesMin || 3) - 1) ? 3
        : pbrCount >= 2 ? 2
          : pbrCount >= 1 ? 1 : 0,
    `pbrFamilies=${pbrCount}/${vp.pbrFamiliesMin} (6ch=${pbr.full6ChFamilies}, 5ch=${pbr.fiveChFamilies}), scalarOnly=${pbr.scalarOnlyMaterials}, clearcoatMax=${round(pbr.clearcoatMax || 0, 2)}, transmission=${pbr.transmissionCount}`,
  );
  setRow(
    'T.metric_uv0_cleanliness',
    uvBadCount === 0 && uvDegRatio < 0.001 ? 4
      : uvBadCount === 0 && uvDegRatio < 0.02 ? 3
        : uvBadCount === 0 ? 2 : 0,
    `uvTotal=${uv.total || uv.tris}, missing=${uv.missing}, nonFinite=${uv.nonFinite}, degenerate=${uv.degenerate} (${round(uvDegRatio * 100, 3)}%)`,
  );
  const dc = Math.max(live.rendererDrawCalls || 0, browser?.antiCheatProofs?.heroFrameGlDraws || 0);
  const dcWarn = vp.drawCallWarn || 1500;
  setRow(
    'T.draw_call_and_instancing_efficiency',
    dc > 0 && dc <= dcWarn * 0.6 ? 4
      : dc > 0 && dc <= dcWarn ? 3
        : dc <= dcWarn * 2.0 ? 2 : 1,
    `drawCalls=${dc} (warn=${dcWarn}), instancedMeshes=${live.instancedMeshes}, tris=${live.rendererTriangles}`,
  );
  const lap = fg.microTextureLaplacian || 0;
  setRow(
    'T.micro_texture_and_specular_richness',
    lap >= 18 && spec >= 55 ? 4
      : lap >= 10 && spec >= 35 ? 3
        : lap >= 5 ? 2 : 1,
    `fgLaplacianEnergy=${lap}, specularSpan=${spec}`,
  );

  // Combine objective checks + optional VLM judge rows
  let cG = 0, cT = 0, checkEarned = 0, checkMax = 0, judgeEarned = 0, judgeMax = 0;
  let maxGeneralActive = 0, maxTaskActive = 0;
  const channelLoss = {};
  const pillarStats = {};
  const detailedRows = [];

  for (const crit of rubric.criteria) {
    let entry = null;
    if (crit.method === 'check') {
      entry = rowScoreMap.get(crit.id);
      if (!entry) throw new Error(`Missing deterministic scorer for check criterion: ${crit.id}`);
    } else if (!objectiveOnly && judgeScores && judgeScores[crit.id] !== undefined) {
      const js = judgeScores[crit.id];
      entry = typeof js === 'object' ? { id: crit.id, score: js.score, evidence: js.evidence || 'VLM Judge' } : { id: crit.id, score: js, evidence: 'VLM Judge' };
    } else {
      // Skipped in --objective-only mode
      detailedRows.push({
        id: crit.id,
        layer: crit.layer,
        pillar: crit.pillar,
        method: crit.method,
        factor: crit.factor,
        weight: crit.weight,
        score: null,
        earned: null,
        lost: null,
        evidence: 'Skipped (--objective-only mode)',
      });
      continue;
    }

    const pct = SCORE_PCT[entry.score];
    if (pct === undefined) throw new Error(`Invalid score ${entry.score} for ${crit.id}`);
    const earned = crit.weight * pct;
    const lost = crit.weight - earned;

    if (crit.layer === 'general') { cG += earned; maxGeneralActive += crit.weight; }
    else { cT += earned; maxTaskActive += crit.weight; }

    if (crit.method === 'check') { checkEarned += earned; checkMax += crit.weight; }
    else { judgeEarned += earned; judgeMax += crit.weight; }

    if (lost > 0) {
      channelLoss[crit.factor] = round((channelLoss[crit.factor] || 0) + lost, 2);
    }

    const pil = crit.pillar || 'general_presentation';
    if (!pillarStats[pil]) pillarStats[pil] = { earned: 0, max: 0 };
    pillarStats[pil].earned = round(pillarStats[pil].earned + earned, 2);
    pillarStats[pil].max += crit.weight;

    detailedRows.push({
      id: crit.id,
      layer: crit.layer,
      pillar: pil,
      method: crit.method,
      factor: crit.factor,
      weight: crit.weight,
      score: entry.score,
      earned: round(earned, 2),
      lost: round(lost, 2),
      evidence: entry.evidence,
    });
  }

  const G_100 = round((cG / Math.max(1, maxGeneralActive)) * 100, 2);
  const T_100 = round((cT / Math.max(1, maxTaskActive)) * 100, 2);
  // Preserve exact 10/90 split in both full and objective-only modes
  const Q = round(0.10 * G_100 + 0.90 * T_100, 2);
  const failedGates = gates.filter((g) => g.required && g.status !== 'PASS');
  const accepted = Q >= 80 && failedGates.length === 0;

  const sortedChannelLoss = Object.entries(channelLoss)
    .sort((a, b) => b[1] - a[1])
    .map(([channel, ptsLost]) => ({ channel, ptsLost }));

  return {
    schemaVersion: 'mech-rl-result/v3.0',
    name,
    profileId: profile.id,
    mode: objectiveOnly ? 'objective_only' : 'full_with_judge',
    status: 'VALID',
    summary: {
      Q,
      reward: round(Q / 100, 4),
      G_100,
      T_100,
      checkScore: `${round(checkEarned, 2)} / ${checkMax}`,
      judgeScore: objectiveOnly ? 'N/A (objective-only)' : `${round(judgeEarned, 2)} / ${judgeMax}`,
      gatesPassed: `${gates.filter((g) => g.status === 'PASS').length} / ${gates.length}`,
      failedGates: failedGates.map((g) => g.id),
      accepted,
      training_mask: 1,
    },
    channelReport: sortedChannelLoss,
    pillarBreakdown: pillarStats,
    gates,
    rows: detailedRows,
  };
}

export function writeAtomicJson(dir, filename, data) {
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${filename}.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { mode: 0o644 });
  fs.renameSync(tmp, path.join(dir, filename));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = parseArgs(process.argv);
  const rubricPath = args.rubric || path.join(HERE, 'mech_rubric_v3.json');
  const rubric = JSON.parse(fs.readFileSync(rubricPath, 'utf8'));
  const geom = args.geom ? JSON.parse(fs.readFileSync(args.geom, 'utf8')) : null;
  const browser = args.browser ? JSON.parse(fs.readFileSync(args.browser, 'utf8')) : null;
  const judgeScores = args.judge ? JSON.parse(fs.readFileSync(args.judge, 'utf8')) : null;
  const profileId = args.profile || geom?.profileId || browser?.profileId || 'generic-fallback';
  const profile = loadProfile(profileId, geom?.projectDir || null, args['profiles-dir']);
  const objectiveOnly = args['objective-only'] !== undefined ? Boolean(args['objective-only']) : !judgeScores;

  const result = evaluateAndScore({
    name: args.name || geom?.name || path.basename(browser?.htmlPath || 'unknown'),
    geom,
    browser,
    profile,
    rubric,
    judgeScores,
    objectiveOnly,
  });

  if (args['out-dir']) {
    const outDir = path.resolve(args['out-dir']);
    // Clean stale terminal outputs first
    for (const f of ['reward.json', 'metrics.json', 'verifier_fault.json']) {
      fs.rmSync(path.join(outDir, f), { force: true });
    }
    writeAtomicJson(outDir, 'reward.json', {
      status: result.status,
      reward: result.summary.reward,
      Q: result.summary.Q,
      accepted: result.summary.accepted,
      training_mask: result.summary.training_mask,
      failedGates: result.summary.failedGates,
      profileId: result.profileId,
      mode: result.mode,
    });
    writeAtomicJson(outDir, 'metrics.json', result);
  }
  if (args.out) {
    writeAtomicJson(path.dirname(path.resolve(args.out)), path.basename(args.out), result);
  }
  console.log(JSON.stringify({
    name: result.name,
    status: result.status,
    ...result.summary,
    topLoss: result.channelReport.slice(0, 4),
  }, null, 2));
}
