import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import data from '../src/data/campus.js';
import { Track } from '../src/world/track.js';
import { Race } from '../src/game/race.js';

const STEP = 1 / 120;

test('eight karts start in a stable grid', () => {
  const track = new Track(data.track);
  const race = new Race(new THREE.Scene(), track);
  race.start();
  assert.equal(race.karts.length, 8);
  const safe = race.karts.map((k) => k.s);
  assert.ok(new Set(safe.map((s) => s.toFixed(2))).size >= 4);
  for (const k of race.karts) {
    assert.ok(Number.isFinite(k.pos.x) && Number.isFinite(k.pos.z));
    assert.equal(k.lap, 0);
  }
});

test('autopilot advances the field without NaNs', () => {
  const track = new Track(data.track);
  const race = new Race(new THREE.Scene(), track);
  race.start();
  race.autopilot = true;
  for (let i = 0; i < 1800; i++) race.step(STEP, { throttle: 0, brake: 0, steer: 0, drift: false, item: false });
  for (const k of race.karts) {
    assert.ok(Number.isFinite(k.pos.x) && Number.isFinite(k.pos.z), `${k.index}`);
    assert.ok(Number.isFinite(k.speed) && Math.abs(k.speed) < 120, `${k.index} speed`);
    assert.ok(k.progress > -30, `${k.index} progress ${k.progress}`);
  }
  assert.ok(race.karts.some((k) => k.progress > 30), 'field should move');
});

test('three laps finish the race and produce a podium', () => {
  const track = new Track(data.track);
  const race = new Race(new THREE.Scene(), track);
  race.start();
  race.autopilot = true;
  for (let i = 0; i < 120 * 260 && race.state !== 'finished' && race.state !== 'results'; i++) {
    race.step(STEP, { throttle: 0, brake: 0, steer: 0, drift: false, item: false });
  }
  assert.ok(['finished', 'results'].includes(race.state), race.state);
  assert.ok(race.karts.some((k) => k.finished));
});
