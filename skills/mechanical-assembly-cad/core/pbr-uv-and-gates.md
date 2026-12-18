# 材质、验收与编排

## 物理纹理与交付源

采用 `procedural-pbr` v2.1：核实 `PBR_ROOT/package.json` 与 `PBR_NODE`（Node 24），运行 `selfcheck.mjs`，以真实 Hero/Macro 的同材质裁块、实际 `sizeM`、种子和参数范围反拟合。`src/cli.ts init <work>` 后将[生成器](../templates/pbr-generate.template.ts)复制为 `generate.ts`，在 `brief.json` 选数值 `params.family`（按 `families` 从 0 编号），`fit.json` 只放可变参数。用 `fit <work> --reference <image> --crop x,y,w,h --out <fit>` 保存源、报告、版本和无损母图，不仅交纹理。

生成器输出线性底色、粗糙度、金属度与米制高度，由 `bake.ts` 推导 normal 与 AO，六通道 `basecolor / normal / roughness / metallic / height / ao` 在干净临时目录逐字节重建并保存全部 6 张无损母图。运行时 Three.js 材质至少绑定完整五通道（`map + normalMap + roughnessMap + metalnessMap + aoMap`，`height` 已烘焙入 `normalMap`；需要额外视差/微浮雕时再挂 `bumpMap`/`displacementMap`）。仅底色用 sRGB。检查 `pbrFamiliesMin`、需要清漆时的 `clearcoatMin`、材质绑定、真实边缘反射与层次；深棚防金属死黑，浅棚防同色吞边。不要用一张照片代替可转动几何。

[Metric UV0 工具](../templates/check-metric-uv.mjs)：先把尺寸烘焙到毫米或将 `tileMm` 等比例换成几何单位。普通件 `applyMetricBoxUV0`，定向材质 `applyPrincipalAxisUV0` 用显式纹向或协方差主轴，投影到每个面，端面切换稳定正交基。必须接收返回的非索引几何；强弯曲件按局部路径分段传纹向。用 `auditSceneMetricUV0` 扫全部非零面积物理三角形，缺 UV、非有限或退化均阻断；`probeHostSurfaceOffset` 仅用于同一局部坐标的安装窗口。

## Three.js 六坑与性能

1. `smoothstep` 两端必须递增，反向用 `1.0 - smoothstep(lo,hi,x)`。
2. 共面贴花、阴影垫加 `polygonOffset` 防深度闪烁。
3. 镜像地面检查绕序，必要时 `DoubleSide`，别把背面剔除误判为丢件。
4. 非整数 `pow` 的底数钳至非负，先拦 NaN 再进 Bloom。
5. 剖切时同步 GTAO 法线材质和裁剪面，防残影。
6. `ffmpeg` 前用 `sharp` 统一每帧为等尺寸 `rgb24`，不得混 RGB/RGBA。

首帧 `compileAsync` 预热。记录真实 `renderer.info.render.calls`（`drawCalls`）、三角形和实测 `renderFps`；超过 `drawCallWarn` 先批次化重复静件为 `InstancedMesh`，保留逐实例 BOM、拾取、独立位姿与审计。弱设备按关 AO → 降 DPR → 降阴影分辨率 → 降图表频率渐退，不删实体。

## 离线门禁与两条验收轨

- 内嵌 JS、CSS、纹理和 WOFF2，转义脚本结束标记，按工单验字节预算（默认 10 MB）、零外链和控制台错误。聚合多语言、动态 BOM、单位、标点和告警文字，使用 [fontTools 与 GIF 工具](../templates/check-fonts-and-gif.mjs) 的 `checkFontCoverage` 合并所有嵌入字体 `cmap`，对 `missingChars` 执行 `--subset source.ttf supplement.woff2 文字`，重新打包后复查；等待 `document.fonts.ready` 不足以证明无缺字。
- 产品轨：[browser](../templates/browser.mjs) `--backend auto|vulkan|metal` 断言实际硬件，拒 SwiftShader；[verify-gpu](../templates/verify-gpu.mjs) 按域生成装配、反面、过程、终态、独立域、工作台、断面、四视图。`--shots shots.json` 可传 `[["macro",{"panels":[{"rect":[0,0,1280,720],"system":"drive","span":180}]}]]`，多面板的 `rect` 为左上宽高。人工复看 `contact-sheet.png`、节拍后 0.3 秒 `beats.png` 与 `transitions-200ms.png`；`--timeline` 读秒制 beats。检查遮挡、漂移、反射、工艺和标签，而非只数图片。
- 6 秒演示用 `seek(i/119)` 输出 120 帧 1024×576，20 fps；源首尾 RGB 相同且中间有运动，并建议将全部 120 帧实际运动输入与投影包络一并纳入空间审计（实测曾在第 3 帧 `door = 0.6%` 抓出隐蔽擦碰）。全片调色板后用 `verifyGifLoop` 反向解码，检查尺寸、120 帧、每帧 50 ms、无限循环和 `decodedFirstLastRgbEqual`，不可仅比较源 PNG。可选 60 fps H.264 与同时间轴 48 kHz 音效。
- 训练轨：显式 `--backend swiftshader`，启 WebGL2 后备；快速几何审计仍保留静态全量、负例和风险点。[零信任 Verifier](../references/verifier-and-fault-injection.md) 独立重算，不得将软件结果标为真 GPU。纯色背景用 `border_median`，非纯色、渐变或透视空间自动回退同相机可见性差分掩码（`visibilityDiffCoverage`：隐藏装配根重绘纯背景并逐像素差分）或独立实例 ID pass，绝不允许整份 `verification.json` 的前景覆盖率静默输出 `null` 或把背景纹理算作主体。

## 编排卫生

从项目根 `source templates/env.sh`，复用父级依赖；`.gitignore` 先排除 `.runtime/`、`node_modules/` 和状态文件。仅在获准提交时显式列出源码与交付文件，检查暂存清单，严禁全量暂存。`run-codex-task.sh <project> <profile> <order> [images...]` 从完整技能树启动，凭据仅交给子进程，禁回显、入提示和入库。GPU 验收用 `flock -w 1800 /tmp/autodl-gpu.lock` 串行；变更锁路径时所有并发作业须共用同一路径。`package.json` 的 `verify:gpu` 严禁直接硬写无重入保护的 `flock`（被外层启动器二次加锁会自死锁），须统一由外层加锁或在脚本内检查 `CAD_GPU_LOCKED=1` / 锁持有者是否为祖先 PID。

等待 `tmux` 会话真正退出并检查原子 `STATUS.json` 的 `state/codex_rc/verify_rc/finished`。对最终 HTML 独立复算 `offlineBytes` 与 SHA-256，必须与本次 `verification.json`、状态和交付文件一致。超时、缺证或哈希不符不得报完成；任何重建都使旧证据失效。
