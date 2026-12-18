# AA 硬表面与 Lookdev

从 [kit 入口](../templates/kit/hs/index.js) 按需导入，消费工程使用 ESM、three、three-mesh-bvh、manifold-3d 3.5.5；构建用 esbuild。先在独立工位对白盒比例、接口、全行程和近摄曲面验收，再回装。`unitScale = 1000 / profile.unitToMm` 为每米场景单位数（m:1，mm:1000）；传 `{unitScale}` 或 `{unitToMm:profile.unitToMm}`。显式坐标、弦长、半径、厚度、`weld` 都是场景单位，不重复乘；默认焊距 0.001 mm。`_m`、`_m3` 与 `Mm` 后缀始终按标注读。空间审计只传 profile，世界矩阵在入口转毫米一次。

## 四道独立硬门禁

1. 360° 八方位（0–315° 每 45°）和全部 10–30 cm 局部目标看剪影、接缝、高光；折面先补曲率采样，不能靠平滑法线改剪影。四边界共角用 `coonsPatch`，扭转截面用 `bishopFrames` + `multiSectionLoft`，翼面用 `naca4Airfoil`，折痕笼用 `subdivCatmullClark`。平板 `measureFlatPanelDistortion` 要有有效面且最大值不超 Profile，不把曲面混进平板样本。
2. `defineSockets` 声明位置、外法线与切向，`attachSocket` 令法线对置；缝隙不能替代法兰、螺栓、铰链、支架。用 [空间审计](spatial-audit-spec.md) 查实体支撑、包含、硬穿插和全行程；无根、悬空、穿透或漏测都不能用视觉评分抵消。
3. 每个闭壳用 `geometry = ensureOutwardWinding(geometry)`，再 `weightedCreasedNormals(geometry,{unitScale,areaPower:1.8})`。执行 [G03](../templates/kit/qa/verifier.js) `checkGeometryIntegrity(geometry,{unitScale,flatPanelDistortionMaxDeg})`，自由曲面省略角度限值。零开口、零非流形、零退化、有限法线且 `signedVolume > 0` 才放行。
4. Clay 与 PBR 必须同机位、同零件、同姿态，禁止用后处理遮缺陷。用[诊断材质](../templates/kit/diag/shaders.js) 的 Clay 看轮廓与暗斑，Zebra 看反射断带和折拐（不等于连续性证明），MatCap 看波纹，PBR 看材质层次。`bakeCurvatureAndCavity` 默认 AO 半径 80 mm，按局部沟宽调 `cavityRadius` 与 `rayBias`；Curvature 调试红凸蓝凹，AO 驱动缝污。条纹取单位反射方向，曲率取二面角，均不乘长度比例。

## 九类失败与修复

1. `three-bvh-csg` 精密槽易破面：母体和刀具都闭合，在同一局部系用 `manifoldSubtract`，检查体积差、孔属和水密。
2. 倒置翼型或镜像后负体积：接收翻面函数返回值再重算法线，不能用双面材质遮盖。
3. 禁 `toCreasedNormals`：米制下 1 cm 量化会误焊毫米齿和倒角。自定义焊距须远小于最小真实特征。
4. 纯角加权可拉偏约 15°：共面面积簇 × 顶角，`areaPower: 1.5..2.0`，宽面与窄边分别复核。
5. WASM 堆不由 JS 回收：每个新实体立即加入 `owned[]`，`finally` 逐个 `.delete()` 一次；外部传入对象不归调用者释放。
6. Emscripten 的 `node:module` 等分支会卡住浏览器构建，只对运行库桩化，见下方插件。
7. `createHydraulicRig` 先扫锚距范围；`cylinderLen <= 0.85 * L_min`，杆长同限，最长位查重叠，不能只看中位。
8. `pipeRoute` 切点被短导段夹紧：延长直段、移开拐点，R ≥ 4r 且 `userData.pipeDiagnostics.bendViolation === false`。柔索用 `catenaryCable`，不是刚管。
9. `BatchedMesh` 不接收缺属性的混合件：同材质用 `packBatchedMesh` 补属性并集（曲率 0、AO 1），重复件用 InstancedMesh；保留独立 BOM 供审计。
10. 自定义诊断着色器（Zebra / MatCap / Curvature）若漏写 `USE_INSTANCING` 与 `USE_BATCHING` 顶点变换，直接替换材质会把实例阵列挤到局部原点（`HYPERION-BC09` 实战捕获，已在 `templates/kit/diag/shaders.js` 回流修复）。另在 10 cm 极近微距的平坦金属面上，ORM/roughness WebP 质量不宜过低（建议 `>= 88` 或无损），避免微距下出现 8×8 压缩块。
11. 闭合管件（`TubeGeometry`）、放样壳体与镜像网格易产生反向绕序（`signedVolume < 0`）或数万退化零面积三角形，且默认 `curveSegments = 12` 的圆孔会因弦高误差 $R(1-\cos(\pi/N))$ 切入配合轴套；装配后须对全部闭合件跑 `ensureOutwardWinding` 与 `auditTopology`，真圆孔按间隙提高 `curveSegments`（至少 32）。

## 取证与封包

沿用 `window.__CAD_APP__`，`setRenderStyle` 对 `clay/zebra/matcap/pbr_clean` 切换上述材质并恢复原材质数组，不支持时返回 false。由 `runDiagnostics()` 汇总几何和装配门禁，失败返回 `{ok:false}`。新三域默认 18 张；静帧用 `node templates/verify-gpu.mjs --profile mech-weapon-gear --stills-only`，旧域可加 `--turntable8 --dual-state-clay`。`--shots` 接受原列表或 `{"turntable8":true,"closeup":{"center":[0,20,50],"distanceMm":100},"shots":[["stripe",{"renderStyle":"zebra"}]]}`。center 是场景单位的表面目标，默认取最靠相机顶点，仅供初筛；正式取证指定接缝或安装面，检查视锥与遮挡。多件用每件同名 ID 前缀的两条 shot，分别设 `turntable8:true` 与 `distanceMm`。核对 verification.json 和接触表，不把静帧替代要求的动态证据。

在 `scripts/build.mjs` 中 `import manifoldPlugin from '../templates/esbuild-manifold-plugin.mjs'`，`build({entryPoints:['src/main.js'],platform:'browser',bundle:true,format:'iife',minify:true,write:false,plugins:[manifoldPlugin()]})`。插件用 `buildManifoldWasmLoader()` 内联 Base64，自动传 `wasmBinary`；将唯一 JS 转义闭合 script 后嵌入 HTML。轻量方案在 Node 构建期完成布尔/烘焙，仅序列化属性和索引，浏览器入口不引 WASM。两路都断言 `Buffer.byteLength(html) < 10000000`，零外部请求。

Starfall：局部 Density Field 先排除 quiet armor，再在机械沟槽选点；取局部半径 R，三平面周期如 R/2、R/12、R/80 分别用于装甲、面板、铆钉，按归一化绝对法线权重混合，截面间平滑过渡并钳制最小可见尺寸。Three.js Punk：湿滑清漆与霓虹倒影分层，灯罩内看反光碗。Formula F1：Kit 平铺板件 → Studio 展厅共用实体与可逆工序，详见[车辆](../profiles/ground-vehicle.md)。
