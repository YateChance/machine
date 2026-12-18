# 把一个机制接进自己的材质

需要的是一张遮罩、一套相关场，还是完整试片？先确认自己要保留的结构、颜色和材质响应。一次只替换一层，固定输入、种子、米制幅面和分辨率。浅裂、微损和远景都要保留原实现作对照。

完整包支持下列 CLI。仅有轻量源码包时，直接从 src 导入同名 TypeScript 文件，或按 src/modules.ts 的 sourceSet 复制依赖。轻量包不带工作台与浏览器。

| ID 与文件 | 首要控制 | 亮区含义与拒用条件 |
|---|---|---|
| leatherGrain · mech-leather.ts | pitchM 粒距，aspect 长宽比，angleDeg 顺时针度，breakup 断续程度 | 凸粒。先看 grain、groove、pores。只有孔洞时跳过。粒距小于约两像素时提高测试分辨率 |
| tileChips · mech-tile.ts | chipSizeM 半长，chipDensity 受击比例，chipStrength 剥落量 | chips 越亮，缺口越深。检查 tile、clay、glaze、split。排版相位不匹配时改用手写采样器 |
| soilCracks · mech-soil.ts | soilPitchM 名义裂块节距，默认 0.048 m | crack 主裂，lip 裂肩。早期开放裂纹可保留递归线网。干缩强弱看 dry |
| barkGrooves · mech-bark.ts | barkWidthM 拉伸前名义宽度，默认短边的 2% | groove 包含 branch。整面检查纵沟和长线重复 |
| barkFine · mech-bark.ts | barkWidthM 名义宽度，默认 0.004 m | 近景细分支。宽度含义与长纵沟有差异。短边至少 0.025 m，最多 2048 条主线 |

## 手写 generate.ts

在可编辑工程根目录保留原来的 kit.ts、brief.json、generate.ts。执行 `node src/cli.ts mechanism soilCracks --install PROJECT --json`。只补齐本项缺失的源码。检查 changes.local 里保留的本地改动。工程不需要 plan.json。先保留已有算法产生的 original，再将下方调用接进原函数。

```ts
import {soilCracks} from './mech-soil.ts'

// original 和 allowed 都是归一化 Float32Array，长度为 width * height。
const result = soilCracks(ctx, {
  base: original, mask: allowed,
  mix: ctx.params.crackMix ?? 1, soilPitchM: 0.048
})
for (let i = 0; i < result.field.length; i++) {
  heightM[i] = bedM[i] - 0.0036 * result.field[i]
}
const debug = {...priorDebug, ...result.debug}
```

- `field` 是供作者使用的混合结果。`debug` 同时提供候选原场和 field。将 debug 放入返回的 Surface，运行 `node src/cli.ts bake PROJECT --size 512 --debug`。用 review/fields 对照，颜色、高度和粗糙度如何响应由作者决定。勿在已有凹槽上重复扣深。
- `mix` 从 0 到 1，0 旁路候选并返回原场副本。省略 base 时原场按零处理。`mask` 控制哪里允许替换，黑处精确保留原值。`support` 只乘候选本身，适合用砖面限制缺口。已有正向抬升的场可设 `carve:true`，候选变为 `base × (1 − raw × support)`，再按 mix 与 mask 混合。
- `seed` 默认取 projectSeed，纯手写取 ctx.seed。显式 seed 优先。手写与分层核对时要传同样的上游场、选项、米制 sizeM 和有效种子。砖片位置默认从工程种子的 layer/shape 子流派生，破损位置、剖面可分别用 positionSeed 和 shapeSeed 控制。自定义排版要核对 layoutSeed、cols、rows、gapM、radiusM、jitter、stagger 和相位。
- 多通道响应建议直接使用 grainFields、ceramicChipping、soilFields 或 barkFields。需要同步干泥裂肩时调用 withSoilCrack。深度使用米制原场，调试图 depth 已按 2.15 mm 归一化截断。范围约束通常只针对直接写入，派生法线、AO 和裂肩可能影响邻域。

## 分层工程

```sh
node src/cli.ts init work/dry --prompt "晒干的黄褐泥地，干裂成块" --family soil --size-m 0.48,0.48 --no-study
node src/cli.ts recommend work/dry --json
node src/cli.ts study work/dry --mechanism soilCracks --size 512 --render --out work/dry-test
node src/cli.ts pick work/dry-test --variant custom --out work/dry-edit
node src/cli.ts bake work/dry-edit --size 1024 --debug
```

查看 study.json 的 baseline。plan-scaffold 表示按计划搭草图，未运行原来的手写 generate.ts。layered-project 表示使用已有分层源码。先看原层、候选遮罩和受影响的六图，若不合适可选 base 或直接保留原工程。计划缺少对应层或排版已改写时，可选择手写接口。

选用后，查看 study.json 的 mechanism 节点。prior 是原层源码的逐字节备份，mix 给出 plan.json 内实际控制名。比如 cracksMix 设 0 回到上一层实现，cracksGain 设 0 则关闭整层。重复接入会自动加数字后缀。可用 `study work/dry-edit --layer cracks --set cracksMix=0 --out work/rollback` 比较。若计划缺少 cracks，实际接线和控制名以报告为准。

原始机制调试图以层名加短横线开头，如 cracks-dry.png。未加后缀的 cracks.png 是传递前的主遮罩。非结构层先量化到 8 位，再乘 Gain 传给下游。旧版自定义 material.ts 缺少 trace 时保留作者文件，报告 trace 为 false，仍可看主遮罩。可参照随包的 src/material.ts 添加 trace。

## 直接拆解完整工程

```sh
node src/cli.ts mechanism --list
node src/cli.ts mechanism tileChips --new work/chipped
node src/cli.ts bake work/chipped --size 512 --debug
node src/cli.ts preview work/chipped --suite game
node src/cli.ts bundle work/chipped --check-rebuild --out work/chipped-asset
```

`--new` 创建可改写的完整多场示例。brief.json 中 enabled=0 分别切回基础皮革、完好砖面、无主裂泥土或无次级纵沟树皮。tileChips 试片分开控制 water 与 deposits。树皮和干泥可用 cutGain 单独调主沟切深。把试片中的结构迁移到自己的响应后，重新检查实际画质。

每个 bundle 的 source 目录可移出开发工程，在该目录执行 `node bake.ts ../rebuilt`。这一步只需要 Node 24+ 和归档内容。
