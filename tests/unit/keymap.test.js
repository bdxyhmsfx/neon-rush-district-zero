import test from 'node:test';
import assert from 'node:assert/strict';
import {
  actionFor, bindKey, controlFrom, DEFAULT_KEYMAP, keyLabel, resetKeymap, sanitizeKeymap,
} from '../../src/core/keymap.js';

test('default keymap drives both players without overlap', () => {
  const keys = new Set(['KeyW', 'KeyD', 'ArrowUp', 'ArrowLeft']);
  const p1 = controlFrom(keys, DEFAULT_KEYMAP, 0);
  const p2 = controlFrom(keys, DEFAULT_KEYMAP, 1);
  assert.deepEqual(p1, { throttle: 1, brake: 0, steer: 1, drift: false, reset: false, item: false });
  assert.deepEqual(p2, { throttle: 1, brake: 0, steer: -1, drift: false, reset: false, item: false });
  assert.equal(actionFor(DEFAULT_KEYMAP, 'p1', 'Space'), 'drift');
  assert.equal(actionFor(DEFAULT_KEYMAP, 'p2', 'ShiftRight'), 'drift');
  assert.equal(actionFor(DEFAULT_KEYMAP, 'p1', 'KeyE'), 'item');
  assert.equal(actionFor(DEFAULT_KEYMAP, 'p2', 'Numpad2'), 'item');
  assert.equal(actionFor(DEFAULT_KEYMAP, 'p1', 'ArrowUp'), null);
});

test('item control is read once per press and can be rebound', () => {
  assert.equal(controlFrom(new Set(), DEFAULT_KEYMAP, 0, false, true).item, true);
  assert.equal(controlFrom(new Set(), DEFAULT_KEYMAP, 0, false, false).item, false);
  const rebound = bindKey(DEFAULT_KEYMAP, 'p1', 'item', 'KeyQ');
  assert.equal(rebound.error, null);
  assert.equal(actionFor(rebound.keymap, 'p1', 'KeyQ'), 'item');
  assert.equal(actionFor(rebound.keymap, 'p1', 'KeyE'), null);
});

test('binding rejects a key already used by the other player', () => {
  const result = bindKey(DEFAULT_KEYMAP, 'p1', 'throttle', 'ArrowUp');
  assert.match(result.error, /P2/);
  assert.deepEqual(result.keymap.p1.throttle, ['KeyW']);
});

test('binding replaces the action keys and keeps the rest intact', () => {
  const result = bindKey(DEFAULT_KEYMAP, 'p1', 'throttle', 'KeyI');
  assert.equal(result.error, null);
  assert.deepEqual(result.keymap.p1.throttle, ['KeyI']);
  assert.deepEqual(result.keymap.p1.brake, ['KeyS']);
  const keys = new Set(['KeyI']);
  assert.equal(controlFrom(keys, result.keymap, 0).throttle, 1);
});

test('reserved and malformed keys are refused', () => {
  assert.match(bindKey(DEFAULT_KEYMAP, 'p1', 'drift', 'Escape').error, /保留/);
  assert.match(bindKey(DEFAULT_KEYMAP, 'p1', 'drift', 'x').error, /无法识别/);
  assert.match(bindKey(DEFAULT_KEYMAP, 'p1', 'fly', 'KeyF').error, /未知/);
});

test('reset only restores the requested player', () => {
  const custom = bindKey(DEFAULT_KEYMAP, 'p1', 'throttle', 'KeyI').keymap;
  const reset = resetKeymap(custom, 'p1');
  assert.deepEqual(reset.p1, DEFAULT_KEYMAP.p1);
  assert.deepEqual(reset.p2, DEFAULT_KEYMAP.p2);
});

test('sanitize fills defaults and drops reserved or duplicate keys', () => {
  const clean = sanitizeKeymap({
    p1: { throttle: ['Escape'], brake: ['KeyS'], left: [], right: ['KeyD'] },
    p2: { drift: ['KeyS'], reset: ['Slash'] },
  });
  assert.deepEqual(clean.p1.throttle, ['KeyW']);
  assert.deepEqual(clean.p1.left, ['KeyA']);
  assert.deepEqual(clean.p1.brake, ['KeyS']);
  // P2 的漂移与 P1 刹车撞键，保留默认的 ShiftRight，而不是接受冲突值。
  assert.deepEqual(clean.p2.drift, ['ShiftRight', 'Numpad0']);
  assert.deepEqual(clean.p2.reset, ['Slash']);
  assert.deepEqual(sanitizeKeymap(null), DEFAULT_KEYMAP);
  assert.deepEqual(sanitizeKeymap('nope'), DEFAULT_KEYMAP);
});

test('key labels stay readable for the settings panel', () => {
  assert.equal(keyLabel('KeyW'), 'W');
  assert.equal(keyLabel('ArrowUp'), '↑');
  assert.equal(keyLabel('Space'), '空格');
  assert.equal(keyLabel('ShiftRight'), '右 Shift');
  assert.equal(keyLabel('Numpad0'), '小键盘 0');
});
