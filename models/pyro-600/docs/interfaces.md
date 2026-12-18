# PYRO–600 Pro / 接口冻结表

本机是依据工单绘制的工程演示设计，不是 OEM 逆向件、维修指令或安全认证。参考的原厂系列互不等同。

- [Bosch HBG675BS1B 产品页](https://www.bosch-home.co.uk/en/product/HBG675BS1B)：参考下拉门和热解清洁配置。该机标注 595 × 594 × 548 mm，与本工单不同，未作为尺寸基准。
- [Bosch HBG7361.1 说明书 9001681961_C，第 23 页](https://media3.bosch-home.com/Documents/9001681961_C.pdf#page=23)：对照两侧铰链锁扣、门上盖、内玻璃与中间玻璃的拆卸顺序。四杆尺寸和弹簧参数由本模型设定。
- [Whirlpool W11595206 Rev A，第 9 页](https://www.whirlpool.com/content/dam/global/documents/202202/repair-parts-list-w11595206-reva.pdf#page=9)：对照 24 英寸对流机型上下管、导流罩、风轮与电机。[W11693531 Rev A，第 5 页](https://www.whirlpool.com/content/dam/global/documents/202311/repair-parts-list-w11693531-reva.pdf#page=5) 列有铰链接收槽、锁、排气管及保温层；[第 9 页](https://www.whirlpool.com/content/dam/global/documents/202311/repair-parts-list-w11693531-reva.pdf#page=9) 列有隐藏烘焙托板、探头、滑架及左右旋盖母。本机按工单选左旋，不移植原厂料号。
- `refs/pyro_600_hero_ref.jpg` 与 `refs/pyro_600_macro_ref.jpg`：白棉、绑带、罩极电机、文丘里罩、双环和门铰的外观依据。未取得 PYRO 原厂加工图、材料物性、接线图与实测 PID 数据；下列局部尺寸、热参量、质量和配合均为设计估计。

右手坐标，mm、s、rad、W、°C；地面中心为原点，+Y 向上，+Z 向前，+X 向右，重力 −Y。工单包络：面板 595×595、安装壳体 558×575、深度 −284…284（不计突出执手与旋钮）。预留 560×600×550 柜孔及背面通风，不对实际橱柜作安装保证。门由 +X 正转；A=(18,278)、B=(54,185) 均为 YZ，AC=(34,−8)，BP=62，CP=82，弹簧地锚=(25,10)。取双圆上侧交点；0°/44°/88° 的 BP 绝对仰角分别 1.122070/0.760652/0.316910 rad，弹簧眼距 219.007/231.319/238.851 mm。门开不到 70° 时烤网禁止抽出，限位 320 mm。柜前留足门把扫掠。

|功能及参考|系统 / Trait|接口与拆装方向|检查与取证|
|---|---|---|---|
|冷端壳体 / 工单、目录|outer_chassis / sheet-metal-enclosure|接地脚→底座→左右折板与顶后盖；由外向内|接触森林、支承缺失，背面|
|热阻 / Hero|insulation_blanket / high-temp-insulation|内胆→五面棉→箍带→冷壳；沿面法向|厚度与搭接、剥除隔热风险，侧剖|
|密封与热解 / 工单、目录|enameled_cavity / appliance-hinge-mullion 的门锁密封子集|后穿孔、顶排气→前口编织绳与锁钩|门缝、早锁、初开、断封；无冰箱中梁|
|发热 / Macro|heating_elements / thermal-loop|套管→烧烤、烘焙及环管；先移导流板|功率归零、端子脱落、热态微距|
|热侧回流 / Macro|convection_drive / thermal-loop|背部轴承→轴→反牙螺母与风轮；沿 Z 抽轴|同轴、定子误转、断链、背面电机|
|冷端排风 / Hero|cooling_exhaust / thermal-loop|烟道→催化网→贯流滚筒→前出风口|阻风停机、沿 X 转动、双风路|
|下拉门 / 门片说明|oven_door_hinges / appliance-hinge-mullion|机架→双侧轴销与连杆→三玻、手柄；先退销|越权摆动、闭合误差、弹簧伸长，铰链近景|
|烤架、控制与保护 / 目录|racks_controls / electronics-harness|双侧轨→网/盘；电源→保护→继电器→负载|轨序、探头断路、过温、伸出与玻璃净空|

采用 appliance-thermal 4.0，保留原配置，终态下限按工单从 2 提高到 3 mm；暗棚为渐变背景，前景无 ID 遮罩时记 null。阶段一先建热侧、轴系、支承与闭环；阶段二闭合外壳和门，联动工作台，重新验算。逐件 ID、料号、尺寸、估算质量、前置与路径见构建导出的 BOM；状态以生成的空间、机械、离线与 GPU 报告为准。

## 计算边界

`src/kin.js` 以 1 秒步长计算空炉热平衡：`6650 J/K × dT/dt = 加热功率 − K × (T − 22 °C)`。闭门标称 `K = 3.55 W/K`，隔热失效时乘 1.85，开门按开度追加至多 12 W/K。当前开度按读数前约 18 秒的扰动处理，改变滑块会从初值重算，不保留任意操作历史。中层与外层玻璃按 110 秒时间常数依次滞后，保温层外表面为 215 秒。高温门锁读**目标温度**，未模拟断电后的余热解锁策略。

弹簧力采用 `4.1 N/mm × (眼距 − 202 mm)` 的线性近似。铰链和风机为给定位姿或转速的运动学模型，未求解开门手力、摩擦阻尼或气流场。静态支承由三角网接触图判定，不代表荷载试验。拆解轨迹按每域 100 等分及初开、转折点邻域采样；结果不涵盖采样点之间的连续碰撞证明或制造偏差。
