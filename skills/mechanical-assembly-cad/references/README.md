# 旧路径迁移索引

入口名称与已有技能软链不变。旧工单遇到相对文件名时，按下表加载新位置；不再串联三份互相覆盖的主说明。

| 旧文档或用途 | 对应内容 |
|---|---|
| `references/datum-mates-and-interference.md` | [基准与双重归属](../core/architecture-and-sot.md)、[空间审计](../core/spatial-audit-spec.md) |
| `references/kinematics-and-1dof-law.md` | [运动副与物理](../core/kinematics-and-physics.md)、[机械单测](../templates/verify-mechanics.test.mjs) |
| `references/explode-dag-and-workbench.md` | [分解、DAG 与视图](../core/interaction-and-ui.md) |
| `references/pbr-uv-and-visual-gate.md` | [材质、UV 与交付](../core/pbr-uv-and-gates.md) |
| `references/vehicles-and-aircraft-physics.md` | [地面](../profiles/ground-vehicle.md)、[航空](../profiles/aircraft-rotorcraft.md) |
| `threejs-cad-assembly` 机构与拆装 | [精密机构](../profiles/precision-mechanism.md)、[精雕协议](../core/staged-sculpting.md) |
| `threejs-physical-spatial-scene/references/domain-playbooks.md` | [家具](../profiles/furniture-joinery.md)、[室内](../profiles/indoor-architecture.md)、[热工](../profiles/appliance-thermal.md) |
| `references/domain-blueprints.md` | [六域蓝图](domain-blueprints.md) 与 [Trait 表](../profiles/traits.md) |
| `references/verifier-and-fault-injection.md` | [原规范与快速模式增补](verifier-and-fault-injection.md) |
| `src/spatial-audit.js`、`scripts/inspect.mjs`、`scripts/trace-sweep.mjs` | [审计器](../templates/spatial-audit.mjs)、[局部检查](../templates/inspect-spatial.mjs)、[轨迹排查](../templates/trace-sweep.mjs) |

无适配领域时先从[兜底](../profiles/generic-fallback.md)和[字段契约](../profiles/schema.md)开始。复制模板时保留 `templates/` 与 `profiles/` 相邻，执行脚本不要写回技能目录。
