import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { browserPath, launch, waitFor } from './cdp.js';

const browserFile = browserPath('chrome') ?? browserPath('edge');
const capture = process.env.NEON_CAPTURE === '1';

async function screenshot(browser, name) {
  if (!capture) return;
  await mkdir(resolve('docs/screenshots'), { recursive: true });
  await browser.screenshot(resolve('docs/screenshots', name + '.png'));
}

async function click(browser, selector) {
  const rect = await browser.eval('(() => { const el = document.querySelector(' + JSON.stringify(selector)
    + '); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()');
  for (const type of ['mousePressed', 'mouseReleased']) {
    await browser.call('Input.dispatchMouseEvent', { type, x: rect[0], y: rect[1], button: 'left', clickCount: 1 });
  }
}

test('local duo splits the screen, reads two keyboards and persists a rebind', { skip: !browserFile, timeout: 70000 }, async () => {
  const browser = await launch(browserFile, 1280, 720);
  try {
    await browser.open(resolve('dist-test/play.html'));
    await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'));
    await browser.eval('__raceTest.freeze()');

    await click(browser, '#home [data-action="mode-duo"]');
    assert.equal(await browser.eval('document.body.dataset.mode'), 'duo');
    assert.equal((await browser.eval('__raceTest.inspect()')).mode, 'duo');

    await click(browser, '#home [data-action="start"]');
    let game = await browser.eval('__raceTest.advance(0,false,true);__raceTest.inspect()');
    assert.equal(game.state, 'countdown');
    assert.deepEqual(game.players, [0, 1]);
    assert.equal(await browser.eval('document.querySelectorAll(".hud-side:not([hidden])").length'), 2);
    await browser.eval('__raceTest.advance(210,false,true)');
    game = await browser.eval('__raceTest.inspect()');
    assert.equal(game.state, 'racing');
    assert.equal(game.views, 2);
    await screenshot(browser, 'duo-countdown');

    await browser.key('w', 'KeyW', true, 87);
    await browser.key('ArrowUp', 'ArrowUp', true, 38);
    await browser.eval('__raceTest.advance(60,false,true)');
    game = await browser.eval('__raceTest.inspect()');
    assert.ok(game.karts[0].speed > 5);
    assert.ok(game.karts[1].speed > 5);
    assert.notEqual(game.karts[0].x, game.karts[1].x);
    await screenshot(browser, 'duo-race');
    await browser.key('w', 'KeyW', false, 87);
    await browser.key('ArrowUp', 'ArrowUp', false, 38);

    await browser.key('Escape', 'Escape', true, 27);
    await browser.key('Escape', 'Escape', false, 27);
    await click(browser, '#pause [data-action="menu"]');
    await click(browser, '#home [data-action="settings"]');
    assert.equal(await browser.eval('document.getElementById("settings-dialog").open'), true);
    await click(browser, '[data-bind="p1:throttle"]');
    await browser.key('i', 'KeyI', true, 73);
    await browser.key('i', 'KeyI', false, 73);
    const stored = await browser.eval('JSON.parse(localStorage.getItem("neon-rush.keymap.v1")).p1.throttle');
    assert.deepEqual(stored, ['KeyI']);
    assert.match(await browser.eval('document.querySelector("[data-bind=\\"p1:throttle\\"]").textContent'), /I/);
    assert.deepEqual(browser.errors, []);
  } finally {
    await browser.close();
  }
});
