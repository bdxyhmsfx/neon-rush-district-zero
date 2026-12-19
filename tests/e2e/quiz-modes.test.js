import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { resolve } from 'node:path';
import { browserPath, launch, waitFor } from './cdp.js';

const browserFile = browserPath('chrome') ?? browserPath('edge');

async function click(browser, selector) {
  const rect = await browser.eval('(() => { const el = document.querySelector(' + JSON.stringify(selector)
    + '); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()');
  for (const type of ['mousePressed', 'mouseReleased']) {
    await browser.call('Input.dispatchMouseEvent', { type, x: rect[0], y: rect[1], button: 'left', clickCount: 1 });
  }
}

test('menu switches between math and word quizzes with their own levels', { skip: !browserFile, timeout: 90000 }, async () => {
  const browser = await launch(browserFile, 1280, 720);
  try {
    await browser.open(resolve('dist-test/play.html'));
    await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'));
    await browser.eval('__raceTest.freeze()');

    assert.equal(await browser.eval('document.querySelector("[data-quiz-levels=\\"word\\"]").hidden'), false);
    assert.equal(await browser.eval('document.querySelector("[data-quiz-levels=\\"math\\"]").hidden'), true);
    await click(browser, '[data-quiz-subject="math"]');
    await click(browser, '[data-quiz-math-level="high"]');
    await click(browser, '[data-action="toggle-word"]');
    let state = await browser.eval('__raceTest.wordQuizState()');
    assert.equal(state.enabled, true);
    assert.equal(state.subject, 'math');
    assert.equal(state.mathLevel, 'high');
    assert.equal(await browser.eval('document.querySelector("[data-quiz-levels=\\"math\\"]").hidden'), false);
    assert.equal(await browser.eval('document.querySelector("[data-quiz-levels=\\"word\\"]").hidden'), true);

    await browser.eval("__raceTest.artView({ map:'neon', mode:'solo', s:120, lane:0, rollingSpeed:0 })");
    await delay(250);
    assert.equal((await browser.eval('__raceTest.wordQuizAt(0, 0)')).active, true);
    await delay(250);
    const math = await browser.eval(`(() => {
      const q = __raceTest.wordQuizState().questions[0];
      return {
        q: q && { subject: q.subject, level: q.level, title: q.title, answer: q.answer },
        eyebrow: document.querySelector('#word-quiz .quiz-eyebrow').textContent,
        visible: document.querySelector('#word-quiz').hidden === false,
        options: document.querySelectorAll('#word-quiz .quiz-option').length,
      };
    })()`);
    assert.equal(math.q.subject, 'math');
    assert.equal(math.q.level, 'high');
    assert.equal(math.eyebrow, 'MATH CHALLENGE');
    assert.equal(math.visible, true);
    assert.equal(math.options, 4);
    await browser.eval(`__raceTest.answerWordQuiz(${math.q.answer}, 0)`);
    await delay(900);
    state = await browser.eval('__raceTest.wordQuizState()');
    assert.equal(state.active, false);
    assert.ok(state.items[0], 'a correct math answer should award an item');

    // 学科/难度按钮在主菜单，先回到菜单再点。
    await browser.eval("__raceTest.artView({ map:'neon', mode:'solo' })");
    await delay(250);
    await click(browser, '[data-quiz-subject="word"]');
    await click(browser, '[data-quiz-word-level="6"]');
    await browser.eval("__raceTest.artView({ map:'neon', mode:'solo', s:120, lane:0, rollingSpeed:0 })");
    await browser.eval('__raceTest.wordQuizAt(1, 0)');
    await delay(250);
    const word = await browser.eval(`(() => {
      const q = __raceTest.wordQuizState().questions[0];
      return {
        q: q && { subject: q.subject, level: q.level, title: q.title, answer: q.answer },
        eyebrow: document.querySelector('#word-quiz .quiz-eyebrow').textContent,
        cls: document.querySelector('#word-quiz .quiz-word').className,
      };
    })()`);
    assert.equal(word.q.subject, 'word');
    assert.equal(word.q.level, 6);
    assert.equal(word.eyebrow, 'WORD CHALLENGE');
    assert.equal(word.cls, 'quiz-word');
    assert.deepEqual(browser.errors, []);
  } finally {
    await browser.close();
  }
});
