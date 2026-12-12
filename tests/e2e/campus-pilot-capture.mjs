import assert from 'node:assert/strict';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { browserPath, launch, waitFor } from './cdp.js';

const [phase = 'after', file = 'dist-test/play.html', production = 'dist/play.html'] = process.argv.slice(2);
assert.ok(/^(before|draft|after)$/.test(phase));
const chrome = browserPath('chrome');
assert.ok(chrome, 'Chrome is required for the campus comparison');
const evidence = resolve('docs/screenshots/campus-pilot-landscape');
const output = phase === 'draft' ? resolve('test-results/campus-pilot-draft') : join(evidence, phase);
await mkdir(output, { recursive: true });

const view = { map: 'pingfeng', mode: 'solo', quality: 'medium' };
const positions = {
  '01-entry': { s: 31 },
  '02-approach': { s: 47 },
  '03-lot': { s: 54 },
  '04-yuwen': { s: 57 },
  '05-passing': { s: 64 },
  '06-front': { s: 84, aim: [-285.1, 4.6, -2] },
  '07-forecourt': { s: 105 },
  '08-exit': { s: 145 },
  '09-duo': { s: 47, second: 54, mode: 'duo' },
  '10-menu': { s: null },
  ...(phase === 'after' && { '11-low': { s: 57, quality: 'low' }, '12-high': { s: 57, quality: 'high' },
    '14-garden': { s: 94, aim: [-263.1, 1.45, -1.9] } }),
};
const browser = await launch(chrome, 1920, 1080, { software: false });
const artView = (options) => browser.eval(`__raceTest.artView(${JSON.stringify({ ...view, ...options })})`);
const result = { browser: browser.version.product, environmentTime: 2.5, frames: {}, benchmarks: {},
  offlineBytes: (await stat(production)).size };

async function screenshot(name) {
  const image = await browser.call('Page.captureScreenshot', { format: 'webp', quality: 93, fromSurface: true });
  await writeFile(join(output, name + '.webp'), Buffer.from(image.data, 'base64'));
}

try {
  await browser.call('Network.enable');
  await browser.call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*'] });
  await browser.open(resolve(file));
  await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'), 22000);
  await artView({ s: 57 });
  assert.equal((await browser.eval('__raceTest.campusAsset()')).state, 'ready');
  result.landscape = await browser.eval('__raceTest.campusLandscape?.() ?? null');
  if (phase !== 'before') assert.equal(result.landscape?.state, 'ready');
  for (const [name, options] of Object.entries(positions)) {
    const camera = await artView(options);
    const { buffer, karts } = await browser.eval('__raceTest.inspect()');
    assert.deepEqual(camera.viewport, [1920, 1080]);
    result.frames[name] = { ...camera, buffer, kartStations: karts.map((kart) => kart.s) };
    await screenshot(name);
  }
  if (phase !== 'draft') {
    await artView({ s: 55 });
    result.passing = await browser.eval(`(() => {
      for (let i = 0; i < 40 && __raceTest.inspect().karts[0].s < 64; i++) __raceTest.advance(3, true);
      return __raceTest.inspect();
    })()`);
    assert.ok(result.passing.karts[0].s >= 64);
    await screenshot('13-driving');
    for (const [name, options] of Object.entries({ solo: { s: 57 }, duo: positions['09-duo'], exit: { s: 125 } })) {
      await artView(options);
      result.benchmarks[name] = [];
      for (let i = 0; i < 3; i++) result.benchmarks[name].push(await browser.eval('__raceTest.artBenchmark(60)'));
    }
  }
  if (phase === 'after') {
    await artView({ s: 27 });
    result.driveThrough = [];
    for (const station of [35, 55, 75, 96, 117, 138, 157]) {
      const frame = await browser.eval(`(() => {
        for (let i = 0; i < 100 && __raceTest.inspect().karts[0].s < ${station}; i++) __raceTest.advance(5, true);
        return __raceTest.inspect();
      })()`);
      const kart = frame.karts[0];
      assert.ok(kart.s >= station && kart.s < station + 4, `the kart passed ${station} m`);
      result.driveThrough.push({ station: kart.s, time: frame.time, speed: kart.speed, x: kart.x, z: kart.z });
      await screenshot(`drive-${station}`);
    }
  }
  assert.deepEqual(browser.errors, []);
  if (phase === 'after') {
    const before = JSON.parse(await readFile(join(evidence, 'before', 'measurements.json'), 'utf8'));
    for (const [name, original] of Object.entries(before.frames)) {
      for (const key of ['viewport', 'buffer', 'cameras', 'quality', 'kartStations']) {
        assert.deepEqual(result.frames[name][key], original[key], `${name} ${key}`);
      }
    }
    assert.equal(result.benchmarks.solo[0].renderer, before.benchmarks.solo[0].renderer);
  }
  console.log(`Campus ${phase}: ${Object.keys(result.frames).length} fixed views in Chrome`);
} finally {
  await writeFile(join(output, 'measurements.json'), JSON.stringify(result, null, 2) + '\n');
  await browser.close();
}
