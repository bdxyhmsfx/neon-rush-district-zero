import test from 'node:test';
import assert from 'node:assert/strict';
import data from '../src/data/campus.js';

test('campus snapshot has the expected provenance and counts', () => {
  assert.equal(data.meta.campusId, 459599);
  assert.equal(data.meta.scale, 0.42);
  assert.match(data.meta.source, /map\.zjut\.edu\.cn/);
  assert.match(data.meta.snapshotDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(data.meta.disclaimer, /不是精确三维数字孪生/);
  assert.equal(data.buildings.length, 60);
  assert.ok(data.vr.length >= 8);
  assert.ok(data.labels.length >= 10);
});

test('every building keeps a source id and a closed footprint', () => {
  const ids = new Set();
  for (const b of data.buildings) {
    assert.ok(b.sourceId > 0, b.sourceName);
    assert.ok(!ids.has(b.sourceId), `duplicate id ${b.sourceId}`);
    ids.add(b.sourceId);
    assert.ok(b.footprint.length >= 3, b.sourceName);
    assert.ok(Number.isFinite(b.x) && Number.isFinite(b.z), b.sourceName);
    assert.ok(b.heightEstimate > 0, b.sourceName);
    assert.ok(['A', 'B', 'C', 'D'].includes(b.evidenceLevel), b.sourceName);
    assert.ok(['high', 'medium', 'low'].includes(b.confidence), b.sourceName);
    for (const p of b.footprint) {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), b.sourceName);
    }
  }
});

test('track is a 1.4–1.8 km ring with no self crossings', () => {
  assert.ok(data.track.length > 600);
  assert.ok(data.stats.trackMeters >= 1400 && data.stats.trackMeters <= 1800, `${data.stats.trackMeters}`);
  const cross = (a, b, c, d) => {
    const rx = b.x - a.x, rz = b.z - a.z;
    const sx = d.x - c.x, sz = d.z - c.z;
    const den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) return false;
    const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / den;
    const u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / den;
    return t > 0.01 && t < 0.99 && u > 0.01 && u < 0.99;
  };
  let hits = 0;
  for (let i = 0; i < data.track.length; i++) {
    for (let j = i + 2; j < data.track.length; j++) {
      if (i === 0 && j === data.track.length - 1) continue;
      if (cross(data.track[i], data.track[(i + 1) % data.track.length], data.track[j], data.track[(j + 1) % data.track.length])) hits++;
    }
  }
  assert.equal(hits, 0);
});
