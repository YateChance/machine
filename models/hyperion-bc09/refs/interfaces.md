# HYPERION BC–09 · P1 设计冻结

原创虚构装配，无对应的 OEM 尺寸图、维修手册或概念照片。`phase1-concept.svg` 为自绘总形、喷管剖面和耳轴研究，不作尺寸来源。仅用工程参照解释接口：NASA S0 桁架 https://www.nasa.gov/international-space-station/integrated-truss-structure/ 与结构认证回顾 https://ntrs.nasa.gov/api/citations/20110013394/downloads/20110013394.pdf#page=114 、ITER 磁系统 https://www.iter.org/machine/magnets 、NASA RS-25 喷管夹套及冷却管 https://www.nasa.gov/missions/artemis/rs-25-rocket-engines-return-to-launch-nasas-artemis-moon-missions/ 。没有照搬真实设备参数。所有数值除工单尺度、限位和型谱外均为设计估算。

`spacecraft-starship@4.5`，右手，原点在名义舰长中点的推进轴平面，+X 舰尾，+Y 背，+Z 为工单检修侧；m，s，输入角 °；零重力，无地面假设。唯一支承根为 BC09 的中央龙骨，零位的装配包络 X[-90,90]、Y[-14,20]、Z[-29,29]。板与梁分离检验，不把装饰缝隙当作安装面。中间横框用穿孔剪力腹板，后段四机中心距 13.5 m。径向留给后续装甲的座标在内壳的 sockets 中，禁布工业模块。无护航编队、外装甲、实装武器能量学或飞行动力学。

|链路 → 依据|归属、入口与出口|正例 / 反例、取证目标|
|---|---|---|
|剪力传递 → 桁架概念|keel_spine → 纵梁 → 横框 → hull_core 背 3.6、腹 -4|单根 BFS / 删根、抬板；前甲板|
|散热服务带 → 双侧安装窗|trench_greeble，starship-greeble-field，Z=±8.6|种子 42，四角密度 / 移入禁区；沟槽|
|磁约束 → ITER 线圈概念|reactor_core → 两侧三路冷却，fluid-hydraulic|端面接触、弯曲半径 / 断口；环面|
|主推 → 喷管与冷却套|thruster_cluster，X 向接盘、节流、双壁钟罩|退栓再轴向分离 / 向内偏置；喷管|
|三座双联回转座 → 工单|railgun_turrets，turret-gimbal，局部 Y 回转、-Z 俯仰、X 后坐|固定座不随动、两端液压行程 / 耳轴碰撞；前塔|
|观察与信号 → 工单|bridge_mast，雷达回转、俯仰，天线法兰|转台间隙 / 拔出天线；舰桥|
|机库 → 工单|hangar_bay，检修侧左右门沿 ±X 退入侧袋|50% 各 4 m、100% 各 8 m / 越行程；引导槽|

主输入约定：yaw 在 ±150°，pitch 在 -5° 至 55°；后坐为 0..1。俯仰连杆两铰点差为 (2.35−1.28 cos θ, 2.85+1.28 sin θ)，0° 约 3.04 m，55° 约 4.22 m，-5° 约 2.94 m；两段各 2.36 m 可留正重叠，且短于最短锚距 85%。检修时收回到靠港位，沿外法线、接口轴先卸上装和喷管再移框架；装回按逆时序。仅有状态灯和信号导管，不把未建模的电气控制与全舰线束宣称为通过 electronics-harness。
