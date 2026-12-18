# AEGIS–M2A · 全车装配台

直接用支持 WebGL2 的浏览器打开 [dist/index.html](dist/index.html)，无需服务器。模型、中文字体与 36 张纹理均内嵌。查看 [终版联系表](captures/final/contact-sheet.png)、[六秒循环演示](captures/final/demo.gif) 和 [阶段二接口说明](docs/phase2.md)。

拖动旋转，右键或 Shift 拖动平移，滚轮缩放。点底部任一总成卡片进入独立视图，再点同一卡或「整机」返回。滑块控制分解；点击曲线可调整后坐或悬架。运动参数使用 m/s、角度和百分比，JavaScript 接口使用 m/s、弧度和 0–1 归一量。速度非零时播放行走，速度和差速均为零时播放循环导览。

|快捷键|操作|
|---|---|
|`C`|切换实验室和 CAD。树中可搜索名称、料号或实例 ID；选中零件后可查看前置件、拆卸、装回或撤销。|
|`4` / `F`|四视图 / 适配取景。|
|`G` / `X`|玻璃透视 / 切换剖面。点击轴名切换 X、Y、Z。|
|`S`|在整车视图剥离侧裙、楔甲及可卸护板，再按一次恢复。要查看铰链运动而非隐藏外板，请使用「运动参数 → 重型侧裙」。|
|`Space` / `R`|播放、暂停 / 复位。|

## 验收与复现

运行环境使用工程根的 Node ESM 依赖、`templates/env.sh` 探测到的 Node 24、FontTools、Chromium 和 FFmpeg。`npm run pbr` 使用 procedural-pbr 2.1.0 重拟合；常规验证用已交付生成源码，不需重拟合。PBR、母图重建及浏览器命令共用可重入锁，父进程已持锁时不再等待第二把锁。

```bash
source templates/env.sh
node templates/spatial-audit.mjs --self-test --profile ground-vehicle
npm test
npm run audit
flock -w 1800 /tmp/autodl-gpu.lock npm run verify:gpu
```

`npm test` 构建离线页，运行机械、拆装、跨域随动、回放、UV0、字体与材质重建测试。`npm run audit` 测整机及九个独立域。`verify:gpu` 按源码签名更新过期证据，实点卡片、验证断链和逆序、检查离线访问、录制并反向解码 GIF。`npm run verify:phase1` 对当前版本的核心七组重新取景，另存 `captures/phase1-recheck/`，不会覆盖原始阶段一档案。

|交付物|测量结果|
|---|---|
|[空间报告](captures/final/spatial.json)|904 个实体、308 个料号、2,341 个物理网格；1,165 条接触边，42 个接地根，123 组同轴副，无穿模、悬空或豁免。|
|[路径与工况](captures/final/spatial.json)|10 域各 100 等分，含两端和加密共 1,083 次采样，另有 88 组姿态。整机终态最小间隙 5 mm，履带最大销距残差约 9.48×10⁻¹⁰ mm。|
|[硬件报告](captures/final/verification.json)|硬件字符串、实测绘制次数、三角形、帧率、缩略图像素数、截图参数及 GIF 首尾比对。绘制量包含阴影和后处理。|
|[构建清单](dist/build.json)|离线包字节数、SHA-256、源签名及嵌入字体的联合字符覆盖。|

## 口径和边界

采用 `ground-vehicle` v4.0 履带支路，叠加 `tracked-drivetrain`、`turret-gimbal`、`fluid-hydraulic`、`gear-train`、`thermal-loop`、`electronics-harness`。原始参考与接口见 [阶段一说明](docs/phase1.md)。含防泥板、裙甲和天线的装配外廓长 10,308.5、宽 4,160、高 3,774 mm。阶段一原有 703 件；阶段二增加装甲组 136 件、观瞄与乘员组 65 件。每侧 52 节履带的链板、可换双胶垫与贯穿销分别登记，未为压缩总数合并为履带条。

这是运动和装配展示模型。压力曲线为归一示意，质量由几何和估计密度得到。动力包、线束、旋转接头和减振器展示外部结构与运动关系，不计算燃烧、热流、油压、弹道、装甲效能或材料强度。地形波输入驱动摆臂，履带下支采用平地基准，不求轮地弹性接触。空间通过范围为装配态、规定分解采样和所列组合姿态，不等于连续扫掠证明，也不覆盖任意手动拆件排列。
