import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { browserPath, launch, waitFor } from './cdp.js';

const executable = browserPath('chrome') ?? browserPath('edge');
const state = '__raceTest.musicState()';

async function click(browser, selector) {
  const point = await browser.eval('(() => { const r = document.querySelector(' + JSON.stringify(selector)
    + ').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()');
  for (const type of ['mousePressed', 'mouseReleased']) {
    await browser.call('Input.dispatchMouseEvent', { type, x: point[0], y: point[1], button: 'left', clickCount: 1 });
  }
}

async function key(browser, keyValue, code, virtual) {
  await browser.key(keyValue, code, true, virtual);
  await browser.key(keyValue, code, false, virtual);
}

test('three maps play their own BGM and follow mute, volume, settings and pause', { skip: !executable, timeout: 180000 }, async () => {
  const browser = await launch(executable);
  try {
    await browser.open(resolve('dist-test/play.html'));
    await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'), 35000);

    // 1. Before the first user gesture nothing may autoplay; Neon Rush is selected by default.
    const initial = await browser.eval(state);
    assert.equal(initial.map, 'neon');
    assert.equal(initial.title, 'I Really Want to Stay at Your House');
    assert.equal(initial.unlocked, false);
    assert.equal(initial.paused, true);
    assert.equal(initial.loop, true);
    assert.equal(initial.volume, 0.396);

    // 2. The first gesture unlocks audio; switching map swaps the track and keeps playing.
    await click(browser, '#home [data-action="map-wallwatch"]');
    await waitFor(async () => {
      const value = await browser.eval(state);
      return value.map === 'wallwatch' && value.title === 'Call of Silence (Clear Sky Remix)'
        && value.unlocked === true && value.paused === false && value.currentTime > 0.15;
    }, 35000);
    const wallwatch = await browser.eval(state);
    assert.equal(wallwatch.artist, '葡萄不甜');
    assert.ok(wallwatch.duration > 200);
    assert.equal(wallwatch.state, 'menu');

    await click(browser, '#home [data-action="map-neon"]');
    await waitFor(async () => {
      const value = await browser.eval(state);
      return value.map === 'neon' && value.paused === false && value.currentTime > 0.15;
    }, 35000);
    const neon = await browser.eval(state);
    assert.equal(neon.title, 'I Really Want to Stay at Your House');
    assert.equal(neon.artist, 'Rosa Walton & Hallie Coggins');
    assert.ok(neon.duration > 200);

    await click(browser, '#home [data-action="map-pingfeng"]');
    await waitFor(async () => {
      const value = await browser.eval(state);
      return value.map === 'pingfeng' && value.paused === false && value.currentTime > 0.15;
    }, 35000);
    const pingfeng = await browser.eval(state);
    assert.equal(pingfeng.title, 'City of Tears');
    assert.equal(pingfeng.artist, 'Christopher Larkin');
    assert.ok(pingfeng.duration > 150);

    // 3. M mutes music without stopping playback; pressing M again restores the level.
    await key(browser, 'm', 'KeyM', 77);
    await delay(150);
    const muted = await browser.eval(state);
    assert.equal(muted.muted, true);
    assert.equal(muted.volume, 0);
    assert.equal(muted.paused, false);
    const before = muted.currentTime;
    await delay(450);
    assert.ok((await browser.eval(state)).currentTime > before, 'muted music should keep advancing');
    await key(browser, 'm', 'KeyM', 77);
    await delay(150);
    assert.equal((await browser.eval(state)).volume, 0.396);

    // 4. Settings change the music level and can switch the whole background track off/on.
    await click(browser, '#home [data-action="settings"]');
    await waitFor(() => browser.eval('document.getElementById("settings-dialog").open'));
    await browser.eval('(() => { const el = document.getElementById("musicVolume"); el.value = "50"; el.dispatchEvent(new Event("input", { bubbles: true })); })()');
    await delay(150);
    assert.equal((await browser.eval(state)).volume, 0.36);
    assert.match(await browser.eval('document.getElementById("music-credit").textContent'), /Christopher Larkin — City of Tears/);
    await click(browser, '#music');
    await waitFor(() => browser.eval(state + '.paused === true'));
    assert.equal((await browser.eval(state)).music, false);
    await click(browser, '#music');
    await waitFor(() => browser.eval(state + '.paused === false'));
    assert.equal((await browser.eval(state)).music, true);
    await key(browser, 'Escape', 'Escape', 27);
    await waitFor(() => browser.eval('document.getElementById("settings-dialog").open === false'));

    // 5. Pausing the race pauses the music; resuming the race resumes it.
    await click(browser, '#home [data-action="start"]');
    await waitFor(() => browser.eval('["countdown", "racing"].includes(document.body.dataset.state)'));
    assert.equal((await browser.eval(state)).paused, false);
    await key(browser, 'Escape', 'Escape', 27);
    await waitFor(() => browser.eval('document.body.dataset.state === "paused"'));
    await delay(120);
    assert.equal((await browser.eval(state)).paused, true);
    await key(browser, 'Escape', 'Escape', 27);
    await waitFor(() => browser.eval('document.body.dataset.state !== "paused"'));
    await waitFor(() => browser.eval(state + '.paused === false'));
    assert.equal((await browser.eval(state)).map, 'pingfeng');

    assert.deepEqual(browser.errors, []);
  } finally {
    await browser.close();
  }
});
