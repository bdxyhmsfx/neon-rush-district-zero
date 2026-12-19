# 知识挑战：单词 / 算术

主菜单的“知识挑战”把答对题目作为获得道具的前置条件。2026-12-20 起它同时支持**单词**和**算术**两门学科；开关、学科和难度都在主菜单里切换并保存到浏览器本地。

![主菜单选择算术·高中](screenshots/quiz-menu.png)

## 规则

1. 打开“知识挑战”（`quizEnabled`，默认关闭）后，人类玩家穿过问号箱会弹出一道四选一题；关闭时沿用原来的直接发道具。
2. 每道题 **10 秒**。答对才获得按名次加权的随机道具；答错或超时为空手。
3. 答题只冻结触发者本人的驾驶输入，对手、AI 和其他玩家继续比赛；双人模式下两人各自在左右半屏独立答题。
4. 已有道具时答对会**直接刷新**，不叠加。答完会显示对错、正确答案与解析；答对后该玩家视角顶部浮出约 1.8 秒的半透明“答对获得 + 道具名”提示，不再弹遮挡视野的 `CLEAR` 大字。
5. 答题期间不能使用道具；暂停、结算、回菜单、重开都会取消未完成的题目。
6. 答对后的发道具流程完全复用现有道具系统：第一名（`place === 0`）不抽电磁飞镖和尾流钩索；名次越靠后越容易抽到高强度道具；道具强度设置同样生效。

答题键位不需要额外配置：P1 按 `1`–`4`，P2 按小键盘 `1`–`4`；也可以直接用鼠标点选项。

## 主菜单里的学科与难度

| 学科 | 可选难度 | 默认 | 说明 |
|---|---|---|---|
| 单词 `word` | 四级、六级 | 四级 | `data-quiz-word-level="4" / "6"` |
| 算术 `math` | 小学、初中、高中、大学 | 小学 | `data-quiz-math-level="primary" / "middle" / "high" / "university"` |

- 默认关闭知识挑战，默认学科为单词·四级；两个学科的难度各自记住上一次选择。
- 切换学科时，主菜单只显示该学科的难度按钮；正在进行的题目会被取消，避免旧学科题继续计时。
- 未打开“知识挑战”时，学科/难度按钮仍可预先选择，进入比赛后生效。
- 设置保存在 `localStorage` 的 `neon-rush.settings.v1`：`quizEnabled`、`quizSubject`、`wordLevel`、`mathLevel`；非法存储值会回退默认值。

## 单词模式

- 题面为英文单词、音标、词性和中文释义四选一；干扰项从同等级题池中随机抽取。
- 全量题库：CET4_1（1,162 条）+ CET6_3（2,345 条），合并去重后 2,969 条，内联在 `src/modes/wordChallenge/words.cet46.json`，离线可用。
- **以常用词为主**：用 hermitdave/FrequencyWords 的 `en_50k`（CC-BY-SA-4.0）词频表筛选排名 ≤ 8000 的词。四级题池 **637** 个常用词，六级题池 **693** 个，共 **1,330** 个常用词；当前只会从 `common: true` 的词中抽题。
- 全量词表仍保留 `level`、`frequencyRank`、`common` 字段，后续可扩展为按词频分档或错题本。
- 来源与许可：`kajweb/dict` 的 CET4_1 / CET6_3 再分发许可未在原始 JSON 中声明；词频数据为 CC-BY-SA-4.0。课程演示可用，公开发布前请核对上游许可。

![单词挑战·六级](screenshots/word-quiz.png)

## 算术模式

每个学段 **50 题**，共 **200 题**；题型为口算题或简单计算题，四选一，带解析。大学学段限定为**非数学专业的微积分**（极限、导数、积分与偏导）。

| 学段 | 题量 | 覆盖 |
|---|---:|---|
| 小学 `primary` | 50 | 整数/分数/小数四则、百分数、单位换算、基础几何与应用题 |
| 初中 `middle` | 50 | 有理数、整式与因式分解、方程与不等式、函数、平面几何、统计概率 |
| 高中 `high` | 50 | 集合函数、三角、数列、向量、解析几何、概率统计、导数 |
| 大学 `university` | 50 | 极限、导数、积分、偏导、级数、微分方程与几何应用 |

### 题源与原创说明

题库按公开题源的知识点与题型**重新编写**为四选一口算/简单计算题，没有直接复制原卷题目。数据内的 `sources` 字段逐条列出：

| 来源 | 许可 | 用途 |
|---|---|---|
| ProCreations/SimpleMath（Hugging Face） | MIT | 小学口算与四则运算题型参考 |
| margrop/wrong-notebook-question-bank · tal-scq5k（TAL-SCQ5K） | MIT | 小学/初中/高中知识点与题型参考 |
| margrop/wrong-notebook-question-bank · gaokao | Apache-2.0 | 高中基础题题型参考 |
| OpenStax Calculus Volume 1 | CC BY-NC-SA 4.0 | 大学微积分题型与知识点参考 |
| Khan Academy Math | 站内学习内容 | 各学段知识点覆盖核对，仅作对照 |

题库由 `scripts/build-math-questions.mjs` 生成：`[题干, 正确答案, 三个干扰项, 题型, 解析, 展示类型]` 逐题编写；正确答案位置按固定规则轮换；生成结果 `src/modes/mathChallenge/mathQuestions.json` 含 `version`、`perLevel`、`levels`、`sources`、`note` 与 `questions`。修改题目或增删题时改脚本后重新运行即可，不要在 JSON 里手改后再跑脚本。

```powershell
node scripts/build-math-questions.mjs
```

![算术挑战·高中](screenshots/math-quiz.png)

![双人各自答题](screenshots/duo-math-quiz.png)

## 代码位置

| 文件 | 职责 |
|---|---|
| `src/modes/quiz/options.js` | 学科/难度常量、默认值、normalizer、展示标签；不依赖 DOM，供配置和单测使用 |
| `src/modes/quiz/index.js` | 统一出题工厂 `createQuizQuestion(random, { subject, wordLevel, mathLevel })`，按学科分派并保留每题学科标记 |
| `src/modes/wordChallenge/questions.js` | 单词题抽取、去重干扰项、判分、常用词池校验 |
| `src/modes/mathChallenge/questions.js` | 数学习题结构校验、按学段抽取、干扰项去重 |
| `src/modes/wordChallenge/words.cet46.json` | 单词题库（含 `frequencyRank` / `common`） |
| `src/modes/mathChallenge/mathQuestions.json` | 200 道数学习题、学段元数据与题源说明 |
| `scripts/build-math-questions.mjs` | 数学习题的唯一生成入口 |
| `src/config.js`、`src/core/preferences.js` | 默认值、本地保存与非法值回退 |
| `src/main.js` | 主菜单切换、`setQuizSetting`、题目队列、答题计时、输入冻结与发道具 |
| `src/ui/UI.js`、`index.html`、`src/styles/main.css` | 学科/难度选择器、题目卡片、解析、双人分屏布局与 720p 适配 |
| `src/race/Race.js` | 命中问号箱时按 `quizEnabled` 决定弹题或直接发道具；`resolveQuiz` 发道具 |

### 主菜单与题目展示

- 学科按钮：`[data-quiz-subject="word"]` / `[data-quiz-subject="math"]`。
- 难度按钮：`[data-quiz-word-level="4|6"]`、`[data-quiz-math-level="primary|middle|high|university"]`。
- 学科分组：`[data-quiz-levels="word"]` / `[data-quiz-levels="math"]`，切换时只显示当前组。
- 题目卡片保留原 `#word-quiz` / `#word-quiz-p2` 结构与 id，通过 eyebrow（`WORD CHALLENGE` / `MATH CHALLENGE`）、标题、音标、提示语、选项和 10 秒进度条统一展示两类题。
- 数学题按展示类型区分：纯算式用大号 Cambria Math，文字题用中文正文并缩小字号；选项同时支持文本、分数、根号、π、∞ 等。

### 拾取提示（2026-12-20）

- `Race.awardItem(kart, rankIndex, box = null, source = 'box')` 会在发道具时广播 `itemPickup`：`{ kart, item, box, slot, refreshed, source }`。直接拾取/刷新时 `source = 'box'`，答题答对时 `resolveQuiz` 传 `source = 'quiz'`。
- `UI.pickup(itemId, slot = null, { source, refreshed })` 把 `获得道具 / 道具已刷新 / 答对获得` 和道具名写进该玩家 `.hud-side` 顶部的 `.pickup-toast`，显示 `1.8` 秒（最后 `0.3` 秒淡出）；`update()` 每帧推进，`state()` 和切场时清空。
- 单人与双人共用同一套结构：双人左右 `.hud-side` 各有一条，互不覆盖；`pointer-events: none`，背景与文字均为 rgba 半透明，不挡中心赛道。窄屏（`max-width: 1100px`）双人时提示下移，避免与顶部计时/排名重叠。
- 答对只在 `source = 'quiz'` 的 toast 中显示“答对获得”；答错仍走中央 `MISS` 反馈。答题期间答对不再弹 `CLEAR` 大字，避免占用视野。

## 测试

```powershell
npm test
npm run build
npm run test:browser
```

- 单元测试：`npm test` 65 项；其中 `tests/unit/quizModes.test.js` 8 项覆盖 200 题结构、四选一唯一答案、四个学段、工厂分派、常用词池、normalizer 和本地保存。`tests/unit/wordQuiz.test.js` 校验答对发道具的 `source` 与刷新标记。
- 浏览器：`tests/e2e/quiz-modes.test.js` 2 项——通过真实鼠标切换“算术·高中”和“单词·六级”，验证数学题展示、答对发道具（含半透明提示、来源 `quiz`）和切回单词后抽到六级常用词；另一项验证双人左右同时弹题、各自答对后分别出现半透明提示且不覆盖顶部 HUD。
- `tests/e2e/item-integration.test.js` 额外校验直接拾取/刷新的提示文案、透明度、位置、`pointer-events: none` 与 1.8 秒后隐藏。
- 本地额外实机验证（脚本与原始截图保存在仓库外 `analysis-tools/quiz-mode-work/`，未入库）检查了双人左右同时弹题、1440×900 与 1280×720 首页不重叠、无 console error。
- 画面：`docs/screenshots/quiz-menu.png`、`word-quiz.png`、`math-quiz.png`、`duo-math-quiz.png`；拾取提示见 `pickup-toast-solo.png`、`pickup-toast-duo.png`、`pickup-toast-quiz.png`。

## 边界

- 单词干扰项目前来自同等级常用词池；释义为单词级义项，未做例句、词形变化或拼写题。
- 算术“大学”仅覆盖非数学专业微积分入门题型，不含证明题；口算/简单计算以大题量随机抽题为主。
- 答题记录不写入成绩，不统计正确率；现有比赛计时在答题期间继续走，这是“只冻结本人驾驶”的规则结果。
- 常用词过滤与题源仅用于课程展示；公开发布前请核对数据许可。
