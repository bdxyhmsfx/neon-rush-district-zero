import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Track, COURSES } from '../../src/track/Track.js';
import { BUILDINGS } from '../../src/track/pingfeng.js';
import { RoadsidePlacement } from '../../src/render/RoadsidePlacement.js';
import { gymnasium, grandstand } from '../../src/render/SpringArchitecture.js';
import { cardstock } from '../../src/render/SpringCard.js';

const track = new Track(COURSES.pingfeng);
const road = new RoadsidePlacement(track);
const gym = BUILDINGS.find(site => site.id === 'gym');

test('spring sports buildings and stadium clear all protected road segments', () => {
  const stage = new THREE.Group();
  gymnasium(stage, cardstock(), gym);
  grandstand(stage, cardstock());
  stage.updateMatrixWorld(true);
  assert.equal(stage.children.length, 3);
  const v = new THREE.Vector3();
  for (const mesh of stage.children) {
    const p = mesh.geometry.attributes.position;
    // Test the actual transformed triangles, including eaves and entrance paving.
    for (let i = 0; i < p.count; i += 3) {
      const triangle = [];
      for (let j = i; j < i + 3; j++) {
        v.fromBufferAttribute(p, j).applyMatrix4(mesh.matrixWorld);
        triangle.push([v.x, v.z]);
      }
      assert.ok(road.clearsPolygon(triangle), JSON.stringify(triangle));
    }
  }
  assert.ok(road.clearsRoad({ x:2, z:-59, width:139, depth:79 }));
});
