import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Track } from '../../src/track/Track.js';
import { buildNightCity } from '../../src/render/NightCity.js';

// Headless geometry audit. Skip drawing the atlas, not geometry or placement.
function makeCity(track) {
  const parent=new THREE.Group();
  const ctx=new Proxy({}, {get:()=>()=>ctx});
  const old=globalThis.document;
  try {
    globalThis.document={createElement:()=>({getContext:()=>ctx})};
    buildNightCity(parent,track);
    parent.updateMatrixWorld(true);
    return parent.children[0];
  } finally {
    if(old===undefined)delete globalThis.document;else globalThis.document=old;
  }
}

test('night streets keep low geometry outside the racing surface on the entire loop',()=>{
  const track=new Track();
  const group=makeCity(track);
  const halfSpan=track.spacing/2;
  const world=new THREE.Matrix4();
  let tested=0;
  const hits=[];
  // Spatial buckets accelerate exact point-to-triangle checks at each track
  // sample. Allow 14 cm of extra clearance and half the sample spacing:
  // the closest point on a track segment is at most this far along
  // the segment from an endpoint.
  const buckets=new Map();
  const step=12;
  const cell=(x,z)=>Math.floor(x/step)*10000+Math.floor(z/step);
  for(const p of track.points){
    const id=cell(p.x,p.z);
    if(!buckets.has(id))buckets.set(id,[]);
    buckets.get(id).push(p);
  }
  const a=new THREE.Vector3(), b=new THREE.Vector3(), d=new THREE.Vector3();
  const cross=(p,a,b)=>(p.x-a.x)*(b.z-a.z)-(p.z-a.z)*(b.x-a.x);
  function edge(p,a,b){
    const x=b.x-a.x,z=b.z-a.z;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1)));
    return Math.hypot(p.x-a.x-t*x,p.z-a.z-t*z);
  }
  function distance(p){
    const ab=cross(p,a,b),bd=cross(p,b,d),da=cross(p,d,a);
    if((ab>0&&bd>0&&da>0)||(ab<0&&bd<0&&da<0))return 0;
    return Math.min(edge(p,a,b),edge(p,b,d),edge(p,d,a));
  }
  for(const [i,obj] of group.children.entries()){
    if(!obj.isMesh || !obj.layers.isEnabled(0))continue;
    const pos=obj.geometry.attributes.position, indices=obj.geometry.index;
    let min=Infinity,location;
    for(let m=0;m<(obj.isInstancedMesh?obj.count:1);m++){
      if(obj.isInstancedMesh)obj.getMatrixAt(m,world);else world.copy(obj.matrixWorld);
      for(let j=0;j<(indices?.count??pos.count);j+=3){
        a.fromBufferAttribute(pos,indices?indices.getX(j):j).applyMatrix4(world);
        b.fromBufferAttribute(pos,indices?indices.getX(j+1):j+1).applyMatrix4(world);
        d.fromBufferAttribute(pos,indices?indices.getX(j+2):j+2).applyMatrix4(world);
        if(Math.min(a.y,b.y,d.y)>3.6)continue;
        tested++;
        a.y=b.y=d.y=0;
        const x0=Math.floor((Math.min(a.x,b.x,d.x)-9)/step),x1=Math.floor((Math.max(a.x,b.x,d.x)+9)/step);
        const z0=Math.floor((Math.min(a.z,b.z,d.z)-9)/step),z1=Math.floor((Math.max(a.z,b.z,d.z)+9)/step);
        for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
          for(const p of buckets.get(x*10000+z)??[]){
            const delta=distance(p);
            if(delta<min){min=delta;location=p.s}
          }
        }
      }
    }
    if(min<Math.hypot(track.halfWidth(location??0)+.14,halfSpan))hits.push([i,Math.round(location),min.toFixed(3)]);
  }
  console.log('night streets: checked',tested,'low triangles');
  assert.ok(tested>10000);
  assert.deepEqual(hits,[]);
});
