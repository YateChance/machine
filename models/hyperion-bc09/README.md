# HYPERION · BC-09

Phase 2 是可拆解的原创战列巡洋舰与三艇护航编队。用支持 WebGL 2 的浏览器直接打开 `dist/index.html`，不需要服务器或联网。旗舰含装甲和灯罩的外包络为 180 × 68.62 × 34 m（长 × 宽 × 高），保留一期全部 369 个实例 ID。旗舰 476 件，护卫舰 45 件，两架截击机各 20 件，共 561 件、11 个总成。

`captures/final/hero_pbr.png` 是前 3/4 主图，`fleet_pbr.png` 展示编队，`contact-sheet.png` 汇总主要机位，`demo.gif` 是六秒无缝转台。完整交付、复测数据和限制见 `captures/final/verification.json` 与 `captures/final/NOTES_P2.md`。`captures/phase1/` 保留为历史对照，不作本阶段验证依据。

## 操作

左键拖动旋转，右键或 Shift 拖动平移，滚轮缩放；触屏支持单指旋转、双指平移和缩放。点击实体查看实例编号及材料。顶部可切换 PBR、Clay、Zebra、MatCap、主题、全屏。右侧方向轴可切换到对应观察方向，取景框按钮适配当前可见集。

左上角可切换编队、装甲、推进羽流和 360° 转台。装甲按钮依次切换实心、25% 半透、隐藏；下方滑条可连续调节。透明度用于 PBR 和 Clay，Zebra 和 MatCap 检测实体表面。羽流只在 PBR 装配态显示。转台与 GIF 共享同一归一化时间轴，实时转台放慢为每圈 24 秒；拖动或滚轮立即接管。

底部预设依次是全舰、推进器、主炮塔、机械沟槽和反应堆。右下角播放键或分解滑条控制五级退避；展开控制区可调偏航、俯仰、后坐、舱门和雷达双轴。检修时炮塔与滑门先回靠港位，运动输入锁定，装回后恢复原设置。点击总成名称独显，眼睛控制显隐；支持零件搜索与 X/Y/Z 方向剖切。快捷键：`1`–`5` 视角、`C` 总成列表、`H` 初始视角、`R` 装配复位、`F` 全屏、空格播放或暂停分解、`Esc` 取消选择。

## 复现

在工程根执行。使用预装 Node 22+、Three.js、Manifold、Playwright Chromium、FontTools、ffmpeg 与 Vulkan。材质重建另需 Node 24 和 procedural-pbr 2.1.0。`scripts/gpu.sh` 仅在未持有 GPU 锁时取得一次互斥锁。若使用随附的材质母图，可从构建步骤开始。

```bash
npm run pbr
npm run build
npm test
npm run verify:gpu
```

在根目录 `source templates/env.sh` 后可进一步诊断：

```bash
export CAD_PROFILE=spacecraft-starship CAD_MODEL=src/model.js
node templates/spatial-audit.mjs --self-test
node templates/spatial-audit.mjs
node templates/trace-sweep.mjs '.' all 0 100
node templates/trace-sweep.mjs 'engine' thruster_cluster 0 100 --rl
DETAIL='BC09.engine.1.flange/BC09.engine.1.bolt.1' node templates/inspect-spatial.mjs all 0 .05 1
sha256sum dist/index.html
```

## 实现与证据

- `refs/interfaces.md`、`refs/phase1-concept.svg`、`refs/phase2-interfaces.md`：设计边界与参数冻结。`profiles/spacecraft-starship.json` 为未改动的 4.5 包。`src/kin.js` 是无渲染依赖的运动求解器；`src/model.js` 创建实时模型和审计入口；`src/parts/` 构建实体。场景以米为单位，审计转换一次到毫米。
- `scripts/bake.mjs` 在构建时用 Manifold 生成腹板和推进法兰，缓存到 `src/baked.json`。`scripts/pbr.mjs` 在项目临时目录生成并独立重建六通道 PNG；`materials/` 保存源、参数、母图哈希和运行图。构建内嵌 WOFF2、几何、WebP 和代码，星云和反射棚在浏览器本地生成。
- `captures/final/bom.json` 为逐实例清单；`interfaces.json` 列出支撑树、接触对、预留座标、密度候选与弯曲数据。`mechanical-verification.json` 保存几何、故障、扫掠和机动输入。`turntable_pbr_sheet.png`、`turntable_clay_sheet.png` 为八方位双态，`workbench.png` 与 `mobile.png` 为实际界面。
- 页面暴露同一对象 `window.__CAD_APP__` 和 `window.__CAD_DEBUG__`。等 `ready` 后使用。相机坐标和目标为米，视场和角度为度，后坐、舱门及分解量为 0–1。

```js
const ship = window.__CAD_APP__
ship.setFleetMode('fleet')
ship.setFleetMode('flagship_only')
ship.setArmorOpacity(0.25)
ship.setArmorVisible(true)
ship.setPlume(true)
ship.seek(0.48)
ship.reset()
ship.setKinematics({ turretYaw: 35, turretPitch: 18, recoil: 0.4, hangarDoor: 0.6, radarAngle: 80 })
ship.setCameraPreset('rear_thrusters')
ship.setRenderStyle('clay')
ship.setExplode(0.57)
ship.setStandaloneExplode('reactor_core', 0.85)
ship.setStandaloneExplode(null, 0)
ship.setCamera([100, 16, 18], [80, 0, 0], 38)
ship.setTheme('light_study')
ship.reset()
```

更改材料、模型、运行代码或样式后须重新打包并更新验证证据，勿复用旧 HTML 哈希。
