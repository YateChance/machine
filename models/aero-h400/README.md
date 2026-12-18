# AERO H400 · 四叶单发涡轴直升机工作台

直接用支持 WebGL 2 的浏览器打开 `dist/index.html`。该文件内嵌 Three.js、样式、三份 WOFF2 和 36 张无损贴图，不需要 HTTP 服务。`captures/final/contact-sheet.png` 是终版 16 张硬件渲染图的索引，`captures/final/demo.gif` 是六秒开门与旋翼演示。阶段一证据保留在 `captures/phase1/`。

拖动旋转，右键拖动平移，滚轮缩放，单击拾取，双击对焦。`C` 切换实验室和 CAD，`F` 适配窗口，`G` 切换机匣透视，`X` 剖切，空格播放，`R` 复位。动力监测标题旁的设置按钮展开 N1、N2、相位及估算起转曲线。点击底部任一总成缩略图即可独立取出；再次点击或选“全机”退出。爆炸时停机并对齐维修零位，滑块归零后恢复先前输入。

右侧“座舱与检修”分别控制左右驾驶舱门和两侧后滑门。视口右上角的叠层按钮切换剥壳：只隐藏动力舱整流罩、尾轴检修盖及其附件，保留结构、门窗和座舱。独立取出时按实体所属域展示完整清单。浏览器控制台可调用：

```js
const app = window.__CAD_APP__
app.setStripShell(true)
app.setActuatorValue('leftDoor', 0.1)
app.setActuatorValue('rightDoor', 1)
app.setActuatorValue('slidingDoor', 1)
app.setStandaloneExplode('cockpit_interior', 0.65)
app.setStandaloneExplode(null, 0)
app.setTheme('light_study')
app.reset()
```

在 CAD 树搜索 `tail-shaft-2`，选中后拆下。尾桨保持断开时相位，反扭矩告警出现；装回恢复驱动。拆 `blade-root-0` 会提示先解除两枚承力螺栓。单件取出时先沿配合方向退开，再移入托盘，回装按相反顺序播放；选中已拆件可查看安装虚影。全域连续预览使用爆炸滑块。

## 复现

使用预置依赖。从工程根运行：

```bash
source templates/env.sh
flock -w 1800 /tmp/autodl-gpu.lock npm run pbr
npm test
flock -w 1800 /tmp/autodl-gpu.lock npm run verify:gpu
```

已有母图时跳过 `npm run pbr`。`npm test` 重新打包并用 Node 24 在干净目录重建、逐字节比较 36 张图。PBR 和浏览器命令共用可重入锁。终验要求 RTX 4080 SUPER / Vulkan，拒绝软件后端和与离线包哈希不符的空间报告。单项定位：

```bash
export CAD_PROFILE=aircraft-rotorcraft CAD_MODEL=src/model.js
node templates/spatial-audit.mjs --self-test
node templates/spatial-audit.mjs --model src/model.js
node templates/trace-sweep.mjs '.' all 0 100
FILTER='mast|uniball' DETAIL='mast/uniball' node templates/inspect-spatial.mjs all 0 .4 1
```

## 基准与证据

| 文件 | 内容 |
|---|---|
| `docs/phase1-basis.md` | 参考资料、四张微距裁块、尺寸链和假设 |
| `docs/phase2-basis.md` | 造型依据、座舱接口、双重归属、退避顺序和核验边界 |
| `profiles/aircraft-rotorcraft.json`、`dist/profile.json` | v4 原始包及解析结果。将 rotor、swashplate、fuselage 的原始精度分别绑定至主旋翼、操纵、承力结构；暗棚默认，可切换浅棚 |
| `dist/bom.json` | 693 个实例、354 个料号；包含 146 件蒙皮及整流组件和 63 件座舱内饰，记录独立路径 `path` 和整机路径 `globalPath` |
| `dist/mechanics.json` | 361 个相位点、2,880 个极值组合；实测球心、杆长、下盘扭转及固定静子残差 |
| `dist/spatial-audit.json` | 669,488 个物理三角形；接地鞋高度、支撑树、22 组同轴插接副、十域采样、46 个运动姿态和逐帧演示检查 |
| `pbr/`、`dist/pbr-verification.json` | 2.1.0 生成器、裁块位置、尺寸、种子、参数、拟合报告、母图与重建哈希 |
| `captures/final/verification.json` | 硬件、绘制调用、场景重放、字体、纹理、GIF 反向解码、离线包及各图的 SHA-256。渲染三角形数包含阴影与透射通道 |

空间审计未禁用碰撞对。整机及九个独立域各走 100 个等分区间，另加初开和路径转折点，共 1,539 个爆炸姿态。装配态按地面单连通策略检查，八块耐磨鞋均位于 y=0。最小末态间隙 6.495 mm。结果适用于所测的装配态、运动极值及停机维修轨迹；原位局部拆解用于查看，未对任意多输入轨迹进行连续碰撞证明。

本阶段按概念构型演示机械因果关系。质量按名义密度和网格体积估算；柔性导管、混控、单向离合、齿廓和气动读数是简化模型。没有经标定的力矩负载谱、全机油压网络、材料强度、液压瞬态或适航数据。工作台中的起转曲线是归一化估算，非发动机试车记录。
