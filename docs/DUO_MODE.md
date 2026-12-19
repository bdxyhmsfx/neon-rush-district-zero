# 本地双人模式开发记录

## 功能

- 主菜单可在“单人竞速 / 本地双人”之间切换；双人时左右各 50% 分屏，P1 在左、P2 在右。
- 场上仍是 4 辆车：P1、P2 为真人，03/04 号 AI（紫电、金属蜂）在前排，两名真人同排从后排发车。
- 两名真人各自拥有独立的键位、HUD、小地图、漂移蓄能和结算行；两人都完成三圈才结束比赛。
- 拾取/刷新道具或答对题目后，每条半屏各自在顶部浮出约 1.8 秒的半透明文字提示（`docs/screenshots/pickup-toast-duo.png`）；提示不拦截鼠标，双人提示互不覆盖，窄窗口会下移让开顶部计时和排名面板。
- 设置页可以重绑 P1/P2 的加速、刹车、左转、右转、漂移、复位六个动作，冲突键和系统保留键会被拒绝，支持 Esc 取消与恢复默认。
- 键位保存在 `localStorage` 的 `neon-rush.keymap.v1`；双人成绩不写入单人最快记录。

## 默认键位

| 动作 | P1 | P2 |
|---|---|---|
| 加速 | `W` | `↑` |
| 刹车 / 倒车 | `S` | `↓` |
| 左转 / 右转 | `A` / `D` | `←` / `→` |
| 漂移 | `Space` | `ShiftRight` 或 `Numpad0` |
| 复位 | `R` | `/` 或 `Numpad1` |

## 代码结构

- `src/core/keymap.js`：键位纯数据与冲突检测，不依赖 DOM，可直接在 Node 中测试。
- `src/core/Input.js`：收集物理键，按 `humanCount` 分发；录制下一个键通过 `captureNext` 暴露给设置页。
- `src/race/Race.js`：`MODE.SOLO/DUO`、`players` 数组、双输入数组、双人完赛判定与结算等待。
- `src/render/CameraRig.js`：从 `Graphics` 抽出的单台追随相机；双人时两台 rig 参数化 FOV 与距离。
- `src/render/Graphics.js`：双人绕过 `EffectComposer`，用 `setScissor + setViewport` 直接渲染两次；单人路径保持不变。
- `src/ui/UI.js`、`index.html`、`src/styles/main.css`：两套 HUD、模式按钮、键位面板、双人结算。
- `src/audio/Audio.js`：两条引擎链，按左右声道区分两名玩家。

## 验证

~~~powershell
npm test
npm run build
npm run test:browser
~~~

- 单元测试 21 个全部通过，覆盖键位冲突、双输入、双人完赛、原有物理与 AI 三圈比赛。
- Edge 无头浏览器验证生产离线构建、双人分屏、两人同时加速、改键持久化，均无 console error；Chrome 用例在本机因未安装 Chrome 跳过。
- 截图：`docs/screenshots/duo-countdown.png`、`docs/screenshots/duo-race.png`。

## 已知限制

- 双人中如果一名玩家始终不完赛，比赛不会自动结算；当前没有 DNF 超时。
- 键盘冲突检测按 P1 → P2 的顺序处理，直接对调两人的默认键会被拒绝；先把占用键改走再改另一边即可。
- 双人关闭 Bloom，因为 `EffectComposer` 无法按左右半屏裁剪；单人仍按设置开启。
