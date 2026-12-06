import * as THREE from 'three';
import { ROAD_HALF } from '../core/config.js';

const PALETTE_WALL = ['#e7c9a9', '#d9cbb2', '#e9dfc8', '#d7b7a0', '#cfd8cd', '#e4d6b8'];
const PALETTE_ROOF = ['#a34a3a', '#6d7370', '#8a5a44', '#4f7c78', '#9b6b3f'];

function fiberTexture(size = 512, base = '#efe4cc', grid = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // paper fiber: short, low-contrast strokes
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const a = Math.random() * Math.PI;
    ctx.strokeStyle = `rgba(90,70,45,${0.02 + Math.random() * 0.035})`;
    ctx.lineWidth = 0.6 + Math.random() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * (4 + Math.random() * 10), y + Math.sin(a) * (4 + Math.random() * 10));
    ctx.stroke();
  }
  if (grid) {
    ctx.strokeStyle = 'rgba(70,80,90,.075)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= size; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function labelTexture(text, sub = '') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = 'rgba(246,236,214,.95)';
  ctx.strokeStyle = '#33302b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(16, 24, 480, 112, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2b2a26';
  ctx.font = 'bold 64px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, sub ? 68 : 82, 450);
  if (sub) {
    ctx.font = '28px "Segoe UI", sans-serif';
    ctx.fillStyle = '#6b5d4a';
    ctx.fillText(sub, 256, 114, 450);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildWorld(scene, track, data, quality) {
  const group = new THREE.Group();
  group.name = 'Pingfeng campus paper model';
  const mats = new Map();
  const wallMat = (color) => {
    if (!mats.has(color)) mats.set(color, new THREE.MeshToonMaterial({ color }));
    return mats.get(color);
  };
  const edgeMat = new THREE.LineBasicMaterial({ color: '#2a2722', transparent: true, opacity: 0.35 });

  // --- paper page / book board ------------------------------------------------
  const paper = fiberTexture(512, '#e9ddc2', true);
  paper.repeat.set(6, 6);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(760, 760),
    new THREE.MeshToonMaterial({ color: '#efe4cc', map: paper })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  ground.receiveShadow = true;
  group.add(ground);

  const board = new THREE.Mesh(
    new THREE.BoxGeometry(780, 6, 780),
    new THREE.MeshToonMaterial({ color: '#cbb894' })
  );
  board.position.y = -3.2;
  board.receiveShadow = true;
  group.add(board);

  const creaseMat = new THREE.LineBasicMaterial({ color: '#9f8a66', transparent: true, opacity: 0.5 });
  for (const x of [-190, 0, 190]) {
    const pts = [new THREE.Vector3(x, -1, -380), new THREE.Vector3(x, -1, 380)];
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(g, creaseMat));
  }
  for (const z of [-190, 0, 190]) {
    const pts = [new THREE.Vector3(-380, -1, z), new THREE.Vector3(380, -1, z)];
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), creaseMat));
  }

  // --- buildings --------------------------------------------------------------
  const buildings = [];
  const windowTransforms = [];
  const windowGeo = new THREE.PlaneGeometry(1.05, 1.45);
  const windowMat = new THREE.MeshBasicMaterial({ color: '#35455a', transparent: true, opacity: 0.82, side: THREE.DoubleSide });

  for (const b of data.buildings) {
    const pts = b.footprint;
    if (!pts || pts.length < 3) continue;
    const cx = b.x;
    const cz = b.z;
    const shape = new THREE.Shape();
    shape.moveTo(pts[0].x, -pts[0].z);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i].x, -pts[i].z);
    shape.closePath();
    const h = Math.max(1.4, b.heightEstimate);
    const spanX = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
    const spanZ = Math.max(...pts.map((p) => p.z)) - Math.min(...pts.map((p) => p.z));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, wallMat(b.facadePrimaryColor || PALETTE_WALL[b.sourceId % PALETTE_WALL.length]));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const roofGeo = new THREE.ShapeGeometry(shape);
    roofGeo.rotateX(-Math.PI / 2);
    const roof = new THREE.Mesh(roofGeo, new THREE.MeshToonMaterial({ color: b.roofColor || PALETTE_ROOF[b.sourceId % PALETTE_ROOF.length] }));
    roof.position.y = h + 0.06;
    roof.receiveShadow = true;
    group.add(roof);

    if (quality.outline) {
      const roofEdge = new THREE.LineSegments(new THREE.EdgesGeometry(roofGeo, 18), edgeMat);
      roofEdge.position.y = h + 0.07;
      group.add(roofEdge);
      // a folded paper roof ridge / plant box breaks the flat slab
      if (b.evidenceLevel === 'A') {
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(Math.min(6, Math.max(2, spanX * 0.18)), 0.9, Math.min(4, Math.max(1.6, spanZ * 0.18))),
          new THREE.MeshToonMaterial({ color: '#8a8172' })
        );
        box.position.set(cx, h + 0.5, cz);
        box.castShadow = true;
        group.add(box);
      }
    }

    if (quality.outline) {
      const edges = new THREE.EdgesGeometry(geo, 28);
      const line = new THREE.LineSegments(edges, edgeMat);
      line.position.y = 0.01;
      group.add(line);
    }

    const floors = Math.max(1, Math.round(h / Math.max(2.2, h / Math.max(1, b.floorsEstimate || 1))));
    const floorH = h / floors;
    if (quality.windows && floorH > 0.7) {
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const c = pts[(i + 1) % pts.length];
        const dx = c.x - a.x;
        const dz = c.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 3.5 || len > 70) continue;
        const nx = -dz / len;
        const nz = dx / len;
        const cols = Math.max(1, Math.floor(len / 2.4));
        const yaw = Math.atan2(nx, nz);
        for (let f = 0; f < floors; f++) {
          for (let col = 0; col < cols; col++) {
            const t = (col + 0.5) / cols;
            const x = a.x + dx * t + nx * 0.08;
            const z = a.z + dz * t + nz * 0.08;
            const y = (f + 0.55) * floorH;
            if (y > h - 0.4) continue;
            windowTransforms.push({ x, y, z, yaw });
          }
        }
      }
    }

    // entrance canopy and column for the important buildings
    if (b.evidenceLevel === 'A' && pts.length > 2) {
      const a = pts[0];
      const c = pts[1];
      const mx = (a.x + c.x) / 2;
      const mz = (a.z + c.z) / 2;
      const len = Math.hypot(c.x - a.x, c.z - a.z);
      const yaw = Math.atan2(c.z - a.z, c.x - a.x);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(Math.min(7, len * 0.5), 0.22, 2.6), new THREE.MeshToonMaterial({ color: '#f2e6ca' }));
      canopy.position.set(mx, 2.8, mz);
      canopy.rotation.y = -yaw;
      canopy.castShadow = true;
      group.add(canopy);
      for (const o of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 2.8, 6), new THREE.MeshToonMaterial({ color: '#d8c8a8' }));
        col.position.set(mx + Math.cos(yaw) * o * Math.min(2.6, len * 0.2), 1.4, mz + Math.sin(yaw) * o * Math.min(2.6, len * 0.2));
        group.add(col);
      }
    }

    if (b.evidenceLevel === 'A' || b.landmarkDetails?.length) {
      const tex = labelTexture(b.sourceName, b.floorsEstimate ? `${b.floorsEstimate}F · 纸艺复原` : '纸艺复原');
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      sprite.scale.set(7.2, 2.25, 1);
      sprite.position.set(cx, h + 3.1, cz);
      group.add(sprite);
      buildings.push({ ...b, mesh, sprite, group: null });
    } else {
      buildings.push({ ...b, mesh });
    }
  }

  if (windowTransforms.length) {
    const inst = new THREE.InstancedMesh(windowGeo, windowMat, windowTransforms.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    windowTransforms.forEach((w, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), w.yaw);
      m.compose(new THREE.Vector3(w.x, w.y, w.z), q, one);
      inst.setMatrixAt(i, m);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false;
    group.add(inst);
  }

  // --- trees and lamps --------------------------------------------------------
  const treeCount = quality.trees || 120;
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 2.4, 5);
  const crownGeo = new THREE.ConeGeometry(1.5, 3.4, 6);
  const trunkMat = new THREE.MeshToonMaterial({ color: '#7b5a3a' });
  const crownMats = ['#5f7f56', '#78925c', '#8d9d5f'].map((c) => new THREE.MeshToonMaterial({ color: c }));
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = crownMats.map((mat) => new THREE.InstancedMesh(crownGeo, mat, treeCount));
  const counts = [0, 0, 0];
  let ti = 0;
  const rng = mulberry(20261206);
  const occupied = (x, z) => data.buildings.some((b) => Math.hypot(b.x - x, b.z - z) < 9);
  for (let tries = 0; ti < treeCount && tries < treeCount * 12; tries++) {
    const s = rng() * track.length;
    const p = track.sampleAtS(s);
    const side = rng() > 0.5 ? 1 : -1;
    const off = ROAD_HALF + 7.5 + rng() * 11;
    const x = p.x + p.rx * off * side;
    const z = p.z + p.rz * off * side;
    if (occupied(x, z)) continue;
    const scale = 0.55 + rng() * 0.6;
    const m = new THREE.Matrix4();
    m.compose(new THREE.Vector3(x, 1.2 * scale, z), new THREE.Quaternion(), new THREE.Vector3(scale, scale, scale));
    trunks.setMatrixAt(ti, m);
    const ci = Math.floor(rng() * 3);
    m.compose(new THREE.Vector3(x, 3.6 * scale, z), new THREE.Quaternion(), new THREE.Vector3(scale, scale, scale));
    crowns[ci].setMatrixAt(counts[ci]++, m);
    ti++;
  }
  trunks.count = ti;
  trunks.frustumCulled = false;
  group.add(trunks);
  crowns.forEach((c, i) => { c.count = counts[i]; c.frustumCulled = false; group.add(c); });

  const lampGeo = new THREE.CylinderGeometry(0.06, 0.09, 4.2, 5);
  const lampMat = new THREE.MeshToonMaterial({ color: '#3d4552' });
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, 90);
  let li = 0;
  for (let k = 0; k < 90; k++) {
    const p = track.sampleAtS((k / 90) * track.length + 7);
    const side = k % 2 ? 1 : -1;
    const m = new THREE.Matrix4();
    m.compose(new THREE.Vector3(p.x + p.rx * (ROAD_HALF + 1.2) * side, 2.1, p.z + p.rz * (ROAD_HALF + 1.2) * side), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    lamps.setMatrixAt(li++, m);
  }
  lamps.count = li;
  lamps.frustumCulled = false;
  group.add(lamps);

  // --- start gantry -----------------------------------------------------------
  const start = track.samples[0];
  const gantry = new THREE.Group();
  const postMat = new THREE.MeshToonMaterial({ color: '#3b414c' });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.7, 9, 0.7), postMat);
    post.position.set(start.x + start.rx * 6.6 * side, 4.5, start.z + start.rz * 6.6 * side);
    post.castShadow = true;
    gantry.add(post);
  }
  const bannerTex = labelTexture('屏峰环线', 'PINGFENG PAPER RUSH');
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(13.4, 4.2), new THREE.MeshBasicMaterial({ map: bannerTex, transparent: true, side: THREE.DoubleSide }));
  banner.position.set(start.x, 7.6, start.z);
  banner.rotation.y = Math.atan2(start.tx, start.tz) + Math.PI;
  gantry.add(banner);
  group.add(gantry);

  // --- paper props: canteen plaza, stadium stands -----------------------------
  props(group, track, data);

  scene.add(group);
  return { group, buildings, update: (dt, time) => {} };
}

function props(group, track, data) {
  const mat = (c) => new THREE.MeshToonMaterial({ color: c });
  // canteen plaza: paper tables and lanterns around 家和堂
  const canteen = data.buildings.find((b) => b.sourceName.includes('家和堂'));
  if (canteen) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const x = canteen.x + Math.cos(a) * 12;
      const z = canteen.z + Math.sin(a) * 12;
      const table = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.18, 8), mat('#e6d2ae'));
      table.position.set(x, 0.7, z);
      group.add(table);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.7, 5), mat('#7a5c3d'));
      leg.position.set(x, 0.35, z);
      group.add(leg);
    }
  }
  // stadium: simple stepped paper stands on one side
  const stadium = data.buildings.find((b) => b.sourceName.includes('运动场'));
  if (stadium) {
    for (let i = 0; i < 6; i++) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(22, 0.7, 1.4), mat(i % 2 ? '#d9c7a6' : '#b8c4c0'));
      box.position.set(stadium.x - 8 + i * 0.4, 0.35 + i * 0.55, stadium.z - 16 - i * 1.3);
      box.castShadow = true;
      group.add(box);
    }
  }
  // small plaza marker at the south gate
  const gate = data.buildings.find((b) => b.sourceName.includes('南门'));
  if (gate) {
    const stone = new THREE.Mesh(new THREE.BoxGeometry(6, 1.1, 2.2), mat('#cfc3aa'));
    stone.position.set(gate.x, 0.55, gate.z);
    stone.castShadow = true;
    group.add(stone);
  }
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
