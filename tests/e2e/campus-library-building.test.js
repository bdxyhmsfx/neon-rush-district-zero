import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { browserPath, launch, waitFor } from './cdp.js';

const chrome = browserPath('chrome');
const production = resolve('dist/play.html');

test('the offline library asset loads and a corrupt library keeps the original building and the book court',
  { skip: !chrome, timeout: 65000 }, async () => {
    const embedded = (await readFile('art_pipeline/campus_library/models/campus_library.glb')).toString('base64');
    const markup = await readFile(production, 'utf8');
    assert.equal(markup.indexOf(embedded), markup.lastIndexOf(embedded));
    assert.ok(markup.includes(embedded));
    assert.doesNotMatch(markup, /__raceTest|<script[^>]+\bsrc=/);
    const broken = resolve('test-results/campus-library-building-damaged.html');
    await writeFile(broken, markup.replace(embedded, 'AAAA'));
    const brokenTest = resolve('test-results/campus-library-building-damaged-e2e.html');
    const testMarkup = await readFile('dist-test/play.html', 'utf8');
    await writeFile(brokenTest, testMarkup.replace(embedded, 'AAAA'));
    const browser = await launch(chrome, 1280, 720, { software: false });
    const canvas = (key, value) => browser.eval(`document.querySelector('#view')?.dataset.${key} === '${value}'`);
    const open = (file) => browser.call('Page.navigate', { url: pathToFileURL(file).href + '?map=pingfeng' });
    try {
      await browser.call('Network.enable');
      await browser.call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*'] });
      await browser.call('Network.emulateNetworkConditions', { offline: true, latency: 0,
        downloadThroughput: 0, uploadThroughput: 0 });
      await open(production);
      await waitFor(() => canvas('campusLibrary', 'ready'), 20000);
      await waitFor(() => canvas('campusLandscape', 'ready'), 20000);
      await open(broken);
      await waitFor(() => canvas('campusLibrary', 'fallback'), 20000);
      await waitFor(() => canvas('campusLandscape', 'ready'), 20000);
      assert.equal(await canvas('campusAsset', 'ready'), true);
      await browser.eval(`document.querySelector('#home [data-action="start"]').click()`);
      await waitFor(() => browser.eval(`document.body.dataset.state === 'racing'`), 15000);
      await browser.key('w', 'KeyW', true, 87);
      try {
        await waitFor(() => browser.eval('Number(document.querySelector("#speed-number").textContent) >= 18'));
      } finally {
        await browser.key('w', 'KeyW', false, 87);
      }
      assert.equal(await canvas('campusLibrary', 'fallback'), true);
      assert.equal(await browser.eval(`document.querySelector('#error-screen').hidden`), true);
      await open(brokenTest);
      await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'));
      const library = await browser.eval('__raceTest.campusLibrary()');
      assert.equal(library.fallbackVisible, true);
      assert.equal(library.modelVisible, false);
      assert.equal((await browser.eval('__raceTest.campusLandscape()')).library.book, true);
      assert.deepEqual(browser.errors, []);
    } finally {
      await browser.close();
    }
  });

test('leaving while the library loads keeps map status correct and revisits reuse one GLB parse',
  { skip: !chrome, timeout: 55000 }, async () => {
    const browser = await launch(chrome, 1280, 720, { software: false });
    const art = (options) => browser.eval(`__raceTest.artView(${JSON.stringify(options)})`);
    try {
      await browser.open(resolve('dist-test/play.html'));
      await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'), 12000);
      const immediate = await browser.eval(`(async () => {
        __raceTest.artView({map: 'pingfeng'});
        const library = __raceTest.campusLibrary();
        const dataset = document.querySelector('#view').dataset;
        const loading = dataset.campusLibrary;
        __raceTest.artView({map: 'wallwatch'});
        await library;
        return {loading, final: dataset.campusLibrary};
      })()`);
      assert.deepEqual(immediate, { loading: 'loading', final: 'none' });
      const counts = {};
      for (const map of ['neon', 'pingfeng', 'wallwatch', 'pingfeng', 'neon', 'pingfeng', 'wallwatch']) {
        const view = map === 'pingfeng' ? { map, s: 57, second: 223, mode: 'duo' }
          : { map, s: 82 };
        await art(view);
        if (map === 'pingfeng') {
          const result = await browser.eval('__raceTest.campusLibrary()');
          const landscape = await browser.eval('__raceTest.campusLandscape()');
          assert.equal(result.state, 'ready');
          assert.equal(result.parses, 1);
          assert.equal(result.modelVisible, true);
          assert.equal(result.fallbackVisible, false);
          assert.ok(result.buildingClearance > 3 && result.apronClearance > 3);
          assert.equal(landscape.library.book, true);
          assert.equal(landscape.library.roadClear, true);
        }
        const status = await art(view);
        const resources = [status.geometryCount, status.textureCount];
        if (counts[map]) assert.deepEqual(resources, counts[map], `${map} has stable GPU allocations`);
        else counts[map] = resources;
        if (map === 'pingfeng') {
          const follow = await browser.eval('__raceTest.campusFollow()');
          assert.equal(follow.length, 2);
          assert.ok(follow.every(({ clearance }) => clearance > 0));
          assert.equal(status.cameras.length, 2);
        }
      }
      assert.deepEqual(browser.errors, []);
    } finally {
      await browser.close();
    }
  });
