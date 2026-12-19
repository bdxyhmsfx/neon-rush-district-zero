import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { browserPath, launch, waitFor } from './cdp.js';

const chrome = browserPath('chrome') ?? browserPath('edge');
const ITEMS = ['boost', 'slow', 'emp', 'mine', 'shield', 'chassis', 'hook'];

test('every item use drives its own 3D effect in solo, duo and quiz mode',
  { skip: !chrome, timeout: 120000 }, async () => {
    const b = await launch(chrome, 1600, 900, { software: false });
    const inspect = () => b.eval('__raceTest.inspect()');
    const fx = () => b.eval('__raceTest.itemFx()');
    try {
      await b.call('Network.enable');
      await b.call('Network.setBlockedURLs', { urls: ['http://*', 'https://*'] });
      await b.open(resolve('dist-test/play.html'));
      await waitFor(() => b.eval('window.__raceTest?.inspect().rendered>0'));
      await b.eval('__raceTest.freeze()');

      async function setup(view) {
        await b.eval('__raceTest.artView(' + JSON.stringify(view) + ')');
        await b.eval('__raceTest.fixedRandom(0)');
        await b.eval('__raceTest.advance(15)');
        const state = await inspect();
        assert.equal(state.state, 'racing');
        return state;
      }
      async function use(slot, item) {
        await b.eval(`__raceTest.giveItem(${slot}, ${JSON.stringify(item)})`);
        await b.eval(`__raceTest.useItem(${slot})`);
        // useItem paints once. Hook expires in artView if we advance without real
        // progress, so its sustained state is checked on this painted frame.
        if (item !== 'hook') await b.eval('__raceTest.advance(2)');
        return { state: await inspect(), fx: await fx() };
      }

      for (const item of ITEMS) {
        // P1 在 60 号桩，P2 在 70 号桩：前方 35m 内有目标，且 60 附近没有问号箱。
        await setup({ map: 'neon', mode: 'solo', s: 60, second: 70, rollingSpeed: 18 });
        let used = await use(0, item);
        const shot = used.fx;
        const label = item + ': ' + JSON.stringify(shot);
        assert.equal(fx.errors, undefined);
        assert.ok(shot.visible, label + ' group should stay visible');
        assert.ok(shot.casts.some((cast) => cast.kind === item), label + ' needs a use shock ring');
        if (item === 'boost') {
          assert.equal(shot.boost, 1, label + ' blue flames');
          assert.equal(shot.rigs[0].boost, true, label + ' flames belong to P1');
          assert.ok(used.state.karts[0].boost > 0);
        } else if (item === 'shield') {
          assert.equal(shot.shield, 1, label + ' origami dome');
          assert.equal(shot.rigs[0].shield, true);
          assert.ok(used.state.karts[0].shield > 0);
        } else if (item === 'chassis') {
          assert.equal(shot.chassis, 1, label + ' magnetic rails');
          assert.equal(shot.rigs[0].chassis, true);
          assert.ok(used.state.karts[0].handling > 0);
        } else if (item === 'mine') {
          assert.equal(shot.mines, 1, label + ' mine and pulse ring');
          assert.equal(used.state.mines.length, 1);
        } else if (item === 'slow') {
          assert.equal(shot.slow, 1, label + ' magenta spiral on target');
          assert.equal(shot.rigs[1].slow, true, label + ' slow aura follows P2');
          assert.ok(used.state.karts[1].slow > 0);
        } else if (item === 'emp') {
          assert.equal(shot.emp, 1, label + ' cyan cage on target');
          assert.equal(shot.rigs[1].emp, true, label + ' EMP cage follows P2');
          assert.ok(used.state.karts[1].emp > 0);
        } else if (item === 'hook') {
          assert.equal(shot.hook, 1, label + ' thick slipstream beam');
          assert.equal(shot.lock, 1, label + ' target lock rings');
          assert.equal(shot.rigs[1].lock, true, label + ' lock follows P2');
          assert.ok(used.state.karts[0].hook > 0);
        }
      }

      // 双人：两侧各自持有并触发不同道具，特效按车绑定而不是全局唯一。
      await setup({ map: 'neon', mode: 'duo', s: 60, second: 70, rollingSpeed: 18 });
      await b.eval(`__raceTest.giveItem(0, 'boost'); __raceTest.giveItem(1, 'shield')`);
      await b.eval('__raceTest.useItem(0); __raceTest.useItem(1); __raceTest.advance(2)');
      const duoFx = await fx();
      const duoState = await inspect();
      assert.equal(duoState.views, 2);
      assert.equal(duoFx.rigs[0].boost, true, 'duo P1 blue flames');
      assert.equal(duoFx.rigs[1].shield, true, 'duo P2 shield dome');
      assert.equal(duoFx.boost, 1);
      assert.equal(duoFx.shield, 1);
      assert.ok(duoFx.casts.length >= 2, 'both duo uses need their own shock ring');
      assert.ok(duoState.karts[0].boost > 0 && duoState.karts[1].shield > 0);

      // 答题模式：正常答对拿道具、按道具键，仍走同一个 itemUse → ItemFx 流程。
      await b.open(resolve('dist-test/play.html'));
      await waitFor(() => b.eval('window.__raceTest?.inspect().rendered>0'));
      await b.eval('__raceTest.freeze()');
      if (!(await b.eval('__raceTest.wordQuizState().enabled'))) {
        await b.eval(`document.querySelector('#home [data-action="toggle-word"]').click()`);
      }
      await b.eval("__raceTest.artView({ map:'neon', mode:'solo', s:120, lane:0, rollingSpeed:0 })");
      await b.eval('__raceTest.fixedRandom(0)');
      assert.equal((await b.eval('__raceTest.wordQuizAt(0, 0)')).active, true);
      const question = await b.eval('__raceTest.wordQuizState().questions[0]');
      await b.eval(`__raceTest.answerWordQuiz(${question.answer}, 0)`);
      await delay(900);
      await b.eval('__raceTest.advance(0)');
      const picked = await inspect();
      assert.ok(picked.karts[0].item, 'correct quiz answer should award an item');
      await b.eval('__raceTest.useItem(0); __raceTest.advance(2)');
      const quizFx = await fx();
      assert.equal(quizFx.boost, 1, 'quiz-awarded boost lights the blue flames');
      assert.ok(quizFx.casts.some((cast) => cast.kind === 'boost'), 'quiz path reuses itemUse effects');
      assert.deepEqual(b.errors, []);
    } finally {
      await b.close();
    }
  });
