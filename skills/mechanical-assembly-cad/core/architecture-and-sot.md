# 单真源与可检查场景

## 尺度和职责

在项目记录右手系、世界向上方向、原点、零位、正转、重力与时间单位。一个场景只有一种长度单位；`unitToMm` 在审计入口乘一次，渲染使用场景单位，材料密度、惯性与动力学转 SI。记录实测、推导和估算的来源，不把灯光、阴影或标尺当承力件。

| 模块 | 输入 → 输出 | 不得发生 |
|---|---|---|
| `src/kin.js` | 尺寸链、连续输入、锁止/断链状态 → `solveKinematics(input)` 的局部位姿、铰点、导数、物理读数和残差 | 零 Three.js 依赖；不读 DOM、帧率、相机或上一帧矩阵 |
| `src/parts/`、`src/model.js` | 工艺截面、基准、BOM → `createModel()`、`update(kin, options)` | 不用手写关键帧替代传动，不在几何工厂重复求解 |
| `studio`、`viewports`、`workbench` | 同一求解快照 → 网格、标尺、2D 曲线、字幕和拾取 | 显隐、剖切、选择不得改变刚体真值 |
| `film`、`live` | 时间轴与事件 → 纯 `render(t)`、可重放输入、视角与音效时码 | 不用 `Date.now()`、`Math.random()` 或增量积分决定可重放画面 |

连续角保留圈数，显示时才取模。固定种子预计算积分量和刚体快照，写入只读时间表；画面只插值。随机顺序调用 `seek(.8) → seek(.1) → seek(.8)`，对比世界矩阵、曲线、像素和音效事件。导览和离线片共用 `timeline.json`；区分归一化时间与秒，闭环包含同一零位。

## BOM、基准与 Dual-Mode Ownership（双重归属）

每个可独立制造或拆卸的实例注册一次：`instanceId` 唯一，`partNumber` 可重复，名称、材料、尺寸、质量及来源、`subassemblyId`、配合、基准、`blockedBy`、`drives`、爆炸路径均可追踪。数量由实例聚合；不将同一实体的筋、孔、网格面或绘制批次算新件。非实体辅助线与虚影明确标记并分树，禁止嵌套登记同一批物理网格。

区分 `object`（整体退避/拆装位移）与 `frame`（母体基准和运动），挂实际 `Mesh`。对斜面先在局部窗口取 `max(p·n)`，切向正交化，`yAcross = n × xSlope` 建右手基，按止推栈逐层累计厚度、间隙与锁止面。孔轴和退避方向用同一基准；旋转后的局部偏移先转到父空间。不要以世界高度猜安装面。

跨域件独立取出归属 A（`subassemblyId`），整机运动/爆炸跟随 B（`followId`）。记录 `rest = inverse(B_world0) * part_world0`，工作态 `part_world = B_world(t) * rest * localMotion(t)`，再乘逆父矩阵回写局部。独立态以 A 的隔离基准和专用路径求解，不继承 B 的退避；切换时从静止基准重算，不累加偏移。测试 A 可见一次、B 取出不重复、全局跟随、归零无漂移；使随动图无环。

## 脚本契约

从模型模块导出 `exportAuditScene()`，返回活对象而非 JSON：`{root, parts, registry, coaxialInsertPairs, unitToMm, externalSubassemblies, pose({input,standalone,explode})}`。`registry` 是由实例 ID 到真实记录的 Map；`pose` 同步更新，无随机副作用，`root.updateMatrixWorld(true)` 后即可采样。静态模型不应伪造可动路径。

标准接法：`import {exportAuditScene as adapt} from '../templates/audit-adapter.mjs'`，再 `export const exportAuditScene = () => adapt(createModel(), solveKinematics)`。旧工程也可仅导出 `createModel()` 与同目录 `kin.js` 的 `solveKinematics`。适配器核对重复 ID、根节点绑定、作用域和单位，绝不从项目自报的接触表推导通过。实例化绘制要保留逐实例变换、拾取 ID 与物理记录；审计同一批次中的独立件时先逐件解包，不能只交一个聚合件。

浏览器 `window.__CAD_APP__` 暴露 `ready, scene, camera, renderer, studio, model, getState(), getBOM(), getBOMSummary(), runDiagnostics(), reset(), seek(t), preview(view,input)` 及[交互接口](interaction-and-ui.md)。`ready` 在字体、材质和首帧完成后置真。`scene` 必须绑定当前画布，`model.parts` 指向同一可见实体；外部可直接改变 `visible` 并 `studio.draw()`。不信任应用自行填报的分数。
