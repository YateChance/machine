# Hero Props 多件转台

加载[参数](hero-prop-kit.json)。按同一叙事主题选择 8–10 件，件数指道具而非 BOM 零件。酒馆木桶、铁箍宝箱、桌椅烛台、营地帐篷、石碑祭坛突出箍带预紧、榫接、拉索和崩边；复古路灯、霓虹售货机、全息路牌、军火箱、油桶、配电箱、管道阀门与悬垂线缆组突出灯罩、检修口、压筋、法兰和接头。

1. `Map<id,{root,rest,parts,closeups,explode}>` 保存原位与独立轨迹。`setActiveProp(id)` 先验证 ID（未知返回 false 且不改状态），复原上一件，隔离当前 root、重设转台轴与相机；`null` 恢复集体陈列。单件爆炸只写当前件，切换前后比对其他件矩阵和 ID。
2. 宝箱先退锁扣再绕合页销开盖；铁箍压住板条、焊缝沿真实接边，倒角按材质分宽。`catenaryCable` 两端插接并留切线导段，移动阀柄时检查下垂最低点、离地与夹线。移除销轴或拔开线端必须报错。
3. 每个 BOM 条目带 `propId`；逐件 `auditSpatial(parts,{profile,activePropId:id})`，局部再按 `filterSubassemblies` 定位，全集另跑。为每件生成带唯一前缀的 `turntable8`、`activePropId` 和近摄目标，复原后补集体陈列。Clay/PBR 同构图，切回 PBR 不得残留灰材质。
