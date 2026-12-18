# AEGIS–M2A / P2 接口与证据

继承阶段一的 `ground-vehicle` v4.0 履带支路与六项 Trait，沿用 `profiles/ground-vehicle.json` 的毫米制、接触容差、接地策略和五阶段退避。右手系，Y 向上、X 向车左、Z 向前，地面为 Y=0；时间为秒，角度为弧度。没有用轮式转向、双叉臂或四胎规则替代双侧履带。装甲、光学外形和附件以 `refs/aegis_m2a_hero_ref.jpg` 为参照，回转与驻退细节以 `refs/aegis_m2a_macro_ref.jpg` 为参照。没有取得可核验的 AEGIS 原厂图册或修订尺寸；尺寸是按图与既有轴系推导的展示值，不是实车规格或维修依据。

|功能 / 输入|接口与 BOM 归属|可复查行为与负例|图号|
|---|---|---|---|
|复合楔甲、侧围、尾部检修门|`armor_turret_shell`：`wedge-face-*` → `wedge-nera-*` → `wedge-back-*`；随上座圈回转|八块夹层盒各含金属面层、弹性芯和中间片。先拆背板或提前装回面板应被拒绝。|01、11、13|
|防盾与俯仰、车体外护|`mantlet-*` 以炮耳轴为基准；`skirt-*`、`fender-*`、`grille-*` 固连车体或绕各自铰轴|防盾随俯仰但不随炮管后坐；七段侧裙每侧绕 Z 轴外翻。百叶框和叶片各自绕 X 转动。隐藏护板不得改变实体矩阵。|01、02、14、15|
|顶甲、舱口与缓冲垫|车长与装填手的 `hatch-L/R` 归装甲组；`hatch-liner-*` 只归 `optics_crew_hatches`，`followId` 指向盖板。`hull-access` 为驾驶舱口围框与导轨，`hatch-driver` 为平推盖。|整机按铰轴随动，分解先抽横销，后抬盖并分离内衬。隔离时不继承另一域退避。测试注入内衬偏摆、核对可见集和归零。|02、11、12|
|观瞄与乘员工位|`citv-base/rotor/head/window`、`emes-housing/lens-*/door-*`、`crew-*`、`driver-*`|周视仪方位与镜头俯仰轴独立，镜窗固连俯仰头。主瞄双门打开露出三组镜片；驾驶轭、仪表盒和座椅可单独查看。|02、12、14|

`window.__CAD_APP__` 在首帧、字体与初始缩略图就绪后设 `ready=true`。`setStripShell(true)` 开启检修视图；`setActuatorValue(name,value)` 接受 `hatchOpen`、`skirtOpen`、`grilleOpen`、`sightDoor`（0–1），`citvYaw`（±π）和 `citvPitch`（−20° 至 +35°，传弧度）。`setStandaloneExplode(id,factor)` 只移动选中域，传 `null,0` 返回整车。`setExplode(factor,'SUB:armor_turret_shell')` 在原位观察装甲层次。

阶段一的 `fireRecoil` 是一个完整周期的相位，1 为复进结束，不是最大位移。验收同时覆盖工单指定的 1 和实际峰值相位 0.18（300 mm）。角点包含 ±90°、±180° × −9°、+20° × 初开 0.12、全开 1 × 两个后坐相位，侧裙及百叶打开；另测阶段一工况和时间轴采样。`captures/final/spatial.json` 逐域记录采样分母、命中对、插销进度异常、末态间隙和每个组合输入。使用原始实体与模板 BVH，不使用渲染可见性过滤碰撞。

`captures/final/verification.json` 对应 `dist/index.html`，记录硬件、各图取景、摘要及循环检测。暗棚渐变采用 `id_mask_or_none`；没有独立 ID 掩码时前景比例为 `null`，不把背景亮度误算为实体。微距按图中列出的显隐筛选展示；剖面只切包络，保留核心。`captures/phase1/` 为历史证据，不用于给本次构建签名。
