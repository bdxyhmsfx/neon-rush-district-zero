## 背景

《霓虹疾驰 · 零号街区》目前是单人类架构：`Race` 只维护一个 `player`，`Graphics` 只追一辆车，`UI`/`Audio` 只读 `race.player`。双人模式不是加一张键位表，而是把“单玩家”抽象成“玩家数组”，再加左右分屏与可重绑定键位层。

## 目标

- 主菜单新增“本地双人”，左右各 50% 分屏。
- 4 车：2 名真人 + 2 名 AI；真人后排同排发车，AI 前排。
- P1：`W A S D + Space + R`；P2：方向键 + 右 Shift/小键盘 0 漂移、`/` 或小键盘 1 复位。
- 设置内可逐动作改键：冲突拒绝、Esc 取消、恢复默认、`localStorage` 持久化。
- 两人都完赛才结算；双人不写单人纪录；HUD/小地图/倒计时/引擎声按玩家分离。

## 技术要点

- `Race`：`MODE.SOLO/DUO`、`players`、双输入、双人完赛判定。
- `Input`：keymap 分发 + `captureNext` 录制；`preferences` 存 `neon-rush.keymap.v1`。
- `Graphics`：双 `CameraRig`；双人用 scissor 两次 `renderer.render` 绕过 `EffectComposer`，关闭 Bloom。
- `UI`/`Audio`：双 HUD、双引擎声像。

## 验收

- `npm test` 全过；`npm run build` 成功；Edge e2e 验证分屏、双人同时加速、暂停、改键持久化、无 console error。
- 已知限制：无 DNF 超时；P1→P2 顺序不能直接对调默认键；双人关闭 Bloom。

实现细节与代码地图将随实现 PR 一起提交（`docs/DUO_MODE.md`）。
