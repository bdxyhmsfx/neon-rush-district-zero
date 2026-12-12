import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { browserPath, launch, waitFor } from './cdp.js';

const baseline = resolve(process.argv[2] ?? 'test-results/teaching-baseline/play.html');
const updated = resolve('dist-test/play.html');
const output = resolve('docs/screenshots/teaching-building');
const executable = browserPath('chrome');
assert.ok(executable, 'Chrome is required for the asset comparison');
const approach = { map: 'pingfeng', quality: 'medium', s: 57 };
const split = { ...approach, mode: 'duo', s: 47, second: 54 };
const samples = [
  { scenario: '720p-solo', width: 1280, height: 720, view: approach },
  { scenario: '720p-duo', width: 1280, height: 720, view: split },
  { scenario: '1080p-solo', width: 1920, height: 1080, view: approach },
];

const artView = (browser, options) => browser.eval('__raceTest.artView(' + JSON.stringify(options) + ')');
const noNetwork = async (browser) => {
  await browser.call('Network.enable');
  await browser.call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*'] });
};
const resize = async (browser, width, height) => {
  await browser.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await waitFor(() => browser.eval('innerWidth === ' + width + ' && innerHeight === ' + height));
};
const shot = async (browser, name) => {
  const frame = await browser.call('Page.captureScreenshot', { format: 'webp', quality: 94, fromSurface: true });
  await writeFile(join(output, name + '.webp'), Buffer.from(frame.data, 'base64'));
};

async function comparePage(page, usesGlb) {
  const browser = await launch(executable, 1280, 720, { software: false });
  const timings = [];
  const benchmarks = [];
  const shots = {};
  try {
    await noNetwork(browser);
    await browser.open(page);
    await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'), 22000);
    await browser.eval('__raceTest.freeze()');
    for (let i = 0; i < 5; i++) {
      await artView(browser, { map: 'neon' });
      const sample = await browser.eval(
        '(async (options) => {' +
        'const started = performance.now();' +
        'const view = __raceTest.artView(options);' +
        'const model = await __raceTest.campusAsset?.() ?? null;' +
        'if (model) __raceTest.artView(options);' +
        'return { firstFrameMs: view.loadMs, readyFrameMs: performance.now() - started, model };' +
        '})(' + JSON.stringify(approach) + ')');
      assert.equal(sample.model?.state ?? null, usesGlb ? 'ready' : null);
      timings.push(sample);
    }
    for (const { scenario, width, height, view } of samples) {
      await resize(browser, width, height);
      const camera = await artView(browser, view);
      const runs = [];
      for (let i = 0; i < 3; i++) runs.push(await browser.eval('__raceTest.artBenchmark(90)'));
      benchmarks.push({ scenario, camera, runs });
    }

    const pair = usesGlb ? '02-after' : '01-before';
    shots[pair] = await artView(browser, approach);
    await shot(browser, pair);
    if (usesGlb) {
      shots['03-front'] = await artView(browser, {
        ...approach, s: 84, aim: [-285.1, 4.6, -2],
      });
      await shot(browser, '03-front');
      await artView(browser, { ...approach, s: 55 });
      shots['04-passing'] = await browser.eval(
        '(() => { for (let i = 0; i < 32 && __raceTest.inspect().karts[0].s < 64; i++) __raceTest.advance(3, true);' +
        'return __raceTest.inspect(); })()');
      assert.ok(shots['04-passing'].karts[0].s > 63);
      await shot(browser, '04-passing');
      shots['05-duo'] = await artView(browser, split);
      assert.equal(shots['05-duo'].cameras.length, 2);
      await shot(browser, '05-duo');
      shots['06-menu'] = await artView(browser, { ...approach, s: null });
      await shot(browser, '06-menu');
    }
    assert.deepEqual(browser.errors, []);
    return { browser: browser.version.product, timings, benchmarks, shots };
  } finally {
    await browser.close();
  }
}

async function verifyProduction() {
  const production = resolve('dist/play.html');
  const markup = await readFile(production, 'utf8');
  const glb = await readFile('art_pipeline/pilot/teaching_building.glb');
  const asset = glb.toString('base64');
  assert.ok(markup.includes(asset));
  assert.doesNotMatch(markup, /__raceTest|<script[^>]+\bsrc="/);
  const damaged = resolve('test-results/teaching-invalid-glb.html');
  await writeFile(damaged, markup.replace(asset, 'AAAA'), 'utf8');
  const browser = await launch(executable, 1280, 720, { software: false });
  const openCampus = async (page) => {
    const url = pathToFileURL(page);
    url.searchParams.set('map', 'pingfeng');
    await browser.call('Page.navigate', { url: url.href });
  };
  const status = 'document.querySelector("#view")?.dataset.campusAsset';
  try {
    await noNetwork(browser);
    await openCampus(production);
    await waitFor(() => browser.eval(status + ' === "ready"'), 22000);
    assert.equal(await browser.eval('document.querySelector("#campus-asset-warning").hidden'), true);
    await browser.eval('document.querySelector(\'#home [data-action="start"]\').click()');
    await waitFor(() => browser.eval('document.body.dataset.state === "racing"'), 16000);
    await browser.key('w', 'KeyW', true, 87);
    try {
      await waitFor(() => browser.eval('Number(document.getElementById("speed-number").textContent) > 18'), 12000);
    } finally {
      await browser.key('w', 'KeyW', false, 87);
    }
    assert.equal(await browser.eval(status), 'ready');
    assert.deepEqual(browser.errors, []);

    await openCampus(damaged);
    await waitFor(() => browser.eval(status + ' === "error"'), 22000);
    assert.equal(await browser.eval('document.querySelector("#campus-asset-warning").hidden'), false);
    assert.equal(await browser.eval('document.querySelector("#error-screen").hidden'), true);
    await browser.eval('document.querySelector(\'[data-action="map-neon"]\').click()');
    await waitFor(() => browser.eval(status + ' === "none"'));
    assert.equal(await browser.eval('document.querySelector("#campus-asset-warning").hidden'), true);
    return { fileBytes: Buffer.byteLength(markup), standaloneRace: 'passed', corruptAssetFallback: 'passed' };
  } finally {
    await browser.close();
  }
}

await mkdir(output, { recursive: true });
const before = await comparePage(baseline, false);
console.log('Baseline camera and performance recorded.');
const after = await comparePage(updated, true);
assert.deepEqual(before.shots['01-before'].cameras, after.shots['02-after'].cameras);
assert.deepEqual(before.shots['01-before'].viewport, after.shots['02-after'].viewport);
for (const [i, benchmark] of before.benchmarks.entries()) {
  assert.deepEqual(benchmark.camera.cameras, after.benchmarks[i].camera.cameras);
  assert.equal(benchmark.runs[0].renderer, after.benchmarks[i].runs[0].renderer);
}
const reportPath = join(output, 'measurements.json');
await writeFile(reportPath, JSON.stringify({ before, after }, null, 2) + '\n');
const offline = await verifyProduction();
await writeFile(reportPath, JSON.stringify({ before, after, offline }, null, 2) + '\n');
console.log('Six game screenshots, matching cameras, 18 performance runs and offline GLB/fallback verified.');
