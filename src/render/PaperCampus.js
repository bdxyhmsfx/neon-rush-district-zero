import { panorama } from './SpringVista.js';
import { cardstock, roadTexture } from './SpringCard.js';
import { gateway, gymnasium, grandstand } from './SpringArchitecture.js';
import * as THREE from 'three';
import { BUILDINGS } from '../track/pingfeng.js';
import { seededRandom, TAU } from '../core/math.js';
import { Batch, COLUMN, box, mesh } from './kit.js';
import { oval, paper, paperSign, prism, ribbon } from './paper.js';
import { CampusScenery, campusEntrance } from './CampusScenery.js';
import { CampusTeachingBuilding, TEACHING_BUILDING_SITE } from './CampusTeachingBuilding.js';
import { CampusLibraryBuilding } from './CampusLibraryBuilding.js';
import { CampusPilotLandscape } from './CampusPilotLandscape.js';

const groundLevel = 0.17;


export class PaperCampus {
  constructor(scene, track, placement) {
    this.track = track;
    this.placement = placement;
    this.root = new THREE.Group();
    this.detail = new THREE.Group();
    this.plants = new THREE.Group();
    this.root.add(this.detail, this.plants);
    scene.add(this.root);
    this.stock = cardstock();
    this.book();
    this.roads();
    this.buildings();
    this.stadium();
    this.gates();
    this.scenery = new CampusScenery(this.root, this.track, this.placement);
    this.pilot = new CampusPilotLandscape(this.root, track, placement, this.libraryEntrance);
    this.landscape();

    this.backdrop=new THREE.Group();
    this.root.add(this.backdrop);
    this.hills();
    this.vista=panorama(this.root,this.stock);
  }

  book() {
    box(this.root, paper('#d4a579'), 12, -5.65, 3, 681, 1.8, 387);
    box(this.root, paper('#62745b'), 12, -5, 3, 672, 1.14, 380);
    for (let index = 0; index < 8; index++) {
      box(this.root, paper(index % 2 ? '#e1cba3' : '#f2ddb6'), 10+index*0.51, -4.14+index*0.48, 3,
        656-index*0.48, 0.47, 365-index*0.43);
    }
    const sheet = box(this.root, paper('#9cc75c'), 12, -0.34, 3, 652, 0.68, 362);
    sheet.receiveShadow = true;
  }

  roads() {
    const track = this.track;
    const outer = (s) => track.halfWidth(s);
    const inner = (s) => -outer(s);
    mesh(this.root, ribbon(track, (s) => inner(s)-0.35, (s) => outer(s)+0.35, 0.077), paper('#797761'));
    const roadGeometry = ribbon(track, inner, outer, groundLevel);
    const roadPaper = new THREE.MeshLambertMaterial({ map: roadTexture() });
    const road = mesh(this.root, roadGeometry, roadPaper);
    road.receiveShadow = true;
    mesh(this.root, ribbon(track, (s) => inner(s)+0.19, (s) => inner(s)+0.37, 0.179), paper('#fff4ed'));
    mesh(this.root, ribbon(track, (s) => outer(s)-0.37, (s) => outer(s)-0.19, 0.179), paper('#fff4ed'));
    const batch = new Batch(this.root);
    for (let s = 3; s < track.length; s += 6) {
      const center = track.pose(s);
      batch.box(paper('#fffaf5'), center.x, 0.184, center.z, 0.16, 0.012, 2.15, center.yaw);
      for (const side of [-1,1]) {
        if(Math.abs(track.curvature(s)) < .036) continue;
        const p = track.pose(s, side * (outer(s) - .49));
        batch.box(paper('#dc5262'), p.x, .191, p.z, .28, .025, 1.62, p.yaw);
      }
    }
    for (let n = -6; n <= 6; n++) {
      for (let row = 0; row < 2; row++) {
        const p = track.pose(-0.37+row*0.53, n*0.82);
        batch.box(paper((n+row)%2 ? '#675b4d' : '#f7eed7'), p.x, 0.204, p.z, 0.82, 0.03, 0.53, p.yaw);
      }
    }
    const stone = paper('#ffe8d4');
    for(let s=1.5;s<track.length;s+=3) for(const side of [-1,1]){
      const p=track.pose(s, side*(outer(s)+.87));
      const field=s>354 && s<503 && side>0;
      const material=field?paper('#233f47'):stone;
      const height=field?1.04:.49;
      batch.box(material,p.x,height,p.z,.116,.125,3.1,p.yaw);
      batch.box(material,p.x,height*.6,p.z,.12,height,.12,p.yaw);
      if(field){
        for(const sign of [-1,1]){
          const q=track.pose(s+sign*.75,side*(outer(s+sign*.75)+.87));
          batch.box(paper(sign<0?'#e73f53':'#ffb526'),q.x,.86,q.z,.08,.46,.56,q.yaw,.79*sign);
        }
      }
    }
    batch.flush();
  }

  hills() {
    const random = seededRandom(62493);
    function ridge(parent, origin, direction, width, relief, heights, color) {
      const rows = [];
      for (let j = 0; j < heights.length; j++) {
        const offset = (j / (heights.length - 1) - .5) * width + (random() - .5) * 18;
        const h = heights[j] * 1.13;
        const point = (down, y) => [origin[0] + direction[0] * offset - direction[1] * down, y,
          origin[1] + direction[1] * offset + direction[0] * down];
        rows.push([point(55, -8.3), point(27 + random() * 13, h * (.37 + random() * .23)),
          point(relief * (random() - .5), h), point(-48, -7.5)]);
      }
      const position = [];
      const shades = [];
      const ink = new THREE.Color(color);
      function face(a, b, c, tint) {
        position.push(...a, ...b, ...c);
        for (let i = 0; i < 3; i++) shades.push(ink.r * tint, ink.g * tint, ink.b * tint);
      }
      for (let j = 1; j < rows.length; j++) for (let k = 0; k < 3; k++) {
        const a = rows[j - 1], b = rows[j];
        const shade = k === 0 ? .81 : .92;
        face(a[k], b[k], a[k + 1], shade + .13 * random());
        face(a[k + 1], b[k], b[k + 1], shade + .16 * random());
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
      geometry.computeVertexNormals();
      mesh(parent, geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    }
    ridge(this.backdrop, [-35, -363], [1, 0], 980, 22, [7, 82, 122, 68, 106, 87, 47, 101, 51, 99, 62, 7], '#559cc1');
    ridge(this.backdrop, [8, -286], [1, 0], 905, 37, [2, 59, 75, 43, 83, 62, 30, 64, 28, 57, 68, 3], '#4898ab');
    ridge(this.backdrop, [18, -226], [1, 0], 846, 40, [2, 28, 49, 31, 57, 26, 48, 24, 56, 36, 53, 2], '#378378');
    ridge(this.backdrop, [-382, 1], [0, -1], 457, 31, [4, 31, 56, 37, 51, 23, 53, 35, 4], '#5da279');
    ridge(this.backdrop, [403, -4], [0, 1], 408, 34, [4, 32, 53, 40, 48, 23, 51, 19, 4], '#54968b');
  }

  landscape() {
    const shapes = [
      [-198, -42, 60, 48, '#a5c95c'], [-200, 51, 82, 41, '#d1ce9e'], [-142, 10, 43, 44, '#b3bc82'],
      [-122, 58, 53, 30, '#b1b983'], [-17, -56, 131, 45, '#80ae58'], [150, -21, 49, 41, '#c6bd8c'],
      [223, -56, 85, 37, '#9cc453'], [209, 65, 70, 35, '#77b34a'], [47, 87, 109, 39, '#c3ca97'],
      [-19, -148, 190, 21, '#8ebb58'],
    ];
    for (const [index, [x, z, w, d, color]] of shapes.entries()) {
      // Give overlapping lawns distinct heights below the road shoulder.
      mesh(this.root, prism(oval(x, z, w, d, 26), 0.045), paper(color), 0, 0.008 + index * 0.0025, 0).receiveShadow = true;
    }
    mesh(this.root, prism(oval(-118,52,37,20), 0.08), paper('#a0b39c'), 0, 0.012, 0);
    mesh(this.root, prism(oval(-118,52,33,17), 0.085), paper('#77a8a2'), 0, 0.02, 0);
    const batch = new Batch(this.plants);
    const random = seededRandom(640012);
    for (let i = 0; i < 17; i++) {
      const x = -143 + random()*47;
      const z = 44 + random()*15;
      batch.box(paper('#b8cfc0'), x, .122, z, 1.7+random()*4, .024, .13);
    }
    batch.flush();
  }

  buildings() {
    const bWindows = new Batch(this.detail);
    const entrances = new Batch(this.root);
    const signs = ['library','gym','hall','boyi','law','west-a','east-a','jixian','yangxian'];
    for (const spec of BUILDINGS) {
      this.placement.reserve({ ...spec, width: spec.w * 1.075, depth: spec.depth * 1.075 });
    }
    for (const spec of BUILDINGS) {
      const { x,z,w,depth,yaw,footprint,roofType,floorsEstimate: floors,heightEstimate: h } = spec;
      if (spec.id === 'gym') {
        gymnasium(this.root,this.stock,spec);
        paperSign(this.root,spec.sourceName,spec.english,x-26.17*Math.sin(yaw),6.55,z+26.17*Math.cos(yaw),9,1.55,yaw,'#9d3e46');
        this.placement.reserve({x:x-25*Math.sin(yaw),z:z+25*Math.cos(yaw),width:19.1,depth:8.6,yaw});
        continue;
      }
      const local = footprint.map(([u,v]) => [u-x,v-z]);
      const refined = spec.id === 'boyi' || spec.id === 'law';
      const library = spec.id === 'library';
      const body = paper(library ? '#e8dfc9' : spec.massingType === 'dorm' ? '#d67a68' : '#da7960');
      const trim = paper(library ? '#557b71' : '#3d4966');
      const group = new THREE.Group();
      group.position.set(x, 0.10, z);
      const libraryFallback = library ? new THREE.Group() : null;
      if (libraryFallback) {
        libraryFallback.name = 'Original library fallback';
        libraryFallback.add(group);
        this.root.add(libraryFallback);
      } else this.root.add(group);
      const fallbackWindows = spec.id === TEACHING_BUILDING_SITE ? new THREE.Group() : null;
      const libraryWindows = library ? new THREE.Group() : null;
      const facade = libraryWindows ?? fallbackWindows;
      const windowBatch = facade ? new Batch(facade) : bWindows;
      const base = mesh(group, prism(local.map(([u,v])=>[u*1.065,v*1.065]), .29), paper('#c6aa79'));
      base.receiveShadow = true;
      const walls = mesh(group, prism(local, h), body, 0, .29, 0);
      walls.castShadow = true;
      const rim = local.map(([u,v])=>[u*1.04,v*1.04]);
      mesh(group, prism(rim,.53), trim, 0, h+.29,0).castShadow = true;
      mesh(group, prism(rim,.185), paper('#f7dfb3'), 0, h+.82,0);
      if (refined) mesh(group, prism(local.map(([u, v]) => [u * 1.058, v * 1.058]), .16),
        paper('#efe4cd'), 0, h + 1.0, 0).castShadow = true;
      if (roofType === 'folded-dome') {
        const fold = trim.clone();
        fold.flatShading = true;
        const roof = mesh(group, new THREE.SphereGeometry(1, 14, 5, 0, TAU, 0, Math.PI/2), fold, 0,h+1,0);
        roof.scale.set(w*.39, 7.25, depth*.39);
        roof.castShadow = true;
        const cornice = mesh(group, COLUMN, paper('#b4bf96'), 0, h + 1.23, 0);
        cornice.scale.set(w * .824, .29, depth * .823);
        const steps = mesh(group, COLUMN, paper('#e8ce9d'),0,h+1.25,0);
        steps.scale.set(w*.81,.72,depth*.8);
        for (let i = 1; i <= 3; i++) {
          const arc = mesh(group, new THREE.TorusGeometry(1,.016,5,30), paper('#abc3a8'),0,h+1+i*1.61,0);
          const u = Math.sqrt(1-(i*1.61/7.25)**2);
          arc.scale.set(w*.39*u, depth*.39*u, 5);
          arc.rotation.x = -Math.PI/2;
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
        if (!library && !fallbackWindows) {
          const count=Math.max(1,Math.round(len/7));
          for(let i=0;i<count;i++){
            const t=(i+.02)/count;
            windowBatch.box(paper('#ffe8cc'),ax+(bx-ax)*t+nx*.16,h/2+.28,az+(bz-az)*t+nz*.16,.48,h,.52,heading);
          }
          windowBatch.box(paper('#ffefd7'),(ax+bx)/2,h+.21,(az+bz)/2,len+.65,.31,.94,heading);
        }
        const cols = Math.max(1, Math.round(len/4.1));
        for (let floor = 0; floor < floors; floor++) {
          const y = .62 + (floor+.49)*h/floors;
          windowBatch.box(paper(library ? '#f7ead0' : '#f5d9ae'),(ax+bx)/2+nx*.045,y-.74,(az+bz)/2+nz*.045,len*.995,.14,.12,heading);
          for (let column = 0; column < cols; column++) {
            const u = (column+.5)/cols;
            const px = ax+(bx-ax)*u+nx*.065;
            const pz = az+(bz-az)*u+nz*.065;
            windowBatch.box(paper(library ? '#47655d' : '#fff0d5'),px,y,pz,
              Math.min(2.7,len/cols*.76),1.36,.145,heading);
            windowBatch.box(paper((edge+column+floor)%5===0 ? '#8193a9' : '#3b5169'),px+nx*.088,y+.045,pz+nz*.088,
              Math.min(2.46,len/cols*.7),1.13,.088,heading);
            windowBatch.box(paper('#ebcead'),px+nx*.12,y,pz+nz*.12,.09,1.15,.094,heading);
            windowBatch.box(paper('#f4e6ce'), px + nx * .13, y - .64, pz + nz * .13,
              Math.min(2.86, len / cols * .81), .122, .27, heading);
          }
        }
      }
      if (fallbackWindows) {
        windowBatch.flush();
        this.detail.add(fallbackWindows);
        this.teachingBuilding = new CampusTeachingBuilding({
          parent: this.root, site: spec, placement: this.placement, fallback: group, fallbackWindows,
        });
      }
      if (signs.includes(spec.id)) {
        if (library) {
          windowBatch.flush();
          libraryFallback.add(libraryWindows);
          const porch = new Batch(libraryFallback);
          this.libraryEntrance = campusEntrance(libraryFallback, porch, this.track, this.placement, spec);
          porch.flush();
          this.libraryBuilding = new CampusLibraryBuilding({ parent: this.root, site: spec,
            placement: this.placement, fallback: libraryFallback, fallbackWindows: libraryWindows });
        } else campusEntrance(this.root, entrances, this.track, this.placement, spec);
      }
      if (spec.massingType === 'dorm') {
        for (const side of [-1, 1]) {
          const dz = side * (depth * .5 + .43);
          const y0 = Math.min(6.3, h * .46);
          for (let level = 0; level < 3; level++) {
            const y = y0 + level * h * .17;
            const ux = Math.sin(yaw) * dz;
            const uz = Math.cos(yaw) * dz;
            if (!this.placement.clearsRoad({ x: x - ux, z: z + uz, width: w * .65, depth: 1.3, yaw })) continue;
            entrances.box(paper('#eecdaa'), x - ux, y, z + uz, w * .64, .20, 1.1, yaw);
            entrances.box(trim, x - ux, y + .48, z + uz + side * .54, w * .64, .12, .11, yaw);
          }
        }
      }
    }
    bWindows.flush();
    entrances.flush();
  }

  stadium() {
    const x=2;
    const z=-59;
    this.placement.reserve({x:-104,z:-86,width:56.5,depth:14.1});
    this.placement.reserve({ x, z, width: 139, depth: 79 });
    mesh(this.root,prism(oval(x,z,69,39),.096),paper('#df474a'),0,.08,0);
    for (let lane=0;lane<4;lane++) {
      const ring = new THREE.RingGeometry(.977,1,64);
      ring.rotateX(-Math.PI/2);
      const mark=mesh(this.root,ring,paper('#f7ddab'),x,.186+lane*.004,z);
      mark.scale.set(67.5-lane*2.5,1,37.6-lane*1.63);
    }
    mesh(this.root,prism(oval(x,z,58,30),.12),paper('#72bc49'),0,.083,0);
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
    this.placement.reserve({x:2,z:-16,width:77,depth:12});
    grandstand(this.root,this.stock);
    for (const side of [-1, 1]) {
      const lineX = x + side * 42.8;
      lines.box(ink, lineX, 3.15, z, .15, .15, 13.15);
      for (const post of [-1, 1]) {
        lines.box(ink, lineX, 1.66, z + post * 6.5, .17, 3.14, .17);
        lines.box(ink, lineX + side * 2.14, .36, z + post * 6.5, .15, .15, .20);
      }
      const net = paper('#d7d9b7');
      for (let strand = 0; strand < 12; strand++) {
        const cross = z - 6.19 + strand * 1.12;
        lines.box(net, lineX + side * 1.15, 1.57, cross, .052, 3.58, .051, 0, 0, side * .61);
      }
      for (let wire = 0; wire < 4; wire++) {
        const top = 0.43 + wire * .74;
        lines.box(net, lineX + side * (2.1 - wire * .60), top, z, .053, .053, 12.92);
      }
    }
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
      const beamHeight=gateway(group,this.stock,width+1.37,start);
      paperSign(group,start?'屏峰校区 · 南门':'检查点 '+index,start?'PINGFENG SOUTH GATE':'CHECKPOINT '+index,
        0,beamHeight,.86,start?8.6:4.7,start?1.54:1.19,0,tone);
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
