/**
 * 真实硬件 GPU 无头浏览器验收模板（Playwright + Chromium）
 *
 * 硬门禁：
 * 1. 读取 WEBGL_debug_renderer_info，严禁 SwiftShader / llvmpipe 软件回退渲染
 * 2. 零 console.error / pageerror
 * 3. 调用 window.__CAD_APP__.runDiagnostics() 校验零 NaN、1-DOF 误差 < 1e-6 rad、连杆误差 < 0.05 mm、DAG 无环
 * 4. 自动采集 11 张标准诊断图（含 11_pbr_macro_grazing_closeup.png 微距掠射角）
 * 5. 可选采集 120 帧 1024×576 序列帧，供 ffmpeg 编码 20fps 高清循环动图
 *
 * 用法：
 *   node scripts/verify-gpu.mjs [dist/index.html] [--gif]
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const htmlPath = path.resolve(process.argv[2] || 'dist/index.html');
const recordGif = process.argv.includes('--gif');
const outDir = path.resolve('captures');
const framesDir = path.join(outDir, 'frames');
fs.mkdirSync(outDir, { recursive: true });
if (recordGif) fs.mkdirSync(framesDir, { recursive: true });

// ── 11 标准验收机位矩阵（按项目视角名称微调） ────────────────────────────────
const SHOTS = [
  {
    name: '01_lab_clean_hero',
    setup: () => {
      window.__CAD_APP__.setLabView(true, true);
      window.__CAD_APP__.seek(0.0);
    },
  },
  {
    name: '02_motion_mid_action',
    setup: () => {
      window.__CAD_APP__.setLabView(true, true);
      window.__CAD_APP__.seek(0.28);
    },
  },
  {
    name: '03_motion_secondary_phase',
    setup: () => {
      window.__CAD_APP__.setLabView(true, true);
      window.__CAD_APP__.seek(0.62);
    },
  },
  {
    name: '04_cad_workbench_assembled',
    setup: () => {
      window.__CAD_APP__.setLabView(false);
      window.__CAD_APP__.setMode('assembly');
      window.__CAD_APP__.setRenderStyle('pbr_edges');
    },
  },
  {
    name: '05_exploded_stage3_half',
    setup: () => {
      window.__CAD_APP__.setExplode(0.55, 'ALL');
    },
  },
  {
    name: '06_exploded_full_100',
    setup: () => {
      window.__CAD_APP__.setExplode(1.0, 'ALL');
    },
  },
  {
    name: '07_subassembly_local_explode',
    setup: () => {
      const bom = window.__CAD_APP__.getBOMSummary();
      const firstSub = bom.subassemblies?.[0]?.id || 'ALL';
      window.__CAD_APP__.setExplode(0.85, firstSub === 'ALL' ? 'ALL' : `SUB:${firstSub}`);
    },
  },
  {
    name: '08_disassembly_tray_and_ghost',
    setup: async () => {
      window.__CAD_APP__.setExplode(0, 'ALL');
      window.__CAD_APP__.setMode('disassemble');
      for (let i = 0; i < 6; i++) {
        await window.__CAD_APP__.disassembleStep({ instant: true });
      }
    },
  },
  {
    name: '09_section_cut_fasteners_intact',
    setup: async () => {
      await window.__CAD_APP__.assembleAll({ instant: true });
      window.__CAD_APP__.setSection({ enabled: true, axis: 'z', offset_mm: 0, excludeFasteners: true });
    },
  },
  {
    name: '10_quad_orthographic_views',
    setup: () => {
      window.__CAD_APP__.setSection({ enabled: false });
      window.__CAD_APP__.setViewportLayout('quad');
    },
  },
  {
    name: '11_pbr_macro_grazing_closeup',
    setup: () => {
      window.__CAD_APP__.setViewportLayout('single');
      window.__CAD_APP__.setLabView(true, true);
      window.__CAD_APP__.setCameraPreset('macro');
      window.__CAD_APP__.seek(0.15);
    },
  },
];

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=vulkan',
      '--enable-features=Vulkan',
      '--ignore-gpu-blocklist',
      '--no-sandbox',
    ],
  });

  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  await page.goto(`file://${htmlPath}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__CAD_APP__), { timeout: 15000 });

  // 1) 真实硬件 GPU 门禁（拒绝 SwiftShader）
  const gpuInfo = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'UNKNOWN';
  });
  console.log('GPU Renderer:', gpuInfo);
  assert.ok(
    !/swiftshader|llvmpipe|software/i.test(gpuInfo),
    `禁止使用软件渲染器进行视觉验收: ${gpuInfo}`,
  );

  // 2) __CAD_APP__ 几何与运动学硬门禁断言
  const diag = await page.evaluate(() => window.__CAD_APP__.runDiagnostics());
  console.log('Diagnostics:', JSON.stringify(diag));
  assert.equal(diag.hasNaNMatrix, false, '检测到 NaN 世界矩阵');
  assert.equal(diag.dagIsAcyclic, true, '拆卸依赖图非无环 DAG');
  assert.ok(diag.maxOffAxisJointAngle_rad < 1e-6, `单轴越权转动超限: ${diag.maxOffAxisJointAngle_rad}`);
  assert.ok(diag.maxPinAxisMisalignment_rad < 1e-6, `销轴错位超限: ${diag.maxPinAxisMisalignment_rad}`);
  assert.ok(diag.maxLinkagePinError_mm < 0.05, `四连杆孔心误差超限: ${diag.maxLinkagePinError_mm}`);
  assert.equal(diag.jointLimitViolations, 0, `存在越限关节: ${diag.jointLimitViolations}`);

  // 3) 11 机位诊断截图
  for (const shot of SHOTS) {
    await page.evaluate(shot.setup);
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(outDir, `${shot.name}.png`) });
    console.log('Captured:', shot.name);
  }

  // 4) 可选：采集 120 帧 20fps 高清循环动图序列（1024×576）
  if (recordGif) {
    await page.setViewportSize({ width: 1024, height: 576 });
    await page.evaluate(() => {
      window.__CAD_APP__.setLabView(true, true);
      window.__CAD_APP__.play(false);
    });
    const totalFrames = 120;
    for (let i = 0; i < totalFrames; i++) {
      const t = i / totalFrames;
      await page.evaluate((u) => window.__CAD_APP__.seek(u), t);
      await page.screenshot({ path: path.join(framesDir, `${String(i).padStart(3, '0')}.png`) });
      if (i % 30 === 0) console.log(`GIF frame ${i}/${totalFrames}`);
    }
  }

  assert.equal(errors.length, 0, `页面存在运行时错误:\n${errors.join('\n')}`);
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
