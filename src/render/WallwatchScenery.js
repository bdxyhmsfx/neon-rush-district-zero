import * as THREE from 'three';
import { TAU } from '../core/math.js';
import { Batch, COLUMN, ModelBatch, canvasTexture, metal } from './kit.js';

const FRUIT = new THREE.DodecahedronGeometry(0.5, 0);
const POT = new THREE.CylinderGeometry(0.39, 0.25, 1, 7);
const MARKETS = [
  ['果园', 'ORCHARD', '#bd5140'],
  ['烘焙铺', 'OVEN & LOAF', '#c78c3e'],
  ['织物铺', 'CLOTH HALL', '#527773'],
  ['花草铺', 'PETALS', '#8f5270'],
  ['工匠铺', 'CRAFT GUILD', '#415d76'],
];

function card(title, sub, color) {
  const map = canvasTexture(384, 152, (ctx, w, h) => {
    ctx.fillStyle = '#3d2c26';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#efdbb2';
    ctx.fillRect(9, 9, w - 18, h - 18);
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.strokeRect(17, 17, w - 34, h - 34);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#42312a';
    ctx.font = 'bold 51px "Microsoft YaHei", serif';
    ctx.fillText(title, w / 2, 76, w - 51);
    ctx.font = 'bold 22px Georgia';
    ctx.fillText(sub, w / 2, 112, w - 52);
  });
  return new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
}

function clockFace() {
  const map = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#48302b';
    ctx.fillRect(0, 0, 256, 256);
    ctx.beginPath();
    ctx.arc(128, 128, 113, 0, TAU);
    ctx.fillStyle = '#d6a456';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(128, 128, 96, 0, TAU);
    ctx.fillStyle = '#f9e9c4';
    ctx.fill();
    ctx.strokeStyle = '#4c3b32';
    ctx.lineCap = 'round';
    for (let tick = 0; tick < 12; tick++) {
      const theta = tick * TAU / 12;
      ctx.beginPath();
      ctx.lineWidth = tick % 3 === 0 ? 7 : 4;
      ctx.moveTo(128 + Math.cos(theta) * 80, 128 + Math.sin(theta) * 80);
      ctx.lineTo(128 + Math.cos(theta) * 88, 128 + Math.sin(theta) * 88);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.lineWidth = 9;
    ctx.moveTo(97, 97);
    ctx.lineTo(128, 128);
    ctx.lineTo(175, 92);
    ctx.stroke();
  });
  return new THREE.MeshBasicMaterial({ map });
}

export class WallwatchScenery {
  constructor(world) {
    this.root = new THREE.Group();
    world.parent.add(this.root);
    this.track = world.track;
    this.layout = world.placement;
    this.mat = world.mat;
    this.parts = new Batch(this.root);
    this.awnings = MARKETS.map(([, , tone]) => metal(tone, 0.96, 0));
    this.labels = MARKETS.map(([name, sub, tone]) => card(name, sub, tone));
    this.wheat = metal('#edb368', 0.97, 0);
    this.apples = metal('#c85139', 0.98, 0);
    this.pear = metal('#8c9c44', 0.98, 0);
    this.lantern = metal('#f5cc75', 0.81, 0);
    this.festival = card('城墙杯', 'WALLWATCH GRAND PRIX', '#bb513a');
    this.arrows = [
      card('‹ ‹ ‹', 'KEEP LEFT', '#a33d33'),
      card('› › ›', 'KEEP RIGHT', '#a33d33'),
    ];
    this.market();
    this.bellTower();
    this.streets();
    this.parts.flush();
  }

  beside(s, lateral, width, depth) {
    const pose = this.layout.alongside(s, lateral, width, depth, { turn: Math.sign(lateral) * Math.PI / 2 });
    return pose && new ModelBatch(this.parts, pose);
  }

  market() {
    const market = this.track.districts.find((zone) => zone.key === 'market');
    for (let i = 0; i < 13; i++) {
      const side = i % 2 ? 1 : -1;
      const s = market.start + 6 + i * 5.9 + (side > 0 ? 0.8 : 0);
      const stand = this.beside(s, side * 16.9, 6.9, 6.3);
      if (stand) this.stall(stand, i % MARKETS.length);
    }
    for (const [s, side] of [[151, -1], [163, 1], [182, -1]]) {
      const stand = this.beside(s, side * 16.8, 6.9, 6.1);
      if (stand) this.stall(stand, side > 0 ? 1 : 2);
    }
  }

  stall(model, type) {
    const { timber, lane, stone, stoneDark, plasterOchre } = this.mat;
    model.box(stone, 0, 0.04, 0, 6.6, 0.18, 5.8);
    model.box(stoneDark, 0, 0.14, 0.93, 4.45, 0.14, 1.05);
    for (const x of [-2.16, 2.16]) {
      for (const z of [-1.72, 0.91]) model.box(timber, x, 1.68, z, .18, 3.23, .21);
      model.box(lane, x, 2.67, 0.95, 0.34, 0.52, 0.31);
      model.box(this.lantern, x, 2.58, 1.13, 0.24, 0.31, 0.07);
    }
    model.box(timber, 0, .72, .42, 4.38, 1.18, 1.1);
    model.box(lane, 0, 1.37, .51, 4.59, .17, 1.35);
    model.box(timber, 0, 1.76, -1.62, 4.37, .2, .69);
    for (let stripe = 0; stripe < 9; stripe++) {
      const x = (stripe - 4) * .54;
      const cloth = stripe % 2 ? lane : this.awnings[type];
      model.box(cloth, x, 3.35, -.47, .554, .09, 3.32, 0, .16);
      model.box(cloth, x, 2.98 + (stripe % 2) * .06, 1.18, .55, .35, .1);
    }
    model.panel(this.labels[type], 0, 3.71, 0.86, 2.52, .85);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * .78;
      if (type === 2) {
        model.add(COLUMN, i % 2 ? this.awnings[0] : this.awnings[2], x, 1.67, .45, .34, 1.05, .34, 0, Math.PI / 2);
      } else if (type === 3) {
        this.plant(model, x, 1.46, .56, .65, i);
      } else if (type === 4) {
        model.box(i % 2 ? timber : stone, x, 1.55, .45, .19, .09, .75, i * .41, .15);
        model.box(stoneDark, x, 1.73, -.03, .40, .49, .16, .1);
      } else {
        for (let j = 0; j < 3; j++) {
          const size = type === 1 ? .34 : .24;
          const tint = type === 1 ? this.wheat : i % 3 === 0 ? this.pear : this.apples;
          model.add(FRUIT, tint, x + (j - 1) * size, 1.51 + (j === 1 ? .11 : 0), .56 - j * .13,
            size * (type === 1 ? 1.55 : 1), size, size, i + j);
        }
      }
    }
    model.add(COLUMN, plasterOchre, -2.72, .50, 1.42, .84, .81, .84);
    for (const y of [.22, .77]) model.add(COLUMN, timber, -2.72, y, 1.42, .88, .065, .88);
    model.box(timber, 2.65, .38, 1.18, .74, .68, .72);
    model.box(lane, 2.65, .43, 1.55, .69, .1, .05, 0, 0, .4);
  }

  plant(model, x, y, z, scale, variant = 0) {
    model.add(POT, this.mat.roofBrown, x, y + .31 * scale, z, scale, .62 * scale, scale);
    model.add(FRUIT, this.mat.leaf, x, y + .84 * scale, z, 1.05 * scale, .85 * scale, .9 * scale, variant);
    for (const [dx, dz] of [[-.29, .2], [.24, .22], [.06, -.17]]) {
      model.add(FRUIT, variant % 2 ? this.wheat : this.apples, x + dx * scale, y + 1.1 * scale,
        z + dz * scale, .29 * scale, .24 * scale, .3 * scale);
    }
  }

  bellTower() {
    const s = this.track.length * .536;
    const pose = this.layout.alongside(s, -19, 9.4, 9.4)
      ?? this.layout.alongside(s, 19, 9.4, 9.4);
    if (!pose) return;
    const tower = new ModelBatch(this.parts, pose);
    const { stone, stoneDark, plaster, lane, roofBlue, timber, ink } = this.mat;
    for (let step = 0; step < 4; step++) {
      const size = 8.7 - step * .66;
      tower.box(step % 2 ? stone : stoneDark, 0, .14 + step * .29, 0, size, .29, size);
    }
    tower.box(plaster, 0, 8.4, 0, 5.6, 15.2, 5.6);
    for (const y of [1.5, 5.4, 10.7, 14.7, 16.1]) {
      tower.box(y > 10 ? lane : stoneDark, 0, y, 0, 6.21, y > 10 ? .36 : .2, 6.21);
    }
    for (const x of [-2.65, 2.65]) for (const z of [-2.65, 2.65]) {
      tower.box(stone, x, 8.5, z, .63, 14.3, .63);
    }
    const face = clockFace();
    for (let side = 0; side < 4; side++) {
      const turn = side * Math.PI / 2;
      const front = Math.cos(turn);
      const right = -Math.sin(turn);
      tower.box(timber, 2.84 * right, 13.25, 2.84 * front, 3.65, 3.65, .19, turn);
      tower.panel(face, 2.95 * right, 13.25, 2.95 * front, 3.16, 3.16, turn);
      tower.box(ink, 2.86 * right, 8, 2.86 * front, 1.28, 3.4, .14, turn);
      tower.box(lane, 2.95 * right, 7.8, 2.95 * front, .11, 2.64, .09, turn);
    }
    tower.add(new THREE.ConeGeometry(.5, 1, 4), roofBlue, 0, 19.25, 0, 9.0, 6.3, 9.0, Math.PI / 4);
    tower.add(COLUMN, this.mat.gold, 0, 23.04, 0, .23, 1.7, .23);
    tower.box(this.mat.cloth, .48, 23.37, 0, .99, .54, .077);
  }

  streets() {
    for (const [s, side] of [[20, -1], [39, 1], [528, -1], [559, 1], [581, -1]]) {
      const deck = this.beside(s, side * 17.5, 9.4, 6.5);
      if (!deck) continue;
      const { timber, lane, stoneDark, cloth, plaster, leaf } = this.mat;
      for (let tier = 0; tier < 4; tier++) {
        deck.box(tier % 2 ? lane : timber, 0, .25 + tier * .34, 1.36 - tier * .69, 7.9, .42 + tier * .48, .8);
      }
      for (const x of [-3.9, 3.9]) {
        deck.box(timber, x, 2.03, -1.1, .21, 4.1, .22);
        deck.box(cloth, x, 2.46, -.87, .91, 1.43, .09);
        this.plant(deck, x, .04, 1.95, .84);
      }
      for (let n = 0; n < 7; n++) {
        const tint = [stoneDark, plaster, leaf, cloth][n % 4];
        const x = (n - 3) * .96;
        deck.box(tint, x, 1.67 + (n % 2) * .22, -.81, .36, .61, .22);
        deck.add(FRUIT, tint, x, 2.04 + (n % 2) * .22, -.81, .3, .31, .29);
      }
      deck.box(timber, 0, 3.74, -1.12, 8.02, .19, .2);
      deck.panel(this.festival, 0, 3.68, -.98, 4.57, 1.64);
    }
    for (const [i, s] of [224, 245, 271, 331, 363, 399, 425, 458, 505, 545].entries()) {
      const direction = this.track.curvature(s + 9) >= 0 ? 1 : -1;
      const feature = this.beside(s, -direction * 15.9, 4.25, 4.0);
      if (!feature) continue;
      if (i < 3) {
        feature.box(this.mat.stoneDark, 0, .42, 0, 3.82, .84, 1.48);
        feature.box(this.mat.timber, 0, 1.56, .42, 2.97, 1.18, .18, -direction * .25);
        feature.panel(this.arrows[direction > 0 ? 1 : 0], 0, 1.56, .54, 2.79, 1.02, -direction * .25);
      } else {
        feature.box(this.mat.stone, 0, .25, 0, 3.58, .54, 2.58);
        this.plant(feature, -1.04, .55, -.36, 1.16, i);
        this.plant(feature, 1.10, .55, -.32, .91, i + 1);
        feature.box(this.mat.timber, 0, .83, .71, 2.86, .21, .65);
      }
    }
  }
}
