import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Matrix4, MeshStandardMaterial, Vector3 } from 'three';
import { STEP } from '../../src/config.js';
import { MODE, Race, STATE } from '../../src/race/Race.js';
import { crossingFraction } from '../../src/race/progress.js';
import { WallwatchWorld } from '../../src/render/WallwatchWorld.js';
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
      race.start(mode);
      for (const player of race.players) player.ai = new AIController(DEMO_PROFILE);
      for (let i = 0; i < 13500 && race.state !== STATE.RESULTS; i++) race.step(STEP);
      assert.equal(race.state, STATE.RESULTS, id + ' ' + mode);
      assert.ok(race.players.every((kart) => kart.progress.laps === 3 && kart.progress.finished !== null));
      if (id === 'pingfeng') {
        assert.ok(race.karts.every((kart) => kart.progress.finished !== null), id + ' ' + mode);
      }
    }
  }
});

test('Wallwatch wall segments and towers clear the whole road shoulder', () => {
  const track = new Track(COURSES.wallwatch);
  const parent = new Group();
  const material = new MeshStandardMaterial();
  const mat = { stone: material, stoneDark: material, lane: material, roofBlue: material };
  WallwatchWorld.prototype.walls.call({ track, parent, mat });
  parent.updateMatrixWorld(true);
  assert.ok(parent.children.some((mesh) => mesh.isInstancedMesh && mesh.count > 0));
  assert.ok(parent.children.some((mesh) => mesh.geometry.type === 'CylinderGeometry'));

  const matrix = new Matrix4();
  const center = new Vector3();
  const point = new Vector3();
  for (const mesh of parent.children) {
    const vertices = mesh.geometry.getAttribute('position');
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      if (mesh.isInstancedMesh) mesh.getMatrixAt(i, matrix);
      else matrix.identity();
      matrix.premultiply(mesh.matrixWorld);
      center.setFromMatrixPosition(matrix);
      let radius = 0;
      for (let vertex = 0; vertex < vertices.count; vertex++) {
        point.fromBufferAttribute(vertices, vertex).applyMatrix4(matrix);
        radius = Math.max(radius, Math.hypot(point.x - center.x, point.z - center.z));
      }
      const clearance = track.project(center.x, center.z).distance - radius;
      assert.ok(clearance >= 12.6 - 0.0001, 'Wallwatch structure at (' + center.x + ', ' + center.z + ')');
    }
  }
});
