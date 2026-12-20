import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { resolve } from 'node:path';
import { browserPath, launch, waitFor } from './cdp.js';

const executable = browserPath('chrome') ?? browserPath('edge');

async function mouseClick(browser, x, y) {
  for (const type of ['mousePressed', 'mouseReleased']) {
    await browser.call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  }
}

async function clickPoint(browser, selector) {
  const point = await browser.eval('(() => { const r = document.querySelector(' + JSON.stringify(selector)
    + ').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()');
  await mouseClick(browser, point[0], point[1]);
}

async function openSettingsAtBottom(browser) {
  await clickPoint(browser, '#home [data-action="settings"]');
  await waitFor(() => browser.eval('document.getElementById("settings-dialog").open'));
  await browser.eval('(() => { const s = document.querySelector("#settings-dialog .dialog-scroll"); s.scrollTop = s.scrollHeight; })()');
  await delay(150);
  const layout = await browser.eval('(() => { const c = document.querySelector("#settings-dialog .close").getBoundingClientRect(); const s = document.querySelector("#settings-dialog .dialog-scroll"); return { top: c.top, bottom: c.bottom, scrollTop: s.scrollTop, scrollH: s.scrollHeight, clientH: s.clientHeight }; })()');
  assert.ok(layout.scrollH > layout.clientH, 'settings should be scrollable at 1280×720');
  assert.ok(layout.scrollTop > 0, 'settings should be scrolled to the bottom');
  assert.ok(layout.top >= 0 && layout.bottom <= 720, 'close button must stay inside the viewport after scrolling');
  return layout;
}

test('settings dialog can always be closed after scrolling, by X or backdrop click', { skip: !executable, timeout: 90000 }, async () => {
  const browser = await launch(executable, 1280, 720);
  try {
    await browser.open(resolve('dist-test/play.html'));
    await waitFor(() => browser.eval('window.__raceTest?.inspect().rendered > 0'), 35000);

    // Scroll to the key bindings at the bottom; the X must remain visible and clickable.
    await openSettingsAtBottom(browser);
    const hit = await browser.eval('(() => { const r = document.querySelector("#settings-dialog .close").getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e?.closest(".close") !== null; })()');
    assert.equal(hit, true, 'close button must be the top hit target after scrolling');
    await clickPoint(browser, '#settings-dialog .close');
    await waitFor(() => browser.eval('document.getElementById("settings-dialog").open === false'));

    // A click on the dimmed backdrop outside the panel also closes the dialog.
    await openSettingsAtBottom(browser);
    await mouseClick(browser, 4, 4);
    await waitFor(() => browser.eval('document.getElementById("settings-dialog").open === false'));

    // Padding inside the panel is not backdrop: the dialog stays open.
    await openSettingsAtBottom(browser);
    const inside = await browser.eval('(() => { const r = document.getElementById("settings-dialog").getBoundingClientRect(); return [r.left + 2, r.top + 2]; })()');
    await mouseClick(browser, inside[0], inside[1]);
    await delay(150);
    assert.equal(await browser.eval('document.getElementById("settings-dialog").open'), true);

    // Escape still closes as a keyboard fallback (existing game-level handler).
    await browser.key('Escape', 'Escape', true, 27);
    await browser.key('Escape', 'Escape', false, 27);
    await waitFor(() => browser.eval('document.getElementById("settings-dialog").open === false'));
    assert.deepEqual(browser.errors, []);
  } finally {
    await browser.close();
  }
});
