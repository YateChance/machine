# 创作接口

每种材质是一个本地目录。brief.json 的 input 为 text，prompt 是非空描述，sizeM 为米制宽高，seed 是整数，params 下放数值参数。init 后可直接查看 kit.ts 函数签名。入口导出以下函数，可返回 Promise。

```ts
import type { Context, Surface } from './kit.ts'
export default function generate(ctx: Context): Surface {
  // 在这里建立结构并填充各场
}
```

- 在 (i+.5)/width、(j+.5)/height 的像素中心计算，行向下，卡片中的 v 在第一行接近 0，映射为 Three.js 的纹理坐标 V = 1 − v。物理尺度决定间距。平铺可以用整数格 noise / fbm、wrap、周期 blur 和跨边界的最近形状距离。roundedBox 返回负内的有符号距离。stream(seed,'layout') 与表面细节分流，按砖、板、纤维区分 ID。先保证大形可辨，然后检查每像素米数，滤掉无法解析的高频。
- 返回紧密排列的 Float32Array。baseColorLinear 长度为像素数的 3 倍，逐像素线性 RGB [0,1]。roughness、metallic 每像素各一个 [0,1]。heightM 每像素有符号米数。可选 ao 为 [0,1]，1 无遮蔽。可选 detailNormalTS 为交错、单位化、有符号的切线空间 xyz，z>0。可选 debug 是命名标量遮罩表，值 [0,1]。完整案例见 [wall](../examples/wall/generate.ts)。
- 保持生成代码可独立重建。静态生成器只导入同目录的 .ts 模块和 Node 内建库，使用显式扩展名，无网络、时间或 Math.random 依赖。bake.ts 和 job.json 为保留文件名。代码会执行，先检查外来配方。
- 烘焙器在周期边界按米求导，输出切线 +Y 法线，高度灰度 16 位，解码为 offsetM + sample/65535 × spanM。颜色转 sRGB，其他为数据。局部 AO 按 35 mm 半径内的八方向地平线近似。ORM 的 RGB 依次为 AO、粗糙度和金属度。游戏示例用实际贴图，普通平面不做几何位移。

