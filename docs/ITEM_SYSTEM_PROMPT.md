# 赛道问号箱与道具系统 · 生成提示词

> 这份文档既是可以直接交给编码智能体的提示词，也是本次实现的参数说明。复制“1. 提示词”整段即可重新生成同样的功能；后面的章节记录落地细节，方便后续加道具。

## 1. 提示词（可直接复制）

```text
在现有 Three.js 卡丁车游戏里加入“赛道问号箱 + 随机道具”系统，保持单人、本地双人和三条赛道都能玩。

一、问号箱
1. 每条赛道固定生成 3 排问号箱，每排 5 个，横跨路面；箱子可以直接穿过，不做物理阻挡。
2. 每排的位置必须可配置：在赛道定义里提供 itemRows，每项支持比例位置 at（0..1）或绝对距离 s，以及 count、spread；位置要能单独调整，不能写死在渲染代码里。
3. 箱子放在路面内，左右按半宽收窄，避免悬空或埋进护栏；三条赛道各用一组不同的位置。
4. 箱子被碰到后进入 4.5 秒冷却，期间隐藏；冷却结束重新出现。

二、道具
1. 每个箱子给一个随机道具；同一时间只能持有一个，持有期间再碰箱子不再给。
2. 道具定义集中在 src/items/items.js 的 ITEM_DEFS 里，每个道具有 id、name、window（可调参数）、use(context) 三个部分；新增道具只改这个表，不改比赛逻辑。
3. 先实现两个：
   - boost：按道具键后加速 2.4 秒，速度上限和加速度提升，HUD 显示剩余时间。
   - slow：按道具键后随机选择一名其他未完成比赛的赛车，使其减速 2.6 秒，速度倍率 0.46；不能选自己，也不能选已完赛车辆。
4. 使用道具要有独立按键：P1 默认 E，P2 默认小键盘 2；必须加入键位系统，可在设置里改键、检测冲突、持久化。

三、接入
1. 比赛固定步长里处理：读输入 → 拾取判定 → 使用道具 → 车辆物理 → 碰撞 → 进度。
2. 车辆物理读取 slow 剩余时间，减速期间把目标速度和加速度乘以 slowFactor；时间结束恢复。
3. AI 也会拾取道具，并在持有约 1.2 秒后自动使用，保证道具对全场生效。
4. HUD 在速度面板里增加道具槽：图标、名称、当前按键；被减速时给出明显状态。
5. 3D 箱子用程序化 CanvasTexture 画“?”，不引入外部图片；箱子轻微浮动/旋转，冷却时隐藏。

四、测试与验收
1. 三条赛道都恰好 3 排 × 5 个箱子，且每个箱子投影在路面内。
2. 碰到箱子只获得一个道具，箱子进入冷却，持有期间不能重复拾取。
3. boost 的持续时间、速度提升正确；slow 只选一个目标、目标速度被压低、时间结束恢复。
4. slow 不会选自己或已完赛车辆。
5. 原有单测、双人测试、三条赛道完整比赛不回归；npm run build 通过。
```

## 2. 已落地的参数

| 项 | 值 | 位置 |
|---|---|---|
| 每排数量 | 5 | `src/items/boxes.js` `DEFAULT_BOX_COUNT` |
| 每赛道排数 | 3 | `src/track/Track.js` 的 `itemRows` |
| 箱子半径 | 1.55 m | `boxes.js` |
| 拾取判定 | `radius + 0.55` | `Race.updateItemBoxes()` |
| 冷却 | 4.5 s | `BOX_RESPAWN` |
| boost 时长 | 2.4 s | `ITEM_DEFS.boost.window.duration` |
| slow 时长 | 2.6 s | `ITEM_DEFS.slow.window.duration` |
| slow 倍率 | 0.46 | `ITEM_DEFS.slow.window.factor` |
| 默认键 | P1 `KeyE` / P2 `Numpad2` | `src/core/keymap.js` |

三条赛道的排位置：

| 赛道 | 三排位置（赛道比例） |
|---|---|
| 纸艺巨城 Wallwatch | 0.16 / 0.47 / 0.77 |
| 零号街区 Neon | 0.14 / 0.45 / 0.74 |
| 屏峰环线 Pingfeng | 0.13 / 0.43 / 0.72 |

改位置只需要改 `src/track/Track.js` 里对应的 `itemRows`；`count` 改每排数量，`spread` 改横向宽度（留空则按半宽自动计算）。例如：

```js
itemRows: [
  { at: 0.12, count: 6, spread: 3.2 },
  { at: 0.40, count: 5 },
  { at: 0.70, count: 5 },
],
```

## 3. 道具定义窗口

`ITEM_DEFS` 的每一项：

```js
boost: {
  id: 'boost',
  name: '脉冲加速',
  window: { duration: 2.4 },
  use({ kart }) {
    kart.boostLength = this.window.duration;
    kart.boost = this.window.duration;
  },
}
```

`use(context)` 接收 `{ kart, karts, random }`，返回 `id`。新增道具时只需要：

1. 在 `ITEM_DEFS` 加一项；
2. 在 `ITEM_IDS` 里登记 id；
3. 如果 HUD 需要不同图标，在 `src/ui/UI.js` 的图标映射里加一个字符。

`randomItemId(random)` 当前在两个道具之间等概率抽取；要改权重，只改这个函数。

## 4. 实现映射

| 功能 | 文件 |
|---|---|
| 道具表、随机、名称 | `src/items/items.js` |
| 箱子生成、冷却 | `src/items/boxes.js` |
| 三赛道排位置 | `src/track/Track.js` |
| 拾取/使用/AI 自动用 | `src/race/Race.js` |
| 减速物理 | `src/vehicles/physics.js` |
| 道具键 | `src/core/keymap.js`、`src/core/Input.js` |
| HUD 道具槽 | `index.html`、`src/ui/UI.js`、`src/styles/main.css` |
| 3D 问号箱 | `src/render/ItemBoxes.js`、`src/render/Graphics.js` |
| 测试 | `tests/unit/items.test.js` |

## 5. 验证

```bash
npm test          # 30 项：含 5 项道具测试与 1 项道具键测试
npm run build     # 生成 dist/play.html
npm run test:browser  # 需要 Chrome；本机未安装时跳过
```

本次验收：30/30 单测通过；三条赛道 45 个箱子全部在路面；拾取、冷却、boost、slow、排除自己/完赛者均有断言；生产构建通过。


## 6. 截图

![赛道上的问号箱](screenshots/items-row.png)

![拾取后的道具槽](screenshots/items-hud.png)

