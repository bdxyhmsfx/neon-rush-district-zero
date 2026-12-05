import * as THREE from 'three';
import { HALF_WIDTH } from '../config.js';
import { seededRandom } from '../core/math.js';
import { asphalt, Batch, glow, metal, PLANE, ribbon, softTexture } from './kit.js';

export function buildRoad(track, world) {
  const road = new THREE.MeshStandardMaterial({
    color: '#828da4', map: asphalt(), roughness: 0.37, metalness: 0.27, side: THREE.DoubleSide,
  });
  const deck = metal('#273247', 0.74, 0.23);
  deck.side = THREE.DoubleSide;
  const apron = metal('#1d2639', 0.83, 0.18);
  apron.side = THREE.DoubleSide;
  const lane = glow('#889db0', 0.7);
  const edge = metal('#728398', 0.5, 0.24);
  const foot = metal('#253043', 0.72);
  const white = glow('#bedbf0', 1.1);
  const caution = glow('#ffb34d', 1.15);
  const reflection = softTexture(true);
  const random = seededRandom(1715);

  world.add(ribbon(track, 0, track.length, -HALF_WIDTH, HALF_WIDTH, 0, 0, road));
  for (const side of [-1, 1]) {
    const offset = side * HALF_WIDTH;
    world.add(ribbon(track, 0, track.length, offset, offset, 0, -0.64, deck));
    world.add(ribbon(track, 0, track.length, offset, offset + side * 0.3, -0.13, -0.13, deck));
  }

  for (const zone of track.districts) {
    const section = new THREE.Group();
    const batch = new Batch(section);
    world.add(section);
    const light = glow(zone.color, 1.75);
    const wet = new THREE.MeshBasicMaterial({
      color: zone.color, map: reflection, transparent: true, opacity: 0.26,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const sky = zone.key === 'sky';
    if (!sky) {
      section.add(ribbon(track, zone.start, zone.end, -12.5, 12.5, -0.19, -0.19, apron));
    }
    for (let s = zone.start + 1; s < zone.end; s += 2.25) {
      const center = track.pose(s);
      if (Math.floor(s / 2.25) % 4 === 0) {
        batch.box(lane, center.x, 0.011, center.z, 0.105, 0.014, 1.9, center.yaw);
      }
      const isSharp = Math.abs(track.curvature(s)) > 0.036;
      for (const side of [-1, 1]) {
        const trim = track.pose(s, side * (HALF_WIDTH - 0.13));
        batch.box(s % 4.5 < 2.25 && (isSharp || zone.key === 'port') ? caution : light,
          trim.x, 0.035, trim.z, 0.12, 0.038, 1.7, trim.yaw);
        const slab = track.pose(s, side * (HALF_WIDTH + 0.38));
        batch.box(foot, slab.x, 0.055, slab.z, 0.63, 0.14, 2.19, slab.yaw);
        if (isSharp) {
          const kerb = track.pose(s, side * (HALF_WIDTH - 0.49));
          batch.box(s % 4.5 < 2.25 ? white : light, kerb.x, 0.031, kerb.z, 0.42, 0.052, 2.15, kerb.yaw);
        }
        if (track.railing(s, side)) {
          const post = track.pose(s, side * (HALF_WIDTH + 0.95));
          batch.box(edge, post.x, 0.43, post.z, 0.16, 0.95, 0.16, post.yaw);
          batch.box(foot, post.x, 0.44, post.z, 0.2, 0.14, 2.26, post.yaw);
          batch.box(light, post.x, 0.87, post.z, 0.12, 0.055, 2.2, post.yaw);
        }
        if (random() < 0.5) {
          const sheen = track.pose(s + random(), side * (2.8 + random() * 2.2));
          batch.add(PLANE, wet, sheen.x, 0.022, sheen.z, 0.6 + random() * 2, 2.5 + random() * 7, 1,
            sheen.yaw, -Math.PI / 2);
        }
      }
      if (sky && Math.floor(s / 2.25) % 6 === 0) {
        batch.box(deck, center.x, -4.3, center.z, 2.05, 8.2, 2.05, center.yaw);
        batch.box(edge, center.x, -0.83, center.z, 14.2, 0.52, 1.5, center.yaw);
      }
    }
    batch.flush();
  }

  const grid = new Batch(world);
  for (let i = 0; i < 14; i++) {
    const cell = track.pose(0, i - 6.5);
    grid.box(i % 2 === 0 ? white : deck, cell.x, 0.034, cell.z, 0.96, 0.044, 0.43, cell.yaw);
    const next = track.pose(-0.49, i - 6.5);
    grid.box(i % 2 === 0 ? deck : white, next.x, 0.033, next.z, 0.96, 0.04, 0.43, next.yaw);
  }
  const gridLight = glow('#6da6ff', 1.6);
  for (const [i, s] of [-7.2, -8.65, -13.4, -14.85].entries()) {
    const side = i % 2 === 0 ? -1 : 1;
    const spot = track.pose(s, side * 2.75);
    for (const off of [-1.46, 1.46]) {
      const p = track.pose(s, side * 2.75 + off);
      grid.box(gridLight, p.x, 0.035, p.z, 0.08, 0.043, 3.9, p.yaw);
    }
    grid.box(gridLight, spot.x - spot.fx * 2, 0.034, spot.z - spot.fz * 2, 2.92, 0.036, 0.08, spot.yaw);
  }
  grid.flush();
}
