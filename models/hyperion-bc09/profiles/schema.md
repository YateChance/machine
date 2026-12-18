# Profile 4.5 字段契约（兼容 4.0）

每个包以同名 `.md` 和 `.json` 交付。JSON 为可测起点，不是制造图或法规。路径选择比对象名称优先：先看尺度、支撑拓扑和主要交互，再选主包；用 [Trait](traits.md) 补跨界子系统。项目内保存原始包、已解析配置和覆盖理由，复验按同一版本执行。

| 字段 | 类型、单位与约束 |
|---|---|
| `id`, `version`, `displayName` | 唯一小写连字符文件主名；版本字符串 `4.0` 或 `4.5`；非空显示名 |
| `unit`, `unitToMm` | `mm` 对应 1，`m` 对应 1000。仅场景位置与 `ground_y.y` 使用场景单位。所有 `Mm` 字段、孔销半径与插深为毫米 |
| `typicalScaleMm`, `partCountRange` | 主体最长边正数升序二元组；`compact/standard/flagship` 分别为正整数 `[min,max]`。估算用，不设硬性件数，不凑五金 |
| `stagedSculpting` | `autoTwoStageAboveParts` 正整数，`defaultStages` 为 1 或 2；超过阈值或复杂接口强制两阶段 |
| `spatialAudit` | 见下表；不得省略必填键，不接受 NaN、负容差、未知模式或空锚点 |
| `explodeMode` | `axial_5stage` / `interlock_flatpack` / `architectural_cutaway` |
| `motionPrimitives` | 非空去重枚举：`revolute_1dof, prismatic, screw, four_bar, slider_crank, spherical, piecewise_latch, tendon_wrap, closed_loop_track, com_tipping, beam_deflection, rigid_body` |
| `uvPolicy` | `defaultMode` 为 `triplanar` 或 `principal_axis`；`directionalCategories` 为定向材质 ID 数组；`defaultTileMm` 为正数 |
| `visualPolicy` | `defaultTheme` 为 `dark_lab` 或 `light_study`；`foregroundMaskMode` 为 `border_median` 或 `id_mask_or_none`；`requireClearcoat` 布尔，`clearcoatMin` 在 [0,1]；`pbrFamiliesMin` 和 `drawCallWarn` 为正整数 |
| `defaultTraits`, `requiredSubsystems`, `requiredFaultInjections` | 非空、去重、无空串的字符串数组；Trait 必须可查表，后两者逐一映射到证据或明确不适用的变体理由，不允许静默漏项 |

## visualPolicy 可选扩展

`requireClayDualState: boolean` 缺省 false；true 强制八方位及局部近摄逐机位 Clay + PBR。`closeupDistanceMm: [min,max]` 为 [100,300] 内非降的有限毫米距离，缺省 [100,300]，不是视野高度。`flatPanelDistortionMaxDeg: number` 是 (0,180] 内平板最大角偏差，不用于自由曲面。传给 [G03](../templates/kit/qa/verifier.js) 时合并 `{ ...profile.visualPolicy, unitToMm: profile.unitToMm }`。

## spatialAudit

| 字段 | 规则 |
|---|---|
| `insetMm`, `minInsetMm`, `adaptiveInsetThicknessRatio` | `0 ≤ min ≤ inset`，比率 `(0,0.5)`，默认 0.25。以实体最薄边限制内缩，薄于数值下限的件按实测厚度下调下限 |
| `contactToleranceMm`, `terminalGapMm`, `groundToleranceMm` | 有限非负；分别用于无穿透接触、爆炸末帧、地面锚定。末帧搜索 `maxGapSearchMm ≥ terminalGapMm`，不得用 Infinity |
| `coaxialGapRangeMm` | 非负升序 `[min,max]`，按单侧半径差，不是直径差 |
| `supportMode`, `rootAnchors` | `single_component` 或 `multi_root`。非空数组：`{type:'ground_y',y:0,tolMm:1}`（tol 可省）、`{type:'ceiling_tag',tag:'ceiling'}`、`{type:'wall_tag',tag:'wall'}`、`{type:'part_ids',ids:['fixture']}`。无实物对应的锚点不得授权 |
| `sweepStepsDev`, `sweepStepsRL` | 正整数等分段数，开发不少于快速模式；两端另算。风险点加密独立于段数 |
| `subassemblyOverrides` | 可选，以真实 `subassemblyId` 为键，覆写 `insetMm/minInsetMm/adaptiveInsetThicknessRatio/contactToleranceMm/terminalGapMm/coaxialGapRangeMm`，合并后仍须满足范围 |
| `rootAnchors` 扩展 | `{type:'anchor_tag',tag:'keel'}` 匹配根件 tags，或根节点 `userData.supportRoot === true`；只在显式启用该类型时生效。多舰用 `multi_root`，不要标记整个子树。 |

可选 `filterSubassemblies` 为 ID、数组或 Set；`activePropId` 依次匹配 `part.propId`、节点 `userData.propId`、`subassemblyId`。二者取交集，空选报错，局部报告不能替代全集碰撞检查。

调用 `auditSpatial(parts,{profile, ...options})`。`profile` 可传对象、ID 或 JSON 路径；全局同名选项覆盖包值。显式 `partOverrides[instanceId]` 或 `part.spatialAudit` 还可给出 `minThicknessMm` 与最终 `effectiveInsetMm`。全局 `externalSubassemblies` 仅列已独立核验的外部支承域，不作为免检名单。旧 `inset`、`minGap` 分别映射到名义内缩与末帧间隙。严格校验见[验收套件](../tests/skill-v4.test.mjs)。
