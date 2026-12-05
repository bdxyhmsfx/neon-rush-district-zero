import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { browserPath, launch, waitFor } from './cdp.js';

const chromePath = browserPath('chrome');
const edgePath = browserPath('edge');
const capture = process.env.NEON_CAPTURE === '1';
const screenshots = resolve('docs/screenshots');
const read = '__raceTest.inspect()';
const advance = (browser, frames, bot = false, paint = true) =>
  browser.eval('__raceTest.advance(' + frames + ',' + bot + ',' + paint + ');' + read);

async function click(browser, selector) {
  const rect = await browser.eval('(() => { const r = document.querySelector(' + JSON.stringify(selector)
    + ').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()');
  for (const type of ['mousePressed', 'mouseReleased']) {
    await browser.call('Input.dispatchMouseEvent', { type, x: rect[0], y: rect[1], button: 'left', clickCount: 1 });
  }
}

async function key(browser, keyValue, code, virtual) {
  await browser.key(keyValue, code, true, virtual);
  await browser.key(keyValue, code, false, virtual);
}

async function screenshot(browser, name) {
  if (!capture) return;
  await mkdir(screenshots, { recursive: true });
  await browser.screenshot(resolve(screenshots, name + '.png'));
}

async function setQuality(browser, quality) {
  await browser.eval('(() => { const element = document.getElementById("quality"); element.value = "'
    + quality + '"; element.dispatchEvent(new Event("input",{bubbles:true})); })()');
}

async function panelBounds(browser, width, height) {
  await browser.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await delay(110);
  return browser.eval('[...document.querySelectorAll("#hud .slab")].every(p => {'
    + ' const r = p.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })');
}

async function sampleFps(browser) {
  const before = await browser.eval('({t:performance.now(), count:' + read + '.rendered})');
  await delay(2000);
  const after = await browser.eval('({t:performance.now(), count:' + read + '.rendered})');
  return (after.count - before.count) / ((after.t - before.t) / 1000);
}

test('Chrome runs a complete three-lap race with keyboard controls, rendering and replay', { skip: !chromePath, timeout: 155000 }, async () => {
  const browser = await launch(chromePath);
  try {
    await browser.open(resolve('dist-test/play.html'));
    await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'));
    const mediumFps = await sampleFps(browser);
    await browser.eval('__raceTest.freeze()');
    await screenshot(browser, '01-menu');

    await click(browser, '#home [data-action="settings"]');
    assert.equal(await browser.eval('document.getElementById("settings-dialog").open'), true);
    await setQuality(browser, 'low');
    let game = await advance(browser, 0);
    assert.equal(game.quality, 'low');
    assert.equal(game.bloom, false);
    assert.ok(game.buffer[0] < 1280);
    await key(browser, 'Escape', 'Escape', 27);
    await browser.eval('__raceTest.live()');
    const lowFps = await sampleFps(browser);
    console.log(browser.version.product, '1280×720 software menu FPS, medium / low:',
      mediumFps.toFixed(1), '/', lowFps.toFixed(1));
    await browser.eval('__raceTest.freeze()');
    await click(browser, '#home [data-action="settings"]');
    await setQuality(browser, 'medium');
    assert.equal((await advance(browser, 0)).quality, 'medium');
    await key(browser, 'Escape', 'Escape', 27);
    assert.equal(await browser.eval('document.getElementById("settings-dialog").open'), false);

    await key(browser, 'm', 'KeyM', 77);
    assert.equal(await browser.eval('document.querySelector("#home .mute").innerText'), '音效关闭');
    await click(browser, '#home [data-action="start"]');
    const spawn = (await advance(browser, 0)).karts[0];
    await browser.key('w', 'KeyW', true, 87);
    game = await advance(browser, 59);
    assert.equal(game.state, 'countdown');
    assert.equal(game.karts[0].x, spawn.x);
    assert.equal(game.karts[0].z, spawn.z);
    assert.equal(game.karts[0].speed, 0);
    await screenshot(browser, '02-grid');
    await key(browser, 'Escape', 'Escape', 27);
    const paused = await advance(browser, 80);
    assert.equal(paused.state, 'paused');
    assert.equal(paused.countdown, game.countdown);
    await browser.key('w', 'KeyW', false, 87);
    await key(browser, 'Escape', 'Escape', 27);
    await advance(browser, 121, false, false);
    await browser.key('w', 'KeyW', true, 87);
    game = await advance(browser, 87);
    assert.equal(game.state, 'racing');
    assert.ok(game.karts[0].speed > 13);
    assert.notEqual(game.karts[0].x, spawn.x);
    await browser.key('d', 'KeyD', true, 68);
    await browser.key(' ', 'Space', true, 32);
    game = await advance(browser, 16);
    assert.equal(game.karts[0].drift, true);
    assert.ok(Math.abs(game.karts[0].slip) > 0.085);
    assert.ok(game.karts[0].steering > 0.65);
    await browser.key('d', 'KeyD', false, 68);
    await browser.key(' ', 'Space', false, 32);
    await browser.key('w', 'KeyW', false, 87);
    await browser.key('s', 'KeyS', true, 83);
    game = await advance(browser, 91);
    await browser.key('s', 'KeyS', false, 83);
    assert.ok(game.karts[0].forward < -1);
    const beforeReset = game.karts[0];
    await key(browser, 'r', 'KeyR', 82);
    game = await advance(browser, 2);
    assert.equal(game.karts[0].speed, 0);
    assert.equal(game.karts[0].next, beforeReset.next);
    assert.equal(game.karts[0].laps, beforeReset.laps);

    for (const [width, height] of [[1280, 720], [1366, 768], [1920, 1080], [2560, 1440]]) {
      assert.equal(await panelBounds(browser, width, height), true);
    }
    await panelBounds(browser, 1280, 720);
    await key(browser, 'Escape', 'Escape', 27);
    await click(browser, '#pause [data-action="restart"]');
    game = await advance(browser, 300, true);
    assert.equal(game.state, 'racing');
    const scenery = [
      [75, 'market', '03-commercial'], [205, 'tunnel', '04-tunnel'], [340, 'port', '05-industrial'],
      [407, 'core', '06-reactor'], [600, 'sky', '08-viaduct'], [780, 'sprint', '09-sprint'],
    ];
    let sawBoost = false;
    for (const [where, district, file] of scenery) {
      for (let iteration = 0; iteration < 130 && game.karts[0].s < where; iteration++) {
        game = await advance(browser, 20, true, false);
        if (!sawBoost && game.karts[0].boost > 0) {
          sawBoost = true;
          await advance(browser, 6, true);
          await screenshot(browser, '07-boost');
        }
      }
      game = await advance(browser, 8, true);
      await advance(browser, 4, true);
      assert.equal(game.karts[0].district, district);
      await screenshot(browser, file);
    }
    assert.ok(sawBoost);
    for (let i = 0; i < 200 && game.state !== 'results'; i++) {
      game = await advance(browser, 64, true, false);
    }
    assert.equal(game.state, 'results');
    assert.equal(game.karts[0].laps, 3);
    assert.ok(game.karts.every((kart) => kart.laps === 3 && kart.finish > 90 && kart.finish < 180));
    assert.ok(game.karts[0].stats.boosts > 0);
    assert.ok(Math.abs(game.record.time - game.karts[0].finish) < 1e-9);
    game = await advance(browser, 0);
    assert.equal(await browser.eval('document.querySelectorAll("#results-list tr").length'), 4);
    assert.match(await browser.eval('document.querySelector("#result-time").textContent'), /^\d{2}:\d{2}\.\d{3}$/);
    console.log('Chrome physics-driven results:', game.karts.map((kart) =>
      ({ id: kart.id, seconds: Number(kart.finish.toFixed(3)), boosts: kart.stats.boosts })));
    await screenshot(browser, '10-results');
    await click(browser, '#results [data-action="restart"]');
    game = await advance(browser, 10);
    assert.equal(game.state, 'countdown');
    assert.equal(game.time, 0);
    assert.equal(game.karts[0].laps, 0);
    assert.equal(game.karts[0].stats.boosts, 0);
    assert.deepEqual(browser.errors, []);
  } finally {
    await browser.close();
  }
});

async function verifyProduction(browser) {
  try {
    await browser.open(resolve('dist/play.html'));
    await waitFor(() => browser.eval('document.getElementById("view")?.width > 300'));
    assert.equal(await browser.eval('window.__raceTest === undefined'), true);
    await click(browser, '#home [data-action="start"]');
    await waitFor(() => browser.eval('document.body.dataset.state === "racing"'), 22000);
    await browser.key('ArrowUp', 'ArrowUp', true, 38);
    await waitFor(() => browser.eval('Number(document.getElementById("speed-number").textContent) > 18'), 10000);
    await browser.key('ArrowUp', 'ArrowUp', false, 38);
    await key(browser, 'Escape', 'Escape', 27);
    assert.equal(await browser.eval('document.body.dataset.state'), 'paused');
    const time = await browser.eval('document.getElementById("race-time").textContent');
    await delay(180);
    assert.equal(await browser.eval('document.getElementById("race-time").textContent'), time);
    await click(browser, '#pause [data-action="resume"]');
    assert.equal(await browser.eval('document.body.dataset.state'), 'racing');
    assert.equal(await browser.eval('document.getElementById("error-screen").hidden'), true);
    console.log('Production browser:', browser.version.product, browser.version.userAgent);
    assert.deepEqual(browser.errors, []);
  } finally {
    await browser.close();
  }
}

test('Chrome opens the production offline build and drives using the live loop', { skip: !chromePath, timeout: 80000 }, async () => {
  await verifyProduction(await launch(chromePath, 1366, 768));
});

test('Edge opens the production offline build and drives using the live loop', { skip: !edgePath, timeout: 80000 }, async (context) => {
  let browser;
  try {
    browser = await launch(edgePath, 1366, 768);
  } catch (error) {
    if (!error.message.startsWith('Timeout in Browser.getVersion')) throw error;
    context.skip('The installed Edge did not respond to its local DevTools pipe.');
    return;
  }
  await verifyProduction(browser);
});
