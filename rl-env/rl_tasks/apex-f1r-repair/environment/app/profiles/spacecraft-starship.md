# 太空战舰与零重力编队

加载[参数](spacecraft-starship.json)。Starfall 式 13 类变体用一张参数表区分长宽比、截面站、舷侧翼、喷口簇和挂点，不把 13 当硬件数量。主力舰突出龙骨和装甲阶差，护航舰收窄中段、分离推进舱；悬浮艇/科幻飞行器按升力喷口与座舱重排截面。

1. 沿龙骨等拓扑截面 `multiSectionLoft`，扭角交给 `bishopFrames`，首尾封口验正体积。导流裙、喷口内衬、喷管喉部、冷却环和多喷口支架分件。模块化炮塔以 Socket 对正座圈、耳轴与供能口，检查回转与升降扫掠。
2. 在舰体局部坐标做 Density Field：远离检修带的 quiet armor 取 0，管束、散热口与 machinery trench 取 0.7–1，禁布区覆盖所有规则。`densityGreeble(geometry, densityFn, {spacing: R/12, seed: 42})` 只给候选；复核四角、安装深度与相邻净距，跨界即弃。大面板、拼缝、铆钉三平面周期随截面半径 R 变化，见[内核](../core/hardsurface-and-lookdev.md)。
3. 每舰独立前缀 ID，仅龙骨 `object.userData.supportRoot = true` 或 `tags:['keel']`。`multi_root` + `anchor_tag` 不需要地面或舰间接触；先逐舰再全队，检查根数等于舰数，移除一根、抬离一块装甲和一座天线分别应报孤岛。近摄定位喷口法兰，远航坐标先移到局部原点避免浮点丢失。
