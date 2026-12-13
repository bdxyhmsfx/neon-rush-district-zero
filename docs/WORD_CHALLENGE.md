# 单词挑战（Word Challenge）

## 规则

- 在主菜单打开“单词挑战”开关，默认关闭；关闭时会清除当前题目。
- 人类玩家穿过问号箱时不再直接获得道具，而是弹出四选一的中文释义题。
- 答题窗口 10 秒。答对才获得按名次加权的随机道具；答错或超时为空手。
- 答题期间只冻结触发者的驾驶输入，对手和比赛时间继续推进。
- 双人模式各自独立答题，左右 HUD 的道具槽会显示锁定状态。
- 已有道具时答对会直接刷新，不会叠加。

## 题库与生成

- 题库内联在 `src/modes/wordChallenge/words.cet46.json`，构建后随单文件离线页分发，不发起网络请求。
- 来源为公开的 CET4_1（1,162 条）与 CET6_3（2,345 条）词表，按“英文 + 中文释义 + 音标 + 词性 + 等级”清洗。
- 合并去重后共 2,969 条；当前仍保留 `level` 字段，题目从全库随机，后续可按等级抽题。
- 来源文件的再分发许可未在原始 JSON 中声明；课程演示可用，公开发布前应核对上游许可。

## 代码位置

| 文件 | 职责 |
|---|---|
| `src/modes/wordChallenge/words.cet46.json` | 内联词库 |
| `src/modes/wordChallenge/questions.js` | 抽题、去重选项、判分、数据校验 |
| `src/race/Race.js` | 人类拾取改走答题、答题期间冻结、答对后发道具 |
| `src/ui/UI.js` | 题目卡片、倒计时条、选项按钮、答题结果提示 |
| `src/main.js` | 设置开关、当前题目队列、输入冻结、答题回调 |
| `src/core/preferences.js` | 保存 `wordQuiz` 开关 |
| `src/core/keymap.js` | 不变；答题不使用额外按键 |
| `index.html`、`src/styles/main.css` | 答题卡结构与样式 |

## 实现要点

1. `Race.updateItemBoxes()` 命中人类时：
   - `wordQuiz` 开启：`kart.quiz = createWordQuiz(random)`，发出 `quiz` 事件，不立即发道具。
   - `wordQuiz` 关闭：沿用原来的 `awardItem()`。
2. `Race.useItem()` 在 `kart.quiz` 存在时直接拒绝，避免答题中先放道具。
3. `main.showNextQuiz()` 在 `STATE.RACING` 且玩家仍有 `kart.quiz` 时展示题目；队列保证双人不会互相覆盖。
4. `UI.updateWordQuiz(remaining)` 只更新宽度，避免每帧重建 DOM。
5. `answerQuiz()` 先清空当前题，再 `Race.resolveQuiz()`；答对时调用 `awardItem()`，因此名次权重、首名排除、强度、刷新规则全部复用道具系统。
6. 关闭开关、暂停、结算、重开都会取消未完成题目。

## 测试

```powershell
npm test
npm run build
npm run test:browser
```

- 单元测试：57 项通过，其中单词挑战 8 项。
- 浏览器：在地图页勾选“单词挑战”后穿过第一排箱子，验证题目、倒计时、答对发道具。
- 构建：`dist/play.html` 约 10 MB，词库内联。

## 边界

- 题目从全库随机，暂未按 CET 等级或玩家水平分层。
- 词义为单词级释义，未做例句、词形变化或拼写题。
- 尚无答题统计、错题本或难度自适应。
