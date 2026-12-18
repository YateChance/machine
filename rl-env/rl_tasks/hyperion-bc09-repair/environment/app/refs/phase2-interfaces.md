# HYPERION BC-09 / P2 · 设计冻结

没有这艘原创舰的 OEM 图纸。在线查询未返回可复核的新资料，沿用 `interfaces.md` 的一期设计基准。对照图为 `captures/phase1/orbit_sheet.png`（总形、两舷）、`trench_macro_pbr.png`（管路、球罐）、`turret_macro_pbr.png`（耳轴、侧盾）和 `rear_thrusters_pbr.png`（喷口）。下列都是设计尺寸，不是实测航天器数据。配色按文字工单，未从已有渲染反拟合灯光。

`spacecraft-starship@4.5`，m / s，+X 艉、+Y 背、+Z 检修舷。4 个独立龙骨根；作业时首先沿外法线卸装甲，之后沿用一期的四级机构退避。俯仰最低 -5° 时 A 炮口下包络约 5.2 + 4.3 − 15.2 sin(5°) − 0.75 = 7.43 m；6° 时约 10.34 m。内段上甲板避开此扇区，厚肩板仅在外侧加高。独立域按同样接口方向脱开。无地面、空气动力、武器能量学和真实真空激波模拟。

|功能与来源|域、接口与可观察量|正 / 负例与证据|
|---|---|---|
|背腹面与折线舷缘，八向图|`quiet_armor_plates` / starship-greeble-field；板脚 → chine、cowl、deck；法向退避|板面密度、邻接图 / 抬板、禁布区泄漏；macro_trench|
|炮盾、光电、点防、舰桥，耳轴图|`superstructure_finish` / turret-gimbal；固定圈 → 回转架 → 正交轴；随动及后坐净空|组合极值 / 压低转环；macro_turret|
|喷口、灯罩，艉视图|`thruster_cluster` / electronics-harness 沿用一期母线；光效跟随实物，不新增模拟电路|唇口材质与遮挡 / 隐藏喷口；macro_thrusters|
|三艇，工单比例|`escort_fleet` / 75.6 m 护卫舰、19.8 m 双机，独立承力|四根 / 移除单根与拆板；fleet|
