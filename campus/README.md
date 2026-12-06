# 屏峰环线 · Pingfeng Paper Rush

把浙江工业大学屏峰校区做成一本可以跑起来的立体书：60 栋程序化纸艺建筑、1.57 km 校园环线、8 名车手、8 台纸艺卡丁车、3 圈比赛。

![菜单](docs/campus-menu-final.png)

![起跑格](docs/campus-grid-final.png)

![比赛](docs/campus-race-snap.png)

![俯视](docs/campus-top.png)

## 运行

在仓库根目录：

```bash
npm install
npm run dev:campus       # http://127.0.0.1:5174
```

生产构建 / 预览：

```bash
npm run build:campus
npm run preview:campus   # http://127.0.0.1:5174
```

> 本仓库的 `package-lock.json` 缺少部分 optional 包的 `version`，部分 npm 版本会报 `Invalid Version:`。遇到时用 `npm install --no-package-lock`；这是锁文件历史问题，不是校园项目引入的。

也可以直接打开 `campus/dist/index.html`（构建后，纯静态）。

## 操作

| 动作 | 按键 |
|---|---|
| 加速 | `W` / `↑` |
| 刹车 / 倒车 | `S` / `↓` |
| 转向 | `A` `D` / `←` `→` |
| 漂移 | `Space` |
| 使用道具 | `E` |
| 复位 | `R` |
| 暂停 | `Esc` / `P` |
| 静音 | 菜单“声音”按钮 |

移动端：左下虚拟摇杆转向，右下油门/刹车/漂移/道具按钮。

## 玩法

- 8 名车手：纸鸢、墨点、折角、尺规、钉书、胶带、描红、铜章；玩家从第 8 位发车。
- 3 圈，检查点 25% / 50% / 75%，自动排名。
- 漂移分三级蓄力；松开后获得对应迷你加速。
- 尾流、加速带、道具箱：加速、护盾、墨水瓶、追踪纸飞机、纸雷、剪刀。
- 冲出赛道会减速，长时间离开赛道由纸鹤/维修车复位。
- 撞车、护盾、墨迹、道具命中均有纸片反馈。

## 校园数据

| 项 | 值 |
|---|---|
| 地图 | `map.zjut.edu.cn`，`campusId=459599` |
| 快照 | 2026-12-06 |
| 屏峰建筑 | 63 条记录，60 栋有独立轮廓 |
| 轮廓 | 2 km 内 80 个（含广场、校门、场馆、设施） |
| 3D 标注 | 12 个 |
| VR 点位 | 9 个（7×360 + 2×720） |
| 步行路网 | 12 段，真实 4,907 m |
| 世界比例 | `SCALE = 0.42`（立体书微缩） |
| 赛道 | 1,566 m，785 个采样点，自交 0 |
| 建筑 | 60 栋，程序化挤出 + 窗格 + 屋顶 + 楼名 |

数据管线：

```text
campus/data/source/*.json
  → campus/tools/import-campus.mjs
  → campus/src/data/campus.js
  → 运行时只读本地模块，不访问地图 API
```

每栋建筑保留 `sourceId / sourceName / sourceCampusId / sourceSnapshotDate`，可从游戏模型追溯回地图记录。原始照片仅用于开发期人工判读，**不进入构建产物**。

### 必须说明的推断

- 楼层、层高、屋顶类型、立面颜色是**按建筑类型与公开照片层数的人工推断**，不是测绘值。
- `evidenceLevel` 的 A/B 只表示“有照片可参考”，不表示高度精确。
- 赛道为 0.42 微缩，不是 1:1 数字孪生。
- 建筑轮廓与步行路径有 16 处包含关系（导航穿过门厅/连廊/广场），渲染为开放通道；未做建筑布尔切割。
- 部分建筑照片年代较早，颜色只作参考。

## 架构

```text
campus/
├─ data/source/             # 构建期只读地图快照
├─ tools/import-campus.mjs  # 快照 → 数据模块
├─ src/
│  ├─ main.js               # 状态机、固定步长、测试接口
│  ├─ data/campus.js        # 固化数据（60 栋/785 点）
│  ├─ core/config.js        # STEP=1/120、SCALE=0.42、8 车手
│  ├─ core/input.js         # 键盘/手柄/触摸
│  ├─ world/track.js        # 赛道采样、query、路面、路肩
│  ├─ world/buildings.js    # 纸艺建筑、树木、路灯、地标
│  ├─ game/kart.js          # 车辆物理与纸艺车模型
│  ├─ game/race.js          # 8 车、AI、道具、圈数、排名
│  ├─ render/renderer.js    # 渲染、相机、画质
│  ├─ ui/ui.js              # 菜单/HUD/小地图/结算
│  └─ audio/audio.js        # Web Audio 引擎与音效
└─ tests/                   # data / track / race
```

固定步长 1/120 s；渲染插值；确定性种子；`window.__campus` 提供 `start/simulate/autopilot/teleport/giveItem/finishNow/state/perf/errors`。

## 测试

```bash
npm run test:campus
```

当前 9/9 通过：

- 数据快照：60 栋、每栋 `sourceId`、闭合轮廓、证据等级/置信度；
- 赛道：1.4–1.8 km、无自交、采样切线归一、`query` 横向偏移；
- 比赛：8 车起步、AI 推进无 NaN、3 圈可结束。

自动 3 圈比赛在本机约 200 s 完赛（6 车实跑 + 2 车按 8 s 等待规则估算名次）。构建产物约 667 kB（gzip 174 kB）。

## 已知限制

- 建筑/高度为推断值，不是测绘数据。
- 赛道 0.42 微缩；真实步行环线 4.9 km。
- 16 处建筑轮廓包含路径点，未做布尔切割。
- 只有一张赛道；Grand Prix/计时赛/幽灵车/领奖台尚未接入。
- 双人模式在其他分支，不与本校园项目同时启用。
- 移动端触控已实现但未做真机性能矩阵。

## 数据来源与许可

- 校园地图：`https://map.zjut.edu.cn/`，`campusId=459599`，快照 2026-12-06。
- 建筑照片、360/720 全景：同站公开页面，仅开发期参考，不随游戏分发。
- 正式发布前请向学校确认地图、全景、照片的使用许可，并在页面注明来源与快照日期。
- 代码为原创实现；视觉语言参考《Kâğıt Kart》的纸艺立体书方向，未复制其源码或素材。

## 文档

- [开发提示词（修订版）](PROMPT.md)
- [Issue 正文](ISSUE.md)
- 截图：[菜单](docs/campus-menu-final.png) · [起跑格](docs/campus-grid-final.png) · [比赛](docs/campus-race-snap.png) · [俯视](docs/campus-top.png)
