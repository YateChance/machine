# Dactyl Studio · 三阶魔方装配与运动工作台

直接用支持 WebGL2 的桌面浏览器打开 [dist/index.html](dist/index.html)，无需服务器或网络。默认播放单手打乱、翻面和按历史逆序复原。按 `C` 切换实验室实景，按 `Esc` 返回；空格暂停，`F` 适应视口，`/` 搜索零件。左键拖动环绕，右键拖动平移，滚轮缩放。窄屏从页眉打开装配树与属性抽屉。

[实验室主视图](captures/01_lab_clean_rubik_hero.png) · [材质微距](captures/11_pbr_macro_grazing_closeup.png) · [36 帧动作演示](captures/dactyl_rubik_demo.gif) · [GPU 验收记录](captures/verification-report.json) · [材质测试](tests/pbr.test.mjs)

## 验收结果

2026-12-15，Chromium 通过 ANGLE / Vulkan 1.4.312 在 NVIDIA GeForce RTX 5090 上打开打包后的本地 HTML。验证脚本拒绝软件光栅器。11 张 PNG 均为 1920 × 1080，浏览器报错与外部请求列表均为空，各状态均未发生上下文丢失或非有限变换。

| 检查 | 实测 |
| --- | --- |
| 离线文件 | 7,772,796 字节，约 7.41 MiB，含 18 张无损 PNG、脚本、中文与西文字体和许可声明；构建上限 10,000,000 字节 |
| 装配清单 | 411 个独立实例，85 个不同料号，10 个子总成，1,260,976 个模型三角面 |
| 依赖图 | 无环；411 件全部拆下，再逆序装回 411 件；验证子件先于母件拆下 |
| 魔方离散状态 | `R U R' U'` 重复 6 次回到初始状态；另测 144 步含翻面序列及其逆序，27 组位置与朝向逐项一致 |
| 运动采样 | 18 个动作方向 × 51 个时刻，加 3 组预设和 32 种滑块端点组合，共 1,103 个姿态，67 个转动副均通过轴向和限位检查 |
| 截帧诊断 | 11 态最大连杆销孔残差 2.94 × 10⁻¹⁴ mm；顶层半拧时食指间隙 0.0250 mm；36 帧动图逐帧检查机械约束和指腹间隙 |
| 缺件因果 | 拆下 `index_pip_pin` 后 `U` 返回 `false`，诊断包含 `index`；波浪预设中该指保持原位，其余手指仍可运动；复装后可继续拨层 |
| 剖面与视口 | Z = 2 mm 时生成 3,792 个断面三角形；四视图显示 71、34、154 mm 三组尺寸；另测 390 × 844 窄屏顶层半拧，画布正常渲染 |
| 动态抽样 | 默认播放预热后，30 个 `requestAnimationFrame` 间隔合计 700 ms，均值 42.86 次/秒。短时浏览器回调采样不代表持续帧率 |
| 动图 | FFmpeg 合成 960 × 540、10 fps、36 帧，连续采样一次 `U` 与一次 `X` |

## 机械运动副单轴自由度与共面性验证

五指各有固定安装座，拇指以斜置安装角定义对掌轴。鞍座只绕局部 Y 轴外展，前叉的 Z 轴销承载 MCP；PIP 和 DIP 依次挂在上一节的远端孔心。目标点和法向先变换至安装座，再由外展角确定唯一矢状面。在该平面内用双圆求交解算屈曲角，平面外残差不传给下游销轴。两组四连杆各由下游相对角驱动，肌腱用滑轮圆弧和公切线连接。

[专项测试](tests/mechanical-dof.test.mjs) 覆盖 `U/F/R/L/D/B/X/Y/Z` 及其逆向各 51 帧、`finger_wave`、`precision_pinch`、`open_rest` 各 51 帧，以及五个滑块全部 32 种端点组合。`window.__CAD_APP__.runDiagnostics()` 检查 2 个腕轴、5 个鞍座、15 个屈曲枢轴、15 个滑轮和 30 个摇杆及推拉杆。下表给出全部 1,103 姿态的最坏值。

| 指标 | 实测 | 验收条件 |
| --- | ---: | ---: |
| 相对零位四元数分解的越轴角 `maxOffAxisJointAngle_rad` | 2.22 × 10⁻¹⁶ rad | < 10⁻⁶ rad |
| 耳孔与销轴、轴承世界单位轴向叉积模 `maxPinAxisMisalignment_rad` | 4.46 × 10⁻¹⁶ | < 10⁻⁶ |
| 止挡越界数 `jointLimitViolations` | 0 | = 0 |
| 四连杆两端销孔残差 `maxLinkagePinError_mm` | 5.70 × 10⁻¹⁴ mm | < 0.01 mm |
| 指尖距 MCP、PIP、DIP 三点平面的垂距 | 1.78 × 10⁻¹⁴ mm | < 10⁻⁴ mm |

共面性从场景图的世界矩阵独立取点，以混合积绝对值除以平面法向长度。另行注入正交偏转、轴承倾斜、反折、超限和短销错位，确认诊断能识别错误。冻结 `U` 半拧姿态后，验证全局 55% / 100%、食指局部 96%、蓝图平铺与复原，全部 411 个安装基准保持不动。食指 PIP 销相对轴承的爆炸横向偏移及拆装虚影各曲面的位置残差最大为 6.28 × 10⁻¹⁴ mm。

918 个持方姿态中，指腹至魔方包络的最小间隙为 0.01194 mm，每帧至少 3 个指腹间隙小于 0.5 mm。对六面正反向拨层，单独在活动层坐标系检查拨动指，避免把接触静止层误判为拨层接触。324 个拨层样本的最大间隙为 0.03664 mm（向上取整，门限 0.1 mm）。另对这 918 帧的手掌与手指网格顶点逐帧扫描，未发现顶点进入含贴片的魔方分层包络。检查范围为离散姿态及包络，不涵盖帧间连续碰撞或摩擦传力。

## 六通道材质

使用 `procedural-pbr-v2.1.0` 和 Node 24.11.1。六套工程各以固定种子烘焙 512 × 512 像素，逐套检查 `hero / relight / grazing / close / tile`。`preview --suite game`、`verify`、`bundle --check-rebuild` 均通过；每套 `qa.json` 的 `issues` 为空，ORM 错位、无效法线、高度与法线不符的像素数都是 0。`review/rebuild.json` 记录了逐套离线重建的 9 张图逐像素比对结果。

| 交付包及验证报告 | 周期 mm | 烘焙粗糙度 | 烘焙金属度 | 表面响应 |
| --- | --- | --- | --- | --- |
| [热着色护筒](pbr/shipped/heat_anodized_cowl/qa.json) | 71 × 371 | 0.239–0.522 | 0.635–0.961 | 沿轴向变化的 29 μm 周向刀纹参数、周期云斑、斜擦与露铝 |
| [安全橙箍圈](pbr/shipped/safety_orange_collar/qa.json) | 80 × 80 | 0.302–0.620 | 0–0.969 | 49 μm 面漆、18 μm 底漆，沿外圆台肩增加磨穿概率 |
| [SLS 碳黑尼龙](pbr/shipped/sls_carbon_nylon/qa.json) | 60 × 60 | 0.306–0.780 | 0 | 粉末团聚、受压磨亮、尘粒与油膜 |
| [304 不锈钢](pbr/shipped/turned_stainless_304/qa.json) | 40 × 40 | 0.110–0.259 | 0.969–0.996 | 轴承沿圆周拉丝，平面叉架定向精磨，交叉装配发丝纹 |
| [象牙白粉末涂层](pbr/shipped/ivory_powder_coat/qa.json) | 160 × 160 | 0.380–0.639 | 0 | 熔融橘皮、凹处沉积与擦拭光泽 |
| [弹性体与 ABS](pbr/shipped/tactile_elastomer_and_abs/qa.json) | 50 × 50 | 0.678–0.878 | 0 | 指腹、护圈、软管用全强度微凹点；黑底和贴片分别以 0.26、0.18 倍法线和 0.46、0.47 倍粗糙度模拟硬塑料 |

`master/` 保存 sRGB 底色、切线空间 +Y 法线、16 位米制高度、局部 AO、粗糙度与金属度。AO 由最终高度在 35 mm 内沿八个方向估计。`game/` 中仅 `basecolor.png`、`normal.png`、`orm.png` 嵌入工作台；构建时核对 SHA-256。后两张按线性数据加载，ORM 的 R/G/B 分别绑定 AO、粗糙度、金属度，共用 UV0。首帧前解码，开启 mipmap 和设备支持的最大各向异性过滤。高度只用于烘焙，不改变网格或剖切结果。

UV 在几何上保留毫米，贴图按 `manifest.sizeM × 1000` 的倒数归一化。护筒周向闭合一圈，孔壁按深度展开；回转体按外周长和截面折线长度展开；盒体按面长加圆角弧长校正；圆柱的端面和侧壁分别按直径与周长换算。指腹球按赤道和经线定标，极点附近的经纬收敛属于球面展开的局限。静态索引网格计算切线，非索引挤出面和动态软管使用片元导数，软管重算弧长。测试逐三角形检查 UV，并在半拧后复查线缆。

## 交互与模型

- **运动仿真**：右侧可直接排入层转、X/Y/Z 翻面、随机打乱和自动复原。点击底部时间轴可定格观察。切换到零位、对捏、波浪或抓握会移走魔方，切回魔方预设恢复。自动复原使用当前会话的动作历史。
- **装配检视**：树和三维拾取联动；属性卡显示料号、尺寸、材料、质量、配合与前置件。可切换带边线着色、工业 PBR、传动透视与灰模，支持显隐和独显。
- **爆炸视图**：可选择定格或回零、整机或局部，滑块分五段控制紧固件、外壳、销轴、传动件和骨架。蓝图平铺按子总成顺序排列，单元格独立缩放，不能据此比较实物大小。
- **逐件拆装**：例如选中三瓣防撞护圈，按序解锁并拆下三颗螺栓和护圈；点击蓝图托盘、青色虚影或单步拼装即可复装。被锁零件的直接拆卸会显示前置件。大批量拆装保留首尾动画，中间步骤按依赖顺序快速执行。
- **工程检视**：剖面按三角网格与平面的交线成环、三角化封口并绘制 45° 斜纹，可排除紧固件和传动件。工程四视图在同一 WebGL 画布中绘制俯、正、右正交视图与透视视图；尺寸线锚定护筒、箍圈和台架的模型测点。

世界单位为毫米。基座 10 件、前臂 130 件、双轴腕 20 件、掌部 43 件、五指各 35 件、魔方 33 件。每指新增独立的掌侧固定耳座、外展短销和法兰轴承。魔方由 1 个轴芯、26 个外块和 6 件中心弹簧组件构成，彩色贴片随各自块体运动。27 个网格单元使用整数坐标和有向正交基；每拍只将选中的 9 个或全部 27 个单元交给转动枢轴，结束时重建四元数。五指按预定位、接触、拨转和回位求解，腕部、线轮与肌腱跟随姿态更新。

## 视觉复核

从 [实拍帧](refs/f_001.png) 选取护筒 `(81,154,79,197)`、橙箍 `(194,235,43,80)`、掌壳 `(516,346,34,19)`、台架 `(5,142,55,185)` 四个样区，单位为左上角像素坐标及宽高。`analyze` 给出护筒的紫粉、暖橙、钢蓝色簇；台架近白截断比例约 51.6%，仅参考色相。没有在生成器或离线工作台中使用参考图像素。

前三组分别用 `fit --profile generic --budget 12 --probe 160 --review 320 --size 512` 比较双光及备用种子。候选阶段护筒误差 0.2492 → 0.2352、橙箍 0.2862 → 0.2788、尼龙 0.2374 → 0.2177。样区小于复核视口，微米级高度与光泽属于设计假设。护筒保留较强云斑但减少亮痕；橙箍候选的局部误差反而升高，近看掉漆像等长短条，故改为断续的台肩损伤，并在整机光下单独调低面漆绿色分量。以上为选稿分数，不是人工调整后终稿的测量值。

复看 01、02、03、05、11，并将 02 半拧与 11 掠射微距的关节区域放大两倍。可见的双耳板与指骨侧面平行，银色法兰环与销头同心，铜索在耳板之间沿滑轮槽转向，未见侧歪、脱臼或脱槽。05 中销轴与轴承沿轴向分离，轨迹线指回孔位。台架可见细橘皮，护筒保留周向刀纹，橙箍有断续暗底和亮点，银色轴承与黑色指骨反射分明。01、11 纯黑像素均为 0，纯白分别为 2 和 590 个（微距约 0.028%）。工作台可选“材质微距”，实验室模式可调用 `setCameraPreset('pbr_macro')`。

| 截图 | 核对内容 |
| --- | --- |
| [01 实验室近景](captures/01_lab_clean_rubik_hero.png) | 托举姿态、虚化铝型材、20 路肌腱与波纹护套 |
| [02 顶层半拧](captures/02_rubik_twist_mid_turn.png) | `U`，9 块，−45° |
| [03 掌内换面](captures/03_rubik_inhand_tumble.png) | `X`，27 块，−45° |
| [04 装配检视](captures/04_cad_workbench_assembled.png) | 选中腕部法兰轴承，联动树、引线与属性 |
| [05 全局 55%](captures/05_exploded_forearm_and_hand_55.png) | 护筒后移，伺服线轮外露、轴承抽出 |
| [06 全局 100%](captures/06_exploded_full_100.png) | 全机展开与轴向轨迹 |
| [07 食指局部 96%](captures/07_subassembly_drum_or_finger_explode.png) | 其余总成保持原位 |
| [08 拆装托盘](captures/08_disassembly_tray_and_ghost.png) | 防撞圈虚影与四件托盘零件 |
| [09 工程剖面](captures/09_section_cut_drum_and_hand.png) | 斜纹断面与免剖传动件 |
| [10 工程四视图](captures/10_quad_orthographic_views.png) | 正交比例网格、毫米尺寸与透视图 |
| [11 掠射微距](captures/11_pbr_macro_grazing_closeup.png) | 橙箍破口、穿孔护筒、万向节、指节轴承、弹性指腹与魔方角块 |

## 复现与接口

本次使用 Node.js 22、`package.json` 中指定的依赖，以及已安装的 Playwright Chromium、NVIDIA Vulkan 驱动和 FFmpeg。已准备依赖的环境直接执行以下命令；新环境先安装项目依赖和 Chromium。`verify:gpu` 专门校验 RTX 5090；日常打开 HTML 无此型号限制。

```sh
npm test
npm run build
npm run verify:gpu
```

重烘材质时先加载 `scripts/env.sh`，再将 Node 24+ 放在 `PATH` 首位，保留短路径 `TMPDIR` 和 `PBR_BROWSER`。在项目根运行下列示例；`bundle` 要求全新输出目录。仅构建工作台时无需工具包，直接使用已交付的 `pbr/shipped/`。

```sh
project="$PWD/pbr/safety_orange_collar"
output="$PWD/pbr/rebuilt/safety_orange_collar"
(
  set -e
  cd "$PBR_ROOT"
  node src/cli.ts bake "$project" --size 512
  node src/cli.ts preview "$project" --suite game
  node src/cli.ts verify "$project"
  node src/cli.ts bundle "$project" --out "$output" --check-rebuild
)
```

十组 Node 测试均通过，包括原有七组运动、装配与材质测试，以及新增的三组机械专项测试。浏览器控制台可用以下步骤复现顶层半拧和缺件联锁。`stepSimulation` 会切入手动时钟，拆装接口支持 `await`。

```js
const cad = window.__CAD_APP__
cad.setManualClock(true)
cad.setMode('motion')
cad.resetCube(['R', 'U', "F'"])
cad.triggerCubeMove('U')
cad.stepSimulation(0.9)
console.log(cad.getCubeState(), cad.runDiagnostics())
cad.stepSimulation(0.9)
await cad.disassemblePart('index_pip_pin', { autoPrerequisites: true, instant: true })
cad.setMode('motion')
console.log(cad.triggerCubeMove('U'), cad.runDiagnostics().blocked)
await cad.assembleAll({ instant: true })
cad.setMotionPreset('auto')
cad.setManualClock(false)
```

`getBOMSummary()` 和 `getBOM()` 返回清单；`selectPart`、`setRenderStyle`、`setCleanLabView`、`setCameraPreset`、`setViewportLayout` 控制检视；`setExplode(0.96, 'SUB:finger_index')`、`setFlatLayCatalog(true)` 和 `setSection({enabled:true, axis:'z', offset_mm:2, excludeFasteners:true})` 控制工程模式。另有 `disassembleStep`、`disassembleAll`、`reassembleStep` 和 `setActuatorValue`。完整入口见 `src/app.js`。

## 适用边界

模型依照参考帧和工单尺寸程序化重建。质量、材质和部分尺寸是设计估值，图像为 WebGL 实时渲染。运动使用位置约束、双圆求交与指腹接触包络，尚未求解摩擦、真实肌腱力、柔性变形和整机连续碰撞。销孔残差衡量装配基准下的数值闭合，不代表制造精度，也不证明所有零件在任意拆装路径上都无干涉。
