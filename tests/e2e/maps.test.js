import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { browserPath, launch, waitFor } from './cdp.js';

const executable = browserPath('chrome') ?? browserPath('edge');
const capture = process.env.MAPS_CAPTURE === '1';
const testPage = resolve('dist-test/play.html');
const inspect = '__raceTest.inspect()';

async function click(browser, selector) {
  const point = await browser.eval('(() => { const r = document.querySelector(' + JSON.stringify(selector)
    + ').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()');
  for (const type of ['mousePressed', 'mouseReleased']) {
    await browser.call('Input.dispatchMouseEvent', { type, x: point[0], y: point[1], button: 'left', clickCount: 1 });
  }
}

async function screenshot(browser, name) {
  if (!capture) return;
  const folder = resolve('docs/screenshots');
  await mkdir(folder, { recursive: true });
  await browser.screenshot(resolve(folder, 'three-maps-' + name + '.png'));
}

async function advance(browser, frames, driver = false) {
  await browser.eval('__raceTest.advance(' + frames + ',' + driver + ');');
  return browser.eval(inspect);
}

async function completeRace(browser) {
  await browser.eval('__raceTest.advance(18000,true,false);');
  const result = await advance(browser, 0);
  assert.equal(result.state, 'results');
  assert.ok(result.players.every((index) => result.karts[index].laps === 3 && result.karts[index].finish !== null));
  return result;
}

test('one offline menu switches and finishes every course, with per-map records and campus split screen',
  { skip: !executable, timeout: 120000 }, async () => {
    const browser = await launch(executable, 1440, 900);
    try {
      await browser.open(testPage);
      await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'));
      await browser.eval('__raceTest.freeze()');
      assert.equal((await browser.eval(inspect)).map, 'neon');
      const records = {};
      for (const [map, length, gates] of [['wallwatch', 598, 7], ['neon', 833, 8], ['pingfeng', 1463, 4]]) {
        await click(browser, '[data-action="map-' + map + '"]');
        const menu = await advance(browser, 0);
        assert.equal(menu.map, map);
        assert.equal(Math.round(menu.length), length);
        assert.equal(menu.gates, gates);
        assert.equal(menu.state, 'menu');
        assert.equal(menu.record.time, null);
        assert.ok(menu.drawCalls > 0);
        assert.equal(await browser.eval('document.querySelector(".map-button[aria-pressed=true]").dataset.action'), 'map-' + map);
        await screenshot(browser, map);
        await click(browser, '#home [data-action="start"]');
        assert.equal((await advance(browser, 200)).state, 'racing');
        await browser.key('w', 'KeyW', true, 87);
        assert.ok((await advance(browser, 50)).karts[0].speed > 5);
        await browser.key('w', 'KeyW', false, 87);
        const result = await completeRace(browser);
        assert.ok(result.record.time > 0);
        records[map] = result.record.time;
        await click(browser, '#results [data-action="menu"]');
      }

      await click(browser, '#home [data-action="mode-duo"]');
      await click(browser, '[data-action="map-neon"]');
      await click(browser, '[data-action="map-pingfeng"]');
      await click(browser, '#home [data-action="start"]');
      const countdown = await advance(browser, 200);
      assert.equal(countdown.map, 'pingfeng');
      assert.equal(countdown.views, 2);
      await browser.key('ArrowUp', 'ArrowUp', true, 38);
      const p2 = await advance(browser, 45);
      await browser.key('ArrowUp', 'ArrowUp', false, 38);
      assert.equal(p2.karts[0].speed, 0);
      assert.ok(p2.karts[1].speed > 5);
      await advance(browser, 880, true);
      assert.equal(await browser.eval('document.querySelectorAll(".hud-side:not([hidden])").length'), 2);
      await screenshot(browser, 'pingfeng-duo');
      const duo = await completeRace(browser);
      assert.equal(duo.record.time, records.pingfeng);
      await click(browser, '#results [data-action="menu"]');
      for (const map of ['wallwatch', 'neon']) {
        await click(browser, '[data-action="map-' + map + '"]');
        await click(browser, '#home [data-action="start"]');
        const grid = await advance(browser, 200);
        assert.equal(grid.views, 2);
        await browser.key('w', 'KeyW', true, 87);
        await browser.key('ArrowUp', 'ArrowUp', true, 38);
        const driving = await advance(browser, 45);
        await browser.key('w', 'KeyW', false, 87);
        await browser.key('ArrowUp', 'ArrowUp', false, 38);
        assert.ok(driving.karts[0].speed > 4 && driving.karts[1].speed > 4);
        const result = await completeRace(browser);
        assert.equal(result.record.time, records[map]);
        await click(browser, '#results [data-action="menu"]');
      }
      await click(browser, '#home [data-action="mode-solo"]');
      for (const map of ['neon', 'wallwatch', 'pingfeng']) {
        await click(browser, '[data-action="map-' + map + '"]');
        assert.equal((await browser.eval(inspect)).record.time, records[map]);
      }
      await browser.call('Page.navigate', { url: pathToFileURL(testPage).href + '?map=wallwatch' });
      await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0 && document.body.dataset.map === "wallwatch"'));
      await browser.eval('__raceTest.freeze()');
      await click(browser, '[data-action="map-pingfeng"]');
      assert.equal(await browser.eval('location.hash'), '#pingfeng');

      await browser.open(resolve('dist/play.html'));
      await waitFor(() => browser.eval('document.querySelector("#view")?.width > 300'));
      assert.equal(await browser.eval('window.__raceTest'), undefined);
      assert.equal(await browser.eval('document.querySelector("#error-screen").hidden'), true);
      await click(browser, '[data-action="map-pingfeng"]');
      assert.equal(await browser.eval('document.body.dataset.map'), 'pingfeng');
      assert.deepEqual(browser.errors, []);
    } finally {
      await browser.close();
    }
  });

test('Pingfeng overview stays visually stable, redraws on resize and starts the race',
  { skip: !executable, timeout: 100000 }, async () => {
    const browser = await launch(executable, 1280, 720);
    try {
      const url = pathToFileURL(testPage);
      url.searchParams.set('map', 'pingfeng');
      await browser.call('Page.navigate', { url: url.href });
      await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'));
      assert.equal((await browser.eval('__raceTest.campusAsset()')).state, 'ready');
      assert.equal((await browser.eval('__raceTest.campusLandscape()')).state, 'ready');
      await browser.eval('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))');
      const before = await browser.eval(inspect);
      assert.equal(before.map, 'pingfeng');
      const frame = () => browser.call('Page.captureScreenshot', {
        format: 'png', clip: { x: 660, y: 310, width: 590, height: 380, scale: 1 },
      });
      const first = await frame();
      await delay(process.env.NEON_LONG_ART_CHECK === '1' ? 60000 : 500);
      const last = await frame();
      assert.equal(last.data === first.data, true, 'the campus preview changed while idle');
      assert.equal((await browser.eval(inspect)).rendered, before.rendered);

      await browser.call('Emulation.setDeviceMetricsOverride', { width: 920, height: 780, deviceScaleFactor: 1, mobile: false });
      await waitFor(async () => (await browser.eval(inspect)).rendered > before.rendered);
      const resized = await browser.eval(inspect);
      assert.notEqual(resized.buffer[0], before.buffer[0]);
      await click(browser, '#home [data-action="start"]');
      await waitFor(() => browser.eval('__raceTest.inspect().state === "racing"'), 18000);
      assert.ok((await browser.eval(inspect)).rendered > resized.rendered + 1);
      assert.deepEqual(browser.errors, []);
    } finally {
      await browser.close();
    }
  });
