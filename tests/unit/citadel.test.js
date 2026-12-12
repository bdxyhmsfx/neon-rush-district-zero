import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Track, COURSES } from '../../src/track/Track.js';
import { Race } from '../../src/race/Race.js';
import { RoadsidePlacement } from '../../src/render/RoadsidePlacement.js';
import { town } from '../../src/render/CitadelTown.js';
import { lane } from '../../src/render/CitadelLane.js';

test('Citadel stalls, watchtowers, overhead arch and flags clear the entire driving corridor',()=>{
  const track=new Track(COURSES.wallwatch);
  const layout=new RoadsidePlacement(track);
  const scene=new THREE.Group();
  const materials={ink:new THREE.MeshBasicMaterial(),card:new THREE.MeshLambertMaterial()};
  const plots=town(scene,materials,track,layout);
  assert.ok(layout.placed.length>100);
  for(const lot of layout.placed)assert.ok(layout.clearsRoad(lot));
  lane(scene,materials,track,new Race(track).obstacles,plots);
  scene.updateMatrixWorld(true);
  const v=new THREE.Vector3();
  // Roadside props sit on the pavement inside the house setback. Check all
  // their low triangles against the full road and shoulder up to the rail.
  const swept=new RoadsidePlacement(track);
  for(const seg of swept.corridor)seg.radius=track.halfWidth(seg.a.s)+.95;
  let checked=0,issues=[];
  for(const mesh of scene.children){
    const p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i+=3){
      let low=Infinity;
      const footprint=[];
      for(let j=i;j<i+3;j++){
        v.fromBufferAttribute(p,j).applyMatrix4(mesh.matrixWorld);
        low=Math.min(low,v.y);footprint.push([v.x,v.z]);
      }
      if(low>4.6)continue;
      checked++;
      if(!swept.clearsPolygon(footprint,0)){
        const k=track.project(v.x,v.z);issues.push(Math.round(k.s));
      }
    }
  }
  console.log('Citadel lots, low triangles, conflicts',layout.placed.length,checked,issues.length);
  assert.deepEqual([...new Set(issues)],[]);
});
