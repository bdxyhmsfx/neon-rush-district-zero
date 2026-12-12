import assert from 'node:assert/strict';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { browserPath, launch, waitFor } from './cdp.js';

const [phase = 'after', requestedPage, requestedProduction] = process.argv.slice(2);
assert.ok(['before', 'draft', 'after'].includes(phase));
const baseline = 'test-results/campus-library-integration-before';
const page = requestedPage ?? (phase === 'before' ? `${baseline}/e2e/play.html` : 'dist-test/play.html');
const production = requestedProduction ?? (phase === 'before' ? `${baseline}/production/play.html` : 'dist/play.html');
const evidence = resolve('docs/screenshots/campus-library-integration');
const output = phase === 'draft' ? resolve('test-results/campus-library-integration-draft') : join(evidence, phase);
const browserFile = browserPath('chrome');
assert.ok(browserFile, 'Chrome is required for the library comparison');
await mkdir(output, { recursive: true });

const views = {
  '01-garden-201': { s: 201 },
  '02-approach-223': { s: 223 },
  '03-drive-244': { s: 244 },
  '04-entry-254': { s: 254, aim: [-177, 2.6, -69] },
  '05-exit-285': { s: 285 },
  '06-duo-231-249': { s: 231, second: 249, mode: 'duo' },
  '07-campus-menu': {},
  '08-reading-court': { s: 252, aim: [-180.33, 1.65, -102.42] },
  '09-duo-yuwen-library': { s: 57, second: 223, mode: 'duo' },
  '10-wallwatch': { map: 'wallwatch', s: 83 },
  '11-neon': { map: 'neon', s: 65 },
};

const extra = {
  '12-library-front': { s: 246, eye: [-169, 12.4, -109], aim: [-175, 10.6, -63], lens: 44 },
  '13-stairs-and-sidewalk': { s: 251, eye: [-182.4, 2.85, -74.9], aim: [-173.1, 1.62, -71.6], lens: 64 },
  '14-library-and-court': { s: 249, eye: [-210, 22, -114], aim: [-174.4, 5.1, -79.0] },
};

const results = { phase, productionBytes: (await stat(production)).size, environmentTime: 2.5,
  frames: {}, benchmarks: {}, drive: [] };
const browser = await launch(browserFile, 1920, 1080, { software: false });
results.chrome = browser.version.product;
const art = (view) => browser.eval(`__raceTest.artView(${JSON.stringify({
  map: 'pingfeng', quality: 'medium', ...view,
})})`);

async function picture(name) {
  const { data } = await browser.call('Page.captureScreenshot', { format: 'webp', quality: 94, fromSurface: true });
  await writeFile(join(output, `${name}.webp`), Buffer.from(data, 'base64'));
}

async function pixelDifference(name) {
  const load = (folder) => readFile(join(folder, name + '.webp'));
  const [before, after] = await Promise.all([load(join(evidence, 'before')), load(output)]);
  if (before.equals(after)) return { changed: 0, maxChannelDelta: 0 };
  const images = JSON.stringify([before, after].map((frame) => 'data:image/webp;base64,' + frame.toString('base64')));
  return browser.eval(`(async () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    const [a, b] = await Promise.all(${images}.map(async (src) => {
      const frame = new Image(); frame.src = src; await frame.decode(); return frame;
    }));
    canvas.width = a.width; canvas.height = a.height;
    const pixels = (frame) => {
      ctx.drawImage(frame, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const x = pixels(a), y = pixels(b);
    let changed = 0, maxChannelDelta = 0;
    for (let i = 0; i < x.length; i += 4) {
      const delta = Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i+1] - y[i+1]), Math.abs(x[i+2] - y[i+2]));
      if (delta > 0) changed++;
      maxChannelDelta = Math.max(maxChannelDelta, delta);
    }
    return {changed, maxChannelDelta};
  })()`);
}

async function capture(name, view) {
  const frame = await art(view);
  const { buffer, karts } = await browser.eval('__raceTest.inspect()');
  assert.deepEqual(frame.viewport, [1920, 1080]);
  results.frames[name] = { ...frame, buffer, kartStations: karts.map((kart) => kart.s) };
  await picture(name);
}

try {
  await browser.call('Network.enable');
  await browser.call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*'] });
  await browser.open(resolve(page));
  await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'), 20000);
  await art({ s: 223 });
  results.teachingBuilding = await browser.eval('__raceTest.campusAsset()');
  results.landscape = await browser.eval('__raceTest.campusLandscape()');
  results.library = await browser.eval('__raceTest.campusLibrary?.() ?? null');
  assert.equal(results.teachingBuilding.state, 'ready');
  assert.equal(results.landscape.state, 'ready');
  if (phase !== 'before') {
    assert.equal(results.library.state, 'ready', JSON.stringify(results.library));
    assert.equal(results.landscape.library.book, true);
    assert.equal(results.landscape.library.roadClear, true);
  }
  for (const [name, view] of Object.entries(views).filter(([, view]) => !view.map)) await capture(name, view);
  if (phase !== 'before') {
    for (const [name, view] of Object.entries(extra)) await capture(name, view);
  }
  await art({ s: 157 });
  for (const station of [191, 205, 214, 220, 227, 235, 244, 258, 273, 285, 298]) {
    const { drive, clearance } = await browser.eval(`(() => {
      let clearance = null;
      for (let i = 0; i < 140 && __raceTest.inspect().karts[0].s < ${station}; i++) {
        __raceTest.advance(3, true);
        const near = __raceTest.campusFollow?.()[0].clearance;
        if (near != null) clearance = clearance === null ? near : Math.min(clearance, near);
      }
      return { drive: __raceTest.inspect(), clearance };
    })()`);
    const { s, speed, x, z } = drive.karts[0];
    assert.ok(s >= station && s < station + 3 && speed > 0, `Kart passed ${station} m at ${s}`);
    const camera = await browser.eval('__raceTest.campusFollow?.() ?? null');
    if (camera) assert.ok(clearance > 0, `Chase camera clears the building through ${station} m`);
    results.drive.push({ station, s, time: drive.time, speed, x, z, camera, clearance });
    await picture(`drive-${station}`);
  }
  if (phase !== 'before') {
    await art({ s: 216, lane: 1.20, rollingSpeed: 27 });
    await browser.key('w', 'KeyW', true, 87);
    try {
      await browser.eval('__raceTest.advance(5, false)');
    } finally {
      await browser.key('w', 'KeyW', false, 87);
    }
    const { karts } = await browser.eval('__raceTest.inspect()');
    const [camera] = await browser.eval('__raceTest.campusFollow()');
    assert.ok(karts[0].s > 218 && karts[0].speed > 25, JSON.stringify(karts[0]));
    assert.ok(camera.clearance > 0);
    results.crownDrive = { station: karts[0].s, speed: karts[0].speed, camera };
    await picture('drive-crown');
  }
  if (phase !== 'draft' || process.env.NEON_DRAFT_BENCH === '1') {
    const fixed = { solo: views['02-approach-223'], duo: views['06-duo-231-249'], yuwen: { s: 57 } };
    for (const [name, view] of Object.entries(fixed)) {
      await art(view);
      results.benchmarks[name] = [];
      for (let i = 0; i < 3; i++) results.benchmarks[name].push(await browser.eval('__raceTest.artBenchmark(60)'));
    }
  }
  for (const [name, view] of Object.entries(views).filter(([, view]) => view.map)) await capture(name, view);

  if (phase === 'after') {
    const before = JSON.parse(await readFile(join(evidence, 'before/measurements.json'), 'utf8'));
    for (const name of Object.keys(views)) {
      for (const key of ['viewport', 'buffer', 'cameras', 'quality', 'kartStations']) {
        assert.deepEqual(results.frames[name][key], before.frames[name][key], `${name} ${key}`);
      }
    }
    for (const { station, s, x, z, time } of before.drive) {
      const frame = results.drive.find((frame) => frame.station === station);
      assert.deepEqual([frame.s, frame.x, frame.z, frame.time], [s, x, z, time]);
    }
    assert.equal(results.benchmarks.solo[0].renderer, before.benchmarks.solo[0].renderer);
    assert.deepEqual(results.landscape.assets, before.landscape.assets);
    assert.deepEqual(results.landscape.surfaces, before.landscape.surfaces);
    assert.equal(results.landscape.library.instances, before.landscape.library.instances);
    results.uneditedViews = {};
    for (const name of ['08-reading-court', '10-wallwatch', '11-neon']) {
      const difference = results.uneditedViews[name] = await pixelDifference(name);
      assert.ok(difference.maxChannelDelta <= 12,
        `${name} fixed screenshot has a visible color change: ${JSON.stringify(difference)}`);
    }
  }
  assert.deepEqual(browser.errors, []);
  console.log(`${phase}: ${Object.keys(results.frames).length} fixed frames, ${results.drive.length} moving kart frames`);
} finally {
  await writeFile(join(output, 'measurements.json'), JSON.stringify(results, null, 2) + '\n');
  await browser.close();
}
