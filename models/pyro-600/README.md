# PYRO–600 Pro · 对流烤炉机械实验室

直接用支持 WebGL 2 的浏览器打开 [dist/index.html](dist/index.html)。这个文件已内嵌脚本、字体和材质，可以单独复制到离线设备。先看 [六秒循环演示](captures/final/demo.gif) 或 [14 张视图总览](captures/final/contact-sheet.png)。

## 操作

1. 在热工实验室将炉门开到 70° 以上，再把烤架拉到 320 mm。观察中轨移动 160 mm、内轨移动 320 mm。选择热解模式后，关门且设定高于 300 °C 时锁止；降低设定后可再次开门。
2. 切换底栏的半剖、剥壳、透视和剖切，查看隔热层、风轮与双风路。拖动旋转、右键平移、滚轮缩放，双击零件聚焦。空格控制热模拟，`0` 适配视角，`R` 复位。
3. 按 `C` 进入 CAD 工作台，在右侧选择一个子总成，拖动爆炸滑块独立拆解。点击“返回整机”恢复全域。爆炸使用冷机闭门基准，回到 0% 后再调节工作姿态。
4. 在装配树搜索“导流罩”，尝试拆下它。工作台会指出需先拆的固定螺钉；按依赖顺序操作，可撤销或逆序装回。

## 复验

在工单预置的 Linux 工程环境中运行。`npm test` 会先重建 HTML；若重新构建，请按顺序重新生成证据。材质校验使用 Node 24 和 procedural-pbr 2.1.0，硬件验收要求 RTX 4080 SUPER。

```bash
source templates/env.sh
flock -w 1800 /tmp/autodl-gpu.lock npm run pbr:check
npm test
npm run audit
flock -w 1800 /tmp/autodl-gpu.lock npm run verify:phase1
flock -w 1800 /tmp/autodl-gpu.lock npm run verify:gpu
sha256sum dist/index.html captures/final/demo.gif
```

只核对已有交付物时，运行最后一行，与 [GPU 验收报告](captures/final/verification.json) 的 `sha256` 和 `gifSha256` 比对。重新生成材质时，先运行 `flock -w 1800 /tmp/autodl-gpu.lock npm run pbr`。

| 检查项 | 证据 |
| --- | --- |
| 384 个实例、191 个料号、8 个子总成 | [逐件 BOM](captures/audit/bom.json) · [接触与支承](captures/audit/support.json) |
| 装配、11 组同轴配合、5 个工况、9 域 1,460 个拆解采样 | [空间审计及 UV0](captures/audit/spatial.json) · [实际配置](captures/audit/profile.json) |
| 子总成卡片、拆装顺序、互锁和画面重放 | [交互记录](captures/final/interaction.json) · [铰链特写](captures/final/05-hinge.png) |
| 内嵌字体和 36 张材质母图 | [构建记录](captures/audit/bundle.json) · [材质参数与哈希](pbr/manifest.json) |

[接口与计算边界](docs/interfaces.md) 说明工单尺寸、参考机型和估算参数。热工读数用于观察趋势，不能据此判定实机触摸温度是否安全。空间审计结论限于已测姿态。
