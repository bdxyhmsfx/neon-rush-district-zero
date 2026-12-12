import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { browserPath, launch, waitFor } from './cdp.js';

const stage = process.argv[2];
if (!['before', 'after'].includes(stage)) throw new Error('Usage: node tests/e2e/art-capture.mjs before|after');
const output = resolve('docs/screenshots/art-upgrade', stage);
const browserFile = browserPath('chrome') ?? browserPath('edge');
assert.ok(browserFile, 'Chrome or Edge is required for the capture');
const software = process.env.NEON_ART_SOFTWARE === '1';
const scenes = [
  ['wall-grid', 'wallwatch', -8],
  ['wall-market', 'wallwatch', 76],
  ['wall-roofs', 'wallwatch', 156],
  ['wall-bell', 'wallwatch', 295],
  ['wall-curtain', 'wallwatch', 389],
  ['neon-grid', 'neon', -8],
  ['neon-market', 'neon', 65],
  ['neon-tunnel', 'neon', 180],
  ['neon-port', 'neon', 321],
  ['neon-reactor', 'neon', 411],
  ['neon-sky', 'neon', 601],
  ['campus-menu', 'pingfeng', null],
  ['campus-grid', 'pingfeng', -8],
  ['campus-library', 'pingfeng', 238],
  ['campus-stadium', 'pingfeng', 441],
  ['campus-life', 'pingfeng', 775],
  ['campus-avenue', 'pingfeng', 1244],
  ['wall-duo', 'wallwatch', 76, 156],
  ['neon-duo', 'neon', 65, 180],
  ['campus-duo', 'pingfeng', 238, 441],
];
const performanceScenes = new Set(['wall-market', 'neon-market', 'campus-library',
  'wall-duo', 'neon-duo', 'campus-duo']);
const capture = async (browser, options) => {
  const expression = '__raceTest.artView(' + JSON.stringify(options) + ')';
  const view = await browser.eval(expression);
  if (options.map !== 'pingfeng') return view;
  assert.equal((await browser.eval('__raceTest.campusAsset()')).state, 'ready');
  return browser.eval(expression);
};
const statistics = (browser) => browser.eval('__raceTest.artBenchmark(36)');
const browser = await launch(browserFile, 1280, 720, { software });
try {
  await mkdir(output, { recursive: true });
  await browser.open(resolve('dist-test/play.html'));
  await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'), 18000);
  await browser.eval('__raceTest.freeze()');
  const captures = {};
  const benchmarks = [];
  for (const [id, map, s, second = null] of scenes) {
    const options = { map, s, second, mode: second === null ? 'solo' : 'duo' };
    captures[id] = await capture(browser, options);
    const photo = await browser.call('Page.captureScreenshot', { format: 'webp', quality: 92, fromSurface: true });
    await writeFile(join(output, id + '.webp'), Buffer.from(photo.data, 'base64'));
    if (performanceScenes.has(id)) {
      benchmarks.push({ id, ...captures[id], ...await statistics(browser) });
    }
  }
  await browser.call('Emulation.setDeviceMetricsOverride', {
    width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false,
  });
  await waitFor(() => browser.eval('innerWidth === 1920 && document.querySelector("#view")?.width >= 1689'));
  for (const [id, map, s, second = null] of scenes.filter(([name]) => performanceScenes.has(name))) {
    const view = await capture(browser, { map, s, second, mode: second === null ? 'solo' : 'duo' });
    benchmarks.push({ id, ...view, ...await statistics(browser) });
  }
  assert.deepEqual(browser.errors, []);
  await writeFile(join(output, 'measurements.json'), JSON.stringify({
    browser: browser.version.product, software, captures, benchmarks,
  }, null, 2) + '\n');
  console.log(stage, Object.keys(captures).length, 'matching viewpoints,', benchmarks.length, 'rendering measurements');
  console.log(benchmarks[0].renderer);
} finally {
  await browser.close();
}
