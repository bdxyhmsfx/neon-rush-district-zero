import test from 'node:test';
import assert from 'node:assert/strict';
import { BGM_INFO, DEFAULT_MUSIC_VOLUME, bgmInfoForCourse, musicLevel, shouldPlayMusic } from '../../src/audio/bgm.js';
import { DEFAULT_SETTINGS } from '../../src/config.js';
import { loadSettings } from '../../src/core/preferences.js';

test('each course has its own BGM credit and unknown courses fall back safely', () => {
  assert.deepEqual(Object.keys(BGM_INFO), ['wallwatch', 'neon', 'pingfeng']);
  assert.equal(bgmInfoForCourse('wallwatch').artist, '葡萄不甜');
  assert.match(bgmInfoForCourse('wallwatch').title, /Call of Silence/);
  assert.equal(bgmInfoForCourse('neon').title, 'I Really Want to Stay at Your House');
  assert.equal(bgmInfoForCourse('neon').artist, 'Rosa Walton & Hallie Coggins');
  assert.equal(bgmInfoForCourse('pingfeng').title, 'City of Tears');
  assert.equal(bgmInfoForCourse('pingfeng').artist, 'Christopher Larkin');
  assert.equal(bgmInfoForCourse('missing'), null);
});

test('music volume follows master volume, music volume and mute', () => {
  assert.equal(musicLevel({ muted: true, volume: 0.72, musicVolume: 0.55 }), 0);
  assert.ok(Math.abs(musicLevel({ muted: false, volume: 0.72, musicVolume: 0.55 }) - 0.72 * 0.55) < 1e-9);
  assert.equal(musicLevel({ muted: false, volume: 2, musicVolume: 2 }), 1);
  assert.equal(musicLevel({ muted: false, volume: 0.8, musicVolume: 0 }), 0);
  assert.equal(musicLevel({ muted: false, volume: 0.8 }), 0.8 * DEFAULT_MUSIC_VOLUME);
  assert.equal(musicLevel({}), DEFAULT_MUSIC_VOLUME);
});

test('music only plays after unlock and pauses for hidden tabs, pause menus and disabled music', () => {
  assert.equal(shouldPlayMusic({ unlocked: false }), false);
  assert.equal(shouldPlayMusic({ unlocked: true }), true);
  assert.equal(shouldPlayMusic({ unlocked: true, music: false }), false);
  assert.equal(shouldPlayMusic({ unlocked: true, hidden: true }), false);
  assert.equal(shouldPlayMusic({ unlocked: true, paused: true }), false);
  assert.equal(shouldPlayMusic({ unlocked: true, paused: false, hidden: false, music: true }), true);
});

test('settings keep independent music volume and music toggle values', () => {
  assert.equal(DEFAULT_SETTINGS.music, true);
  assert.equal(DEFAULT_SETTINGS.musicVolume, DEFAULT_MUSIC_VOLUME);

  const data = JSON.stringify({ music: false, musicVolume: 0.31 });
  const previous = globalThis.localStorage;
  globalThis.localStorage = { getItem: (key) => (key === 'neon-rush.settings.v1' ? data : null), setItem() {} };
  try {
    const settings = loadSettings();
    assert.equal(settings.music, false);
    assert.equal(settings.musicVolume, 0.31);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }

  globalThis.localStorage = { getItem: () => JSON.stringify({ musicVolume: 9, music: 'yes' }), setItem() {} };
  try {
    const settings = loadSettings();
    assert.equal(settings.musicVolume, 1);
    assert.equal(settings.music, true);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});
