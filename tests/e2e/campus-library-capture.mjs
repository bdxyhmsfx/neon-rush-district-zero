import assert from 'node:assert/strict';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { browserPath, launch, waitFor } from './cdp.js';

const [phase = 'after', page = 'dist-test/play.html', production = 'dist/play.html'] = process.argv.slice(2);
assert.ok(['before', 'draft', 'after'].includes(phase));
const chrome = browserPath('chrome');
assert.ok(chrome, 'Chrome is required for the campus comparison');
const evidence = resolve('docs/screenshots/campus-library-landscape');
const output = phase === 'draft' ? resolve('test-results/campus-library-draft') : join(evidence, phase);
await mkdir(output, { recursive: true });
const views = {
  '01-boyi-connection': { s: 159 },
  '02-garden-bend': { s: 201 },
  '03-library-approach': { s: 223 },
  '04-reading-court': { s: 254, aim: [-177, 2.6, -69] },
  '05-library-exit': { s: 285 },
  '06-split-screen': { s: 231, second: 249, mode: 'duo' },
  '07-campus-menu': { s: null },
  '08-open-book': { s: 252, aim: [-180.33, 1.65, -102.42] },
};

const browser = await launch(chrome, 1920, 1080, { software: false });
const artView = (options) => browser.eval(`__raceTest.artView(${JSON.stringify({
  map: 'pingfeng', mode: 'solo', quality: 'medium', ...options,
})})`);
const measurements = { browser: browser.version.product, environmentTime: 2.5,
  offlineBytes: (await stat(production)).size, frames: {}, benchmarks: {} };

async function screenshot(name) {
  const frame = await browser.call('Page.captureScreenshot', { format: 'webp', quality: 93, fromSurface: true });
  await writeFile(join(output, `${name}.webp`), Buffer.from(frame.data, 'base64'));
}

try {
  await browser.call('Network.enable');
  await browser.call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*'] });
  await browser.open(resolve(page));
  await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'), 22000);
  await artView({ s: 223 });
  measurements.landscape = await browser.eval('__raceTest.campusLandscape()');
  assert.equal(measurements.landscape.state, 'ready');
  if (phase !== 'before') {
    assert.equal(measurements.landscape.library?.roadClear, true);
    assert.deepEqual(measurements.landscape.library.rejectedSurfaces, []);
  }
  for (const [name, options] of Object.entries(views)) {
    const camera = await artView(options);
    const { buffer, karts } = await browser.eval('__raceTest.inspect()');
    assert.deepEqual(camera.viewport, [1920, 1080]);
    measurements.frames[name] = { ...camera, buffer, kartStations: karts.map((kart) => kart.s) };
    await screenshot(name);
  }
  if (phase !== 'draft') {
    for (const [name, options] of Object.entries({ approach: { s: 223 }, split: views['06-split-screen'], acceptedPilot: { s: 57 } })) {
      await artView(options);
      measurements.benchmarks[name] = [];
      for (let i = 0; i < 3; i++) measurements.benchmarks[name].push(await browser.eval('__raceTest.artBenchmark(60)'));
    }
  }
  if (phase === 'after') {
    const before = JSON.parse(await readFile(join(evidence, 'before', 'measurements.json'), 'utf8'));
    for (const [name, original] of Object.entries(before.frames)) {
      for (const key of ['viewport', 'buffer', 'cameras', 'quality', 'kartStations']) {
        assert.deepEqual(measurements.frames[name][key], original[key], `${name} ${key}`);
      }
    }
    assert.equal(measurements.benchmarks.approach[0].renderer, before.benchmarks.approach[0].renderer);
    assert.deepEqual(measurements.landscape.assets, before.landscape.assets);
    assert.deepEqual(measurements.landscape.surfaces, before.landscape.surfaces);
    await artView({ s: 157 });
    measurements.drive = [];
    for (const station of [175, 210, 244, 283, 298]) {
      const state = await browser.eval(`(() => {
        for (let i = 0; i < 130 && __raceTest.inspect().karts[0].s < ${station}; i++) __raceTest.advance(5, true);
        return __raceTest.inspect();
      })()`);
      const kart = state.karts[0];
      assert.ok(kart.s >= station && kart.s < station + 4, `the kart passed ${station} m`);
      measurements.drive.push({ s: kart.s, time: state.time, speed: kart.speed });
      await screenshot(`drive-${station}`);
    }
  }
  assert.deepEqual(browser.errors, []);
  console.log(`Campus library ${phase}: ${Object.keys(measurements.frames).length} fixed views in Chrome`);
} finally {
  await writeFile(join(output, 'measurements.json'), JSON.stringify(measurements, null, 2) + '\n');
  await browser.close();
}
