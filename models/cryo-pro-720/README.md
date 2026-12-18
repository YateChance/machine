# CRYO–PRO 720 制冷工程实验室

用支持 WebGL 2 的浏览器直接打开 [dist/index.html](dist/index.html)。脚本、着色器、36 张材质母图和中文字体均在文件内，无需服务器。场景采用毫米、右手系、Y 向上，关门外包络为宽 912 × 深 760 × 高 1785 mm。装配树包含 405 个实例、239 个料号和 8 个独立域。

## 操作

- 左键拖动旋转，右键平移，滚轮缩放。`C` 切换 CAD 工作台，`F` 隐藏或显示界面，`X` 剖切，`R` 复位，空格运行或停止机构。导览可随时打断。
- 从「整机总览」进入「压缩机舱」，拖动曲轴观察活塞和连杆，或以 1:45 慢放。选择「制冷循环」可调转速、环境温度、三通阀位、风门与化霜；灰色压焓图表示循环停止。
- 在「门体机构」中单独开合左右门。左门前 25° 带动中梁；双门均开至 98° 才可拉出果蔬盒。抽屉伸出量和载荷会改变倾覆裕度估算。
- 点右侧任意子总成卡片独立取出，拖动爆炸进度拆分，再次点击退出。CAD 树可搜索中文名、料号或 ID，并进行隐藏、独显、逐件拆卸和逆序复装。断开变频板或冷媒回路后运行机构会停机。
- 页内接口为 `window.__CAD_APP__`。例如 `setStandaloneExplode('compressor_bay', 0.8)`、`setStandaloneExplode(null, 0)`、`setStripShell(true)`、`setMode('quad')`、`setTheme('light_study')`、`seek(0.5)`。导览参数为归一化时间，曲轴角为弧度，其余输入见 `src/kin.js`。

## 交付和复验

[六秒演示](captures/final/demo.gif) · [14 视图总览](captures/final/contact-sheet.png) · [GPU 实测](captures/final/verification.json) · [装配和故障注入](captures/audit/mechanics.json) · [九域扫查](captures/audit/sweep-summary.json) · [BOM](dist/bom.json) · [工程假设与未覆盖项](docs/engineering.md)

在预置工程环境中从根目录执行。`npm test` 自动重建离线页，并调用 v4 模板审计与 Node 24 材质重建；修改源码或纹理后，应依次重跑测试和两次 GPU 取证。

```bash
source templates/env.sh
node templates/spatial-audit.mjs --self-test --profile appliance-thermal
node --test templates/verify-mechanics.test.mjs
flock -w 1800 /tmp/autodl-gpu.lock npm test
flock -w 1800 /tmp/autodl-gpu.lock npm run verify:phase1
flock -w 1800 /tmp/autodl-gpu.lock npm run verify:gpu
node scripts/acceptance.mjs
```

仅当需要从两张参考图重新拟合材质时，先执行 `flock -w 1800 /tmp/autodl-gpu.lock npm run pbr`。源参数、拟合报告和母图位于 `pbr/<材质名>/`。对局部路径定位可执行 `node scripts/sweep.mjs 3 100`（编号 0–7，3 为双门）或 `node scripts/probe.mjs 0 initial full 1`。

取证按 `appliance-thermal` 4.0 执行，解析配置见 `captures/audit/profile.json`。额外约束是 3 mm 终态间隙和暗棚背景。验证覆盖规定的离散轨迹；热工和载荷读数是设计估算。详细依据见工程说明。
