# 三张地图的背景音乐

三张地图各自拥有一首循环播放的背景音乐，切换地图时自动换曲；每个曲子都与原有 Web Audio 合成引擎声、道具音效和界面提示音并行播放，互不抢占。

| 地图 | 曲目 | 作者 / 演奏 | 原始来源 | 单曲时长 |
|---|---|---|---|---:|
| 纸艺巨城 `wallwatch` | Call of Silence (Clear Sky Remix) | 葡萄不甜（原曲：泽野弘之） | 用户提供的 MP3 | 4:39.98 |
| 零号街区 `neon` | I Really Want to Stay at Your House | Rosa Walton & Hallie Coggins（《赛博朋克：边缘行者》原声） | 用户提供的网易云 NCM | 4:06.70 |
| 屏峰环线 `pingfeng` | City of Tears | Christopher Larkin（《空洞骑士》原声） | 用户提供的网易云 NCM | 2:58.81 |

## 听感与离线体积

- 三首曲子先按各自响度分别调整到约 `-17.5 LUFS` 附近（实测约 `-17.9 LUFS`），再以 96 kbps、44.1 kHz 立体声转成 MP3，避免切图时音量忽大忽小。成品放在 `src/audio/tracks/`，分别约 3.36 MB、2.96 MB、2.15 MB。
- 构建时 `src/audio/bgmAssets.js` 使用 Vite 的 `?inline` 把三首曲子嵌入脚本；`scripts/standalone.mjs` 再内联成单个 `play.html`，因此离线包不需要旁边的音频文件夹，也不会发网络请求。代价是离线页从约 9.5 MB 增加到约 20.8 MB（三首曲子 Base64 后约占 11.3 MB）。
- 两首先前的 NCM 文件不能在非网易云播放器里直接播放，已用 `ncm-decrypt` 解出为普通 MP3，再转码处理。

## 播放规则

- 浏览器禁止页面在首次用户操作前自动出声，所以打开菜单时音乐是暂停状态；第一次点击菜单（选择地图、开始比赛或打开设置）后解锁并开始播放。
- 切换三张地图会立刻换成对应的背景音乐，并从开头播放。
- 按 `M` 切换静音：音乐和音效一起静音，但播放进度继续走；再按一次恢复。菜单右上角按钮文字会显示“声音开启 / 声音关闭”。
- 比赛暂停时音乐自动暂停，继续比赛或回到菜单时恢复；浏览器标签页被切到后台时也会暂停，切回来再继续。
- 设置 → 音乐音量：0–100%，默认 55%，与总音量相乘得到实际音量（默认总音量 72%，所以默认音乐实际为 39.6%）。
- 设置 → 背景音乐：总开关，关闭后切换到任何地图都不播放，再打开会按当前地图恢复。
- 设置写入 `localStorage` 的 `neon-rush.settings.v1`，沿用已有的键位、音量、画质等设置。

## 代码地图

| 文件 | 职责 |
|---|---|
| `src/audio/bgm.js` | 纯元数据与纯函数：曲目/作者、默认音乐音量、`musicLevel()`、`shouldPlayMusic()`、`bgmInfoForCourse()` |
| `src/audio/bgmAssets.js` | `?inline` 导入三首 MP3，导出 `BGM_TRACKS` 与 `bgmForCourse()` |
| `src/audio/Audio.js` | HTMLAudioElement 音乐播放器；`unlock()`、`setTrack()`、`setPaused()`、`syncMusic()` 与原有合成音效共存 |
| `src/main.js` | 构造时按当前地图传入曲目；`setCourse()` 换曲；状态变为暂停/继续时同步；`__raceTest.musicState()` 测试接口 |
| `src/ui/UI.js`、`index.html`、`src/styles/main.css` | 设置中的音乐音量、背景音乐开关、当前曲目署名与静音按钮文案 |
| `src/config.js`、`src/core/preferences.js` | 默认值 `musicVolume: 0.55`、`music: true`；读取时做数值区间与布尔校验 |

## 验证

- `tests/unit/bgm.test.js`（4 项）：三图曲目映射、音量/静音计算、播放条件真值表、设置的读取与 clamp。
- `tests/e2e/bgm.test.js`（1 项，Edge CDP）：首屏不自动播放 → 首次点击解锁 → 依次切换三张地图检查曲名/作者/时长与播放状态 → `M` 静音后进度仍在走 → 设置中调音乐音量与背景音乐开关 → 结束设置 → 开始比赛 → `Esc` 暂停时音乐暂停、继续后恢复。
- `npm test`：73 项全部通过；`npm run test:browser`：15 项中 10 项通过、5 项 Chrome 用例因本机未装 Chrome 跳过（使用 `--test-concurrency=3` 限制同时启动的浏览器数量，避免多份内联音频 + SwiftShader 抢占资源导致加载超时）。
- 回归检查了 1440×900 与 1280×720 的设置面板：音乐音量、背景音乐开关、当前曲目署名都在视口内，面板自身可继续滚动到道具和键位设置。

![设置中的音乐音量、背景音乐开关与当前曲目署名](screenshots/bgm-settings.png)

## 版权与发布说明

这三首曲子是第三方版权音乐（游戏原声/同人 Remix），仅用于课程展示与本地离线试玩。**把包含这三首曲子的离线页或源码推送到公开 GitHub 仓库前，应先确认授权；无法确认时请只留出本地版本，或把 `src/audio/tracks/` 换成可自由分发/可商用的曲目。** 所有素材来源、处理流程和本文档都可随仓库保留。
