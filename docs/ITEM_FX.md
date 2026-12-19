# 道具使用特效

2026-12-20 新增。目标是让七种道具在使用的瞬间都有**一眼可辨认**的三维反馈，同时不改变任何驾驶、碰撞或道具规则，也不使用遮住赛道中央的整屏闪光。

## 设计原则

- **只读表现层**：`Race` 仍然只负责物理状态、道具倒计时和命中结果；特效只读取 `kart.boost/shield/slow/emp/chassis/lock/item/*` 与一次性 `itemUse` 事件，不向 `physics`、`Race` 或 `Input` 写回数据。
- **绑定真实车辆**：每个效果跟随实际使用或命中的那辆车；双人模式左右半屏各自看到自己与对手的特效，不会把 P1 的光束画到 P2 身上。
- **不挡操作**：没有全屏 overlay，也不改变输入、镜头或转向手感；半透明粒子、光束和线框悬浮在车辆周围。
- **立即清空**：切图、重新开局、结算返回菜单时 `itemFx.clear()`，不把上一局的特效带进下一局。

## 七种道具的视觉语言

| 道具 | 使用后画面 | 持续时间来源 |
|---|---|---|
| 脉冲加速 | 车尾左右两侧向下外张的**蓝白三层火焰**，喷口有蓝色光环，车后 1.9 m 扩散蓝色冲击环 | `kart.boost` 剩余时间（默认 2.4 s，可由强度/配置调整） |
| 干扰脉冲 | 被命中车周围的**品红旋弧**、底部减速环，以及从使用者到目标的品红细光束 | `kart.slow` 剩余时间（默认 2.6 s） |
| 电磁飞镖 | 被命中车外围的**青白电笼**：两道竖环、上下双环和锯齿状电弧 | `kart.emp` 剩余时间（默认 2.5 s） |
| 碎纸地雷 | 赛道上的**金色地环 + 小锥体 + 竖直光柱**；投放瞬间车尾有金色冲击环 | 地雷存活期间，被触发后消失 |
| 折纸护盾 | 车身的**绿色透明穹顶**、折纸接缝线、地面绿色光环 | `kart.shield` 剩余时间（默认 6 s） |
| 磁轨底盘 | 车身两侧的**紫色轨道**、四轮紫环与底部光环 | `kart.chassis` 剩余时间（默认 4 s） |
| 尾流钩索 | 使用者与目标之间的**加粗双光束**（外层粉紫、内层亮粉），两端锁定环与牵引环 | `kart.hook` 持续期间，触发后清除 |

被护盾挡住时播放的是白色阻挡环和 `block` 反馈，而不是被命中者的持续减速/电笼效果。

## 代码地图

| 文件 | 职责 |
|---|---|
| `src/render/ItemFx.js` | 全部三维特效：每辆车的 `rig`（火焰、护盾、旋弧、电笼、底盘、锁环），地雷、钩索光束、一次性冲击/连接 `cast`，以及 `trigger` / `update` / `clear` / `snapshot` |
| `src/render/Effects.js` | 补充粒子颜色，并为磁轨底盘添加紫色拖尾粒子 |
| `src/render/Graphics.js` | 创建 `ItemFx` 时传入地图 ID（纸艺地图与霓虹地图的高度不同），每帧把 `race` 与 `environmentTime` 交给 `itemFx.update` |
| `src/main.js` | `itemUse` 事件统一调用 `itemFx.trigger`，补充音效/粒子/播报；`itemBlocked` 播放阻挡反馈；`state` 改变时清空；测试 API 增加 `giveItem(slot, item)`、`useItem(slot)`、`itemFx` |
| `tests/e2e/item-fx.test.js` | 逐一断言七种特效的 `snapshot`，并覆盖双人分属、答题拿道具后使用、无 console error |

`ItemFx.snapshot()` 提供可断言的轻量状态：`boost/shield/slow/emp/chassis/hook/lock/mines` 等持续时间，`casts` 列表，以及每辆车的 `rigs` 布尔状态。测试不依赖具体网格数量或截图颜色。

## 验证

- 单元测试：`npm test`，65 项全部通过（特效不改变既有物理/道具单测）。
- 浏览器回归：`npm run test:browser`，14 项中 **9 项通过、5 项 Chrome 用例因本机未安装 Chrome 跳过、0 失败**；其中 `every item use drives its own 3D effect in solo, duo and quiz mode` 通过（约 31.8 s）。
- 生产构建：`npm run build`，生成 `dist/play.html`，约 9.53 MB，离线可用。
- 截图（均为 1440×900，真实 Edge CDP 截取，脚本见工作区 `analysis-tools/itemfx-shot.mjs`）：
  - [脉冲加速：车尾蓝白火焰](screenshots/itemfx-boost.png)
  - [双人模式：P1 加速、P2 折纸护盾](screenshots/itemfx-duo.png)
  - [电磁飞镖：目标车电笼](screenshots/itemfx-emp.png)
  - [双人模式：P2 看到身后地雷光柱](screenshots/itemfx-mine.png)
  - [答题模式答对后使用脉冲加速](screenshots/itemfx-quiz.png)

### 复现截图

```powershell
# 在仓库根目录；需要已安装的 Edge
npx vite build --mode e2e --outDir dist-test
node scripts/standalone.mjs dist-test
node ..\analysis-tools\itemfx-shot.mjs
```

脚本把 `itemfx-*.png` 输出到工作区 `latest-shots/`，并在控制台打印每个道具的 `snapshot`、`casts` 与 `errors`（全部应为空数组）。
