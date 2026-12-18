# APEX-F1R · Phase 2

用支持 WebGL2 的桌面浏览器直接打开 `dist/index.html`。脚本、字形和材质已内嵌，不需要服务器、网络或模型加载器。默认是暗棚装配视图。

「展厅 / 平铺套件 / 动态」使用同一套 557 件实体。点「外壳」查看 V6、斜置散热器和悬挂；「运动视图」中可以调外壳不透明度、升起前盖、设定 DRS 开度。点「平铺套件」把板件和机械模块放入 25 个独立槽位；点「展厅」沿原路装回。`captures/final/demo.gif` 是同一离线页的六秒闭环演示。

## 检查装配

- 左键拖动旋转，右键拖动平移，滚轮缩放。点选零件查看材料、料号、包围尺寸和已定义的前置件。右下菜单有前悬、驾驶舱和动力总成机位。
- `C` 打开或关闭目录。搜索 `FL-rotor` 可定位左前制动盘；隐藏「车轮与轮毂」可观察盘、卡钳和立柱。目录支持导出 JSON 物料表。`H` 隐藏界面，`R` 归位，`Esc` 退出净图并取消选择。
- 「爆炸视图」可拖动进度或往返播放；目录行右侧独显按钮可隔离总成。试拆左前轮时先拆 `FL-lock`，再拆轮胎和轮辋。拆出零件后运动输入锁止，可撤销或全部装回。
- 「运动视图」控制内轮转向角、共模悬挂跳动与轮转；图中两侧显示各自舵角，中间显示齿条位移。底栏切换真实材质、灰模、斑马纹、红蜡、玻璃透视、三轴剖切和四视图。

## 基准与范围

`ground-vehicle`，右手毫米制，+X 车左，+Y 向上，+Z 车头，地面 Y=0。名义轴距 3600 mm，轮距 1620/1580 mm。14 个子总成，24 对声明的真孔插装副。保留 P1 的 284 个实例，新增 `bodywork_aero`、`front_wing`、`rear_wing_drs`、`wheels_finish`。翼型、液压、电子和传动 Trait 的适用范围与设计估算见 `INTERFACES.md`。

这是工程展示模型。新增外形和安装尺寸根据参考图与既有底盘包络设计，未取得可核验的原厂维修尺寸。V6、涡轮和变速箱展示外部结构、排气与安装关系，不模拟燃烧、混动能量流或内部换挡。弹簧与连杆按解析几何求位姿，不代表实测弹性、轮胎变形或车辆动力学。未给出材料密度和实测质量，BOM 的 `massKg` 保留为空值。斑马纹可检查高光走向，不能替代数学 G2 认证。

单件拆装为带依赖检查的分解终位预览。审计覆盖整车、独显总成、Kit 及演示帧；没有验证任意单件取出顺序或同一制造件内所有子网格彼此的间隙。结果是离散检测，不构成连续无碰撞或承载认证。整车按单一接地连通图检查，平铺时按独立接地总成检查，接触容差、内缩与接地面不变。静帧使用多重采样与屏幕空间遮蔽；运动视图关掉遮蔽、每三帧刷新阴影，保持全部物理实体。

## 复验

在预置依赖的项目根目录执行。建模和审计使用 Node 22，纹理再生使用环境脚本指定的 Node 24 和 procedural-pbr。GPU 命令经 `scripts/locked.sh` 串行，外层已持有约定锁时应设置 `CAD_GPU_LOCKED=1`，不要重复加锁。

```bash
source templates/env.sh
export CAD_PROFILE=ground-vehicle CAD_MODEL=src/model.js
node templates/spatial-audit.mjs --self-test --profile "$CAD_PROFILE"
npm run build
npm test
npm run audit
npm run verify:gpu
```

`npm run build` 用 manifold-3d 烘焙孔槽，用 fontTools 核对离线字体并内嵌 WebP。重做纹理时先运行 `npm run pbr -- --rebuild-check`，生成九组 512² 六通道材质，另在干净目录逐字节重建。`npm test` 运行工具自检、机械回归与空间验收；只复用物理源文件、模板和 Profile 摘要匹配的空间报告。`npm run audit` 强制重新执行整车、各域 101 点、路径拐点、Kit 152 点、九组转向 × 跳动和演示 120 帧的检查。`npm run verify:gpu` 重建页面，在硬件浏览器中复核界面、渲染和性能，再用 ffmpeg 和 sharp 编码并反解 GIF。重建之后请重新取证。

`window.__CAD_DEBUG__` 与 `window.__CAD_APP__` 指向同一场景；等待 `ready` 后可用：

```js
const cad = window.__CAD_DEBUG__
cad.setShowcaseMode('kit', 0)
cad.setShowcaseMode('studio', 0)
cad.setBodyworkOpacity(.22)
cad.setKinematics({drsOpen: 38, vanityOpen: .8})
cad.reset()
cad.setCameraPreset('suspension')
cad.setKinematics({steerAngle: 20, rideHeight: 18, wheelSpin: Math.PI})
cad.reset()
cad.setStandaloneExplode('brakes_uprights', 0.65)
cad.setRenderStyle('clay')
cad.setStandaloneExplode(null, 0)
cad.setTheme('light_study')
cad.setCamera({azimuth: 48, elevation: 21, target: [0, 320, 330], height: 3450})
```

`steerAngle` 和 `drsOpen` 用度，`rideHeight` 用毫米，`wheelSpin` 用连续弧度。`vanityOpen`、`bodyworkOpacity`、`setExplode`、`setStandaloneExplode` 和 `seek` 的进度均为 0–1。`setShowcaseMode(name, durationMs)` 默认时长 1700 毫秒，传 0 直接定位。装配视图下 `seek(i/119)` 重放交付动画；运动、爆炸视图各有独立演示。`setLabView(true,true)` 只隐藏界面。

## 证据目录 `captures/final/`

- `verification.json`：GPU、HTML 与 GIF 摘要、字体、外部请求、操作断言、逐图相机和可见集。`triangles` 为含阴影与后处理的提交数，`physicalTriangles` 为含实例展开的实体三角形数。`renderFps` 是运动视图的硬件实测值；`fps` 是 GIF 帧率。
- `contact-sheet.png`、`turntable_pbr_sheet.png`、`turntable_clay_sheet.png`：近摄及八方位对照。制动盘近摄为消除遮挡而隐藏轮组与左前短轴；前悬挂近摄隐藏外壳。审计不排除这些实体。
- `kit-spatial.json`、`kit_flatlay_pbr.png`、`kit_flatlay_clay.png`：槽位、支撑和过渡采样；`timeline.json`、`motion-sheet.png`：逐帧状态和节拍。历史证据保存在 `captures/phase1/`。
- `spatial.json`、`spatial-audit.json`、`trace-sweep.json`：支撑图、几何完整性、UV、板面法线、路径、孔销与极限位置。`mechanics.tap` 为测试记录，`bom.json` 来自离线页的真实实例。
