import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { browserPath, launch, waitFor } from './cdp.js';

const executable = browserPath('chrome') ?? browserPath('edge');

test('art renders at every quality and releases resources after ten map switches',
  { skip: !executable, timeout: 55000 }, async () => {
    const browser = await launch(executable, 1280, 720, { software: false });
    try {
      await browser.open(resolve('dist-test/play.html'));
      await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'), 15000);
      await browser.eval('__raceTest.freeze()');
      const art = async (options) => {
        const expression = '__raceTest.artView(' + JSON.stringify(options) + ')';
        const view = await browser.eval(expression);
        if (options.map !== 'pingfeng') return view;
        const building = await browser.eval('__raceTest.campusAsset()');
        assert.equal(building.state, 'ready');
        const landscape = await browser.eval('__raceTest.campusLandscape()');
        assert.equal(landscape.state, 'ready');
        assert.equal(landscape.roadClear, true);
        assert.deepEqual(landscape.rejectedSurfaces, []);
        assert.equal(landscape.library.roadClear, true);
        assert.deepEqual(landscape.library.rejectedSurfaces, []);
        assert.ok(landscape.library.surfaces.includes('Library step apron'));
        return browser.eval(expression);
      };
      await browser.eval('(async () => {' +
        '__raceTest.artView({map:"pingfeng"});' +
        'const loading = Promise.all([__raceTest.campusAsset(), __raceTest.campusLandscape()]);' +
        '__raceTest.artView({map:"wallwatch"}); await loading;' +
        '})()');
      assert.equal(await browser.eval('document.querySelector("#view").dataset.campusAsset'), 'none');
      assert.equal(await browser.eval('document.querySelector("#view").dataset.campusLandscape'), 'none');
      for (const [map, s, second] of [['wallwatch', 83, 134], ['neon', 65, 180], ['pingfeng', 238, 441]]) {
        for (const quality of ['low', 'high', 'medium']) {
          const view = await art({ map, s, second, mode: 'duo', quality });
          assert.ok(view.placed > 12, map + ' scenery exists');
          assert.ok(view.geometryCount > 0 && view.textureCount > 0);
          assert.equal(view.cameras.length, 2);
          assert.equal(await browser.eval('__raceTest.inspect().bloom'), false);
          assert.deepEqual(view.viewport, [1280, 720]);
        }
      }
      const observations = {};
      const menu = { wallwatch: 81, neon: 65, pingfeng: null };
      for (const map of ['neon', 'wallwatch', 'pingfeng', 'neon', 'wallwatch', 'pingfeng',
        'neon', 'wallwatch', 'pingfeng', 'neon', 'wallwatch', 'pingfeng']) {
        const view = await art({ map, s: menu[map] });
        const counts = [view.geometryCount, view.textureCount, view.placed];
        const initial = observations[map] ??= counts;
        if (map === 'pingfeng') {
          // Campus uploads depend on which meshes the render and shadow cameras see during loading.
          // Check for growth on re-entry and for leaks on the other maps after leaving it.
          assert.ok(counts[0] <= initial[0], 'pingfeng geometry allocations do not grow');
          assert.deepEqual(counts.slice(1), initial.slice(1), 'pingfeng textures and placements are stable');
        } else assert.deepEqual(counts, initial, map + ' allocation is stable');
      }
      assert.equal(await browser.eval('document.querySelector("#error-screen").hidden'), true);
      assert.deepEqual(browser.errors, []);
    } finally {
      await browser.close();
    }
  });
