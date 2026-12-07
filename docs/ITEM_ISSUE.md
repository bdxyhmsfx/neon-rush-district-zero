# [Feature] 赛道问号箱与两个随机道具

## 背景 / 问题

三条赛道目前只有驾驶、漂移和检测门，缺少《马里奥赛车》式的道具互动。玩家之间只有速度差，没有“追上/反超”的随机变量；AI 也只会按路线行驶，不会使用道具。

## 目标

- 每条赛道固定生成 3 排问号箱，每排 5 个，位置可按赛道配置。
- 箱子可直接穿过，碰到后随机获得一个道具；持有期间不能重复拾取。
- 先实现两个道具：
  - **脉冲加速**：按道具键后加速 2.4 秒。
  - **干扰脉冲**：按道具键后随机让一名其他未完赛赛车减速 2.6 秒（速度倍率 0.46）。
- 道具键可改键：P1 默认 `E`，P2 默认小键盘 `2`。
- HUD 增加道具槽；AI 也会拾取并使用道具。

## 范围

**做**

- `src/items/items.js`：道具表、随机抽取、名称。
- `src/items/boxes.js`：三条赛道的箱子生成、冷却、重置。
- `src/track/Track.js`：每条赛道三排 `itemRows`。
- `src/race/Race.js`：拾取、使用、AI 自动使用。
- `src/vehicles/physics.js`：减速窗口与恢复。
- `src/core/keymap.js`、`src/core/Input.js`：道具键。
- `src/ui/UI.js`、`index.html`、`src/styles/main.css`：HUD 道具槽。
- `src/render/ItemBoxes.js`、`src/render/Graphics.js`：程序化 3D 问号箱。
- 单测与文档。

**不做**

- 不做道具库存、多个道具槽、投掷物、护盾、瞄准。
- 不改赛道几何、不引入外部图片/模型。
- 不做联网多人。

## 设计要点

- 箱子按赛道比例 `at` 定位，`count` 控制每排数量，`spread` 控制横向宽度；三条赛道位置不同。
- 道具定义集中在 `ITEM_DEFS`，每项含 `window` 参数和 `use(context)`，新增道具只改表。
- 减速只改目标的速度上限与加速度，时间结束自动恢复；不选自己、不选已完赛车辆。
- AI 拾取后约 1.2 秒自动使用，保证道具对全场生效。

## 验收标准

- [x] 三条赛道各 3 排 × 5 个箱子，全部投影在路面内。
- [x] 碰到箱子只获得一个随机道具，箱子 4.5 秒冷却。
- [x] 持有道具时不能重复拾取。
- [x] boost 持续 2.4 秒并提升速度。
- [x] slow 随机选一名其他未完赛车辆，速度被压低，结束后恢复。
- [x] slow 不选自己或已完赛车辆。
- [x] 道具键可改、冲突检测正常。
- [x] 原有 29 项测试 + 新增道具/键位测试共 30 项全部通过。
- [x] `npm run build` 通过，离线试玩页可启动。

## 验证

```bash
npm test        # 30/30
npm run build   # dist/play.html
```

截图：`docs/screenshots/items-row.png`（赛道上的问号箱）、`docs/screenshots/items-hud.png`（拾取后的 HUD）。

## 补充信息

完整提示词与参数说明见 `docs/ITEM_SYSTEM_PROMPT.md`。
