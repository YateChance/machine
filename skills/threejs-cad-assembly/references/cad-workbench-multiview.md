# SolidWorks 级多视口正交投影、局部免剖切与工作台契约

为满足“关注结构、比例、空间关系及多视角呈现”的硬性评测标准，工作台不能只有一个自由透视相机，必须具备工业 CAD 软件的多视角正交检视、剖面透视与确定性测试句柄。

---

## 一、 单画布工程四视口渲染（Quad-Viewport: 3 Orthographic + 1 Perspective）

使用同一个 `THREE.WebGLRenderer` 开启 `renderer.setScissorTest(true)`，在同一帧内无拷贝绘制四个同步视口（零内存翻倍）：

| 视口象限 | 相机类型 | 投影方向 | 工程用途 |
| :--- | :--- | :--- | :--- |
| 左上 (Top-Left) | `OrthographicCamera` | **俯视图 (Top / `+Y → -Y`)** | 校验五指扇形张角、掌宽比例、对称轴与托盘空间布局 |
| 左下 (Bottom-Left) | `OrthographicCamera` | **正视图 (Front / `+Z → -Z`)** | 校验指长比例（中指 > 食指/无名指 > 小指）、腕法兰水平基准与总高 |
| 右下 (Bottom-Right) | `OrthographicCamera` | **右视图 (Right / `+X → -X`)** | 校验矢状面四连杆铰点包络、掌厚、线性执行器倾角与屈曲抓握轨迹弧 |
| 右上 (Top-Right) | `PerspectiveCamera` (`FOV 36°`) | **等轴测交互主视图 (Isometric 3D)** | 自由环绕/缩放/拾取拆装与 PBR 金属高光检视 |

### 正交视口无畸变自适应公式
每个子视口宽高 `vw = canvasW / 2, vh = canvasH / 2, aspect = vw / vh`，设当前目标包络高度为 `frustumH`（如 `260 mm`，支持滚轮缩放 `orthoZoom`）：
```js
orthoCam.left   = (-frustumH * aspect) / (2 * orthoZoom);
orthoCam.right  = ( frustumH * aspect) / (2 * orthoZoom);
orthoCam.top    =  frustumH / (2 * orthoZoom);
orthoCam.bottom = -frustumH / (2 * orthoZoom);
orthoCam.updateProjectionMatrix();
```
**视觉细节**：四视口模式下用 HTML/CSS 叠加 1px 十字分割线与四角视口角标（`TOP · 正交 1:1 (mm)`、`FRONT · 正交`、`RIGHT · 正交`、`ISO 3D · 透视`），并在正交视图背景显示 `10 mm / 50 mm` 双级工程标尺网格与总高/掌宽尺寸标注线（Dimension Callouts）！

---

## 二、 紧固件免剖切的局部工程剖面（Section View with Fastener Exclusion）

在 SolidWorks 中剖开一台减速器或灵巧手时，**外壳、掌骨框架、指骨壳体被切开，但内部的螺钉、定位销轴、滚珠轴承、丝杠不会被切破**——这样内部传动配合关系一目了然！

### Three.js 零开销实现方法（基于 `material.clippingPlanes` 分组）
1. 开启局部剖切：`renderer.localClippingEnabled = true`（**不要**用全局 `renderer.clippingPlanes`，全局剖切会无差别切断所有物体！）。
2. 定义全局共享剖切平面实例：`const sectionPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0)`。
3. 将材质库按零件类别分为两组：
   - **可剖切结构材质组（壳盖、骨架、指骨外壁、护套）**：开启剖面时设 `mat.clippingPlanes = [sectionPlane]`，并设 `mat.side = THREE.DoubleSide`（或在背面叠加暖琥珀/斜纹工程剖面内壁色，可以用 `onBeforeCompile` 对 `!gl_FrontFacing` 片段赋予高辨识度 CAD 剖切面色如 `#d97706` 或斜线填充纹，瞬间产生近似实心断面封口的高级工程视觉效果且不破坏合批与帧率！）。
   - **免剖切标准件材质组（螺钉、销轴、卡簧、微型轴承、丝杠、推拉连杆、肌腱索）**：当 UI 勾选 `☑ 紧固件与传动轴销免剖切`（默认勾选）时，设 `mat.clippingPlanes = null`；取消勾选时同样设为 `[sectionPlane]`。

```js
// onBeforeCompile 为被剖切壳体的内表面（!gl_FrontFacing）注入 CAD 工程斜纹断面色：
mat.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <dithering_fragment>',
    `
    if (!gl_FrontFacing) {
      float hatch = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) * 0.12));
      vec3 capCol = mix(vec3(0.78, 0.36, 0.08), vec3(0.55, 0.24, 0.05), hatch);
      gl_FragColor = vec4(capCol, gl_FragColor.a);
    }
    #include <dithering_fragment>
    `
  );
};
```
> 上述 8 行片段着色器技巧在开启 `DoubleSide` + `localClippingEnabled` 时，能让任何被切开的薄壁/实体零件在切口处自动呈现出带 45° 机械制图剖面线的醒目工程断面，比多层 Stencil Pass 更轻量、零排序冲突、完美兼容 140+ 动态可动零件与四视口！

---

## 三、 SolidWorks "Shaded With Edges"（带边线着色）实现标准

工业 CAD 之所以一眼看上去比普通游戏模型精密，关键在于**柔和金属漫反射 + 锐利克制的折痕特征边线**：
1. 对每个机械零件几何体调用 `new THREE.EdgesGeometry(geom, 26)`（阈值角 `24°–30°`，既保留圆孔边、倒角棱、沉槽边，又不会在圆柱光滑侧面上画出杂乱三角网线）。
2. 实体材质开启轻微多边形偏移防止线框闪烁：
   `polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1`。
3. 边线材质使用低饱和深石墨色 `THREE.LineBasicMaterial({ color: 0x1b2432, transparent: true, opacity: 0.42 })`（悬停或选中某零件时，将该零件边线切换为高亮青色 `#38bdf8`、`opacity: 0.95`）。

---

## 四、 自动化机器验收接口契约（`window.__CAD_APP__`）

每个基于本 Skill 产出的应用必须在 `window.__CAD_APP__` 挂载以下同步/Promise 控制与自检方法，供无头 GPU Playwright 脚本逐项验证：

```js
window.__CAD_APP__ = {
  // 1. BOM 与结构完备性摘要
  getBOMSummary() {
    // 返回 { totalInstances, uniquePartNumbers, subassemblies: [...], installedCount, removedCount, categories: {...} }
  },
  // 2. 模式与视图控制
  setMode(mode) {},              // 'assembly' | 'exploded' | 'disassemble' | 'motion' | 'section'
  setRenderStyle(style) {},      // 'pbr_edges' | 'pbr_clean' | 'xray' | 'clay'
  setViewportLayout(layout) {},  // 'single' | 'quad'
  setCameraPreset(preset) {},    // 'iso' | 'front' | 'right' | 'top' | 'palmar' | 'dorsal' | 'knuckle_macro'
  // 3. 静止爆炸视图控制
  setExplode(factor, scope = 'ALL') {}, // factor ∈ [0, 1], scope = 'ALL' | 'SUB:<id>'
  setFlatLayCatalog(enabled) {},        // true 切换至 BOM 零件阵列平铺台
  // 4. DAG 逐件拆装与拼装控制
  disassemblePart(instanceId, { autoPrerequisites = false, instant = false } = {}) {},
  disassembleStep({ instant = false } = {}) {},
  reassembleStep({ instant = false } = {}) {},
  assembleAll({ instant = false } = {}) {},
  disassembleAll({ instant = false } = {}) {},
  // 5. 装配态机构运动仿真控制
  setMotionPreset(presetName) {}, // 'open_rest' | 'power_grasp' | 'precision_pinch' | 'tripod_grip' | 'finger_wave' | 'thumb_opposition'
  setActuatorValue(actuatorId, normalized01) {},
  stepSimulation(dtSeconds) {},
  // 6. 剖面控制
  setSection({ enabled, axis = 'x', offset_mm = 0, excludeFasteners = true }) {},
  // 7. 机器几何与运动学硬门禁自检（返回纯 JSON 诊断）
  runDiagnostics() {
    // 检查并返回：
    // - hasNaNMatrix: boolean（遍历全场景 matrixWorld 是否存在 NaN/Infinity）
    // - maxLinkagePinError_mm: number（检查所有在位四连杆两端销孔实际世界距离与连杆标称孔距的最大误差，要求 < 0.05 mm）
    // - maxOffAxisJointAngle_rad: number（Twist-Swing 分解检查所有 1-DOF 销轴铰链的越权非轴向旋转角，硬性要求 < 1e-6 rad）
    // - maxPinAxisMisalignment_rad: number（父级耳孔轴线与子级销轴/轴承世界轴向叉乘偏差，硬性要求 < 1e-6 rad）
    // - jointLimitViolations: number（超出机械止挡限位或反向过伸的关节数，硬性要求 === 0）
    // - dagIsAcyclic: boolean（验证全部零件拆卸依赖图无环且可 100% 拆完并逆序复原）
    // - brokenChains: string[]（当前因拆件而断开的传动链列表）
    // - triangleCount: number, drawCalls: number
  }
};
```
