import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, MeshStandardMaterial, Vector3 } from 'three';
import { seededRandom } from '../../src/core/math.js';
import { STEP } from '../../src/config.js';
import { MODE, Race, STATE } from '../../src/race/Race.js';
import { crossingFraction } from '../../src/race/progress.js';
import { horizon } from '../../src/render/CitadelHorizon.js';
import { RoadsidePlacement } from '../../src/render/RoadsidePlacement.js';
import { COURSES, Track } from '../../src/track/Track.js';
import { AIController, DEMO_PROFILE } from '../../src/vehicles/AIController.js';

const routes = [
  ['wallwatch', 598, 7],
  ['neon', 833, 8],
  ['pingfeng', 1463, 4],
];

test('three distinct tracks use their own widths and ordered gates', () => {
  for (const [id, length, gates] of routes) {
    const track = new Track(COURSES[id]);
    assert.equal(Math.round(track.length), length);
    assert.equal(track.gates.length, gates);
    assert.equal(track.gates[0].s, 0);
    assert.ok(track.gates.every((gate, i) => i === 0 || gate.s > track.gates[i - 1].s));
    for (const gate of track.gates) {
      const shift = gate.halfWidth + 0.25;
      const near = (side) => [gate.x - gate.fx + gate.rx * side, gate.z - gate.fz + gate.rz * side];
      const far = (side) => [gate.x + gate.fx + gate.rx * side, gate.z + gate.fz + gate.rz * side];
      const crossing = crossingFraction(gate, ...near(0), ...far(0));
      assert.ok(crossing !== null && Math.abs(crossing - 0.5) < 1e-9);
      assert.equal(crossingFraction(gate, ...near(shift), ...far(shift)), null);
    }
  }
  const campus = new Track(COURSES.pingfeng);
  const west = campus.districts.find((zone) => zone.key === 'west');
  assert.equal(campus.halfWidth(west.start + 16), 3.9);
  assert.equal(campus.halfWidth(17), 6.5);
});

test('the three courses finish in single-player and split-screen modes', () => {
  for (const [id] of routes) {
    for (const mode of Object.values(MODE)) {
      const race = new Race(new Track(COURSES[id]));
      // 固定拾取序列，覆盖双人末车受干扰后在冲线补时内完成的情况。
      race.random = seededRandom(1);
      race.start(mode);
      for (const player of race.players) player.ai = new AIController(DEMO_PROFILE);
      for (let i = 0; i < 18000 && race.state !== STATE.RESULTS; i++) race.step(STEP);
      assert.equal(race.state, STATE.RESULTS, id + ' ' + mode);
      assert.ok(race.players.every((kart) => kart.progress.laps === 3 && kart.progress.finished !== null));
      if (id === 'pingfeng') {
        assert.ok(race.karts.every((kart) => kart.progress.finished !== null), id + ' ' + mode);
      }
    }
  }
});

test('Wallwatch curtain walls and buttresses clear the whole road shoulder', () => {
  const track = new Track(COURSES.wallwatch);
  const layout = new RoadsidePlacement(track);
  const parent = new Group();
  const material = new MeshStandardMaterial();
  // Replace only the face print, which requires a browser canvas.
  horizon(parent, { card: material, ink: material }, new Group());
  parent.updateMatrixWorld(true);
  assert.equal(parent.children.length, 4);
  const point = new Vector3();
  for (const segment of parent.children) {
    let count = 0;
    segment.traverse(mesh => {
      if (!mesh.isMesh) return;
      const vertices = mesh.geometry.getAttribute('position');
      for (let i = 0; i < vertices.count; i += 3) {
        const corners = [0,1,2].map(j => {
          point.fromBufferAttribute(vertices, i+j).applyMatrix4(mesh.matrixWorld);
          return [point.x,point.z];
        });
        assert.ok(layout.clearsPolygon(corners), JSON.stringify(corners));
        count++;
      }
    });
    assert.ok(count > 1000);
  }
});
