# 霓虹疾驰 · 三地图版

这是《人工智能及其应用》小组的 3D 卡丁车竞速游戏。主菜单可切换三条赛道，每张地图均支持单人和本地双人。每场四辆车比赛三圈。

| 地图 | 单圈约长 | 主要场景 |
|---|---:|---|
| 纸艺巨城 | 0.60 公里 | 城门、砖瓦街巷、钟楼和环绕整座城的外墙 |
| 零号街区 | 0.83 公里 | 霓虹商业街、数据流隧道和都市高架 |
| 屏峰环线 | 1.46 公里 | 校园南门、图书馆、体育馆、运动场和宿舍区 |

![屏峰环线主菜单](docs/screenshots/three-maps-pingfeng.png)

## 开始游戏

下载完整项目包后，在 Windows 上用 Chrome 或 Edge 打开 `dist/play.html` 即可离线试玩。克隆源码后，运行 `npm install` 和 `npm run build` 生成这个文件。浏览器需要支持 WebGL 2。

开发时使用 Node.js 20.19 以上的 20.x 版本，或 22.12 及更新版本。

~~~powershell
npm install
npm run dev
~~~

默认开发地址为 [http://127.0.0.1:5173/](http://127.0.0.1:5173/)。终端会显示实际端口。生产构建还包含标准静态网站入口。

~~~powershell
npm run build
npm run preview
~~~

## 驾驶操作

单人模式使用玩家一键位；本地双人模式左右分屏，两名玩家各用一套键位。

玩家一：

| 按键 | 操作 |
|---|---|
| W | 加速 |
| S | 刹车，停稳后低速倒车 |
| A / D | 左右转向 |
| Space + 转向 | 高速入弯时漂移 |
| R | 回到已经验证的安全路段 |
| Esc | 暂停或继续 |
| M | 切换静音 |

玩家二：

| 按键 | 操作 |
|---|---|
| ↑ | 加速 |
| ↓ | 刹车，停稳后低速倒车 |
| ← / → | 左右转向 |
| 右 Shift 或 小键盘 0 + 转向 | 高速入弯时漂移 |
| / 或 小键盘 1 | 回到已经验证的安全路段 |

进弯前减速，再按住漂移键和转向键。保持侧滑，直到蓄能条显示 `LEVEL 1` 或更高。松开漂移键释放加速。每圈按顺序通过当前赛道的检测门。游戏设置可调画质、镜头震动及音量，零号街区和纸艺巨城支持辉光。浏览器按地图保存单人成绩，键位和音量在三张地图间共用。

## 本地双人

在主菜单选择“本地双人”，P1 的画面在左、P2 的画面在右。两名玩家从后排同排发车，场上仍有两名规则驱动的 AI 对手。两人都完成三圈后才进入结算；双人成绩不计入单人最佳记录。

打开“设置 → 键位”后点击任意按键，再按下新键即可改键；`Esc` 取消录制，冲突键或系统保留键会被拒绝，“恢复默认键位”可一键还原。键位保存在浏览器的 `neon-rush.keymap.v1` 中。

![屏峰环线双人分屏](docs/screenshots/three-maps-pingfeng-duo.png)

## 地图合并

工程以队友上传的本地双人版本为基础。纸艺巨城的赛道点和场景来自组员提供的双地图单页，已整理到 `src/track/wallwatch.js` 和 `src/render/WallwatchWorld.js`。屏峰环线沿用独立版的赛道、立体书和纸艺校园地标，接入三地图版的四车三圈比赛规则。

赛道选择、检测门和地图信息在 `src/track/Track.js` 的 `COURSES` 中配置。屏峰建筑模型使用游戏示意坐标。 [屏峰数据来源](docs/PINGFENG_SOURCES.md)

## 校园子项目 · 屏峰环线

仓库中的 `campus/` 提供队友制作的独立纸艺校园赛车，包含 60 栋浙江工业大学屏峰校区建筑、1.57 公里环线、8 名车手和三圈比赛。场景使用校园地图数据和程序化纸艺几何，音效通过 Web Audio 生成。

~~~powershell
npm run dev:campus
npm run build:campus
npm run preview:campus
~~~

[校园子项目说明与数据来源](campus/README.md) · [修订版提示词](campus/PROMPT.md)

## 小组协作

仓库管理员在 GitHub 的 Settings → Collaborators → Add people 中邀请组员。组员接受邀请并克隆仓库后，从最新的 `main` 新建功能分支，提交并推送改动，再通过 Pull Request 合并。合并前运行 `npm test` 和 `npm run build`。

## 项目结构

| 路径 | 内容 |
|---|---|
| `index.html` | 主菜单、比赛 HUD、设置和结算的结构 |
| `src/main.js`、`src/core/` | 游戏循环、输入、状态协调及本地保存 |
| `src/track/`、`src/race/` | 赛道采样、计圈、排名、碰撞和比赛流程 |
| `src/vehicles/` | 车辆运动、漂移奖励和规则驱动对手 |
| `src/render/` | Three.js 城市、赛道、赛车、摄像机、粒子和后期 |
| `src/ui/`、`src/styles/` | 小地图、界面状态及赛博朋克界面样式 |
| `src/audio/` | Web Audio 原创引擎声和电子提示音 |
| `vendor/three/` | 随项目分发的 Three.js r180 和 MIT 许可 |
| `tests/` | Node 单元测试和真实浏览器测试 |
| `docs/` | 游戏设计、AI 开发记录、测试报告和实机画面 |

## 验证

~~~powershell
npm test
npm run build
npm run test:browser
~~~

浏览器测试优先使用本机已安装的 Chrome 和 Edge。可用 `NEON_CHROME`、`NEON_EDGE` 指定非默认安装路径。设置 `NEON_CAPTURE=1` 可在完整比赛过程中更新 `docs/screenshots/`。浏览器测试以同一套物理和检测门驱动完整比赛，并通过浏览器输入事件验证按键和按钮。

- [游戏设计](docs/GAME_DESIGN.md)
- [AI 开发记录](docs/AI_DEVELOPMENT_LOG.md)
- [本地双人模式](docs/DUO_MODE.md)
- [测试报告](docs/TEST_REPORT.md)

## 原创性

世界观、赛道控制点、车辆和城市场景、界面、程序化纹理及音效均为本项目设计。参考作品提供了第三人称卡丁车竞速和立体场景层次的创意参考。Three.js 按附带的 MIT 许可分发。 [Kâğıt Kart](https://github.com/BurakErdemci/kagit-kart)
