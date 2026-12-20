# 《霓虹疾驰 · 零号街区》测试报告

测试日期为 2026 年 12 月 6 日。环境为 Windows x64、Intel Core i7-13650HX、Node.js 24.22.3、Vite 8.0.8 和 Chrome 158.0.8127.108。Edge 安装版本为 158.0.4370.61。Chrome 使用 SwiftShader 软件渲染和 Chrome DevTools Protocol。

## 执行结果

| 验收项目 | 验证方式 | 结果 |
|---|---|---|
| 安装与构建 | 使用缓存安装项目依赖，运行 `npm run build` | 通过，生成静态构建和独立离线试玩页 |
| 赛道和驾驶 | 车道投影、加速、减速、转向、刹车、倒车和道路外限速 | 通过 |
| 漂移与脉冲 | 检查侧滑角、三档阈值、持续时间和无效漂移取消 | 通过 |
| 检测门 | 验证高速扫掠、逆向、跳过、重复穿越和复位进度 | 通过 |
| 碰撞与排名 | 车辆推离、护栏、冲线时刻排序及停车玩家的未完赛状态 | 通过 |
| 真实键盘操作 | Chrome 注入按键，检查倒计时锁定、驾驶、逆车、短漂移和复位 | 通过 |
| 完整比赛 | Chrome 使用测试驾驶器输出转向等常规输入，经实际车辆运动完成三圈 | 通过，四车均完赛 |
| 界面和画质 | 暂停、继续、重新开局、音效开关与低画质，检测四种窗口尺寸的 HUD 边界 | 通过 |
| 正式版加载 | Chrome 打开正式离线页，在实时循环中完成发车、加速、暂停和继续 | 通过 |
| Edge | 尝试 DevTools 管道、回环端口及命令行无头加载 | 待实机验证，当前自动化环境无法完成调试连接 |

核心单元测试 10 项。浏览器覆盖 1280 × 720、1366 × 768、1920 × 1080、2560 × 1440 的 HUD 布局。Chrome 的两个浏览器用例通过，Edge 自动化用例因调试通道不可用而跳过。

## 完整比赛记录

以下是 Chrome 通过正常车辆物理及合法检测门完成的可重复测试比赛。表内时间保留到千分之一秒。

| 名次 | 车辆 | 总用时（秒） | 脉冲加速次数 |
|---|---|---:|---:|
| 1 | 紫电 | 97.699 | 11 |
| 2 | 零号脉冲 | 99.124 | 14 |
| 3 | 赤影 | 101.850 | 3 |
| 4 | 金属蜂 | 109.507 | 0 |

## 画面与性能

截图取自主菜单、发车、七个赛段和比赛结算。早期截图中，测试快进后的镜头在急弯落后于车辆。修复后，跟车镜头在快进过程中按物理步更新，并将实际镜头位置限制在隧道护栏内侧。将能源塔移到发卡弯外侧后，进弯路线内能够看到能源塔。

在 1280 × 720 下对菜单动画进行约两秒采样。Chrome 采用 SwiftShader 软件渲染时，中画质为 8.5 FPS，低画质为 18.5 FPS。启用 Intel UHD Graphics 硬件加速后，中画质菜单为 125.0 FPS，霓虹商业街驾驶片段为 122.3 FPS。上述数字为短时采样，课堂电脑的帧率、手动全程操作手感、扬声器音效听感和 Edge 的实际操作仍需现场确认。

- [主菜单](screenshots/01-menu.png)
- [隧道及漂移](screenshots/04-tunnel.png)
- [能源核心区](screenshots/06-reactor.png)
- [脉冲加速](screenshots/07-boost.png)
- [比赛结算](screenshots/10-results.png)

## 本地双人模式补充（2026-12-06）

- 新增 `tests/unit/keymap.test.js`（7 项）和 `tests/unit/duo.test.js`（4 项），单元测试合计 21 项，全部通过。
- 新增 `tests/e2e/duo.test.js`，在 Edge 中验证模式切换、左右分屏、两名玩家同时加速、改键持久化和无 console error；Chrome 用例仍因本机未安装 Chrome 跳过。
- 新增截图：[双人倒计时](screenshots/duo-countdown.png)、[双人比赛中](screenshots/duo-race.png)。
- 双人时绕过 `EffectComposer`，关闭 Bloom，用 scissor 分别渲染左右半屏；单人渲染路径保持不变。

## 三地图合并验证

2026 年 12 月 6 日使用 Windows、Node.js v24.16.0 和 Chrome 158.0.8127.108 测试。

| 范围 | 验证结果 |
|---|---|
| 构建 | Vite 生产构建通过，生成静态站点和可直接打开的离线页 |
| 单元测试 | 23 项通过，覆盖三条赛道的几何和检测门，以及三图各自的单人和双人完赛 |
| Chrome | 4 项通过，覆盖主页选图、三条赛道的三圈完赛、屏峰环线双人分屏、独立输入、改键、分图记录和正式离线版 |
| Edge | 已安装的 Edge 未响应本地 DevTools 管道，本轮自动化用例跳过 |

屏峰环线采用约 1463 游戏米的示意校园路网，四辆车在两种模式的模拟比赛中均完成三圈。三图沿用同一套漂移、复位、排名和结算逻辑。

- [纸艺巨城](screenshots/three-maps-wallwatch.png)
- [零号街区](screenshots/three-maps-neon.png)
- [屏峰环线](screenshots/three-maps-pingfeng.png)
- [屏峰环线双人分屏](screenshots/three-maps-pingfeng-duo.png)

## 城墙占道与屏峰首页修复

- 纸艺巨城的近景墙段和塔楼按完整模型占地检查整条环线，移除侵入赛道及路肩的部分。
- 屏峰首页使用固定俯视镜头，拉开重叠纸面的高度，并在窗口尺寸或画质变化时重绘。
- 24 项单元测试和 5 项 Chrome 端到端测试通过。验收包括城墙净空、首页前后截图像素一致、窗口缩放及进入比赛。Edge 的自动化用例因本机 DevTools 未响应而跳过。

## 五道具补充验证（2026-12-14）

- 单元测试 45 项全部通过：覆盖 7 个道具、目标选择、护盾/地雷/底盘计时和物理效果。
- 浏览器端 6 项通过（5 项 Chrome 用例因本机未安装 Chrome 跳过，Edge 生产页与 item 集成用例通过）；item 用例覆盖三张地图各 15 个箱子、P1/P2 拾取与使用、AI 使用新道具。
- `npm run build` 生成约 9.0 MB 的 `dist/play.html`，离线可玩。
- 截图：[五道具实机](screenshots/five-items-preview.png)。

## 知识挑战：单词 + 算术（2026-12-20）

环境：Windows x64、Node.js v24.18.0、Vite 8.0.8；本机未安装 Chrome，浏览器用例使用 Edge 159.0.4402.72（CDP，1280×720）。

| 验收项 | 验证方式 | 结果 |
|---|---|---|
| 算术题库 | 4 个学段各 50 题，共 200 题；四选一答案唯一、题号唯一、解析齐全 | 通过 |
| 单词常用词 | 四/六级题池仅抽 `common: true`；四级 637、六级 693，共 1,330 个 | 通过 |
| 菜单切换 | 主菜单切换单词/算术与各自难度，默认与非法值回退、localStorage 持久化 | 通过 |
| 数学答题 | 算术·高中进入比赛，穿过问号箱弹出 `MATH CHALLENGE` 四选题，答对后获得道具 | 通过 |
| 单词答题 | 切回单词·六级，弹出 `WORD CHALLENGE`；抽到常用词 `jury` 并校验四个选项 | 通过 |
| 双人答题 | 左右半屏各自弹题，`#word-quiz` / `#word-quiz-p2` 同时显示且不重叠 | 通过（`quiz-modes-test.mjs`） |
| 720p 首页 | 1280×720 下知识挑战设置与 footer 不重叠：`contentBottom=646 < footerTop=677`；1440×900 时 841 < 851 | 通过 |
| 回归 | `npm test` 65 项通过；`npm run test:browser` 12 项中 7 项通过、5 项 Chrome 用例因未安装 Chrome 跳过、0 失败 | 通过 |
| 构建 | `npm run build` 生成 `dist/play.html`，约 9.5 MB；内联全部题库，无网络请求 | 通过 |

新增测试文件：`tests/unit/quizModes.test.js`（8 项）、`tests/e2e/quiz-modes.test.js`（1 项）。实机截图：[主菜单选择](screenshots/quiz-menu.png)、[单词挑战](screenshots/word-quiz.png)、[算术挑战](screenshots/math-quiz.png)、[双人答题](screenshots/duo-math-quiz.png)。

说明：`npm run test:browser` 在本机 PowerShell 中因 Vite 的 chunk 体积警告写入 stderr 会显示 `exit code: 1`，但测试运行器结果为 `tests 12 / pass 7 / fail 0 / skipped 5`，构建产物已生成；不是测试失败。

## 道具拾取半透明提示（2026-12-20 补充）

环境：Windows x64、Node.js v24.18.0、Vite 8.0.8；Edge 159.0.4402.72（CDP，1440×900 截图与 1280×720 回归）。Chrome 用例因本机未安装 Chrome 跳过。

| 验收项 | 验证方式 | 结果 |
|---|---|---|
| 直接拾取提示 | solo 穿过问号箱后 `.pickup-toast` 显示“获得道具 + 道具名”，背景/文字为 rgba 半透明，`pointer-events:none`，位于本视角内；1.8 秒后隐藏 | 通过（`item-integration`） |
| 刷新文案 | 已有道具再次穿过箱子，事件 `refreshed=true`，提示文案为“道具已刷新”，不叠加 | 通过（单测 + E2E） |
| 答对提示 | 算术/单词答对后提示“答对获得 + 道具名”，`data-source=quiz`，不再弹遮挡视野的 `CLEAR` 大字；答错仍显示 `MISS` | 通过（`quiz-modes`） |
| 双人适配 | 左右半屏各自显示提示，1280 宽下两提示均在本半屏内，不覆盖 `.hud-top` 计时/排名面板 | 通过（`quiz-modes` 第 2 项） |
| 720p 布局 | 1280×720 下知识挑战菜单 `contentBottom=646 < footerTop=677`；双人提示不压顶部 HUD | 通过 |
| 回归 | `npm test` 65 项通过；全量 `npm run test:browser` 13 项中 8 项通过、5 项 Chrome 用例跳过、0 失败 | 通过 |
| 构建 | `dist/play.html` 9,520,148 字节；同步到 `docs/play.html` 与工作区 USB 便携版，约 9.5 MB、离线单文件 | 通过 |

新增/调整测试：`tests/unit/items.test.js`、`tests/unit/wordQuiz.test.js`、`tests/e2e/item-integration.test.js`、`tests/e2e/quiz-modes.test.js`（新增“双人各自提示”用例）。截图：[单人拾取](screenshots/pickup-toast-solo.png)、[双人各自拾取](screenshots/pickup-toast-duo.png)、[答题答对提示](screenshots/pickup-toast-quiz.png)（1440×900，脚本在工作区 `analysis-tools/pickup-toast-shot.mjs`）。

说明：全量 `npm run test:browser` 仍因 Vite chunk 体积警告写入 stderr 在 PowerShell 中显示 `exit code: 1`；实际 `node --test` 汇总为 `tests 13 / pass 8 / fail 0 / skipped 5`，`dist/play.html` 已生成。

## 七种道具使用特效（2026-12-20 补充）

环境：Windows x64、Node.js v24.18.0、Vite 8.0.8；Edge 159.0.4402.72（CDP，1440×900 截图）。Chrome 用例因本机未安装 Chrome 跳过。

| 验收项 | 验证方式 | 结果 |
|---|---|---|
| 七种道具逐一有特效 | `item-fx.test.js` 在零号街区逐一触发 boost、slow、emp、mine、shield、chassis、hook，断言 `snapshot` 中对应状态、`casts` 与每辆车的 `rigs` | 通过 |
| 特效归属正确 | 地雷放在投放者身后 1.5 m 生成冲击环；减速/电磁/钩索的环和连接光束落在 `result.target`；未命中时不误挂到其他车 | 通过 |
| 双人适配 | P1 加速 + P2 护盾同时存在，`rigs[0].boost` 与 `rigs[1].shield` 各自为真；P1 布雷后 P2 从后方接近，地雷光柱与地环可见 | 通过 |
| 答题模式适配 | 开启单词挑战、进入试驾并在问号箱答题，答对后 `useItem(0)` 触发 `boost=1` 与 `casts:["boost"]`，能看到蓝焰、答对提示和 HUD 倒计时 | 通过 |
| 不改变玩法 | 既有 65 项单元测试（含道具物理、目标选择、计时）全过；`slow/emp/shield/chassis/hook` 的剩余时间仍完全由 `Race` 状态决定 | 通过 |
| 不挡操作 | 无新增全屏 overlay、无输入拦截；触发时 `pointer-events` 不变；`clear()` 在切图、重开、回菜单与结算清理时重置所有网格和 cast | 通过 |
| 全量浏览器回归 | `npm run test:browser`：14 项中 9 项通过、5 项 Chrome 用例跳过、0 失败；`item-fx` 用例约 31.8 s | 通过 |
| 构建 | `npm run build` 生成 `dist/play.html`，9,531,556 字节（约 9.53 MB），离线单文件 | 通过 |

新增/调整：`src/render/ItemFx.js`（重写，约 540 行）、`src/render/Effects.js`（紫色磁轨拖尾与配色）、`src/render/Graphics.js`（按地图传递纸艺/霓虹高度并每帧更新）、`src/main.js`（`itemUse`/`itemBlocked` 接入、特效音效与测试 API）、`tests/e2e/item-fx.test.js`（1 项，覆盖 7 道具 + 双人 + 答题）。说明见 [道具使用特效](ITEM_FX.md)。

截图（1440×900，脚本为工作区 `analysis-tools/itemfx-shot.mjs`）：[脉冲加速](screenshots/itemfx-boost.png)、[双人 P1 加速 + P2 护盾](screenshots/itemfx-duo.png)、[电磁飞镖电笼](screenshots/itemfx-emp.png)、[双人地雷光柱](screenshots/itemfx-mine.png)、[答题后使用加速](screenshots/itemfx-quiz.png)。

说明：`npm run test:browser` 在 PowerShell 中仍因 Vite chunk 体积警告写入 stderr 显示 `exit code: 1`；实际运行器汇总为 `tests 14 / pass 9 / fail 0 / skipped 5`，测试结束后构建产物已生成。

## 排名突然掉到第 4：漏门卡进度的排查与修复（2026-12-20 补充）

环境：Windows x64、Node.js v24.18.0、Vite 8.0.8；Edge 159.0.4402.72（CDP）。Chrome 用例因本机未安装 Chrome 跳过。

| 验收项 | 验证方式 | 结果 |
|---|---|---|
| 定位排名异常来源 | 对排序函数 `rankKarts` 逐项核对（完赛时刻 → 有效圈数 → 检查点序号 → 已验证距离 → 编号），并在三张地图用 AI 驱动做整圈与道具干扰模拟，未发现排序比较方向错误或单步 1→4 跳变 | 已排除排序公式 |
| 复现“突然第 4” | 在 CP1（`s=72.1 m`，道路半宽 7 m）以 9 m 横向位置越过门线：旧逻辑因 `!kart.loc.onRoad` 直接 return，`next` 停在 1、`verified` 停在 70 m 附近；三辆 AI 过 CP1 后玩家显示第 4，之后正常行驶也无法恢复，只能复位 | 已复现 |
| 修复：路肩外继续记账 | `src/race/progress.js` 不再因 `onRoad=false` 提前返回，路肩外也持续更新 `verified` / `safe`，回到路面后段位立即跟上 | 通过 |
| 修复：漏门后补记 | 过门瞬间偏出道路宽度时，回到路面且此前接近过该门、尚未越过下一扇门，则补记这一扇门并同步 `verified`；一次只补一扇 | 通过 |
| 防抄近道 | 从 CP1 前 50 m 直接跳到门后 25 m 不补记；即使接近过 CP1，直接越过 CP2 再回到路面也不能一次补两扇 | 通过 |
| 起跑线漏过 | 起跑时在路肩外压过 CP0 后回到路面，可正常开始比赛并开始计时 | 通过 |
| 排名恢复 | 漏门时被三辆 AI 超过显示第 4，回路面补记 CP1 后凭 `verified=78 m` 回到第 3 | 通过 |
| 回归 | `npm test` 69 项通过（新增 4 项：路肩补记、跳门反例、起跑线补记、排名恢复）；`npm run test:browser`：14 项中 9 项通过、5 项 Chrome 用例跳过、0 失败 | 通过 |
| 构建与同步 | `npm run build` 生成 `dist/play.html` 9,531,714 字节；同步 `docs/play.html` 与工作区 USB 便携版 | 通过 |

改动文件：`src/race/progress.js`、`tests/unit/racing.test.js`、`docs/GAME_DESIGN.md`、`docs/TEST_REPORT.md`。说明：极远距离跳跃、跨门抄近道仍不会计入；玩家在路肩外停留时排名按已验证距离逐帧更新，不再停留在上一扇门。

## 三张地图背景音乐（2026-12-20 补充）

环境：Windows x64、Node.js v24.18.0、Vite 8.0.8；Edge 159.0.4402.72（CDP，1440×900 与 1280×720）。Chrome 用例因本机未安装 Chrome 跳过。

| 验收项 | 验证方式 | 结果 |
|---|---|---|
| 三图各一首曲目 | 单元测试检查 `wallwatch → Call of Silence (Clear Sky Remix)`、`neon → I Really Want to Stay at Your House`、`pingfeng → City of Tears`；E2E 依次点击地图按钮检查曲名、作者、时长与 `currentTime` 前进 | 通过（`bgm.test.js`） |
| 首次手势解锁 | 打开菜单未点击时 `unlocked=false, paused=true`；第一次点击地图后 `unlocked=true, paused=false` | 通过 |
| 切换地图自动换曲 | 依次切换纸艺巨城、零号街区、屏峰环线，当前曲目和标题同步变化，旧曲停止、新曲从头播放 | 通过 |
| `M` 静音不中断 | 静音后 `muted=true`、`volume=0`、`paused=false`；等待 450 ms 后 `currentTime` 仍增长；再按一次恢复 0.396 | 通过 |
| 音乐音量与开关 | 设置滑块由 55 调到 50 后音乐实际 `volume=0.36`；关闭“背景音乐”后 `paused=true, music=false`，再打开恢复；当前曲目署名显示正确 | 通过（E2E） |
| 暂停/继续联动 | 开始比赛后 `Esc` 暂停，音乐 `paused=true`；再按 `Esc` 继续，音乐恢复播放 | 通过（E2E） |
| 隐藏标签页 | `shouldPlayMusic({ hidden: true }) === false` 真值表 | 通过（单测） |
| 设置持久化 | `musicVolume` 数值 clamp、`music` 布尔值在 `loadSettings()` 中保留；沿用 `neon-rush.settings.v1` | 通过（`bgm.test.js` 第 4 项） |
| 小屏设置布局 | 1280×720：面板 top=16、bottom=704，clientH=684 / scrollH=1212；“音乐音量”和署名在首屏可见 | 通过 |
| 回归 | `npm test` 73 项通过；`npm run test:browser` 15 项中 10 项通过、5 项 Chrome 用例跳过、0 失败（约 95 s） | 通过 |
| 构建与离线包 | `npm run build`：`dist/play.html` 20,823,594 字节（约 20.8 MB）；三首 96 kbps MP3 经 `?inline` 内联，无网络请求 | 通过 |

新增/调整：`src/audio/bgm.js`、`src/audio/bgmAssets.js`、`src/audio/tracks/`（三首转码 MP3）、`src/audio/Audio.js`、`src/config.js`、`src/core/preferences.js`、`src/ui/UI.js`、`src/main.js`、`index.html`、`src/styles/main.css`、`tests/unit/bgm.test.js`（4 项）、`tests/e2e/bgm.test.js`（1 项）、`tests/e2e/game.test.js`（静音按钮文案）；`package.json` 的 `test:browser` 改为 `--test-concurrency=3`，防止 8 个 SwiftShader 浏览器同时加载 20 MB 内联音频导致等待超时。说明见 [三图背景音乐](BGM.md)。

截图（1440×900，脚本为工作区 `analysis-tools/bgm-shot.mjs`）：[设置中的音乐音量、背景音乐开关与当前曲目署名](screenshots/bgm-settings.png)。

说明：`npm run test:browser` 本次完整执行退出码为 0（约 99 s）；Vite 仍提示单包体积超过 750 kB 的警告，实际 `node --test` 汇总为 `tests 15 / pass 10 / fail 0 / skipped 5`，`dist/play.html` 已生成。三首 BGM 为第三方版权曲目，未推送到公开仓库，公开分发前需确认授权。

## 设置对话框无法关闭（2026-12-20 补充）

**复现**：1440×900 打开设置时，`.info-dialog` 自身 `overflow: auto`，内容 `scrollH=1240 / clientH=864`；滚到道具与键位区域后 `scrollTop=376`，右上角 `.close` 被滚到视口上方 `top=-344..-310`，点击落空。点击遮罩不关闭；`Esc` 可以关闭；正在录制键位时第一次 `Esc` 只取消录制，需要再按一次。1280×720 同样可复现。

**修复**：

- 对话框内容包进 `.dialog-scroll`，`.info-dialog[open]` 改为纵向 flex、`overflow: hidden`，滚动只发生在内容区；`.close` 保留在对话框右上角，不随内容滚走。
- `.info-dialog` 顶部留白 58 px，滚动内容在按钮下方裁剪，不遮挡第一行控件。
- 点击面板外遮罩关闭：比较点击坐标与对话框 rect，只对真正落在面板外的点击生效，面板内 padding 点击不误关；`×` 原生 `form method="dialog"` 与 `Esc` 保持有效。

| 验收项 | 验证方式 | 结果 |
|---|---|---|
| 滚动后关闭按钮仍可点 | 1280×720 滚到底：`scrollTop=384`、`close=[32,66,802,836]`，`elementFromPoint` 命中 `.close`；点击后 `open=false` | 通过（`settings-close.test.js`） |
| 点击遮罩关闭 | 滚到底后点击面板外 (4,4)，`open=false` | 通过（`settings-close.test.js`） |
| 面板内点击不误关 | 点击 dialog 左上内 2 px 处，`open` 仍为 `true` | 通过（`settings-close.test.js`） |
| `Esc` 关闭 | 非录制状态直接关闭；录制状态下第一次取消录制、第二次关闭 | 通过（`settings-close.test.js` 及 CDP 探针） |
| 回归 | `npm test` 73 项通过；`node --test --test-concurrency=3 tests/e2e/*.test.js` 16 项中 11 通过、5 项 Chrome 跳过、0 失败（约 106 s，exit 0） | 通过 |
| 构建与同步 | `dist/play.html`、`docs/play.html`、USB 便携版均为 20,824,169 字节，SHA-256 `6E3E8CF26E88DB285E85B488B6F9CA3FB7D6EC8EB172F8C0C5C15F50848885F1` | 通过 |

新增 `tests/e2e/settings-close.test.js`（1 项），更新 `index.html`、`src/styles/main.css`、`src/ui/UI.js`，并补充 `README.md` 与 USB 便携版说明。截图：[滚动到底部后关闭按钮仍可见](screenshots/settings-close-fix.png)、[修复后的设置首屏](screenshots/bgm-settings.png)。

