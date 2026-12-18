# 工单：DEX-HAND MK-IV — SolidWorks 级机器灵巧手三维精细拆装、爆炸视图与闭环运动仿真工作台

## 1. 任务目标与交付物

基于已注入的核心技能 **`threejs-cad-assembly`**（及全部 4 份专项规范）与 **`threejs-physical-spatial-scene`**，在当前工作目录 `/root/autodl-tmp/dex-hand-cad-codex` 下从零纯代码构建一套**工业 CAD（SolidWorks / Onshape）风格、零件拆分极致细致、可逐件拆装与逆向拼装、支持静止态分级轴向爆炸视图、且装配后具备真实四连杆+滚柱丝杠+肌腱滑轮闭环运动学能力的机器灵巧手交互工作台**。

### 核心必达交付物
1. 模块化 ES Module 源码（位于 `src/`）：
   - `src/spec/hand-bom.js`：完整定义 **≥ 155 个独立可拾取零件实例**（涵盖 **≥ 28 种差异化机械零件几何原型**、7~8 个子总成层级、公制 `mm` 精确配合坐标、5 级轴向爆炸参数、无环前置依赖 `blockedBy` DAG、材质牌号与质量 `g`）。
   - `src/cad/parts-geometry.js` & `src/cad/materials.js`：纯代码高精度参数化零件几何库（带孔拉伸与倒角 `ExtrudeGeometry` + `Shape.holes`、车削法兰微型滚珠轴承/内六角螺钉/梯形丝杠/航插 `LatheGeometry`、双耳叉头四连杆、镂空指骨壳体、PCB 芯片排针、微棱硅胶触觉指垫 + `EdgesGeometry` SolidWorks 带边线着色支持，**严禁粗糙实心长方体充数**）。
   - `src/kinematics/hand-solver.js`：基于**精确双圆求交（`solveCircleIntersection2D`，零 `NaN`、全行程连杆两端销孔距离误差 `< 0.05 mm`）**的闭环机构求解器：
     - 6 路主动执行器驱动：`ACT-1` 拇指 CMC 斜齿轮/扇形齿圈啮合对掌旋转（`0°..85°` 主动小齿轮与从动扇形齿圈按真实齿数比反向啮合旋转！）+ `ACT-2` 拇指滚柱丝杠线性执行器耦合屈曲 + `ACT-3..6` 食/中/无名/小指 4 路掌内微型线性伺服执行器（电机驱动丝杠旋转 $\phi = 2\pi s / p$ → 锡青铜螺母沿丝杠平移 $s$ → 主推杆驱动近节指骨曲柄 → 一级四连杆耦合驱动中节指骨 → 二级四连杆耦合驱动远节指骨 + 跨惰轮切线动态重绘 Dyneema 肌腱钢索 `TubeGeometry`）。
     - 支持**接触抓握演示标的物**（可在运动面板开关「放入标定抓握圆柱 / 精密钢球」，抓握预设下各指触觉垫贴合标的物表面止挡并在 UI 实时显示五指接触压力 `N`）。
     - **拆装断链物理因果**：若某根手指的推杆、耦合连杆、关节销轴或执行器已被拆卸到零件托盘，运动仿真中该指下游关节必须真实解耦停动（上游在位丝杠照常空转），并在 UI 给出 `传动链断开` 工程诊断！
   - `src/assembly/assembly-engine.js`：
     - **静止态分级轴向爆炸视图（Static Exploded View）**：支持选择**「回零位后爆炸」**或**「保持当前定格姿态爆炸」**；按 5 个真实工程拆卸阶段沿零件孔轴向平滑抽出（绝不可球面中心乱炸穿墙）；支持**「整手全局爆炸」**与**「单选子总成局部爆炸（如仅炸开食指或掌内执行器组）」**；支持 **3D 智能爆炸轨迹虚线（Smart Explode Lines）** 与 **「BOM 零件阵列平铺台（Flat-Lay Catalog）」** 一键切换。
     - **基于 DAG 的逐件拆卸与引导式拼装（Step-by-Step Disassemble & Guided Reassemble）**：
       - 点击未锁止零件 → 先沿配合轴线直线拔出防穿模，再弧线落入台面侧方分区**检修零件托盘（Inspection Parts Tray）**；
       - 点击被锁止零件（`blockedBy` 中仍有在位件，例如未拆 4 颗 `M2` 螺钉就点掌背护盖，或未拆 `E 型卡簧` 就拔关节销轴）→ 琥珀色脉冲高亮阻挡件，提示需先拆哪些锁紧件，并提供**「一键按序拆解前置件并拆下此件」**按钮；
       - 提供**「单步拆下一件」「全部拆至托盘」「单步引导拼装」「一键完整复原拼装」**；
       - 在**拼装引导态**：自动高亮托盘中当前满足父级已就位的可安装零件，并在主体目标安装位显示**青色全息引导虚影（Ghost Socket Mesh）+ 轴向插入箭头**，点击托盘零件、点击虚影或点击单步拼装即可沿孔轴线精准滑入锁紧！
   - `src/viewport/cad-stage.js` & `src/ui/workbench-ui.js`：
     - SolidWorks / Onshape 专业深灰蓝工业 CAD 界面：左侧 **FeatureManager 装配特征树**（搜索、子总成折叠、零件数统计、显隐眼睛、独显 Isolate、半透明透视 Ghost、在位/托盘状态徽章）；顶部 **CommandManager 工具栏**（模式切换 + 渲染风格切换 `带边线着色 / 纯净 PBR / X-Ray 透视 / 工程灰模`）；右上角 **方位视角切换器**（等轴测/正/背/左/右/俯/关节微距）；右侧 **PropertyManager 控制与选中零件 BOM 规格卡**；底部工程状态栏（零件在位数、当前自由度、配合残差、三角面数）。
     - **单画布正交三视图 + 透视主视图四视口模式（Quad-Viewport）**：`setViewport` + `setScissor` 同屏渲染 `TOP 正交` / `FRONT 正交` / `RIGHT 正交`（带 `mm` 比例尺网格与总高/掌宽工程尺寸标注线）+ `ISO 3D 透视`。
     - **紧固件免剖切的局部工程剖面（Section View）**：`X / Y / Z` 轴剖切滑块 + `☑ 紧固件/销轴/轴承/丝杠免剖切` 开关 + 被剖切壳体内壁 45° 工程斜纹断面着色。
   - `src/main.js`：入口挂载并完整实现 `window.__CAD_APP__` 全部自动化测试 API（严格遵循 `threejs-cad-assembly/references/cad-workbench-multiview.md` 第四节契约）。
2. Node 单元测试（`tests/kinematics-and-dag.test.mjs`）：
   - 校验 BOM 实例总数 `>= 155`、差异化料号 `>= 28`；
   - 校验 `blockedBy` 拆卸依赖图严格无环（DAG），能 100% 逐步拆空并 100% 逆序拼装复原；
   - 在全行程 `0..1` 采样 50 步校验五指全部四连杆双圆求交无 `NaN`、无死点 `clamped`，且两端销孔实际世界距离与连杆孔距误差 `< 0.05 mm`；
   - 校验拆掉食指主推杆后，运动仿真仅食指解耦、其余四指正常动作。
3. 零外链单文件离线打包脚本（`scripts/build.mjs` → 产出 `dist/index.html`，体积 `<= 12 MB`，零外部 CDN/字体/图片请求，双击或 `file://` 直接离线打开可玩）。
4. 真实 NVIDIA GPU 无头浏览器多态验收与取证脚本（`scripts/verify-gpu.mjs`）：
   - 必须通过硬件 Vulkan GPU（拒绝 SwiftShader）加载 `file:///.../dist/index.html`（分辨率 `1920x1080`）；
   - 调用 `window.__CAD_APP__` 并实测鼠标/UI 交互，确认 `console.error` 和 `pageerror` 为 **0**，网络外部请求为 **0**，`runDiagnostics()` 返回 `hasNaNMatrix: false`、`dagIsAcyclic: true`、`maxLinkagePinError_mm < 0.05`；
   - 在 `captures/` 下生成至少 **8 张高清实机验收截图** + `captures/verification-report.json`：
     1. `01_assembled_iso_edges.png`：完整装配态等轴测（CAD 带边线金属着色 + 双侧工程树/属性面板清晰可见）
     2. `02_exploded_stage3_half.png`：静止爆炸视图 55%（护盖螺钉掀开、销轴轴承横向抽出、3D 爆炸轨迹虚线清晰）
     3. `03_exploded_full_100.png`：静止爆炸视图 100%（全部 5 级分层轴向展开，掌内 6 路丝杠电机与四连杆一览无余）
     4. `04_subassembly_index_explode.png`：仅「食指子总成」局部爆炸，其余四指保持完整装配态对比
     5. `05_disassembly_tray_and_ghost.png`：逐件拆装模式（已拆下背盖螺钉、掌背盖与部分指节零件整齐排列在侧方托盘，主体显示青色拼装引导虚影 Ghost Socket）
     6. `06_motion_power_grasp.png`：装配态运动仿真 — 强力包络握持标定圆柱 / 精密对捏姿态（丝杠推进、四连杆与拇指对掌齿轮真实联动）
     7. `07_section_cut_fasteners_intact.png`：局部工程剖面检视（外壳与指骨剖开呈工程断面色，内部螺钉、滚珠轴承、丝杠与连杆完整免剖露出）
     8. `08_quad_orthographic_views.png`：工程四视图模式（俯/正/右正交三视图 + 等轴测透视同屏比例尺呈现）

---

## 2. 环境与约束说明（已预置就绪，无需联网装包）

- 当前目录已配置好 `scripts/env.sh` 与 `node_modules`（含 `three@0.187.0`、`esbuild`、`playwright`、`three-bvh-csg`、`three-mesh-bvh`）。
- 每次执行 Node / 构建 / 测试 / GPU 截图前，先 `source scripts/env.sh`。
- 所有文件读写严格限制在 `/root/autodl-tmp/dex-hand-cad-codex` 目录内，严禁改动任何外部目录。
- 完成后运行完整的验收命令链：
  `source scripts/env.sh && npm test && npm run build && npm run verify:gpu`
  并亲自使用读图工具检视 `captures/*.png`，发现任何视觉穿模、连杆错位、UI 遮挡主模型、画面过暗或爆炸方向不合理之处，立即修正源码并重跑构建与截图，直到视觉与机器指标双双达到工业级 SolidWorks RealView 水准，最后提交 `git commit` 并写入 `REPORT.md`。
