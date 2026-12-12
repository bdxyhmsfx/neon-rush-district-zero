import assert from 'node:assert/strict';
import test from 'node:test';
import { RoadsidePlacement } from '../../src/render/RoadsidePlacement.js';
import { COURSES, Track } from '../../src/track/Track.js';

test('a translated or rotated shop is checked by its full footprint', () => {
  const track = new Track(COURSES.neon);
  const layout = new RoadsidePlacement(track);
  const footprint = { ...track.pose(92, 14.6), width: 1.2, depth: 8.8 };
  assert.equal(layout.clearsRoad(footprint), true);
  assert.equal(layout.clearsRoad({ ...footprint, yaw: footprint.yaw + Math.PI / 2 }), false);
  assert.equal(layout.clearsRoad({ ...footprint, width: 5 }), false);
  assert.equal(layout.keep(footprint), true);
  assert.equal(layout.keep(footprint), false);
});

test('Wallwatch scenery checks the neighboring bend as well as its own station', () => {
  const track = new Track(COURSES.wallwatch);
  const layout = new RoadsidePlacement(track);
  const position = track.points
    .map(({ s }) => track.pose(s, 23.3))
    .find((candidate) => {
      const nearest = track.project(candidate.x, candidate.z);
      return nearest.distance < 4 && Math.abs(track.signedDistance(candidate.s, nearest.s)) > 25;
    });
  assert.ok(position);
  assert.equal(layout.clearsRoad({ ...position, width: 2.1, depth: 7.75 }), false);
});

test('variable-width campus verges and the loop seam preserve their clearance', () => {
  const track = new Track(COURSES.pingfeng);
  const layout = new RoadsidePlacement(track);
  const planted = (s) => ({ ...track.pose(s, 6.4), width: .7, depth: 1.4 });
  assert.equal(layout.clearsRoad(planted(651)), true);
  assert.equal(layout.clearsRoad(planted(401)), false);
  assert.equal(layout.clearsRoad({ ...track.pose(-.4, 5.3), width: 3.9, depth: 7.0 }), false);
  const outward = layout.alongside(401, 6.4, 1.8, 2.2);
  assert.ok(outward);
  assert.ok(track.project(outward.x, outward.z).distance > 8);
  assert.equal(layout.clearsRoad(outward), true);
});

test('paving checks its complete polygon, including edges whose vertices clear the curved road', () => {
  const track = new Track(COURSES.pingfeng);
  const layout = new RoadsidePlacement(track);
  const around = (s, offsets) => offsets.map((offset) => {
    const { x, z } = track.pose(s, offset);
    return [x, z];
  });
  const bridge = [...around(48, [-12, 12]), ...around(52, [12, -12])];
  const checked = bridge.every(([x, z]) => layout.clearsRoad({ x, z, width: .1, depth: .1 }));
  assert.equal(checked, true);
  assert.equal(layout.clearsPolygon(bridge), false);
  const walk = [...around(48, [-12, -10]), ...around(52, [-10, -12])];
  assert.equal(layout.clearsPolygon(walk, .25), true);
});
