import * as THREE from 'three';
import { seededRandom } from '../core/math.js';

export const BOX = new THREE.BoxGeometry();
export const COLUMN = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
export const PLANE = new THREE.PlaneGeometry();
export const up = new THREE.Vector3(0, 1, 0);

export const metal = (color, roughness = 0.48, metalness = 0.52) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
export const glow = (color, intensity = 1.45) => new THREE.MeshBasicMaterial({
  color: new THREE.Color(color).multiplyScalar(intensity),
});

export function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function mesh(parent, geometry, material, x = 0, y = 0, z = 0, yaw = 0) {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(x, y, z);
  item.rotation.y = -yaw;
  parent.add(item);
  return item;
}

export function box(parent, material, x, y, z, w, h, d, yaw = 0) {
  const item = mesh(parent, BOX, material, x, y, z, yaw);
  item.scale.set(w, h, d);
  return item;
}

export class Batch {
  constructor(parent) {
    this.parent = parent;
    this.entries = new Map();
    this.transform = new THREE.Object3D();
  }

  add(geometry, material, x, y, z, w, h, d, yaw = 0, pitch = 0, roll = 0) {
    const key = geometry.id + '/' + material.id;
    if (!this.entries.has(key)) this.entries.set(key, { geometry, material, matrices: [] });
    const transform = this.transform;
    transform.position.set(x, y, z);
    transform.rotation.set(pitch, -yaw, roll, 'YXZ');
    transform.scale.set(w, h, d);
    transform.updateMatrix();
    this.entries.get(key).matrices.push(transform.matrix.clone());
  }

  box(material, x, y, z, w, h, d, yaw = 0, pitch = 0, roll = 0) {
    this.add(BOX, material, x, y, z, w, h, d, yaw, pitch, roll);
  }

  flush() {
    for (const { geometry, material, matrices } of this.entries.values()) {
      const objects = new THREE.InstancedMesh(geometry, material, matrices.length);
      for (const [i, matrix] of matrices.entries()) objects.setMatrixAt(i, matrix);
      objects.instanceMatrix.needsUpdate = true;
      objects.computeBoundingSphere();
      this.parent.add(objects);
    }
    this.entries.clear();
  }
}

export class ModelBatch {
  constructor(batch, { x, y = 0, z, yaw = 0 }) {
    this.batch = batch;
    this.x = x;
    this.y = y;
    this.z = z;
    this.yaw = yaw;
    this.cos = Math.cos(yaw);
    this.sin = Math.sin(yaw);
  }

  point(x, y, z) {
    return [this.x + this.cos * x - this.sin * z, this.y + y, this.z + this.sin * x + this.cos * z];
  }

  add(geometry, material, x, y, z, width, height, depth, yaw = 0, pitch = 0, roll = 0) {
    this.batch.add(geometry, material, ...this.point(x, y, z), width, height, depth, this.yaw + yaw, pitch, roll);
  }

  box(material, x, y, z, width, height, depth, yaw = 0, pitch = 0, roll = 0) {
    this.add(BOX, material, x, y, z, width, height, depth, yaw, pitch, roll);
  }

  panel(material, x, y, z, width, height, yaw = 0, pitch = 0) {
    this.add(PLANE, material, x, y, z, width, height, 1, yaw, pitch);
  }
}

export function asphalt() {
  const random = seededRandom(54862);
  const texture = canvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#7c8796';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 15500; i++) {
      const dark = random() < 0.58;
      ctx.fillStyle = dark ? 'rgba(18,24,37,.12)' : 'rgba(230,244,254,.1)';
      ctx.fillRect(random() * w, random() * h, 0.5 + random() * 2.4, 0.5 + random() * 2.8);
    }
    for (let y = 19; y < h; y += 112) {
      ctx.fillStyle = '#56616d66';
      ctx.fillRect(0, y, w, 1.9);
      ctx.fillStyle = '#9da8b958';
      ctx.fillRect(0, y + 1.7, w, 0.7);
    }
    for (let repair = 0; repair < 8; repair++) {
      const x = 17 + random() * (w - 77);
      const y = 16 + random() * (h - 108);
      ctx.fillStyle = repair % 3 === 0 ? '#45526520' : '#a2aabe15';
      ctx.beginPath();
      ctx.roundRect(x, y, 24 + random() * 34, 19 + random() * 62, 4);
      ctx.fill();
    }
    for (let i = 0; i < 34; i++) {
      ctx.fillStyle = 'rgba(38,49,62,.2)';
      ctx.fillRect(random() * w, random() * h, 2 + random() * 12, 10 + random() * 68);
    }
  });
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function softTexture(reflection = false) {
  return canvasTexture(64, 128, (ctx, w, h) => {
    ctx.save();
    ctx.scale(1, 2);
    const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    gradient.addColorStop(0, 'rgba(255,255,255,.96)');
    gradient.addColorStop(0.32, 'rgba(255,255,255,.55)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    ctx.restore();
    if (reflection) {
      ctx.globalCompositeOperation = 'destination-out';
      for (let y = 5; y < h; y += 5) {
        ctx.fillStyle = y % 3 ? 'rgba(0,0,0,.24)' : 'rgba(0,0,0,.65)';
        ctx.fillRect(0, y, w, 1.5);
      }
    }
  });
}

export function sign(parent, text, subtitle, color, w, h, x, y, z, yaw, variant = 0) {
  const texture = canvasTexture(640, 192, (ctx, width, height) => {
    const inset = 9;
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#122444');
    gradient.addColorStop(1, variant ? '#200d2a' : '#080d1c');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.strokeRect(inset, inset, width - 2 * inset, height - 2 * inset);
    ctx.fillStyle = '#ffffff0b';
    for (let row = 12; row < height; row += 7) ctx.fillRect(12, row, width - 24, 1);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(26, 29); ctx.lineTo(89, 29); ctx.lineTo(65, 59); ctx.lineTo(26, 59);
    ctx.fill();
    ctx.font = 'bold 63px "Bahnschrift", "Arial Black", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f1faff';
    ctx.fillText(text, 30, 103, width - 60);
    ctx.font = 'bold 23px Consolas, monospace';
    ctx.fillStyle = color;
    ctx.fillText(subtitle, 31, 155, width - 70);
    for (let i = 0; i < 6; i++) ctx.fillRect(width - 68 + i * 6, 28, 3, 29 - (i % 3) * 7);
  });
  const material = new THREE.MeshBasicMaterial({ map: texture, color: 0xf1efff, side: THREE.DoubleSide });
  const panel = mesh(parent, PLANE, material, x, y, z, yaw);
  panel.scale.set(w, h, 1);
  return panel;
}

export function ribbon(track, start, end, left, right, leftY, rightY, material, step = 1.3) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const segments = Math.ceil((end - start) / step);
  for (let i = 0; i <= segments; i++) {
    const s = start + (end - start) * i / segments;
    const a = track.pose(s, left);
    const b = track.pose(s, right);
    positions.push(a.x, leftY, a.z, b.x, rightY, b.z);
    uvs.push(0, s / 14, 1, s / 14);
    if (i === segments) continue;
    const v = i * 2;
    indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const surface = new THREE.Mesh(geometry, material);
  surface.receiveShadow = true;
  return surface;
}
