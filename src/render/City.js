import * as THREE from 'three';
import { seededRandom } from '../core/math.js';
import { Batch, COLUMN, ModelBatch, PLANE, canvasTexture, glow, metal, sign, softTexture } from './kit.js';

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
        if (lit > 0.46) {
          ctx.globalAlpha = 0.55 + random() * 0.45;
          ctx.fillStyle = lit>.87?'#ffd494':color;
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
  return new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, color: new THREE.Color(1.6,1.38,1.74) });
}

function shopWindow(variant, signal) {
  const map = canvasTexture(512, 240, (ctx, w, h) => {
    const interior = ['#51648c', '#f58848', '#714c88', '#366ca1', '#ee9c4e'][variant];
    const light = ['#a8eef9', '#ffe0a4', '#b9b9f6', '#99d6ec', '#b0f1d0'][variant];
    const wall = ctx.createLinearGradient(0, 0, 0, h);
    wall.addColorStop(0, interior);
    wall.addColorStop(.61, variant===1||variant===4?'#fdc269':'#363465');
    wall.addColorStop(1, interior);
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = light;
    ctx.fillRect(9, 13, w - 18, 5);
    ctx.fillStyle = '#152633';
    ctx.fillRect(0, 182, w, 46);
    ctx.fillStyle = '#566070';
    for (let i = 18; i < w; i += 47) ctx.fillRect(i, 205, 40, 4);
    for (const x of [22, 362]) {
      ctx.fillStyle = '#233045';
      ctx.fillRect(x, 52, 124, 131);
      ctx.fillStyle = light;
      ctx.fillRect(x + 3, 56, 118, 4);
      ctx.fillStyle = signal;
      ctx.fillRect(x + 3, 171, 118, 6);
      for (let shelf = 0; shelf < 2; shelf++) {
        const y = 97 + shelf * 53;
        ctx.fillStyle = '#8d9db0';
        ctx.fillRect(x + 6, y + 10, 111, 4);
        for (let unit = 0; unit < 4; unit++) {
          const left = x + 13 + unit * 25;
          ctx.fillStyle = [signal, light, '#798da3'][((unit + shelf) * 2) % 3];
          if (variant === 2 || variant === 4) {
            ctx.beginPath();
            ctx.arc(left + 8, y - 4, 10, 0, Math.PI * 2);
            ctx.strokeStyle = ctx.fillStyle;
            ctx.lineWidth = 4;
            ctx.stroke();
          } else {
            ctx.fillRect(left, y - 15 - (unit % 2) * 6, 16, 22 + (unit % 2) * 6);
            ctx.fillStyle = '#283348';
            ctx.fillRect(left + 3, y - 1, 10, 4);
          }
        }
      }
    }
    ctx.fillStyle = interior;
    ctx.fillRect(176, 32, 160, 170);
    ctx.strokeStyle = light;
    ctx.lineWidth = 5;
    ctx.strokeRect(181, 37, 150, 159);
    ctx.fillStyle = signal;
    ctx.fillRect(244, 127, 7, 32);
    ctx.fillRect(259, 127, 7, 32);
    ctx.fillStyle = '#caddec';
    ctx.font = '700 20px Consolas';
    ctx.textAlign = 'center';
    ctx.fillText(['SHOWROOM', 'NIGHT MENU', 'SERVICE', 'RELAY 07', 'RESEARCH'][variant], 256, 93);
    for (let y = 0; y < h; y += 7) {
      ctx.fillStyle = '#e0eeff0c';
      ctx.fillRect(0, y, w, 1);
    }
  });
  return new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, color: new THREE.Color(2.25,1.9,1.85) });
}

export class City {
  constructor(parent, track, animations, placement) {
    this.track = track;
    this.random = seededRandom(104028);
    this.wall = [metal('#1d2a43'), metal('#283750'), metal('#263149'), metal('#26384d')];
    this.trim = metal('#344762', 0.57);
    this.dark = metal('#172235', 0.69);
    this.windows = [
      windowGrid('#8ac7ec', 6072), windowGrid('#c78ce4', 54761), windowGrid('#ecbb8b', 2900),
    ];
    this.edge = [glow('#6fe4ff', 1.36), glow('#ef529e', 1.5), glow('#967bff', 1.4)];
    this.shopLights = BRANDS.map(([, , tint]) => glow(tint, 1.45));
    this.shopGlass = BRANDS.map(([, , tint], index) => shopWindow(index, tint));
    const spill = softTexture(true);
    this.shopSpill = BRANDS.map(([, , color]) => new THREE.MeshBasicMaterial({
      color, map: spill, transparent: true, opacity: .32, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.shopMetal = metal('#566a80', .68, .41);
    this.windowsill = metal('#213146', .78, .24);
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
          const yaw = p.yaw + side * Math.PI / 2;
          const footprint = { ...p, yaw, width: width + 1.2, depth: depth + (isMarket ? 2.1 : 1.2) };
          if (!placement.keep(footprint)) continue;
          const height = 12 + this.random() * (isMarket ? 25 : 38);
          this.building(batch, p.x, base, p.z, width, height, depth, yaw, ad);
          if (isMarket) {
            const model = new ModelBatch(batch, { ...p, y: base, yaw });
            this.storefront(group, model, width, depth, ad);
          } else if (zone.key === 'sprint' && ad % 2 === 0) {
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

  storefront(parent, model, width, depth, index) {
    const brand = index % BRANDS.length;
    const light = this.shopLights[brand];
    const face = depth / 2;
    const side = index % 2 ? -1 : 1;
    const floor = .42;
    model.box(this.shopMetal, 0, floor / 2, face + .43, width * .93, floor, .92);
    model.box(this.windowsill, 0, .56, face + .33, width * .84, .22, .69);
    model.panel(this.shopGlass[brand], 0, 2.03, face + .37, width * .93, 2.86);
    model.box(this.dark, 0, 3.64, face + .24, width * .99, .54, .74);
    model.box(this.shopMetal, 0, 3.39, face + .54, width * .96, .13, .59);
    model.box(light, 0, 3.33, face + .84, width * .90, .064, .075);
    model.box(light, 0, .56, face + .76, width * .55, .046, .052);
    model.panel(this.shopSpill[brand], 0, .014, face + 2.01, width * .93, 3.8, 0, -Math.PI / 2);
    for (const fraction of [-.46, -.31, -.15, .15, .31, .46]) {
      model.box(this.shopMetal, width * fraction, 2.04, face + .4, .11, 2.84, .15);
    }
    for (const half of [-1, 1]) {
      model.box(light, half * (width * .44), 2.13, face + .51, .048, 2.24, .046);
      model.box(this.trim, half * (width * .4), 4.63, face + .24, 1.24, .74, .68);
      for (let row = 0; row < 4; row++) {
        model.box(this.dark, half * (width * .4), 4.38 + row * .13, face + .61, 1.02, .036, .037);
      }
    }
    for (let tube = 0; tube < 3; tube++) {
      model.add(COLUMN, tube === 1 ? light : this.shopMetal, side * (width * .47 - tube * .14), 5.08,
        face + .53, .095, 2.93, .115);
    }
    const [name, caption, tint] = BRANDS[brand];
    const fascia = model.point(0, 4.42, face + .80);
    sign(parent, name, caption, tint, Math.min(width * .73, 6.9), 1.55, ...fascia, model.yaw, brand % 2);
    if (brand === 1 || brand === 2) {
      model.box(this.windowsill, side * width * .42, 4.12, face + .35, .70, 5.52, .64);
      model.box(light, side * width * .42, 4.15, face + .70, .17, 4.96, .063);
      for (let band = 0; band < 5; band++) {
        model.box(light, side * width * .42, 2.02 + band * 1.02, face + .72, .4, .082, .05);
      }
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
    const stripe=this.edge[variant%3];
    batch.box(stripe,x,base+h+.05,z,w+.22,.14,d+.18,yaw);
    for(const u of [-1,1]){
      const p=facing(u*(w/2+.055),-(d/2+.045));
      batch.box(stripe,p.x,base+h*.69,p.z,.18,h*.59,.18,yaw);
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
