# AEGIS–M2A / P1 接口冻结

这是以两张用户概念图为视觉基准的虚构展示机，不是某型装备的生产图、维修规程或射击仿真。外廓、行程、数量来自 P1 工单；其余均为本展示件的推导或估算。无对应 AEGIS OEM 爆炸图。两图的观察侧、传动位置与上壳完整度不同，冲突时用工单规定的后驱、七对承重轮、裸机。只用公开的部件分类：

- [Cat 底盘图解](https://www.cat.com/en_US/products/new/parts/undercarriage.html)：链轮、轮系、连接件、链板与张紧装置分件。
- [thyssenkrupp rothe erde 检查图 7](https://www.thyssenkrupp-rotheerde.com/_binary/UCPthyssenkruppBACTBearing/36a97dad-5e12-406b-a79e-f68f319b850c/tk_ILM_BI_GB_0524_final.pdf#page=8) 与 [回转支承剖面](https://www.thyssenkrupp-rotheerde.com/_legacy/UCPthyssenkruppBACTBearing/assets.files/downloads/industries/thyssenkrupp_rothe_erde_renewable_energy.pdf#page=5)：内齿、双圈、滚动体与安装面分层。不套用产品尺寸。
- [RENK HSWL 354](https://www.renk.com/en/products/vehicles/transmissions/hswl-354) 与 [mtu 动力包](https://www.mtu-solutions.com/au/en/applications/defense/land-defense-solutions.html)：动力、冷却、传动与转向制动的模块边界；展示件并非等比复刻。

主包 `profiles/ground-vehicle.json` v4.0 原值，履带支路。右手 Y-up，X 左、Z 前，地面为 Y=0，单位 mm / s / rad，重力指向 −Y。正向 X 转动使轮底向 −Z 走。局部构件的相位和位姿从零位重算。非轮式车辆，不套用转向拉杆、双叉臂、门盖。第二阶段保留 `armor_turret_shell` 与 `optics_crew_hatches`，不计物料。

|功能与依据|系统 / 接口实例前缀|输入 → 量测与反例|证据视图|
|---|---|---|---|
|底板、座圈洞、端壁 / Hero|hull_tub · hull / anchor|地面 → 侧板孔、扭杆锚，拔出孤岛|01|
|摆臂与液压阻尼 / Macro|torsion_suspension · arm / bar / road，fluid-hydraulic|波形 → X 扭转、轮心；偏轴|03、07|
|双销履带、终传 / Macro|tracks_drives · shoe / pin / pad，tracked-drivetrain|履程 → 销间弦长及轮周；断链|03|
|转动接口与供电 / Macro|turret_ring · ring / slip，turret-gimbal、gear-train、electronics-harness|方位 → 齿比、固定环不动；断开小齿轮|02、05|
|摇架和液压件 / Macro|main_gun_recoil · gun，fluid-hydraulic|仰角与归一周期 → 铰心与轴向行程；固定缸随动|02、04|
|V 型机组、供油、散热与制动 / Hero|powerpack_v12 · engine / cooler / drive，thermal-loop|时钟 → 飞轮、双风扇；断供停转|06|
|尾舱展示弹与隔离门 / Hero、工单|turret_bustle_ammo · rack / door|位置 → 滑移量；行程限位|01、08|

几何预算：中心距 21×306=6426，半包覆 5 弦，节圆半径 306/(2 sin 18°)，两直段加两半圆共 52 节。半节相位需重新解张紧端，不能把弧长当弦长。名义板销高 62、板顶高 84、承重轮心高 417，胶面落零。方位 π/2 时 120:12 内齿相对于转架转 −5π；仰角正向对应局部 −X。行程 0.18 周期到 300，归位后才演示开闩。液压曲线为归一展示负载，不代表实测压力或内部弹道。所有配合和退避以展示模型实测为准。
