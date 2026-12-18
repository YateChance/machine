# 六通道 PBR、Metric UV0、性能避坑与多轨视觉验收规范

---

## 一、 概念参考图 → `procedural-pbr` 六通道反拟合与 Metric UV0

1. **参考图锚定（Hero + Macro）**：先准备实拍图/工程剖视图或原创生成的全景 Hero 与微距 Macro 概念参考图，锁定配色分区与金属/碳纤/漆面质感。
2. **六通道 PBR 反拟合**：使用 `procedural-pbr` 将核心 4–6 类材质反拟合为可编辑 TypeScript 源码与 6 通道无损贴图（`albedo`、`normal`、`roughness`、`metalness`、`ao`、`height`），并通过**逐字节离线源码重建单测**（如 `APEX-V12 GT` 的 6 套共 36 张母图逐字节复现）。
3. **全三角形 Metric UV0 硬门禁**：所有拉伸、车削、扫掠与放样几何体必须经过统一公制 UV0 规范化，调用 [templates/check-metric-uv.mjs](../templates/check-metric-uv.mjs) 断言全机每一个物理三角形 UV 有限且非退化（`nonFinite === 0`、`degenerate === 0`、`coverage === 100%`）。

---

## 二、 浅/深双棚美学与构图量化标准（吸收自 `teardown`）

- **支持双棚视觉主题**：
  - **深色精密实验室棚（Dark Lab Studio）**：适合高精度金属/碳纤/陶瓷白超跑与灵巧手展示，突出高光轮廓与暗色公制网格台面；
  - **浅色研究模型棚（Light Study Studio）**：在社媒信息流首秒辨识度极高；浅底 + 柔和投影于透明地垫 + **唯一高饱和强调色标示当前做功件**；若零件接近白色，必须加细墨线描边（`EdgesGeometry`）或压暗局部背景防“白融白”。
- **构图与光学防过曝数值红线**：
  - 机具主体占视口 `60%–70%`，重要元素距离画布边缘 `≥ 60 px`；平面连杆机构切忌正视图拍成一团栅栏，优先采用沿脊线 `3/4` 视角；
  - Bloom 会吞噬倒角细节：自发光强度 `< 1.0`；大面积金属表面 `roughness ≥ 0.45` 且 `envMapIntensity ≈ 0.5`，防止低角度灯光拉出刺眼纯白条纹。

---

## 三、 Shader 预热、核显自动降档与 Three.js 6 条避坑铁律

### 3.1 流畅度与发布体积双档位
- **Shader 预热（`warmShaders`）**：在首帧渲染前执行 `renderer.compileAsync(scene, camera)` 预编译全部材质管线，杜绝首次切视角/开剖面时的画面卡死。
- **核显自适应画质阶梯（Adaptive Quality Tiers）**：针对轻薄本核显与移动端，内置平滑降档梯队（T0 满血 → T1 关 AO → T2 降 DPR 至 `1.25` → T3 降阴影分辨率与 2D 仪表隔帧重绘），确保弱显卡仍可维持流畅交互（并优先排查单顶点重复计算的高开销 Shader）。
- **发布体积两档规范**：
  - **离线全包单 HTML 交付版**：所有 JS、CSS、6 通道纹理与子集化 `.woff2` 字体内嵌，`dist/index.html < 10 MB`、零外部网络请求；
  - **公网分享轻页版（如部署 Vercel / 社媒分享卡片）**：HTML 主体严格 `< 1 MB`（重型模型/贴图外置为同目录静态文件），并配 `1200×630` 绝对路径 OG 预览图以确保社交平台正常展开链接卡片。

### 3.2 Three.js / WebGL2 实战 6 大避坑铁律（实测总结）
1. **`smoothstep(a, b, x)` 禁止 `a > b`**：在 Windows ANGLE/D3D 上反向范围会直接返回 `0`，必须改写为 `1.0 - smoothstep(b, a, x)`。
2. **贴地 `ShadowMaterial` / 贴花必须加 `polygonOffset`**：在后处理 RenderTarget 下距地面不到 1 mm 的阴影地垫极易深度测试失效闪烁。
3. **镜像映射的地面 Quad 必须设 `THREE.DoubleSide`**：否则会因绕序反转被背面剔除消失。
4. **着色器内 `pow(base, exp)` 必须对底数 `max(base, 0.0)` 钳制**：哪怕仅 1 个像素产生 `NaN`，经过 Bloom 扩散也会让整帧画面瞬间全黑！
5. **GTAO 与局部剖切（Clipping）同开防鬼影**：必须把同一组 `clippingPlanes` 同步赋给 `gtao.normalMaterial`，否则被切掉的那半边模型会以苍白鬼影重现。
6. **ffmpeg 合成动图/视频前统一通道格式**：混合 RGB 与 RGBA 帧会导致 ffmpeg 提前截断编码（只编出寥寥数帧），导出前必须用 `sharp` 统一转为 24-bit RGB PNG。

---

## 四、 双轨验收：真 GPU 展示验收 vs RL CPU-Only 零信任评测

### 轨 A：产品/展示级真硬件 GPU 视觉验收（拒绝 SwiftShader）
使用 [templates/verify-gpu.mjs](../templates/verify-gpu.mjs) 断言真实硬件 GPU（NVIDIA Vulkan / Apple Metal），完成三层视觉审计：
1. **12 张标准诊断高清图（1280×720）**：纯净实验室全景、关键机构微距掠射特写（专查 0.5 mm 级穿模与 PBR 质感）、整机 50%/100% 5 级爆炸、**3–4 张核心部件独立取出专属爆炸图**、三栏 CAD 工作台、DAG 拆装与全息虚影、紧固件免剖切剖面、正交工程四视口；
2. **节拍拼图与转场细步审查（吸收自 `teardown`）**：对每个导览节拍后 `+0.3s` 生成带 `t=` 标注的 Contact Sheet（`--stills beats`），对复杂状态切换按 `0.2s` 步长抽帧排查任何视角/机构跳变；**一旦发现穿模，必须改参数表根治，绝不用挪相机遮挡！**
3. **高清动图或 60fps 带声录片**：
   - **20fps 闭环高清 GIF**：`1024×576`、`120` 帧、首尾像素零漂移闭环，双通道 `palettegen=stats_mode=diff` 编码；
   - **60fps H.264 MP4 + 时间轴程序化音效（可选进阶）**：由纯函数 `render(t)` 逐帧 `1920×1080` 管道直喂 `ffmpeg`（`libx264 -pix_fmt yuv420p -movflags +faststart`），并用纯 Python 48kHz 读取同一份 `timeline.json` 合成精准踩点的做功冲程/机械锁紧/按键音效（自动 `-14 LUFS` 母带、true peak `≤ -2 dBFS`）。

### 轨 B：HyDesign / Harbor RL 环境 CPU-Only 零信任评测模式
当产出物用于 **无 GPU Docker 容器的 RL 训练/评测**时，遵守以下切换规则：
- 运行时兼容 CPU SwiftShader（`--use-gl=angle --use-angle=swiftshader`），若使用 WebGPU 则提供 WebGL2 自动降级；
- **零信任防作弊**：外部 `/tests/` 评测器绝不轻信前端自报的 `runDiagnostics()` JSON，而是直接拦截 WebGL2 DrawCall、读取真实渲染的 `THREE.Scene` 世界矩阵与顶点独立计算物理/几何指标，叠加隐藏主装配体像素扰动校验与多角度视差防 2D 贴图作弊；
- **三态无兜底协议**：禁止 `test.sh` 先写 `0` 兜底；仅留单一 `reward.json`；评测环境/VLM 接口异常单独写入错误日志，严禁将故障写成 `0` 分污染奖励信号。
