# 同一工作台，三种分解逻辑

| `explodeMode` | 用户所见 | 真实约束 |
|---|---|---|
| `axial_5stage` | 外层先让路 → 解锁与抽轴 → 模块退避 → 内核展开 → 分层停靠 | 每级使用独立时间窗和真实插装轴，阶段边界由依赖而非件数决定 |
| `interlock_flatpack` | 先解除互锁、沿槽/孔退开，再可选展平为包装清单 | 前半展示插拔对准线；展平属于清点视图，不能瞬移穿过障碍或充当已验拆装 |
| `architectural_cutaway` | 按层、边界、设备和检修区依次揭开 | 保留锚固与净空，镜头侧剔除只改可见性，不移动承重基准 |

## 操作契约

`setExplode(factor,'ALL'|'SUB:<id>')` 控制全域或原位局部；`setStandaloneExplode(id,factor)` 隔离该域，`id=null` 退出。局部与整机路径分开，独立域按自身包围盒居中取景、锚点落台，子件可继续剖切、拆装和运动。切换不复制、不丢件，归零后核对每件矩阵与画面像素复原（`setExplode(0)` 不得引起相机漂移）。`setMode`、`setRenderStyle`、`setSection`、`setLabView(enabled,clean)`、`setActuatorValue`、`play`、`seek` 返回真实生效状态，非法 ID/锁止给出明确反馈；其中 `setSection({enabled,axis,offset_mm,excludeFasteners})` 须同时兼容大小写轴名（`'x'|'y'|'z'|'X'|'Y'|'Z'`）与 `offset_mm ?? offset ?? value`，`play(false)` 立即冻结动画时钟，`window.__CAD_APP__` 建议暴露 `cameras` 或 `orthoCameras` 供零信任评测核验真实正交投影矩阵。

对 `blockedBy` 做拓扑排序，拒绝重复/未知 ID、自环和环路。`disassemblePart(id)` 遇阻高亮实际前置件并给可执行顺序；解锁后沿配合轴抽出，再移到托盘。`reassemblePart` 只接受合法逆序，目标孔位显示不参与碰撞的 `isGhost` 虚影。逐步、全部、撤销都走同一状态机；断链警示、库存和复位同步。真实点击每张卡，校验标签、徽章、独立 ID、可见集、完整拆回和失败路径。

## 两种 UI、双剖切和动态图表

- 实验室首屏聚焦主体和一个物理主读数，显示一至两张由 `kin.js` 驱动的 2D 原理图、相位曲线或尺寸图。引线用相机投影并处理遮挡/重叠；极限滑块必须联动实物、误差和风险区。导览游标使用同一 `render(t)`，点击、拖拽、滚轮、键盘立即交权；可选静置 25 秒平滑恢复，取证时禁用。
- `C` 切换 CAD：左树搜索、显隐和独显，顶部模式与渲染样式，右栏属性、约束与子总成卡片。四视图共用一个画布和 `setViewport/setScissor`，俯/正/侧真 `OrthographicCamera` 加透视等轴测；尺度随缩放更新，拾取按局部视口换算。2D 平面图与 3D 共用实例 ID、尺寸、开合扫掠、相机锥和净空，任一侧选择同步高亮。
- 玻璃追踪：选中工作单元只透明其包络，以单一强调色标示活动件。硬断面：启 `localClippingEnabled`，壳体 `DoubleSide` 配剖切平面与 45° 剖面填充，按材质副本将紧固件和保留核心 `clippingPlanes=null`，同步阴影与法线通道。剖面不改物理网格。

## 缩略图与证据视图

所有卡片复用单 WebGL Canvas 和离屏目标；只在模型版本、主题、姿态或尺寸变脏时排队重绘，读回为位图供两种 UI 共用。保存并恢复相机、层、可见集、裁剪、视口、目标和色彩空间，勿为每卡新建上下文。窄屏可滚动，检查最后一张可点击且无空图。

截图前暂停导览、动画和缩略图队列，等字体与布局稳定后再隔离。用 [compose](../templates/compose.mjs) 的 `excludeSubassemblies`、`excludeInstances`、`instances` 选择无遮挡路径；微距避开内侧 `inboard` 遮挡，必要时并列全景和局部。等待两帧复核可见 ID，防 UI 重绘恢复外壳。画面隐藏不等于审计豁免。
