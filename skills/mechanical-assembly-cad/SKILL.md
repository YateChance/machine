---
name: mechanical-assembly-cad
description: 构建、精雕和验证 Three.js 精密机械装配、可拆解 CAD 工作台与 AA 硬表面资产。覆盖轮式/履带车辆、F1、赛博超跑、航空与直升机、太空战舰、机甲、10cm 特写英雄武器、Hero Props 套件、热工家电（冰箱/烤炉/HVAC）、榫卯/板式家具、室内空间与建筑工位。通用内核 + 领域 Profile + 可组合 Trait 支持真实尺度、运动学、爆炸路径、空间审计与离线交付，不用于纯概念图。
---

# mechanical-assembly-cad v4.5（兼容 v4.0）

先锁定用户要观察、操作和验证的现象。不要把单个项目的件数、轴向、接地平面、容差或渲染风格当成通用标准。

## 选择一个主包，再叠加子系统

按主体尺度与支撑拓扑选一行，**同时读取说明和 JSON**。先读[字段契约](profiles/schema.md)，再按[可组合 Trait](profiles/traits.md)增删真实存在的子系统。跨域只合并接口、检验和局部约束，不覆盖全局单位。混合任务可查[蓝图](references/domain-blueprints.md)。

| 主体 | 反简模与运动约束 | 参数 |
|---|---|---|
| 精密机构、机器人、钟表 | [precision-mechanism](profiles/precision-mechanism.md) | [JSON](profiles/precision-mechanism.json) |
| 轮式、履带、F1 与赛博超跑 | [ground-vehicle](profiles/ground-vehicle.md) | [JSON](profiles/ground-vehicle.json) |
| 太空战舰、编队、悬浮艇 | [spacecraft-starship](profiles/spacecraft-starship.md) | [JSON](profiles/spacecraft-starship.json) |
| 机甲、英雄武器与装备 | [mech-weapon-gear](profiles/mech-weapon-gear.md) | [JSON](profiles/mech-weapon-gear.json) |
| 多件叙事道具转台 | [hero-prop-kit](profiles/hero-prop-kit.md) | [JSON](profiles/hero-prop-kit.json) |
| 航空与旋翼机 | [aircraft-rotorcraft](profiles/aircraft-rotorcraft.md) | [JSON](profiles/aircraft-rotorcraft.json) |
| 家电与热工设备 | [appliance-thermal](profiles/appliance-thermal.md) | [JSON](profiles/appliance-thermal.json) |
| 家具与榫卯 | [furniture-joinery](profiles/furniture-joinery.md) | [JSON](profiles/furniture-joinery.json) |
| 室内与建筑工位 | [indoor-architecture](profiles/indoor-architecture.md) | [JSON](profiles/indoor-architecture.json) |
| 未见机械或接口不明 | [generic-fallback](profiles/generic-fallback.md) | [JSON](profiles/generic-fallback.json) |

## 执行顺序：七份内核都要读

1. [参考与分阶段精雕](core/staged-sculpting.md)：先联网调研 OEM 爆炸图、剖视与维修资料，列缺失系统清单；再生成或收集 Hero + Macro；最后才建 `kin.js`。联网受限时说明证据缺口，不虚构出处。
2. [架构与单真源](core/architecture-and-sot.md)：冻结单位、基准、接口与 BOM；纯数学求解，3D、图表、控制和录制共用状态。全局随动与独立取出分别归属，不能复制实体。
3. [运动与物理](core/kinematics-and-physics.md)：由真实配合决定自由度，显式止挡和断链；先解析闭合，再建几何。按所选 `profiles/<id>.md` 的反简模清单执行，绝不为过审删结构或凑件数。
4. [空间审计](core/spatial-audit-spec.md)：从实体三角形独立计算接触、支撑、包含与扫掠。装配态、初开、耦合极值、整机和每个独立域都要测，禁止豁免碰撞对。
5. [工作台与视图](core/interaction-and-ui.md)：拆装 DAG、独立取出、联动图表、双剖面和双模式 UI；按工单裁剪，但不得用假控件充数。
6. [硬表面与 Lookdev](core/hardsurface-and-lookdev.md)：建壳前锁定单位与法线策略，装配后查水密、物理连接、八方位与近摄双态。
7. [材质与交付门禁](core/pbr-uv-and-gates.md)：验证真实纹理尺度、字体、离线包与实机证据；训练任务另读[独立 Verifier 规范](references/verifier-and-fault-injection.md)。

## 启动与验收

把 `templates/` 与 `profiles/` 按相对位置复制进消费工程，在工程根运行。Node ESM 从脚本父目录找 `three`、`sharp`、`playwright`，不要依赖 `NODE_PATH`，不要向技能目录安装依赖。使用 [env.sh](templates/env.sh) 探测工具；自动化工单用 [run-codex-task.sh](templates/run-codex-task.sh)。

```bash
source templates/env.sh
export CAD_PROFILE=generic-fallback CAD_MODEL=src/model.js
node templates/spatial-audit.mjs --self-test --profile "$CAD_PROFILE"
node --test templates/verify-mechanics.test.mjs
node templates/spatial-audit.mjs --profile "$CAD_PROFILE" --model "$CAD_MODEL"
node templates/trace-sweep.mjs '.' all 0 100
node templates/verify-gpu.mjs --profile "$CAD_PROFILE" --backend auto
```

自检只验证工具。把模型接到[适配器](templates/audit-adapter.mjs)，在项目测试断言基线、负例与复原；诊断命令输出不等同交付通过。交付附已选 Profile/Trait、实测值、证据路径、未覆盖范围与复现命令。旧路径见[迁移表](references/README.md)，技能维护运行[回归套件](tests/skill-v4.test.mjs)。
