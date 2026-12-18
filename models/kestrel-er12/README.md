# KESTREL-ER12 · Phase 2

双击 `dist/index.html`，使用支持 WebGL 2 和 ES2022 的浏览器。单文件内含 Three.js、几何、六类材质与子集字体，无需本地服务器。直接查看演示可打开 `captures/final/demo.gif`。模型是基于参考图的虚构陈列道具，运动是展示动画，不包含可用的发射机构或光学测量功能。图像依据、估算和基准见 `DESIGN.md`。

## 查看

- 左键拖动旋转，右键或 Shift 拖动平移，滚轮或双指缩放。双击模型表面将镜头定位到距命中点 100 mm 处。
- 底栏依次为复位、相机、材质、独立查看、分解、运动、切换灯光、全屏。`R` 复位，`C` 打开或关闭总成面板，`H` 隐藏或显示界面，`Esc` 退出面板。
- 先选择单个总成，再打开分解滑杆，可单独检查该总成。整机分解先让展示运动退回零位。分解中拒绝新的运动输入；手动退回装配态后即可继续。
- 运动控制包含前后镜盖 0–115°（默认 105°）、变焦环 0–95°、托板 0–18 mm、滑块 0–55 mm、电池下移 0–90 mm、两脚架折叠 0–90° 和控制片行程 0–1。播放按钮运行与 GIF 相同的 6 秒时间轴。拖动或滚轮可中断播放。
- 镜片是带镀膜反射的多层曲面，变焦环表现外观运动，不推算真实倍率。支腿和外置弹簧共享两端锚点，不模拟真实弹簧力、磨损或刚体动力学。

## 离线交付

- `dist/bom.json`：14 个总成、384 个实例。局部包围盒和位移以 mm 计，`path` 为 `[开始进度, 结束进度, ΔX, ΔY, ΔZ]` 的平滑分段偏移，`isolatedPath` 为紧固件隔离路径；整机抬升由 `src/assembly.js` 计算。`mates` 取装配态三角形邻接，`blockedBy` 记录展示依赖。`massG` 按道具实心体积及假定密度估算，不是称重数据。
- `captures/final/`：`hero_*.png` 四态，`turntable_*_sheet.png` 八方位双态，`macro_sheet_*.png` 八组微距双态，`exploded_*.png` 分解视图，`motion_sheet.png` 影片抽帧。`timeline.json` 保存 120 帧实际输入、投影包络及 RGB 散列。
- `captures/final/spatial.json`：闭壳、UV、平板、支撑、全域及独立域抽样、运动和反例。`verification.json`：浏览器硬件、计数、镜距、截图、交互、帧率与离线包散列。`triangles` 含阴影、透射和合成，`modelTriangles` 为实体三角形数；`renderFps` 为浏览器样本，`fps` 为 GIF 帧率。`captures/phase1/` 仅留作旧版对照。
- `pbr/manifest.json`：`procedural-pbr` 2.1.0、采样区域、参数、种子和哈希。`pbr/*/master/` 保留 512² 六通道 PNG，32 mm 平铺。底色与粗糙度基准为美术估算，用参考裁块亮度离散度校准颗粒幅度，不是实测 BRDF 或多视角反演。16 位高度经工具生成法线和 AO；运行时嵌入底色、法线及 ORM WebP，仅底色用 sRGB。`dist/manifest.json` 含分项字节与字体覆盖。

## 复验

项目使用预置 Node 22+、Node 24（材质工具）、Playwright Chromium、fontTools、ffmpeg 和 Vulkan 驱动。在项目根执行：

```bash
source templates/env.sh
npm run pbr
npm test
npm run build
npm run verify:gpu
sha256sum dist/index.html captures/final/demo.gif
wc -c dist/index.html captures/final/demo.gif
```

`npm run pbr` 自动进行双目录 `--rebuild-check`。已交付烘焙结果，仅构建时可跳过此步。更改几何、运动或审计代码后需重跑测试，重打包后需重跑 GPU 验收。`scripts/gpu.sh` 处理材质和渲染任务的单卡互斥和外层已持锁的情况。验收不降级至软件渲染。若只需要定位问题：

```bash
export CAD_PROFILE=mech-weapon-gear CAD_MODEL=src/model.js
node templates/spatial-audit.mjs --profile "$CAD_PROFILE" --model "$CAD_MODEL"
node templates/trace-sweep.mjs '.' all 0 100
DETAIL='saddle-0/buffer-frame,saddle-1/shield' node templates/inspect-spatial.mjs all 0
```

采用 `profiles/mech-weapon-gear.json` 与 `profiles/phase2.json`，不放宽容差。测试覆盖装配态、整机 323 个进度点、14 个独立总成、18 对同轴插接、38 个运动组合、120 帧展示姿态和故障注入。包含堵槽、移开镜座、偏心、超程及随机顺序回放检查。全域及独立域离散扫掠不是连续无碰撞证明；独立拆出时不要求接地。微距核验相机到指定目标的距离，不等同最近表面距离。

## 控制台

`window.__CAD_DEBUG__` 和 `window.__CAD_APP__` 指向同一实例。`ready` 为真后可调用：

```js
const exhibit = window.__CAD_APP__
exhibit.setCameraPreset('scope_rail')
exhibit.setRenderStyle('clay')
exhibit.setTheme('light_study')
exhibit.setCamera({target:[509.55,226,12.1],azimuth:12,elevation:7,distance:100,fov:40})
exhibit.setCameraPreset('hero')
exhibit.setKinematics({scopeCapsOpen:45,cheekRiser:12,zoomRing:55,boltCycle:32,magDrop:45,bipodDeploy:60,triggerPull:0.5})
exhibit.setExplode(1)
exhibit.setStandaloneExplode('optical_scope',0.9)
exhibit.seek(.82)
exhibit.reset()
```

相机预设：`hero`、`side`、`reverse`、`scope_rail`、`lens`、`stock`、`grip`、`coils`、`picatinny`、`receiver`、`muzzle`、`bipod`、`exploded`。材质：`pbr_clean`、`clay`、`zebra`、`matcap`。棚景：`dark_lab`、`light_study`。
