import * as THREE from 'three';
import { seededRandom } from '../core/math.js';
import { canvasTexture as texture, mesh, PLANE } from './kit.js';

export const LEAF = new THREE.IcosahedronGeometry(0.5, 0);
const paperMaterials = new Map();
let grain;

function grainTexture() {
  const random = seededRandom(81564);
  return texture(192, 192, (ctx, w, h) => {
    ctx.fillStyle = '#faf3df';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 7400; i++) {
      ctx.fillStyle = i % 5 ? '#6e543b0d' : '#ffffff92';
      const x = random() * w;
      const y = random() * h;
      ctx.fillRect(x, y, 0.35 + random() * 3.4, 0.42);
    }
    ctx.fillStyle = '#473a2210';
    for (let y = 3; y < h; y += 6) {
      for (let x = 3; x < w; x += 6) ctx.fillRect(x + (y % 4), y, 0.78, 0.78);
    }
  });
}

export function paper(color) {
  if (!paperMaterials.has(color)) {
    grain ??= grainTexture();
    paperMaterials.set(color, new THREE.MeshLambertMaterial({ color, map: grain, flatShading: true }));
  }
  return paperMaterials.get(color);
}

export function outlineShape(points) {
  const shape = new THREE.Shape();
  for (const [i, [x, z]] of points.entries()) {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  }
  shape.closePath();
  return shape;
}

export function prism(points, depth) {
  const geometry = new THREE.ExtrudeGeometry(outlineShape(points), { depth, bevelEnabled: false, steps: 1 });
  geometry.rotateX(-Math.PI / 2);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 700) / 1400, (uv.getY(i) + 700) / 1400);
  return geometry;
}

export function oval(x, z, a, b, size = 40) {
  return Array.from({ length: size }, (_, i) => {
    const t = i / size * Math.PI * 2;
    return [x + Math.cos(t) * a, z + Math.sin(t) * b];
  });
}

export function paperSign(parent, title, subtitle, x, y, z, w, h, yaw = 0, color = '#c15440') {
  const map = texture(512, 176, (ctx, width, height) => {
    ctx.fillStyle = '#f9edcf';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = color;
    ctx.fillRect(12, 12, width-24, 10);
    ctx.strokeStyle = '#564738';
    ctx.lineWidth = 4;
    ctx.strokeRect(7, 7, width-14, height-14);
    ctx.fillStyle = '#393e32';
    ctx.font = 'bold 65px "Microsoft YaHei UI", "Noto Sans CJK SC", sans-serif';
    ctx.fillText(title, 24, 98, 461);
    ctx.fillStyle = color;
    ctx.font = 'bold 25px Arial, sans-serif';
    ctx.fillText(subtitle.toUpperCase(), 26, 143, 460);
  });
  const panel = mesh(parent, PLANE, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }), x, y, z, yaw);
  panel.scale.set(w, h, 1);
  return panel;
}

export function ribbon(track, left, right, height, start = 0, end = track.length) {
  const coordinates = [];
  const indices = [];
  const uv = [];
  const count = Math.ceil((end - start) / 1.7);
  for (let i = 0; i <= count; i++) {
    const s = start + (end - start) * i / count;
    const p = track.pose(s, left(s));
    const q = track.pose(s, right(s));
    coordinates.push(p.x, height, p.z, q.x, height, q.z);
    uv.push(0, i / count, 1, i / count);
    if (i < count) {
      const j = i * 2;
      indices.push(j, j+1, j+2, j+1, j+3, j+2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(coordinates, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
