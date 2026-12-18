# 分级爆炸、单部件独立拆解、实时仪表与双模式工作台规范

---

## 一、 整机 5 级轴向爆炸 + 单部件独立取出专属爆炸

### 1.1 整机五级时序窗函数（绝不用球面径向乱炸）
全局爆炸滑块 $T \in [0, 1]$ 经 `smoothstep(t0, t1, T)` 映射为 5 个真实维修拆解阶段，每件零件沿自身配合孔轴线/法向 `explodeAxisLocal` 抽出，并实时绘制 3D 虚线智能爆炸轨迹线（`THREE.LineDashedMaterial` + `computeLineDistances()`）：

| 阶段 | 滑块区间 | 通用零件顺序 | 跑车示例（APEX-V12 GT） |
| :--- | :--- | :--- | :--- |
| **Stage 1** | `[0.00, 0.20]` | 外壳螺钉 → 护甲/盖板/车门/尾翼 | 紧固螺钉、前后盖、剪刀门、透明引擎盖、主动尾翼 |
| **Stage 2** | `[0.20, 0.42]` | 锁止件/末端件 → 轮组/分指外模块 | 中央锁止螺母 → 锻造轮毂轮胎 → 卡钳与碳陶刹车盘 |
| **Stage 3** | `[0.42, 0.65]` | 卡簧/销轴/轴承 → 悬架叉臂/推杆 | 前后双叉臂、立柱、推杆摇臂、绞牙避震、转向齿条拉杆 |
| **Stage 4** | `[0.65, 0.85]` | 连杆/进排气/盖板/滑轮/座舱 | 碳纤进气箱、12 根等长芭蕉排气、气门室盖、缸盖、座舱 |
| **Stage 5** | `[0.85, 1.00]` | 核心动力件/齿轮组/执行器/主骨架 | 12 组活塞连杆曲轴、7 速齿轮组与差速器、单体壳底盘 |

### 1.2 【核心能力】单部件独立取出专属爆炸工作台（Standalone Component Explode）
除整机全局爆炸（`scope = 'ALL'`）、原地子总成局部爆炸（`scope = 'SUB:<id>'`）与 BOM 平铺阵列台（`Flat-Lay Catalog`）外，**必须提供「单部件独立取出爆炸」一级交互**（`setStandaloneExplode(subassemblyId, factor)`）：
1. 界面（纯净展示模式与 CAD 工作台均可见）提供全部核心子总成卡片按钮（带零件数徽章，如 `V12 发动机 · 198 件`、`7速双离合变速箱 · 40 件`、`前悬架 · 34 件`、`轮毂与制动 · 44 件` 等）；
2. 点击任意部件卡片即**隐藏其余子总成**，将该子总成按其自身包围盒中心自动居中置于检视舞台原点、底面贴齐精密网格台面，相机平滑切换至该部件的最佳黄金等轴测包围焦距；
3. 使用专属爆炸滑块将部件内部全部细分零件沿各自局部配合轴线（`localExplodeAxis` / `localExplodeDistMm`）分层炸开并绘制专属 Smart Explode Lines；
4. **独立态保持完整工程能力**：在单独取出该部件时，切换「剖面视图」「逐件拆装」「运动仿真」须继续作用于当前这一个子总成（例如单独拿出 V12 发动机开 X 轴免剖切剖面并运转 12 缸活塞曲轴，或单独拿出轮毂制动观察刹车盘旋转而六活塞金卡钳静止！）。

---

## 二、 DAG 逐件交互拆装与全息虚影引导拼装

- 每个零件声明 `blockedBy: [instanceId, ...]`，构建期拓扑排序断言**严格无环（`dagIsAcyclic === true`）**，保证 100% 可逐件拆至托盘并按逆序无漂移装回。
- **拆卸受阻提示**：存在前置锁紧件时脉冲高亮阻挡件 1.2 秒，提示解锁顺序并提供「一键按序拆前置件」；无阻挡件时两段式沿孔轴线直线抽出再弧线摆入检修托盘。
- **全息虚影拼装（Ghost Socket）**：选中可装回零件时，在母体目标孔位显示青蓝色半透明线框全息虚影与对齐引导，点击托盘件或「单步拼装」即沿孔轴精准推入锁紧。

---

## 三、 实时 2D 工程仪表、玻璃透视追踪与 Auto-Tour（吸收自 `teardown`）

1. **单一真源驱动的实时 2D 仪表控制台（Live Console & Callouts）**：
   - 屏幕左上角放置大号主物理读数（如 `2400 RPM` / `行程 201 mm` / `风速 12 m/s`）；
   - 配套 **1–2 张由 `kin.js` 同步重绘的 2D 动态工程曲线或 2D 机构原理图**（例如 720° 气门升程与 P-V 闭合示功图、阿克曼内外轮转角实时曲线、悬架跳动压缩行程图、20 足接触时序图）；
   - 为关键工作零件提供**带细引线（Thin Leader Lines）的 3D→2D 投影标注**，严禁标签遮挡所指部件，1080p 画布下字号不小于等效清晰可读尺度；
   - 提供至少 1 个**极限参数试错滑块**（"Let Them Break It"，如油门/转速、风速、悬架极端跳动与满舵组合），让用户直观观察整个机构与实时图表在极限工况下的真实联动。
2. **双剖切模式：玻璃透视追踪（Glass-Liner Cutaway）+ 紧固件免剖切硬断面**：
   - **玻璃透视追踪**：点击特定做功子单元（如 V8/V12 第 4 缸、变速箱档位组、液压作动筒）时，将其外缸壁/壳体切换为高透折射玻璃，并以**全屏唯一的强调色**标示“此刻正在做功的部件”（如燃烧冲程火焰/压力梯度、啮合齿轮对）；
   - **紧固件免剖切硬剖面（SolidWorks Section View）**：开启 `renderer.localClippingEnabled = true`，结构壳体材质组启用 `clippingPlanes = [sectionPlane]` + `DoubleSide` + `!gl_FrontFacing` 45° 工程斜纹断面，而螺钉/销轴/卡簧/轴承/活塞/曲轴/连杆等标准与传动件材质组设 `clippingPlanes = null`，使剖开的壳体内部完整暴露未被切断的精密核心。
3. **Auto-Tour 自动导览游标 + 访客无缝接管**：
   - 可选启用首页自动导览模式：由与 60fps 录片共用的 `film.js` 脚本驱动虚拟游标自主点击视角、孤立、玻璃剖切、爆炸与极限滑块；
   - 访客**任意点击、拖拽、滚轮或按键立刻释放控制权**；连续静置 **25 秒**后自动平滑恢复导览；
   - 标准缓动节奏：进入 `cubic-bezier(0.16, 1, 0.3, 1)`，退出 `cubic-bezier(0.6, 0, 0.9, 0.35)`（时长为进入的一半），状态切换 `cubic-bezier(0.65, 0, 0.35, 1)`，仅连续运转机构使用线性插值。

---

## 四、 纯净实验室 ↔ SolidWorks CAD 双模式与四视口

- **纯净实验室模式（默认首屏）**：全屏聚焦 3D 机械本体（机具占视口 `60%–70%`）+ 精简实时仪表/快捷操作栏（播放、整机爆炸、核心部件独立取出入口、`C · 切换 CAD 工作台`）。
- **SolidWorks 三栏 CAD 工作台（按 `C` 切换）**：左侧 FeatureManager 装配树（搜索/显隐/独显/X-Ray）、顶部 CommandManager 模式栏（装配检视/运动仿真/爆炸视图/逐件拆装/剖面视图/工程四视图 + `Shaded with Edges` 26° 折痕线）、右侧 PropertyManager（模式参数 + 单部件独立爆炸卡片 + 零件工程属性卡）。
- **单画布工程正交四视口（`setViewport` + `setScissor`）**：俯视/正视/右视 `OrthographicCamera`（带随缩放动态更新的毫米比例尺标尺）+ 等轴测 `PerspectiveCamera`。

---

## 五、 自动化验收契约（`window.__CAD_APP__`）

```js
window.__CAD_APP__ = {
  getBOMSummary() {},
  getBOM() {},
  getState() {},
  setLabView(enabled, clean = false) {},
  setTheme(theme) {},                           // 'dark_lab' | 'light_study'
  setMode(mode) {},                             // 'assembly' | 'motion' | 'exploded' | 'disassemble' | 'section' | 'quad'
  setRenderStyle(style) {},                     // 'pbr_clean' | 'pbr_edges' | 'glass_cutaway' | 'xray' | 'clay'
  setViewportLayout(layout) {},                 // 'single' | 'quad'
  setCameraPreset(preset) {},
  setExplode(factor, scope = 'ALL') {},         // scope = 'ALL' | 'SUB:<id>'
  setStandaloneExplode(subId, factor = 0) {},   // subId = null 退出独立取出态返回整车
  setFlatLayCatalog(enabled) {},
  disassemblePart(id, opts) {},
  reassemblePart(id, opts) {},
  disassembleStep(opts) {},
  reassembleStep(opts) {},
  assembleAll(opts) {},
  disassembleAll(opts) {},
  setMotionPreset(preset) {},
  setActuatorValue(id, value01) {},
  seek(normalizedTime01) {},                    // 纯时间函数 render(t) 入口，用于确定性录片与节拍截图
  play(enabled = true) {},
  setSection({ enabled, axis, offset_mm, excludeFasteners } = {}) {},
  runDiagnostics() {},
};
```
