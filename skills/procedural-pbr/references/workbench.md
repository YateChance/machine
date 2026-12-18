# 分层材质试验

在工具包根目录使用 Node 24。下方命令采用公开砖墙案例，路径均可替换。所有执行源码的命令仅用于受信任的本地项目。工作区和输出目录分开，选中的分支可以独立继续开发。

## 一次起稿

```sh
node src/cli.ts init work/wall --prompt "雨后红砖墙，重点观察崩边，缝隙长青苔" --size-m 1.92,1.2 --seed 17
node src/cli.ts pick work/wall/trial --variant base --out work/chosen
node src/cli.ts study work/chosen --auto --layer wet --out work/film
```

先看 work/wall/index.html 和 trial/index.html，再决定是否执行后两行。示例的 base 可以换成任意实际 ID。每层的机制、取舍和建议范围写入 start.md，start.json 给出图层依赖、试验结果及可复制的模块路径。plan.json 可编辑。新建命令 init 与 plan 在有文字或图片时走同一路径。空白工程和 --example 保持原流程。

- 默认 256²，目标分辨率另用 --size 指定。--trial-size 64 到 512 可调整试验规模，--layer 指定重点层，--render 额外渲染 Three.js，--no-study 只规划并写候选代码。默认固定光照只供快速检查。参考图先看 reference/index.html。
- 每组从基线出发，一次比较一个变量。最多尝试四个备选，按六图和高度物理编码去重，通常留三个。若画面没有变化，可能只剩基线。未知基底时仅在试验中临时假设一个连续起伏场，原计划保持 custom，先确认材料身份。
- options/ 中的 .ts 是独立层模块，使用时会被放入试验工程根目录。可复制改写，再执行 `node src/cli.ts study work/wall --layer wet --source work/wall/options/wet-cavity.ts --out work/alternative`。若与原层相同，图像也应一致。手写层导出 sample(ctx, inputs)，返回宽 × 高的 Float32Array，数值 0 到 1。不能把完整生成器作为单层传入。
- 起稿页是快照。改计划后用 study PROJECT --auto --out NEW_DIR 另做对照。--auto 可搭配 --size、--layer、--render，不与显式替换方案混用。pick 从已烘焙快照取回字节，在选回工程里继续改。原工程手写 generate.ts 时，分层试验不会自动迁入这段代码。

## 建立或读取规划

```sh
node src/cli.ts plan work/brick --prompt "雨后旧红砖墙，崩边并有青苔" --size-m 1.92,1.2 --size 1024
node src/cli.ts plan work/brick --check --json
node src/cli.ts plan work/brick --impact wet
node src/cli.ts recommend work/brick --layer shape --example --json
```

参考图从 `init NEW --reference IMAGE --prompt "需求"` 开始。核对 reference/plan.md、颜色是否可信、像素是否允许采样，按需用 `plan NEW --check` 复核。guided 只读 reference.ts 里的数值，试验默认仅在有候选色时试用第一个色簇。若颜色来自灯光，改用手选线性色。sampled 读取局部拼接的高频反差，关掉 sampleDetail 对照底色和粗糙度。方向、频率和色簇都是候选证据，由作者确认后接入代码。

已有项目的 `plan PROJECT` 只在缺少 plan.json 时创建文件。再次调用读取你的修改。检查 brief.json 与 plan.json 中的输入、尺寸、种子、图片身份和选区一致。每层的 from 是输入场，channels 是允许直接作用的通道。height 由生成器以米计，法线和遮蔽随之派生。设置 selected 选择算子，decision 说明原因，params 的数值按名称并入 ctx.params，同名时以计划为准。参数必须在实际算法里使用才产生作用。先用 --impact 检查受影响范围。遇到错误应修订计划，保留证据与原稿。

主结构要能独立说明材质身份。切换算法前用 `ops --search "边缘破损"` 定位，`ops edgeDamage --json` 查接口、单位、输出和误用，`ops edgeDamage --example` 只输出 TS 源码。独立算子练习可以用 `ops ID --write PROJECT` 写入 study-ID.ts。独立练习与分层模板使用的参数可能不同。以 layer-*.ts 中的实际幅面换算为准。blendNormals 返回三通道，适合在 material.ts 内直接合成额外细节法线，不可当作标量遮罩。

分层项目以 plan.json 决定连接关系。recommend --example 提供建议的初始实现，JSON 中的 layerCode 是分层示例，card.code 是独立练习。查看作者修改时请直接读项目里的 layer-*.ts 和 material.ts。composition.md 与 structure.ts 是另一条单独练习路径，分层试验无需编辑它们。

## 比较一次只改一个原因的方案

```sh
node src/cli.ts study work/brick --layer shape --ops voronoiFracture --without wet,moss --set jitter=.2 --out work/trial --size 256 --render
node src/cli.ts pick work/trial --variant base --out work/chosen
```

页面 index.html 可以同步缩放、查看单图与平铺、通道、各层遮罩和差异。shaded 为统一的近似 CPU 光照，--render 增加 Three.js 预览。study.json 记录变动的源码、实际改变的贴图和超出计划范围的变化。base、op-算子、off-层、param-参数、custom 是平行方案，各自只相对基线变化一项。多个 --set 值用逗号分隔，使用不同参数名。需要联动改动时，先选定一版，再继续下一轮。未指定对照时优先比较候选算子，或关闭指定层，未指定层时默认关闭末层。

pick 从已试验的构建快照恢复可编辑工程。编辑原项目不会覆盖试验数据。选定后通常只需修改 layer-层名.ts、plan.json 或 material.ts。通用试验只给初始结构与通道响应，木节、分层涂料等特殊机制参考对应示例并按任务重新实现。不要直接将初始参数当成成品。

## 自行实现与局部修改

替换一层时，可将下述内容存入 work/new-wet.ts。相对导入按选定项目根目录解析。每个输入场都包含该上游层的强度，独立的种子由层 ID 派生。输出需要 width × height 个 0..1 浮点值。修改前检查 from 中确实有引用的层。

```ts
import {fbm,smooth,type Context} from './kit.ts'
import {field} from './fields.ts'
export function sample(ctx:Context,inputs:Record<string,Float32Array>){
  const face=inputs.shape
  return field(ctx,(u,v,i)=>{
    const patch=fbm(u,v,5,4,ctx.seed,4)
    const drip=fbm(u,v,37,2,ctx.seed+1,3)
    return smooth(.42,.78,.63*patch+.37*drip+.23*(1-face[i]))
  })
}
```

```sh
node src/cli.ts study work/chosen --layer wet --source work/new-wet.ts --out work/check
node src/cli.ts pick work/check --variant custom --out work/next
node src/cli.ts study work/next --layer wet --set wetResponse=.3 --out work/water
```

--source 编译并执行局部替代实现，保留基线，适用于已能运行的方案。对于未识别的材料，在首次试验前为各个 custom 层提供 layer-ID.ts，导出上述 sample 函数。也可以先把 selected 改成现有算子进行试验。若改变了分层项目中绑定的算子或增删了层，重新 study 和 pick 生成绑定。修改已选中的同一算法时可直接编辑 layer-ID.ts，保留文件首行标记。

wetGain 表示长期湿润程度，影响依赖它的青苔层。wetResponse 仅调节当前水膜对颜色和粗糙度的影响。用固定尺寸和种子检查独立响应。若有其他局部状态，按相同方式把覆盖区域和响应强度分开。

```sh
node src/cli.ts audit-edit work/water/variants/base work/water/variants/param-wetResponse --parameter wetResponse --mask wet --lock shape,surface,moss --changes basecolor,roughness
```

检查通过仅说明这些约束得到满足。对着实际画面取舍，再在所选工作副本执行 bake、preview --suite game、verify 和 bundle --check-rebuild。
