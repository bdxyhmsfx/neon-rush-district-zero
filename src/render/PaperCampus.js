import * as THREE from 'three';
import { BUILDINGS } from '../track/pingfeng.js';
import { seededRandom, TAU } from '../core/math.js';
import { Batch, COLUMN, box, mesh } from './kit.js';
import { LEAF, oval, paper, paperSign, prism, ribbon } from './paper.js';

const groundLevel = 0.17;
const matte = '#eee1b8';

export class PaperCampus {
  constructor(scene, track) {
    this.track = track;
    this.root = new THREE.Group();
    this.detail = new THREE.Group();
    this.plants = new THREE.Group();
    this.root.add(this.detail, this.plants);
    scene.add(this.root);
    this.book();
    this.roads();
    this.landscape();
    this.buildings();
    this.stadium();
    this.gates();
    this.hills();
  }

  book() {
    box(this.root, paper('#d4a579'), 12, -5.65, 3, 681, 1.8, 387);
    box(this.root, paper('#62745b'), 12, -5, 3, 672, 1.14, 380);
    for (let index = 0; index < 8; index++) {
      box(this.root, paper(index % 2 ? '#e1cba3' : '#f2ddb6'), 10+index*0.51, -4.14+index*0.48, 3,
        656-index*0.48, 0.47, 365-index*0.43);
    }
    const sheet = box(this.root, paper('#ede4c5'), 12, -0.34, 3, 652, 0.68, 362);
    sheet.receiveShadow = true;
    const folds = new Batch(this.root);
    for (let x = -300; x < 328; x += 22) {
      folds.box(paper('#dfd2ae'), x, 0.004, 3, 0.1, 0.008, 345);
    }
    for (let z = -160; z < 180; z += 22) {
      folds.box(paper('#dfd2ae'), 12, 0.008, z, 629, 0.008, 0.1);
    }
    folds.box(paper('#afa78a'), 7, 0.016, 3, 0.8, 0.01, 358);
    for (let z = -163; z < 172; z += 18) folds.box(paper('#917c61'), 7, 0.09, z, 2.2, 0.16, 0.16);
    folds.flush();
  }

  roads() {
    const track = this.track;
    const outer = (s) => track.halfWidth(s);
    const inner = (s) => -outer(s);
    mesh(this.root, ribbon(track, (s) => inner(s)-0.35, (s) => outer(s)+0.35, 0.077), paper('#797761'));
    const road = mesh(this.root, ribbon(track, inner, outer, groundLevel), paper('#aaa18a'));
    road.receiveShadow = true;
    mesh(this.root, ribbon(track, (s) => inner(s)+0.19, (s) => inner(s)+0.37, 0.179), paper('#f8ebcd'));
    mesh(this.root, ribbon(track, (s) => outer(s)-0.37, (s) => outer(s)-0.19, 0.179), paper('#f8ebcd'));
    const batch = new Batch(this.root);
    for (let s = 3; s < track.length; s += 6) {
      const center = track.pose(s);
      batch.box(paper('#e7dac0'), center.x, 0.184, center.z, 0.13, 0.012, 2.15, center.yaw);
      const curving = Math.abs(track.curvature(s)) > 0.018;
      for (const side of [-1, 1]) {
        if (!curving && s > 46 && s < track.length - 25) continue;
        const p = track.pose(s, side * (outer(s) - 0.54));
        const alt = track.pose(s + 1.85, side * (outer(s + 1.85) - 0.54));
        batch.box(paper('#cb674e'), p.x, 0.191, p.z, 0.53, 0.021, 1.6, p.yaw);
        batch.box(paper('#ffebcf'), alt.x, 0.191, alt.z, 0.53, 0.021, 1.6, alt.yaw);
      }
    }
    for (let n = -6; n <= 6; n++) {
      for (let row = 0; row < 2; row++) {
        const p = track.pose(-0.37+row*0.53, n*0.82);
        batch.box(paper((n+row)%2 ? '#675b4d' : '#f7eed7'), p.x, 0.204, p.z, 0.82, 0.03, 0.53, p.yaw);
      }
    }
    const edging = paper('#aaa17a');
    const post = paper('#e5d2a1');
    for (let s = 1.5; s < track.length; s += 3) {
      for (const side of [-1, 1]) {
        const p = track.pose(s, side * (outer(s) + .86));
        batch.box(edging, p.x, .48, p.z, .15, .29, 3.08, p.yaw);
        if (Math.floor(s / 3) % 3 === 0) {
          batch.box(post, p.x, .39, p.z, .25, .78, .25, p.yaw);
        }
      }
    }
    batch.flush();
  }

  hills() {
    const random = seededRandom(62493);
    const fold = new THREE.ConeGeometry(.5, 1, 5);
    const pigments = ['#9ca27d', '#b4b294', '#95a289', '#b4ba99'].map(paper);
    const folds = new Batch(this.root);
    const add = (x, z, height, width, tint) =>
      folds.add(fold, pigments[tint], x, -4 + height * .48, z, width, height, width * .82, random() * Math.PI);
    for (let i = 0; i < 9; i++) {
      add(-386 + i * 96, -195 - random() * 48, 29 + random() * 51, 121 + random() * 59, i % 4);
    }
    for (let i = 0; i < 4; i++) {
      add(-375 - random() * 48, -126 + i * 80, 23 + random() * 39, 86 + random() * 46, (i + 2) % 4);
      add(355 + random() * 40, -126 + i * 80, 22 + random() * 49, 86 + random() * 49, (i + 1) % 4);
    }
    folds.flush();
  }

  landscape() {
    const shapes = [
      [-198, -42, 60, 48, '#cbd09e'], [-200, 51, 82, 41, '#d1ce9e'], [-142, 10, 43, 44, '#b3bc82'],
      [-122, 58, 53, 30, '#b1b983'], [-17, -56, 131, 45, '#bdc895'], [150, -21, 49, 41, '#c6bd8c'],
      [223, -56, 85, 37, '#c1c18c'], [209, 65, 70, 35, '#b4be89'], [47, 87, 109, 39, '#c3ca97'],
      [-19, -148, 190, 21, '#b2bd90'],
    ];
    for (const [index, [x, z, w, d, color]] of shapes.entries()) {
      // Give overlapping lawns distinct heights below the road shoulder.
      mesh(this.root, prism(oval(x, z, w, d, 26), 0.045), paper(color), 0, 0.008 + index * 0.0025, 0).receiveShadow = true;
    }
    mesh(this.root, prism(oval(-118,52,37,20), 0.08), paper('#a0b39c'), 0, 0.012, 0);
    mesh(this.root, prism(oval(-118,52,33,17), 0.085), paper('#77a8a2'), 0, 0.02, 0);
    const batch = new Batch(this.plants);
    const random = seededRandom(640012);
    const paints = ['#788e58', '#9eae68', '#c4b66a', '#8caa69', '#d1ac76'].map(paper);
    for (let i = 0; i < 460; i++) {
      const x = -305 + random()*627;
      const z = -161 + random()*327;
      if (this.track.project(x,z).distance < 10 || ((x+118)/40)**2+((z-52)/25)**2 < 1
          || (x/76)**2+((z+46)/43)**2 < 1
          || BUILDINGS.some((b) => Math.abs(x-b.x)<b.w/2+3 && Math.abs(z-b.z)<b.depth/2+3)) continue;
      const h = 2.3 + random()*6.2;
      const radius = 1.6 + random()*2.2;
      const yaw = random()*TAU;
      batch.add(COLUMN, paper('#9d7550'), x, h*.31, z, .42, h*.57, .42);
      batch.add(LEAF, paints[i%paints.length], x, h*.72, z, radius*1.5, h*.93, radius*1.48, yaw, .12);
      batch.add(LEAF, paints[(i+1)%paints.length], x+.4, h*.98, z-.25, radius*1.01, h*.53, radius*.95, yaw+.4, -.11);
      batch.add(LEAF, paper('#adad7e'), x+1.4, .17, z+1.05, radius*1.6, .16, radius*1.42, yaw);
    }
    for (let i = 0; i < 17; i++) {
      const x = -143 + random()*47;
      const z = 44 + random()*15;
      batch.box(paper('#b8cfc0'), x, .122, z, 1.7+random()*4, .024, .13);
    }
    batch.flush();
    const props = new Batch(this.root);
    for (let s = 12; s < this.track.length; s += 28) {
      const side = Math.floor(s/28) % 2 ? 1 : -1;
      const p = this.track.pose(s, side*(this.track.halfWidth(s)+1.39));
      props.box(paper('#7a8168'), p.x, 1.61, p.z, .112, 3.19, .115, p.yaw);
      props.box(paper('#f2d08b'), p.x, 3.23, p.z, .44, .24, .44, p.yaw);
      props.box(paper('#586b56'), p.x, 3.38, p.z, .51, .11, .51, p.yaw);
    }
    props.flush();
  }

  buildings() {
    const bWindows = new Batch(this.detail);
    const signs = ['library','gym','hall','boyi','west-a','east-a','jixian','yangxian'];
    for (const spec of BUILDINGS) {
      const { x,z,w,depth,yaw,footprint,roofType,floorsEstimate: floors,heightEstimate: h } = spec;
      const local = footprint.map(([u,v]) => [u-x,v-z]);
      const body = paper(spec.facadePrimaryColor);
      const trim = paper(spec.facadeSecondaryColor);
      const group = new THREE.Group();
      group.position.set(x, 0.10, z);
      this.root.add(group);
      const base = mesh(group, prism(local.map(([u,v])=>[u*1.065,v*1.065]), .29), paper('#c6aa79'));
      base.receiveShadow = true;
      const walls = mesh(group, prism(local, h), body, 0, .29, 0);
      walls.castShadow = true;
      const rim = local.map(([u,v])=>[u*1.04,v*1.04]);
      mesh(group, prism(rim,.53), trim, 0, h+.29,0).castShadow = true;
      mesh(group, prism(rim,.185), paper('#f7dfb3'), 0, h+.82,0);
      if (roofType === 'folded-dome') {
        const roof = mesh(group, new THREE.SphereGeometry(1, 14, 5, 0, TAU, 0, Math.PI/2), trim, 0,h+1,0);
        roof.scale.set(w*.39, 7.25, depth*.39);
        roof.castShadow = true;
        const steps = mesh(group, COLUMN, paper('#e8ce9d'),0,h+1.25,0);
        steps.scale.set(w*.81,.72,depth*.8);
        for (let i = 1; i <= 3; i++) {
          const arc = mesh(group, new THREE.TorusGeometry(1,.012,5,30), paper('#a1b3a0'),0,h+1+i*1.61,0);
          const u = Math.sqrt(1-(i*1.61/7.25)**2);
          arc.scale.set(w*.39*u, depth*.39*u, 5);
          arc.rotation.x = -Math.PI/2;
        }
      } else if (roofType === 'twin-fold') {
        for (const side of [-1,1]) {
          const roof = mesh(group, new THREE.ConeGeometry(1,1,4), trim, side*w*.25,h+2.8,0);
          roof.rotation.y = Math.PI/4;
          roof.scale.set(w*.36,4.9,depth*.71);
          roof.castShadow = true;
          box(group,paper('#cbd2ad'),side*w*.25,h+1.03,0,w*.45,.21,depth*.97);
        }
      } else {
        box(group,trim,-w*.22,h+1.32,-depth*.23,w*.13,1.1,depth*.24,yaw);
      }
      for (const [edge, [ax,az]] of footprint.entries()) {
        const [bx,bz] = footprint[(edge+1)%footprint.length];
        const len = Math.hypot(bx-ax,bz-az);
        const nx = (bz-az)/len;
        const nz = (ax-bx)/len;
        const heading = Math.atan2(bz-az,bx-ax);
        const cols = Math.max(1, Math.round(len/4.1));
        for (let floor = 0; floor < floors; floor++) {
          const y = .62 + (floor+.49)*h/floors;
          bWindows.box(paper('#f5d9ae'),(ax+bx)/2+nx*.045,y-.74,(az+bz)/2+nz*.045,len*.995,.14,.12,heading);
          for (let column = 0; column < cols; column++) {
            const u = (column+.5)/cols;
            const px = ax+(bx-ax)*u+nx*.065;
            const pz = az+(bz-az)*u+nz*.065;
            bWindows.box(paper('#8c8e76'),px,y,pz,Math.min(2.7,len/cols*.76),1.36,.145,heading);
            bWindows.box(paper((edge+column+floor)%5===0 ? '#a3b4a4' : '#647a75'),px+nx*.088,y+.045,pz+nz*.088,
              Math.min(2.46,len/cols*.7),1.13,.088,heading);
            bWindows.box(paper('#ebcead'),px+nx*.12,y,pz+nz*.12,.09,1.15,.094,heading);
          }
        }
      }
      if (signs.includes(spec.id)) {
        const road = this.track.project(x,z);
        const size = Math.hypot(road.x-x,road.z-z);
        const dx = (road.x-x)/size;
        const dz = (road.z-z)/size;
        const distance = Math.min(spec.w*.51/Math.max(.01,Math.abs(dx)),depth*.51/Math.max(.01,Math.abs(dz)));
        const signX = x+dx*(distance+.45);
        const signZ = z+dz*(distance+.45);
        const orientation = Math.atan2(-dx,dz);
        const signWidth = Math.min(w*.57,15);
        paperSign(this.root,spec.sourceName,spec.english,signX,4.4,signZ,signWidth,signWidth*.344,orientation,spec.facadeSecondaryColor);
        box(this.root,paper('#e5c8a0'),signX+dx*.8,.3,signZ+dz*.8,7.3,.58,2.1,orientation);
        box(this.root,trim,signX+dx*.58,2.54,signZ+dz*.58,7.15,.19,2.1,orientation);
      }
    }
    bWindows.flush();
  }

  stadium() {
    const x=2;
    const z=-47;
    mesh(this.root,prism(oval(x,z,69,39),.096),paper('#c48767'),0,.08,0);
    for (let lane=0;lane<4;lane++) {
      const ring = new THREE.RingGeometry(.977,1,64);
      ring.rotateX(-Math.PI/2);
      const mark=mesh(this.root,ring,paper('#f7ddab'),x,.186+lane*.004,z);
      mark.scale.set(67.5-lane*2.5,1,37.6-lane*1.63);
    }
    mesh(this.root,prism(oval(x,z,58,30),.12),paper('#879a63'),0,.083,0);
    const lines=new Batch(this.root);
    const ink=paper('#f1e8c6');
    for(const side of [-1,1]){
      lines.box(ink,x+side*43,.216,z,0.24,.012,36);
      lines.box(ink,x,.216,z+side*18,86,.012,.24);
      lines.box(ink,x+side*37.1,.217,z-9,11.8,.014,.21);
      lines.box(ink,x+side*37.1,.217,z+9,11.8,.014,.21);
      lines.box(ink,x+side*31.2,.218,z,.21,.014,18);
    }
    lines.box(ink,x,.218,z,.22,.014,36);
    for(let tier=0;tier<5;tier++)lines.box(paper(tier%2 ? '#d8bb8b' : '#c2a875'),x+2,.45+tier*.46,z+37+tier*.93,67,.92+tier*.71,1.22);
    lines.flush();
    const center=mesh(this.root,new THREE.RingGeometry(5.7,5.95,28),ink,x,.224,z);
    center.rotation.x=-Math.PI/2;
    paperSign(this.root,'屏峰运动场','ATHLETICS FIELD',x+72,2.35,z-17,11,3.7,Math.PI*.53,'#638e69');
  }

  gates() {
    for(const [index,gate] of this.track.gates.entries()){
      const p=gate;
      const width=this.track.halfWidth(p.s);
      const start=index===0;
      const tone=start ? '#bb634b' : ['','#6b9376','#dda85f','#8e809b'][index];
      const group=new THREE.Group();
      group.position.set(p.x, 0, p.z);
      group.rotation.y=-p.yaw;
      this.root.add(group);
      const span=width+1.2;
      const beamHeight=start ? 7.7 : 5.5;
      for(const side of [-1,1]){
        box(group,paper('#b89a69'),side*span,.38,0,1.81,.76,2.0);
        box(group,paper(tone),side*span,beamHeight*.47,0,start?1.18:.47,beamHeight*.94,.89);
        box(group,paper(matte),side*span,beamHeight*.93,0,start?1.6:.61,.35,1.0);
      }
      box(group,paper(tone),0,beamHeight,0,span*2+1.35,.59,1.75);
      box(group,paper('#f8e4b5'),0,beamHeight+.65,0,span*2+1.75,.5,2.23);
      paperSign(group,start?'屏峰校区 · 南门':'检查点 '+index,start?'PINGFENG SOUTH GATE':'CHECKPOINT '+index,
        0,beamHeight-0.72,1.08,start?11.3:5.55,start?2.85:1.83,0,tone);
    }
    const queue=new Batch(this.root);
    for (let i = 0; i < 4; i++) {
      const s = i < 2 ? -7.2 : -13.4;
      const lane = i % 2 === 0 ? -2.75 : 2.75;
      for(const side of [-1,1]){
        const p=this.track.pose(s,lane+side*1.4);
        queue.box(paper('#f4e4be'),p.x,.203,p.z,.073,.027,3.33,p.yaw);
      }
    }
    queue.flush();
  }
}
