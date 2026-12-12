import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { browserPath, launch, waitFor } from './cdp.js';

const chrome = browserPath('chrome');

test('campus offline landscape survives a damaged pack and the player can keep racing',
  { skip: !chrome, timeout: 70000 }, async () => {
    const production = resolve('dist/play.html');
    const markup = await readFile(production, 'utf8');
    const publicPack = (await readFile('art_pipeline/campus_assets/models/campus_assets.glb')).toString('base64');
    const teachingPack = (await readFile('art_pipeline/pilot/teaching_building.glb')).toString('base64');
    assert.ok(markup.includes(publicPack) && markup.includes(teachingPack));
    assert.doesNotMatch(markup, /__raceTest|<script[^>]+\bsrc="/);
    const damaged = resolve('test-results/campus-pilot-damaged.html');
    await writeFile(damaged, markup.replace(publicPack, 'AAAA'));

    const browser = await launch(chrome, 1280, 720, { software: false });
    const status = (key) => `document.getElementById('view')?.dataset.${key}`;
    const state = (name) => browser.eval(`document.body?.dataset.state === '${name}'`);
    const click = (selector) => browser.eval(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const escape = async () => {
      await browser.key('Escape', 'Escape', true, 27);
      await browser.key('Escape', 'Escape', false, 27);
    };
    const open = (file) => browser.call('Page.navigate', { url: pathToFileURL(file).href + '?map=pingfeng' });
    try {
      await browser.call('Network.enable');
      await browser.call('Network.setBlockedURLs', { urls: ['http://*', 'https://*', 'ws://*', 'wss://*'] });
      await open(production);
      await waitFor(() => browser.eval(status('campusLandscape') + ' === "ready"'), 20000);
      assert.equal(await browser.eval(status('campusAsset')), 'ready');
      await click('#home [data-action="start"]');
      await waitFor(() => state('racing'), 18000);
      await browser.key('w', 'KeyW', true, 87);
      try {
        await waitFor(() => browser.eval('Number(document.getElementById("speed-number").textContent) > 18'));
      } finally {
        await browser.key('w', 'KeyW', false, 87);
      }
      await escape();
      await waitFor(() => state('paused'));
      await click('#pause [data-action="resume"]');
      await waitFor(() => state('racing'));
      await escape();
      await waitFor(() => state('paused'));
      await click('#pause [data-action="restart"]');
      await waitFor(() => state('countdown'));

      await open(damaged);
      await waitFor(() => browser.eval(status('campusLandscape') + ' === "fallback"'), 20000);
      assert.equal(await browser.eval(status('campusAsset')), 'ready');
      assert.equal(await browser.eval('document.getElementById("error-screen").hidden'), true);
      await click('#home [data-action="start"]');
      await waitFor(() => state('racing'), 18000);
      assert.equal(await browser.eval(status('campusLandscape')), 'fallback');
      assert.deepEqual(browser.errors, []);
    } finally {
      await browser.close();
    }
  });
