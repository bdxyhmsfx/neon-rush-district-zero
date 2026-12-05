import * as THREE from 'three';
import { seededRandom } from '../core/math.js';
import { Batch, PLANE, canvasTexture, glow, metal, sign } from './kit.js';

const BRANDS = [
  ['NOVA TECH', 'PRECISION ELECTRONICS', '#4dedff'],
  ['CYBER NOODLE', 'NIGHT KITCHEN', '#ff65b5'],
  ['ZERO MOTORS', 'ELECTRIC PERFORMANCE', '#9a78ff'],
  ['VOID NETWORK', 'DISTRICT DATA RELAY', '#5edaff'],
  ['NEON LAB', 'PULSE ENGINEERING', '#ff9971'],
];

function windowGrid(color, seed) {
  const random = seededRandom(seed);
  const texture = canvasTexture(160, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1c2b43';
    ctx.fillRect(0, 0, w, h);
    for (let x = 6; x < w - 10; x += 23) {
      for (let y = 8; y < h - 11; y += 24) {
        ctx.fillStyle = '#0d1726';
        ctx.fillRect(x, y, 17, 18);
        const lit = random();
        if (lit > 0.54) {
          ctx.globalAlpha = 0.26 + random() * 0.52;
          ctx.fillStyle = color;
          ctx.fillRect(x + 2, y + 2, 13, 13);
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#16293f';
          ctx.fillRect(x + 7, y, 1, 18);
        }
        ctx.fillStyle = '#465774';
        ctx.fillRect(x - 1, y + 18, 20, 1);
      }
    }
  });
  return new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, color: '#b3c9ff' });
}

export class City {
  constructor(parent, track, animations) {
    this.track = track;
    this.random = seededRandom(104028);
    this.wall = [metal('#1d2a43'), metal('#283750'), metal('#263149'), metal('#26384d')];
    this.trim = metal('#344762', 0.57);
    this.dark = metal('#172235', 0.69);
    this.windows = [
      windowGrid('#8ac7ec', 6072), windowGrid('#c78ce4', 54761), windowGrid('#ecbb8b', 2900),
    ];
    this.edge = [glow('#6fe4ff', 1.36), glow('#ef529e', 1.5), glow('#967bff', 1.4)];
    this.far = new THREE.Group();
    parent.add(this.far);
    this.backdrop();

    for (const zone of track.districts) {
      if (['tunnel', 'port', 'core'].includes(zone.key)) continue;
      const group = new THREE.Group();
      parent.add(group);
      const batch = new Batch(group);
      const isMarket = zone.key === 'market';
      const isSky = zone.key === 'sky';
      const base = isSky ? -8.3 : -0.18;
      let ad = 0;
      for (let s = zone.start + 5; s < zone.end - 5; s += isMarket ? 12 : 19) {
        for (const side of [-1, 1]) {
          const width = isMarket ? 8.5 + this.random() * 3 : 9 + this.random() * 6;
          const depth = 7 + this.random() * 5;
          const p = track.pose(s, side * (isSky ? 24 : 13.9 + depth / 2));
          if (track.project(p.x, p.z).distance < 11 + depth / 2) continue;
          const height = 12 + this.random() * (isMarket ? 25 : 38);
          this.building(batch, p.x, base, p.z, width, height, depth, p.yaw + side * Math.PI / 2, ad);
          if (isMarket || (zone.key === 'sprint' && ad % 2 === 0)) {
            const brand = BRANDS[ad % BRANDS.length];
            const face = track.pose(s - 1.25, side * 12.7);
            const fascia = sign(group, ...brand, 5.5, 1.68, face.x, 3.05 + ad % 4, face.z,
              face.yaw + side * Math.PI / 2, ad % 2);
            const bracket = track.pose(s - 1.25, side * 13.75);
            batch.box(this.trim, bracket.x, 3.05 + ad % 4, bracket.z, 1.5, 0.17, 2.6, bracket.yaw);
            if (ad % 5 === 0) {
              const other = BRANDS[(ad + 2) % BRANDS.length];
              const alt = sign(group, ...other, 5.5, 1.68, face.x, 3.05 + ad % 4, face.z,
                face.yaw + side * Math.PI / 2, 1);
              const phase = ad * 0.5;
              animations.push((t) => {
                fascia.visible = Math.floor((t + phase) / 5) % 2 === 0;
                alt.visible = !fascia.visible;
              });
            }
          }
          ad++;
        }
      }
      batch.flush();
    }
  }

  backdrop() {
    const batch = new Batch(this.far);
    for (let x = -242; x <= 242; x += 22) {
      for (let z = -212; z <= 112; z += 24) {
        const px = x + this.random() * 8;
        const pz = z + this.random() * 9;
        if (this.track.project(px, pz).distance < 27 || Math.hypot(px - 114, pz + 146.5) < 28) continue;
        if (this.random() < 0.22) continue;
        const width = 8 + this.random() * 12;
        const depth = 8 + this.random() * 9;
        const height = 11 + this.random() ** 0.8 * 67;
        const variant = Math.floor(this.random() * 12);
        this.building(batch, px, -8.4, pz, width, height, depth, 0, variant, true);
      }
    }
    batch.flush();
  }

  building(batch, x, base, z, w, h, d, yaw, variant, far = false) {
    const wall = this.wall[variant % this.wall.length];
    const glass = this.windows[variant % this.windows.length];
    const facing = (right, forward) => ({
      x: x + Math.cos(yaw) * right + Math.sin(yaw) * forward,
      z: z + Math.sin(yaw) * right - Math.cos(yaw) * forward,
    });
    batch.box(wall, x, base + h * 0.5, z, w, h, d, yaw);
    const podium = Math.min(h * 0.2, 3.45);
    batch.box(this.dark, x, base + podium * 0.5, z, w + 0.8, podium, d + 0.65, yaw);
    const setback = h * (variant % 2 === 0 ? 0.16 : 0.08);
    batch.box(this.trim, x, base + h - 0.35, z, w + 0.4, 0.46, d + 0.35, yaw);
    batch.box(wall, x, base + h + setback * 0.5, z, w * 0.63, setback, d * 0.71, yaw);
    for (let direction = 0; direction < 4; direction++) {
      const angle = direction * Math.PI / 2;
      const isEnd = direction % 2 === 0;
      const face = facing(Math.sin(angle) * (w / 2 + 0.028), -Math.cos(angle) * (d / 2 + 0.028));
      const width = isEnd ? w : d;
      const tiers = Math.max(1, Math.round((h - podium) / 13));
      const tierHeight = (h - podium - 0.8) / tiers;
      for (let tier = 0; tier < tiers; tier++) {
        const y = base + podium + 0.35 + (tier + 0.5) * tierHeight;
        batch.add(PLANE, glass, face.x, y, face.z, width * 0.88, tierHeight * 0.91, 1, yaw + angle);
      }
    }
    if (variant % 3 === 0) {
      const p = facing(w * 0.2, d * 0.16);
      batch.box(this.dark, p.x, base + h + setback + 1.7, p.z, 0.16, 3.4, 0.16, yaw);
      batch.box(this.edge[variant % 3], p.x, base + h + setback + 3.4, p.z, 0.2, 0.35, 0.2, yaw);
    }
    if (far) return;
    for (const side of [-1, 1]) {
      const corner = facing(side * (w / 2 + 0.04), -d * 0.26);
      batch.box(this.trim, corner.x, base + h * 0.54, corner.z, 0.28, h * 0.86, 0.35, yaw);
      batch.box(this.edge[(variant + side + 3) % 3], corner.x, base + h * 0.39, corner.z, 0.34, h * 0.43, 0.09, yaw);
      const unit = facing(side * (w * 0.29), -d / 2 - 0.66);
      batch.box(this.trim, unit.x, base + 4.8, unit.z, 1.1, 0.95, 0.64, yaw);
      for (let vent = 0; vent < 4; vent++) {
        batch.box(this.dark, unit.x, base + 4.52 + vent * 0.15, unit.z - 0.34, 0.91, 0.06, 0.032, yaw);
      }
    }
  }
}
