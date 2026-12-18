# 工单：基于 `procedural-pbr-v2.1.0` 工具包对 Dactyl 单手拧魔方灵巧手进行工业级六通道 PBR 材质全面精修

## 1. 任务背景与多模态对照（已挂载 `refs/f_001.png` 真实参考帧 vs `captures/01_lab_clean_rubik_hero.png` 当前 V2.0 渲染图）

当前项目 `/root/autodl-tmp/dactyl-rubik-cad-codex` 已完成 396 零件几何建模、单手拧 27 块三阶魔方运动学、5 级轴向爆炸、DAG 逐件拆装与剖面/四视图（所有几何结构、拆装状态机、运动步态与 UI 功能必须 **100% 完整保持，严禁破坏任何已有测试或交互**）。

但对比 `refs/f_001.png`（原图）与 `captures/01_lab_clean_rubik_hero.png`（当前渲染图）可以看到明显的**材质差距**：
当前 `src/cad/materials.js` 仅用了一张简单的 512² 随机白噪点 `grain()` 充当通用 `roughnessMap`，**完全没有切线空间法线贴图（`normalMap`）、没有局部环境遮蔽与金属度分离通道（`ORM`：`R=AO, G=Roughness, B=Metalness`）、也没有真实的车削刀纹、阳极氧化微斑驳与棱边掉漆露铝、SLS 烧结尼龙颗粒、粉末喷涂橘皮纹以及橡胶微凹点**，导致近景表面显得像“干净平滑的 CG 塑料色块”。

你现在的任务是：**严格阅读并调用新接入的 `procedural-pbr-v2.1.0` 工具包**，为整套台架、前臂肌腱鼓轮、万向节手腕、Shadow 哑光黑掌指、亮银轴承与三阶魔方创作、拟合、烘焙并接入真正的**物理米制六通道 / 三贴图（`basecolor.png` + `+Y normal.png` + `orm.png`）PBR 材质体系**！

---

## 2. `procedural-pbr-v2.1.0` 工具包路径与已验证调用方式

- **工具包根目录（只读使用其 CLI，不要往工具包目录内写业务文件；工程输出目录统一放在本项目 `/root/autodl-tmp/dactyl-rubik-cad-codex/pbr/` 下）**：
  `PBR_ROOT=/root/autodl-tmp/GameDev/WebGame/Skills/Subskills/procedural-pbr-v2.1.0`
- **必读技能文档**：
  - `$PBR_ROOT/skills/procedural-pbr/SKILL.md`
  - `$PBR_ROOT/skills/procedural-pbr/references/authoring.md`
  - `$PBR_ROOT/skills/procedural-pbr/references/inverse-fit.md`
  - `$PBR_ROOT/skills/procedural-pbr/references/common.md` 与 `$PBR_ROOT/skills/procedural-pbr/examples/steel/generate.ts`、`patina/generate.ts`
- **环境准备（已在 `scripts/env.sh` 预置好 `PBR_ROOT` 与 `PBR_BROWSER`，无头 RTX 5090 Chromium 预览已打通，注意保持 `TMPDIR` 为短路径 `/root/autodl-tmp/dactyl-rubik-cad-codex/.runtime/tmp` 防止 Chromium Unix Socket 路径超长）**：
  ```sh
  source /root/autodl-tmp/dactyl-rubik-cad-codex/scripts/env.sh
  # 在 $PBR_ROOT 下调用 src/cli.ts，输出目录指向本项目绝对路径 /root/autodl-tmp/dactyl-rubik-cad-codex/pbr/<name>：
  (cd "$PBR_ROOT" && node src/cli.ts init /root/autodl-tmp/dactyl-rubik-cad-codex/pbr/orange_collar --example steel)
  # 修改 generate.ts / brief.json / fit.json 后：
  (cd "$PBR_ROOT" && node src/cli.ts bake /root/autodl-tmp/dactyl-rubik-cad-codex/pbr/orange_collar --size 512)
  (cd "$PBR_ROOT" && node src/cli.ts preview /root/autodl-tmp/dactyl-rubik-cad-codex/pbr/orange_collar --suite game)
  (cd "$PBR_ROOT" && node src/cli.ts verify /root/autodl-tmp/dactyl-rubik-cad-codex/pbr/orange_collar)
  (cd "$PBR_ROOT" && node src/cli.ts bundle /root/autodl-tmp/dactyl-rubik-cad-codex/pbr/orange_collar --out /root/autodl-tmp/dactyl-rubik-cad-codex/pbr/shipped/orange_collar --check-rebuild)
  ```
- **局部参考图特征分析 / 逆向拟合（针对 `refs/f_001.png`）**：
  可先从 `refs/f_001.png` 裁出代表性无遮挡局部小图（存放在 `.runtime/crops/`，如安全橙箍圈局部、紫橙热氧化筒局部、米白喷涂固定座局部、哑光黑掌壳局部），使用 `node src/cli.ts analyze` 或 `node src/cli.ts fit <PROJECT> --reference <crop.png> --out ...` 进行特征度量与参数逆向拟合，**只学习真实材质粗糙度/斑驳/划痕统计规律，绝不描摹或贴原图像素**，并亲自打开每个材质构建出的 `review/hero.png`、`relight.png`、`grazing.png`、`close.png` 检查掠射高光与微观起伏！

---

## 3. 必须精修并落地的 6 套核心程序化 PBR 表面（输出至 `pbr/shipped/<id>/`）

请使用 `procedural-pbr-v2.1.0` 创作并通过 `preview --suite game` + `verify` + `bundle --check-rebuild` 验收以下 **6 套物理尺度准确的可平铺/参数化 PBR 材质**（交付分辨率建议 `512×512`，主前臂渐变筒可用 `512×512` 或 `1024×512`，保证打包进单 HTML 后总文件体积仍在 `<= 10 MB` 内）：

1. **`heat_anodized_cowl`（前臂紫罗兰-琥珀橙-钢蓝渐变热着色穿孔阳极氧化铝筒，`sizeM: [0.071, 0.371]`）**：
   - **微观结构与通道**：周向精密车削拉丝细刀纹（`anisotropic` 周向微槽高度场 `~0.015–0.035 mm`）+ 阳极氧化热干涉膜层的自然云状色温斑驳起伏（对照 `refs/f_001.png` 左侧紫粉、中部暖金橙、下部深钢蓝的真实氧化层次，而非死板正弦条带）+ 装夹/检修留下的细微斜向擦痕与少量露银铝底金属碎点（`metallic` 在完整氧化膜处约 `0.62–0.75`，在擦伤露底处跃升至 `0.96`，`roughness` 在 `0.24–0.52` 间随油膜/擦痕自然变化）。
2. **`safety_orange_collar`（前段高饱和安全橙喷砂阳极/烤漆铝箍圈，`sizeM: [0.08, 0.08]`）**：
   - **对照 `refs/f_001.png`**：注意原图中橙色箍圈表面有非常真实的**细微哑光橘皮/喷砂基底 + 局部轻微磕碰掉漆暗斑/露金属微点 + 装配手印光泽不均（`roughness: 0.30–0.62`）**，通过分立覆盖（`coat -> primer/dark oxide -> bare alloy`）在 `heightM`、`roughness`、`metallic` 与线性底色中严格自洽生成。
3. **`sls_carbon_nylon`（Shadow 灵巧手哑光碳黑 SLS 激光烧结尼龙 / 喷砂黑铝掌壳与指骨，`sizeM: [0.06, 0.06]`）**：
   - **对照 `refs/f_001.png`**：原图黑手绝不是死黑平滑塑料，而是具有**SLS 尼龙特有的细腻微米级粉末烧结颗粒法线（`+Y normal` 在掠射光下呈现高级哑光漫射微粒感）、指节表面轻微磨亮擦痕与灰白微尘/指油粗糙度对比（`roughness: 0.44–0.78`，局部磨亮处 `0.30`）**，让黑色指骨在浅色实验室背景下层次分明、立体感极强！
4. **`turned_stainless_304`（双轴万向节不锈钢叉架、亮银 `MR52` 法兰轴承端盖、内六角螺栓与丝杠，`sizeM: [0.04, 0.04]`）**：
   - **微观结构**：CNC 车削/精磨不锈钢精细同心/定向拉丝纹路 + 极细微装配发丝划痕，`metallic: 0.95–1.0`，`roughness: 0.11–0.26`，配合 `35 mm` 局部地平线 AO 与法线微起伏，与哑光黑指骨形成鲜明金属质感反差。
5. **`ivory_powder_coat`（左侧暖象牙白实验台架机加工固定座块，`sizeM: [0.16, 0.16]`）**：
   - **对照 `refs/f_001.png`**：消除当前呆板的纯色白块感！做出工业铸铝表面暖米白静电粉末喷涂的**细腻橘皮微起伏（Orange-peel micro-relief）、轻微车间灰尘/擦拭痕迹与粗糙度层次（`roughness: 0.38–0.64`）**，以及波纹护套软管（`rubber`）与半球形指尖触觉垫（`tactile_elastomer`）的**高摩擦橡胶微模具纹与防滑颗粒法线**！
6. **`tactile_elastomer_and_abs`（指腹半球高摩擦弹性体 & 三阶魔方黑底 ABS 与六色微磨贴片，`sizeM: [0.05, 0.05]`）**：
   - 指尖半球与前缘三瓣防撞护圈采用高阻尼微凹点/磨砂硅胶橡胶纹理（`metallic: 0`, `roughness: 0.68–0.88` + 细密防滑微粒法线）；
   - 魔方黑底塑胶与六色贴片增加真实的**手指拨弄微细划痕与光泽起伏（`roughnessMap` + 微弱 `normalMap`）**，转动魔方时能扫出细腻的高光反射细节。

---

## 4. 关键几何 UV 尺度校准与单文件离线打包接入规范（必做！）

1. **统一公制 UV 尺度与切线（`src/cad/parts-factory.js`）**：
   - 检查所有使用 PBR 贴图的几何体（尤其是 `ExtrudeGeometry` 生成的固定座/掌板/指骨，其原始 UV 单位是 `1 = 1 mm`，而 `RoundedBoxGeometry` / `CylinderGeometry` / `LatheGeometry` / `SphereGeometry` 原始 UV 是 `[0..1]`）！
   - 在 `parts-factory.js` 中为生成网格补齐**物理毫米一致的 UV 归一化（例如将 `ExtrudeGeometry` 的毫米 UV 除以对应材质的物理周期 `periodMm`，将 `Box/Lathe/Cylinder/Sphere` 按包围盒尺寸映射到相同物理毫米密度）**，并调用 `geom.computeTangents()`（对于索引几何体）或确保 `TangentSpaceNormalMap` 导数方向正确无黑块/接缝闪烁！
   - 注意：`aoMap` 在 Three.js r187 中通过 `texture.channel = 0`（同 `procedural-pbr` 的 `src/preview/loader.js`）即可直接复用 `uv`（UV0），无需复制 `uv1`！严格遵循 `loader.js` 的色彩空间与通道绑定：
     - `basecolor`：`THREE.SRGBColorSpace`
     - `normal`：`THREE.NoColorSpace`，`normalMapType: THREE.TangentSpaceNormalMap`
     - `orm`：`THREE.NoColorSpace`，同时赋给 `aoMap: orm, roughnessMap: orm, metalnessMap: orm`，且材质设 `roughness: 1, metalness: 1`（或对公用 `orm` 加色调变体的贴片材质用 `color` 乘以纯白基底 ORM）！
2. **离线单文件打包（`scripts/build.mjs`）**：
   - 将 `pbr/shipped/<id>/game/{basecolor,normal,orm}.png`（若 PNG 较大可用 `sharp` 无损/高质量压缩为紧凑 PNG 或 WebP DataURL 内嵌进打包脚本，确保 `dist/index.html` 零外部请求且总大小 `<= 10 MB`）在启动时解码为 `THREE.Texture`（开启各向异性过滤 `anisotropy = renderer.capabilities.getMaxAnisotropy()` 与 Mipmaps！）。
3. **演播室光照微调（`studio()` in `src/cad/materials.js`）**：
   - 结合 `refs/f_001.png` 的柔和明亮实验室顶侧漫射光环境，微调 PMREM 柔光板对比度与主辅光掠射角，使穿孔紫橙圆筒的金属渐变高光、黑手 SLS 尼龙颗粒感、不锈钢轴承亮边与底部橙黑排线阴影达到照片级真实度，同时确保「CAD 带边线着色」「传动透视」「灰模」「剖面斜纹」四种工程检视样式依然清晰锐利、互不干扰！

---

## 5. 验收要求（全量回归 + 新增第 11 张「微距掠射 PBR 质感特写图」）

1. 全部 6 套 `procedural-pbr` 材质工程须各自通过 `(cd "$PBR_ROOT" && node src/cli.ts verify /root/autodl-tmp/dactyl-rubik-cad-codex/pbr/<id>)`（`technical: "pass"`）并导出到 `pbr/shipped/<id>/`。
2. `npm test` 全部单元测试继续 100% 通过，`npm run build` 产出的 `dist/index.html` 零外链且 `<= 10 MB`。
3. 更新并运行 `npm run verify:gpu`（RTX 5090 硬件 Vulkan 渲染）：
   - 重新生成全部原有的 10 张 `1920×1080` 验收截图 + 36 帧 `captures/dactyl_rubik_demo.gif`；
   - **新增第 11 张微距掠射验收图 `captures/11_pbr_macro_grazing_closeup.png`**：将相机拉近至前臂橙箍/穿孔紫橙鼓轮开口、不锈钢万向节与大拇指/食指关节轴承及魔方角块的微距斜掠射视角，直观展示六通道 PBR 法线微起伏、车削刀纹、掉漆微边与 SLS 尼龙颗粒质感！
4. 亲自读取对比优化前后的 `01_lab_clean_rubik_hero.png`、`11_pbr_macro_grazing_closeup.png` 与 `refs/f_001.png`，确认无 UV 拉伸、无法线接缝黑斑、无过曝死白或死黑后，更新 `REPORT.md` 并执行 `git commit`。
