# FOUNDRY · HERO-PROPS-10 / Phase 2

直接在支持 WebGL2 的浏览器打开 `dist/index.html`。字体、材质、Three.js 和 Manifold WASM 都在这一个文件内，不需要服务器。默认暗棚双排陈列：后排六件工业道具，前排四件奇幻道具。模型上没有文字或商标。交付图与六秒循环 GIF 在 `captures/final/`；`captures/phase1/` 仅为第一阶段存档。

## 操作

- 选择底部卡片或双击场景中的道具，独立居中检视；`Esc` 返回陈列。拖动旋转、右键拖动平移、滚轮或双指缩放。`R` 复位视角、空格转台、`H` 隐藏或恢复界面。
- 左下切换全部、工业或奇幻组。右上播放按钮启动或暂停导览：陈列 → 阀门 → 宝箱 → 霓虹售货机 → 陈列。操作视图即可接管。导览和 GIF 共用 `src/timeline.json`、`src/film.js` 和 `seek(t)`，其中 `t` 为 0–1 的归一化时间。
- 顶栏切换 PBR、灰模、斑马纹、MatCap 及深浅环境。坐标轴圆点切换正、侧、顶视角。单件聚焦按钮进入 217 mm 特写。
- 独立爆炸只作用于选中道具。爆炸和机构运动互斥：切换时先还原另一状态。钢箱另有提手翻转按钮。配电箱的两条竖向线管仅连接本件底座与箱体。

```js
const app = window.__CAD_DEBUG__
app.setActiveProp('ammo_crate')
app.setKinematics({lidAngle: 95, handleAngle: 90})
app.setExplode(0.7)
app.setCameraPreset('macro')
app.setRenderStyle('clay')
app.setActiveProp('fantasy')
app.setActiveProp('treasure_chest')
app.setActuatorValue('chestLidAngle', 85)
app.setActiveProp('lineup')
app.setRenderStyle('pbr_clean')
```

`window.__CAD_APP__` 指向同一实例。`getState()`、`getBOM()`、`getBOMSummary()`、`runDiagnostics()` 返回实时数据。`setCamera` 接收 `{position, target, fov}` 或 `{center, azimuth, elevation, distanceMm}`。角度输入为度；场景为右手系、Y 向上、Z 指向检修面，长度为毫米，`unitToMm = 1`。

## BOM 与范围

| ID | 件数 | 可观察结构 |
|---|---:|---|
| `vending_machine` | 79 | 双光色灯管、玻璃与胶条、五层斜架、30 罐、翻板 0–64°、双波纹线管 |
| `streetlamp` | 40 | 八角底座、收分槽柱、锻铁卷草、六面灯罩、灯座、灯丝及尖顶 |
| `ammo_crate` | 30 | 两套卷筒合页和搭扣、箱盖 0–95°、提手 0–90°、密封圈及包角 |
| `oil_drum` | 11 | 滚压桶壁、两组滚筋、上下卷边、两种螺纹塞与密封圈 |
| `junction_box` | 60 | 立柱、双管抱箍、箱门 0–110°、凸轮、DIN 导轨、断路器和跳线 |
| `pipe_manifold` | 144 | 三组八孔法兰、阀盖、五辐手轮 0–720°、8 mm 升程、几何表盘和两根旁通管 |
| `oak_barrel` | 86 | 开槽托架、20 块弧板、双面各 9 拼板、四道箍带与 32 颗铆钉、黄铜龙头 `spigotTurn` 0–90° |
| `treasure_chest` | 96 | 绒布衬底、侧提环、12 块拱板、四道弧带、双合页、搭扣与独立锁鼻和挂锁 |
| `camp_tent` | 43 | 四只铁靴、交叉木柱、闭壳篷布、系带门帘、四条拉绳与四根地钉、六角提灯 |
| `tavern_table_set` | 49 | 七拼桌面、车削柱与四枚盲榫、穿榫凳、五臂烛台和独立短蜡烛 |

共 638 个独立登记件（保留工业组 364 件，新增 274 件）。以可分离件而非网格计数，固定包边、流蜡、焊缝和部分铆接件随母件。浏览器按几何与材质合批，保留独立位姿和实例 ID。宝箱 `chestLidAngle` 是 0–85° 的分段控制输入：0–7 先松开搭扣，7–85 映射到实际盖角 0–85°；开盖时锁具由搭扣携带，爆炸时可分离。未模拟锁芯内部传动、流体、电气、织物动力学或承载强度，不是生产图纸。

主包为 `profiles/hero-prop-kit.json` v4.5；工单将默认浅棚改为暗棚，空间阈值不变。采用 `hero-prop-showcase`、`joinery-fastener`、`electronics-harness`、`sheet-metal-enclosure`、`cyber-neon-optics`、`manifold-boolean`。设计依据与接口见 `refs/design.md`。`src/kin.js` 求姿态，`src/model.js` 保有同一实体注册表，`src/parts/` 为十件的独立工厂和共用曲面工具。

## 复验

使用预置 Node 22+、依赖、Chromium、Vulkan、FFmpeg 和字体环境。在项目根依次执行：

```bash
source templates/env.sh
npm run pbr -- --rebuild-check
npm run build
npm test
npm run verify:gpu
node templates/check-fonts-and-gif.mjs --gif captures/final/demo.gif
sha256sum dist/index.html
```

七套 512²–1024² 六通道无损母图已随工程提供，未改材质时可跳过第一条 npm 命令。`npm run pbr` 使用 Node 24 和 procedural-pbr 2.1，执行自检与第二次临时目录逐字节重建。`materials/generate.ts` 以参考裁块的明暗对比估计纹理强度，叠加确定性橡木、铸铁与织纹。参数、物理尺度、种子和哈希见 `materials/manifest.json`；交付 HTML 内嵌 WebP 底色、法线、ORM。`scripts/locked.sh` 在未持锁时为烘焙和截图获取 GPU 互斥锁。

- `captures/final/spatial.json`：全域和十个独立域各 101 点 `trace-sweep`，另测初开、退销、机构极值、复位、故障注入、UV 和闭壳。影片 120 帧按机构输入去重计检，`sampledAt` 指向同姿态首帧。11 个域的碰撞、豁免、悬空及爆炸碰撞均为零，陈列时 45 对世界 AABB 的最小间隔约 375.10 mm。离散数值检查不证明任意连续时刻无碰撞。平板畸变仅取平面窗口。
- `captures/final/verification.json`：硬件、离线字节、SHA-256、网络与错误、双态截图和证据哈希。`renderFps` 为全景 1280×720 旋转预热后 72 帧实测，`fps` 为 GIF 固定帧率。`drawCalls` 和 `triangles` 为主渲染含阴影计数，`physicalTriangles` 是物理实体的三角形数，`meshes` 是展示批次对应的网格数。
- `workbench.png`、`lineup_*.png`、`group_*.png`、`sheet_all10_*.png`、`sheet_macros_*.png`：界面、四态陈列、分组与双态拼图。`macro_*.png` 为 205/225 mm 特写。`inspection/` 含八方位双态图集、机构终点、爆炸图、浅棚和移动端视图。`bom.json` 可查料号、路径、材料和从属关系。
- `demo.gif`、`film.json`、`beats.png`、`transitions-200ms.png`：1024×576，120 帧，20 fps。每帧 RGB24 源哈希和相机存于 `film.json`，使用全片调色板，再用 Sharp 解码比对首末帧。

改动几何后重新执行完整复验；仅改外观或交互后也需重建 HTML 并重跑硬件验收，不能沿用旧文件哈希。
