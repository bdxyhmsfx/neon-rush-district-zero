import * as THREE from 'three';
import { Batch, COLUMN, ModelBatch, glow, metal, sign } from './kit.js';

export function buildDistrictDetails(districts) {
  const { track, parent, placement, shell, frame, steel, cyan, violet, amber, pink } = districts;
  const detail = new THREE.Group();
  parent.add(detail);
  const batch = new Batch(detail);
  const black = metal('#1b2534', .77, .22);
  const silver = metal('#9db8cc', .68, .36);
  const screen = glow('#aadcf0', 1.24);
  const copper = metal('#8d6751', .62, .46);
  const beside = (s, offset, width, depth, faceRoad = true) => {
    const pose = placement.alongside(s, offset, width, depth,
      { turn: faceRoad ? Math.sign(offset) * Math.PI / 2 : 0 });
    return pose && new ModelBatch(batch, pose);
  };

  for (const [i, s] of [-24, -13, 1, 14, 26].entries()) {
    const side = i % 2 ? -1 : 1;
    const service = beside(s, side * 15.3, 5.2, 4.4);
    if (!service) continue;
    service.box(frame, 0, 2.1, 0, 4.8, 4.18, 3.72);
    service.box(black, 0, 2.18, 1.92, 4.23, 3.59, .075);
    for (let slat = 0; slat < 10; slat++) {
      service.box(steel, 0, .63 + slat * .34, 1.96, 4.18, .063, .09);
    }
    service.box(cyan, 0, 4.29, 2.01, 4.01, .12, .15);
    service.box(amber, -.85, 1.15, 2.06, .37, .24, .14);
    service.box(screen, 1.54, 1.66, 2.09, .44, .3, .14);
    sign(detail, 'PIT ' + String(i + 1).padStart(2, '0'), 'SERVICE BASE', '#69e2fc',
      2.26, .69, ...service.point(0, 3.53, 2.05), service.yaw);
  }

  const market = districts.zone('market');
  for (let i = 0; i < 16; i++) {
    const kiosk = beside(market.start + 6 + i * 7.55, (i % 2 ? 1 : -1) * 14.35, 2.15, 2.34);
    if (!kiosk) continue;
    const light = i % 4 === 1 ? amber : i % 2 ? cyan : pink;
    kiosk.box(frame, 0, 1.09, 0, 1.82, 2.16, 1.72);
    kiosk.box(steel, 0, 2.17, 0, 1.93, .21, 1.84);
    kiosk.box(black, 0, 1.43, .884, 1.48, .97, .072);
    kiosk.box(screen, -.26, 1.53, .933, .71, .62, .039);
    for (let dot = 0; dot < 4; dot++) {
      kiosk.box(dot % 2 ? screen : light, .30 + dot * .09, 1.68 - dot * .14, .934, .067, .079, .04);
    }
    kiosk.box(light, 0, .38, .927, 1.24, .105, .04);
    kiosk.box(light, 0, 2.21, .95, 1.81, .11, .045);
  }

  const port = districts.zone('port');
  for (const [index, delta] of [20, 37, 53, 70, 86, 103].entries()) {
    const pump = beside(port.start + delta, (index % 2 ? 1 : -1) * 16.3, 5.8, 4.75);
    if (!pump) continue;
    pump.box(shell, 0, .21, 0, 5.35, .43, 4.24);
    for (const x of [-1.19, 1.19]) {
      pump.add(COLUMN, steel, x, 1.77, -.33, 1.49, 3.3, 1.49);
      pump.add(COLUMN, frame, x, 3.43, -.33, 1.61, .23, 1.61);
      pump.add(COLUMN, copper, x, .59, -.33, 1.62, .22, 1.62);
      pump.add(COLUMN, amber, x, 2.97, -.33, 1.55, .10, 1.55);
    }
    pump.box(copper, 0, 1.97, .78, 3.35, .27, .28);
    pump.box(steel, 0, 1.37, 1.32, 1.39, 1.61, .79);
    pump.box(black, 0, 1.83, 1.74, 1.09, .43, .055);
    for (let knob = 0; knob < 3; knob++) {
      pump.box(knob === 0 ? cyan : amber, -.32 + knob * .32, 1.86, 1.79, .16, .11, .05);
    }
    for (let stripe = 0; stripe < 7; stripe++) {
      pump.box(stripe % 2 ? black : amber, (stripe - 3) * .64, .31, 2.11, .43, .28, .032, 0, 0, .44);
    }
  }

  const core = districts.zone('core');
  for (const [delta, side] of [[18, 1], [43, -1], [65, 1], [91, -1], [107, 1]]) {
    const column = beside(core.start + delta, side * 15.7, 4.2, 4.0);
    if (!column) continue;
    column.box(frame, 0, .22, 0, 3.54, .44, 3.35);
    column.add(COLUMN, steel, 0, 1.71, 0, 2.17, 2.73, 2.17);
    for (const y of [.83, 2.68, 3.27]) column.add(COLUMN, violet, 0, y, 0, 2.29, .09, 2.29);
    for (const x of [-1.09, 1.09]) column.box(shell, x, 2.36, .32, .36, 3.14, .36);
    column.box(cyan, 0, 1.85, 1.07, .52, 1.21, .055);
    column.box(silver, 0, 3.68, 0, .41, .64, .41);
  }

  for (const [key, side] of [['sky', -1], ['sprint', 1]]) {
    const zone = districts.zone(key);
    for (let s = zone.start + 16; s < zone.end - 9; s += key === 'sky' ? 31 : 18) {
      const beacon = beside(s, side * (key === 'sky' ? 12.1 : 15.7), 3.0, 3.3);
      if (!beacon) continue;
      if (key === 'sky') beacon.box(frame, 0, -3.9, 0, 2.24, 8.8, 2.13);
      beacon.box(steel, 0, .95, 0, .97, 2.71, .97);
      beacon.box(shell, 0, 3.19, 0, .45, 2.77, .48);
      beacon.box(key === 'sky' ? cyan : pink, 0, 3.79, .30, .19, 1.57, .12);
      beacon.box(steel, 0, 4.67, 0, 1.62, .19, .56);
      beacon.box(screen, 0, 4.553, .26, 1.45, .08, .11);
    }
  }
  batch.flush();
  return detail;
}
