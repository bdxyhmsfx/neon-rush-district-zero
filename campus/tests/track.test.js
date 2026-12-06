import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../src/data/campus.js';
import { Track } from '../src/world/track.js';

test('track samples are finite and arc-length ordered', () => {
  const track = new Track(data.track);
  assert.ok(track.length > 1400 && track.length < 1800, `${track.length}`);
  for (let s = 0; s < track.length; s += 25) {
    const p = track.sampleAtS(s);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), `sample ${s}`);
    assert.ok(Math.abs(Math.hypot(p.tx, p.tz) - 1) < 1e-6, `tangent ${s}`);
  }
});

test('query reports the lateral offset from the centre line', () => {
  const track = new Track(data.track);
  const p = track.sampleAtS(120);
  const q = track.query(p.x + p.rx * 2, p.z + p.rz * 2, 0);
  assert.ok(Math.abs(q.lateral - 2) < 0.2, `${q.lateral}`);
  assert.ok(q.s > 100 && q.s < 140, `${q.s}`);
});

test('checkpoints sit at a quarter of the ring', () => {
  const track = new Track(data.track);
  assert.equal(track.checkpoints.length, 3);
  for (let i = 0; i < 3; i++) {
    const expected = Math.floor(track.samples.length * [0.25, 0.5, 0.75][i]);
    assert.equal(track.checkpoints[i], expected);
  }
});
