import * as THREE from 'three';
import { TAU, seededRandom } from '../core/math.js';
import { Batch, COLUMN, PLANE, box, canvasTexture, glow, mesh, metal, ribbon, sign, softTexture } from './kit.js';
import { buildDistrictDetails } from './NeonDistrictDetails.js';

function groupAt(parent, pose) {
  const group = new THREE.Group();
  group.position.set(pose.x, 0, pose.z);
  group.rotation.y = -pose.yaw;
  parent.add(group);
  return group;
}

export class Districts {
  constructor(parent, track, obstacles, animations, placement) {
    this.track = track;
    this.parent = parent;
    this.animations = animations;
    this.placement = placement;
    this.steel = metal('#455671', 0.5, 0.68);
    this.frame = metal('#2b374d', 0.52, 0.64);
    this.shell = metal('#1f2a3d', 0.61, 0.44);
    this.amber = glow('#ffad42', 1.8);
    this.cyan = glow('#60e6ff', 1.75);
    this.pink = glow('#fa4caa', 1.55);
    this.violet = glow('#9373ff', 1.85);
    this.random = seededRandom(4996);
    this.garage(obstacles);
    this.tunnel();
    this.port();
    this.reactor();
    this.viaduct();
    this.sprint();
    this.details = buildDistrictDetails(this);
  }

  zone(key) {
    return this.track.districts.find((zone) => zone.key === key);
  }

  gantry(s, label, sub, color = '#51e6ff', width = 19, height = 6.3) {
    const group = groupAt(this.parent, this.track.pose(s));
    const ink = glow(color, 1.65);
    for (const side of [-1, 1]) {
      box(group, this.shell, side * (width / 2), 2.8, 0, 0.9, 5.7, 1.05);
      box(group, this.steel, side * (width / 2 + 0.1), 0.28, 0, 1.48, 0.54, 1.46);
      box(group, ink, side * (width / 2 - 0.36), 3, 0.57, 0.12, 4.65, 0.092);
      box(group, this.frame, side * (width / 2 - 0.55), height - 0.43, 0, 2.15, 0.44, 1.03)
        .rotation.z = side * 0.53;
    }
    box(group, this.steel, 0, height, 0, width + 1.05, 0.75, 1.65);
    box(group, this.frame, 0, height - 0.3, 0.05, width, 0.26, 1.76);
    box(group, ink, 0, height - 0.42, 0.93, width * 0.98, 0.048, 0.071);
    sign(group, label, sub, color, 7.7, 2.3, 0, height + 0.16, 0.89, 0);
    const rear = sign(group, label, sub, color, 7.7, 2.3, 0, height + 0.16, -0.89, Math.PI);
    rear.material.side = THREE.FrontSide;
    return group;
  }

  garage(obstacles) {
    const gate = this.gantry(0, 'DISTRICT ZERO', 'UNDERGROUND RACING  /  START – FINISH', '#77efff', 18.4, 6.5);
    this.signal = [];
    for (let i = 0; i < 3; i++) {
      const lamp = glow('#ff576b', 0.42);
      this.signal.push(lamp);
      const x = (i - 1) * 0.84;
      box(gate, this.shell, x, 5.32, 0.33, 0.7, 0.53, 0.33);
      box(gate, lamp, x, 5.33, 0.52, 0.52, 0.35, 0.09);
    }
    const batch = new Batch(this.parent);
    for (const obstacle of obstacles) {
      batch.add(COLUMN, this.frame, obstacle.x, 0.17, obstacle.z, 2.15, 0.39, 2.15);
      batch.add(COLUMN, this.steel, obstacle.x, 0.68, obstacle.z, 1.38, 1.26, 1.38);
      batch.add(COLUMN, this.amber, obstacle.x, 1.29, obstacle.z, 1.38, 0.15, 1.38);
    }
    for (const side of [-1, 1]) {
      for (let s = -26; s < 31; s += 7.4) {
        const p = this.track.pose(s, side * 11.95);
        const roof = this.track.pose(s, side * 12.7);
        batch.box(this.shell, p.x, 1.75, p.z, 2.0, 3.85, 7.2, p.yaw);
        batch.box(this.frame, roof.x, 4.01, roof.z, 5.79, 0.44, 7.46, roof.yaw);
        const frame = this.track.pose(s - 2.7, side * 10.77);
        batch.box(this.steel, frame.x, 2.0, frame.z, 0.3, 4.3, 0.34, frame.yaw);
        for (let slat = 0; slat < 5; slat++) {
          const louver = this.track.pose(s, side * 10.92);
          batch.box(this.steel, louver.x, 0.8 + slat * 0.39, louver.z, 0.07, 0.095, 5.07, louver.yaw);
        }
        const lamp = this.track.pose(s, side * 10.75);
        batch.box(side === 1 ? this.violet : this.cyan, lamp.x, 3.62, lamp.z, 0.13, 0.106, 6.1, lamp.yaw);
        if (side === -1 && s < 0) {
          const charge = this.track.pose(s + 1.8, -9.55);
          batch.box(this.frame, charge.x, 0.81, charge.z, 0.71, 1.62, 0.82, charge.yaw);
          batch.box(this.cyan, charge.x, 1.09, charge.z, 0.76, 0.23, 0.48, charge.yaw);
        }
      }
    }
    batch.flush();
    for (const [s, side, name, text] of [
      [-18, -1, 'ZERO MOTORS', 'PIT SERVICE  /  CHARGING'],
      [-9, -1, 'GRID CONTROL', 'RACE OPERATIONS'],
      [12, 1, 'NEON RUSH', 'DISTRICT ZERO GP'],
    ]) {
      const p = this.track.pose(s, side * 10.84);
      sign(this.parent, name, text, side > 0 ? '#e654c5' : '#5eefff',
        5.4, 1.62, p.x, 4.42, p.z, p.yaw + side * Math.PI / 2, 1);
    }
  }

  tunnel() {
    const zone = this.zone('tunnel');
    const { start, end } = zone;
    const walls = metal('#28354f', 0.49, 0.65);
    const plates = metal('#445873', .61, .48);
    walls.side = THREE.DoubleSide;
    this.parent.add(ribbon(this.track, start + 2, end - 3, -8.8, 8.8, 6.85, 6.85, walls));
    this.gantry(start + 1.6, 'DATA FLOW', 'S-BENDS  /  ADJUST SPEED', '#849eff', 17.6, 6.45);
    const batch = new Batch(this.parent);
    for (const side of [-1, 1]) {
      this.parent.add(ribbon(this.track, start + 2, end - 3, side * 8.8, side * 8.8, -0.25, 6.88, walls));
      for (let s = start + 3; s < end - 2; s += 3.7) {
        const p = this.track.pose(s, side * 8.68);
        batch.box(this.violet, p.x, 4.77, p.z, 0.105, 0.12, 3.31, p.yaw);
        batch.box(this.cyan, p.x, 1.89, p.z, 0.113, 0.085, 2.56, p.yaw);
        batch.box(this.shell, p.x, 3.28, p.z, 0.19, 1.16, 3.57, p.yaw);
        if (Math.round((s - start) / 3.7) % 3 === 0) {
          batch.box(plates, p.x, 3.22, p.z, .26, .78, 2.86, p.yaw);
          for (let vent = 0; vent < 4; vent++) {
            const opening = this.track.pose(s + (vent - 1.5) * .47, side * 8.51);
            batch.box(this.frame, opening.x, 3.2, opening.z, .11, .49, .29, opening.yaw);
          }
        }
      }
    }
    for (let s = start + 4; s < end - 3; s += 7.3) {
      const p = this.track.pose(s);
      batch.box(this.steel, p.x, 6.46, p.z, 17.63, 0.35, 0.62, p.yaw);
      batch.box(this.cyan, p.x, 6.22, p.z, 10.4, 0.096, 0.15, p.yaw);
      for (const side of [-1, 1]) {
        const wall = this.track.pose(s, side * 8.51);
        batch.box(this.steel, wall.x, 3.22, wall.z, 0.54, 6.45, 0.56, wall.yaw);
        batch.box(this.violet, wall.x, 3.68, wall.z, 0.61, 3.5, 0.12, wall.yaw);
        const conduit = this.track.pose(s + 3.5, side * 4.4);
        batch.add(COLUMN, plates, conduit.x, 6.40, conduit.z, .43, 7.6, .43, conduit.yaw, Math.PI / 2);
        const stripe = this.track.pose(s, side * 7.85);
        batch.box(this.amber, stripe.x, .58, stripe.z, .17, .22, .71, stripe.yaw);
      }
    }
    batch.flush();
    const pulses = Array.from({ length: 14 }, () => box(this.parent, this.cyan, 0, 3.31, 0, 0.07, 0.13, 2.5));
    this.animations.push((t) => {
      for (const [index, pulse] of pulses.entries()) {
        const s = start + 4 + (t * 13 + index * 13.4) % (end - start - 8);
        const path = this.track.pose(s, index % 2 ? -8.49 : 8.49);
        pulse.position.set(path.x, 2.83 + index % 3 * 0.26, path.z);
        pulse.rotation.y = -path.yaw;
      }
    });
  }

  port() {
    const zone = this.zone('port');
    this.gantry(zone.start + 15, 'MECH DOCK', 'AUTOMATED CARGO FACILITY', '#ffad42', 19.7, 7.0);
    const textures = ['#566074', '#3b5274', '#805248'].map((color) => {
      const texture = canvasTexture(128, 64, (ctx) => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 128, 64);
        for (let i = 0; i < 128; i += 8) {
          ctx.fillStyle = '#02091750'; ctx.fillRect(i, 0, 3, 64);
          ctx.fillStyle = '#badcff30'; ctx.fillRect(i + 3, 0, 1, 64);
        }
        ctx.fillStyle = '#0d1928';
        ctx.fillRect(0, 0, 128, 3);
        ctx.fillRect(0, 61, 128, 3);
      });
      return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.58, metalness: 0.34 });
    });
    const batch = new Batch(this.parent);
    for (let s = zone.start + 24; s < zone.end - 13; s += 8.2) {
      for (const side of [-1, 1]) {
        const p = this.placement.alongside(s, side * 15.1, 4.25, 7.5);
        if (!p) continue;
        const stack = 1 + Math.floor(this.random() * 3);
        for (let level = 0; level < stack; level++) {
          batch.box(textures[(level + stack) % 3], p.x, 1.16 + level * 2.4, p.z, 4.0, 2.36, 7.2, p.yaw);
          for (const end of [-1, 1]) {
            batch.box(this.steel, p.x + p.fx * 3.37 * end, 1.16 + level * 2.4,
              p.z + p.fz * 3.37 * end, 4.12, .19, .28, p.yaw);
          }
        }
        const marker = this.track.pose(s + 1.76, side * 8.71);
        batch.box(this.frame, marker.x, 0.71, marker.z, 0.33, 1.42, 0.36, marker.yaw);
        batch.box(this.amber, marker.x, 1.45, marker.z, 0.23, 0.19, 0.28, marker.yaw);
      }
    }
    for (const [delta, side] of [[36, -1], [65, 1], [94, -1]]) {
      const p = this.placement.alongside(zone.start + delta, side * 22.6, 15.0, 8.4);
      if (!p) continue;
      const crane = groupAt(this.parent, p);
      box(crane, this.frame, 0, 4.7, 0, 1.35, 10, 1.38);
      const arm = new THREE.Group();
      arm.position.y = 9.5;
      crane.add(arm);
      box(arm, this.steel, -side * 2, 0, 0, 10.7, 0.95, 0.92);
      box(arm, this.amber, -side * 6.95, -0.12, 0, 0.22, 0.44, 0.35);
      box(arm, this.frame, -side * 5, -1.72, 0, 0.11, 3.4, 0.11);
      box(arm, this.steel, -side * 5, -3.3, 0, 0.69, 0.36, 0.72);
      this.animations.push((t) => { arm.rotation.y = Math.sin(t * 0.29 + delta) * 0.39; });
    }
    for (const side of [-1, 1]) {
      const p = this.placement.alongside(zone.start + 77, side * 17.1, 6.9, 10.7);
      if (!p) continue;
      const building = groupAt(this.parent, p);
      box(building, this.shell, 0, 3.7, 0, 5.7, 7.6, 10.4);
      const fanGroup = new THREE.Group();
      fanGroup.position.set(-side * 2.93, 4.9, 0);
      fanGroup.rotation.y = side * Math.PI / 2;
      building.add(fanGroup);
      const ring = new THREE.TorusGeometry(1.75, 0.17, 8, 28);
      mesh(fanGroup, ring, this.steel, 0, 0, 0);
      const blades = new THREE.Group();
      fanGroup.add(blades);
      for (let blade = 0; blade < 8; blade++) {
        const theta = blade * TAU / 8;
        box(blades, this.frame, Math.cos(theta) * 0.91, Math.sin(theta) * 0.91, 0.025, 1.35, 0.43, 0.18)
          .rotation.z = theta + 0.19;
      }
      box(fanGroup, this.amber, 0, 0, 0.19, 0.45, 0.45, 0.13);
      this.animations.push((t) => { blades.rotation.z = t * 2.05 * side; });
    }
    batch.flush();
    this.steam(zone);
  }

  steam(zone) {
    const map = softTexture();
    const clouds = [];
    for (let i = 0; i < 16; i++) {
      const p = this.track.pose(zone.start + (i < 8 ? 47 : 92), i < 8 ? 12.3 : -13.2);
      const material = new THREE.SpriteMaterial({ color: '#9cabbd', map, transparent: true, opacity: 0.18, depthWrite: false });
      const sprite = new THREE.Sprite(material);
      this.parent.add(sprite);
      clouds.push({ sprite, p, phase: (i % 8) / 8 });
    }
    this.animations.push((t) => {
      for (const { sprite, p, phase } of clouds) {
        const u = (t * 0.228 + phase) % 1;
        sprite.position.set(p.x + u * 2.6, 1 + u * 6.4, p.z - u * 1.2);
        sprite.scale.setScalar(1.15 + u * 3.8);
        sprite.material.opacity = Math.sin(u * Math.PI) * 0.21;
      }
    });
  }

  reactor() {
    const zone = this.zone('core');
    this.gantry(zone.start + 7.5, 'PULSE REACTOR', 'HAIRPIN  /  DRIFT ZONE', '#b779ff', 20, 7.1);
    const tower = new THREE.Group();
    tower.position.set(114, 0, -146.5);
    this.parent.add(tower);
    const base = mesh(tower, COLUMN, this.shell, 0, -2.8, 0);
    base.scale.set(18.2, 7.5, 18.2);
    const plinth = mesh(tower, COLUMN, this.steel, 0, 1.2, 0);
    plinth.scale.set(16.9, 0.65, 16.9);
    const barrel = mesh(tower, COLUMN, this.frame, 0, 2.6, 0);
    barrel.scale.set(10.9, 3.1, 10.9);
    const coreLight = glow('#9773ff', 3.4);
    const crystal = mesh(tower, new THREE.IcosahedronGeometry(3.8, 1), coreLight, 0, 10.32, 0);
    crystal.scale.set(0.79, 1.47, 0.79);
    const shell = new THREE.MeshBasicMaterial({
      color: '#6be9ff', wireframe: true, transparent: true, opacity: 0.27,
    });
    const envelope = mesh(tower, new THREE.IcosahedronGeometry(4.12, 1), shell, 0, 10.32, 0);
    envelope.scale.set(0.84, 1.49, 0.84);
    const rings = [];
    for (const [i, radius] of [5.45, 6.7, 7.75].entries()) {
      const ring = new THREE.Group();
      ring.position.y = 7 + i * 3.02;
      tower.add(ring);
      const torus = mesh(ring, new THREE.TorusGeometry(radius, 0.18, 8, 60), this.steel, 0, 0, 0);
      torus.rotation.x = Math.PI / 2;
      const trim = mesh(ring, new THREE.TorusGeometry(radius - 0.29, 0.065, 7, 60), i === 1 ? this.cyan : this.violet, 0, 0, 0);
      trim.rotation.x = Math.PI / 2;
      const modules = new Batch(ring);
      for (let a = 0; a < 12; a++) {
        const theta = a * TAU / 12;
        modules.box(this.frame, Math.sin(theta) * radius, 0, Math.cos(theta) * radius, 1.45, 0.54, 0.74, -theta);
        modules.box(this.cyan, Math.sin(theta) * radius, 0.3, Math.cos(theta) * radius, 0.57, 0.08, 0.25, -theta);
      }
      modules.flush();
      rings.push(ring);
    }
    for (let a = 0; a < 6; a++) {
      const theta = a * TAU / 6;
      const x = Math.sin(theta) * 7.2;
      const z = Math.cos(theta) * 7.2;
      box(tower, this.frame, x, 3.65, z, 0.78, 4.61, 0.83, -theta);
      box(tower, this.cyan, x, 3.59, z, 0.24, 3.46, 0.91, -theta);
      box(tower, this.steel, Math.sin(theta) * 9, 0.41, Math.cos(theta) * 9, 0.95, 0.83, 5.3, -theta);
      box(tower, this.violet, Math.sin(theta) * 9, 0.91, Math.cos(theta) * 9, 0.24, 0.15, 4.6, -theta);
    }
    this.animations.push((t) => {
      crystal.rotation.y = t * 0.56;
      envelope.rotation.y = -t * 0.23;
      coreLight.color.set('#9273ff').multiplyScalar(2.6 + Math.sin(t * 1.6) * 0.58);
      for (const [i, ring] of rings.entries()) {
        ring.rotation.set(0.09 + Math.sin(t * 0.48 + i * 2) * 0.15, t * (i === 1 ? -0.27 : 0.31), i * 0.16);
      }
    });
    for (let delta = 18; delta < 110; delta += 14) {
      const s = zone.start + delta;
      const turn = this.track.curvature(s + 6);
      const p = this.track.pose(s, turn > 0 ? -8.35 : 8.35);
      const arrow = sign(this.parent, turn > 0 ? '>>>' : '<<<', 'HAIRPIN', '#da9aff',
        2.2, 0.68, p.x, 1.39, p.z, p.yaw, 1);
      const phase = delta * 0.08;
      this.animations.push((t) => { arrow.material.color.setScalar(0.82 + Math.sin(2.5 * t - phase) * 0.15); });
    }
  }

  viaduct() {
    const zone = this.zone('sky');

    const p = this.track.pose(zone.start + 81, -16.6);
    const projector = groupAt(this.parent, p);
    box(projector, this.steel, 0, -1.7, 0, 2, 12.9, 2);
    box(projector, this.cyan, 0, 4.47, 0, 3.9, 0.17, 1.85);
    const billboard = sign(projector, 'NEON LAB', 'PULSE ENERGY CONTROL', '#8bfaff', 10.8, 3.3, 0, 8.8, 0, -0.39, 1);
    billboard.material.transparent = true;
    billboard.material.opacity = 0.9;
    const rings = new THREE.TorusGeometry(1.93, 0.059, 7, 26);
    mesh(projector, rings, this.cyan, 0, 6.1, 0).rotation.x = Math.PI / 2;
    const transit = new THREE.Group();
    this.parent.add(transit);
    for (let car = 0; car < 3; car++) {
      box(transit, this.steel, car * 7, 0, 0, 6.7, 0.86, 1.65);
      box(transit, this.cyan, car * 7, 0.09, 0, 5.8, 0.24, 1.72);
      box(transit, this.violet, car * 7, -0.49, 0, 6.3, 0.10, 1.49);
    }
    this.animations.push((t) => {
      transit.position.set(-217 + (t * 8.8) % 420, 15, -89 + Math.sin(t * 0.11) * 3);
      billboard.position.y = 8.8 + Math.sin(t * 1.18) * 0.29;
      billboard.material.opacity = 0.83 + Math.sin(t * 2.3) * 0.1;
    });
  }

  sprint() {
    const { start } = this.zone('sprint');
    this.gantry(start + 22, 'FINAL STRAIGHT', 'RACE CONTROL  /  KEEP CLEAR', '#fc5cb8', 19.2, 6.5);
    const p = this.track.pose(start + 63, 8.9);
    this.speedTexture = canvasTexture(384, 128, (ctx) => ctx.clearRect(0, 0, 384, 128));
    const panel = new THREE.MeshBasicMaterial({ map: this.speedTexture, side: THREE.DoubleSide });
    const board = mesh(this.parent, PLANE, panel, p.x, 2.76, p.z, p.yaw + 0.24);
    board.scale.set(3.6, 1.2, 1);
    const post = groupAt(this.parent, p);
    box(post, this.frame, 0, 1.37, 0, 0.21, 2.75, 0.21);
    this.previousSpeed = -1;
  }

  update(race, time) {
    const complete = race.players.every((kart) => kart.progress.finished !== null);
    const state = race.state === 'paused' ? race.resumeState : race.state;
    const running = state === 'racing' && race.time < 1.7;
    for (const [i, lamp] of this.signal.entries()) {
      const ready = i < Math.ceil(race.countdown - 1e-8) && state === 'countdown';
      lamp.color.set(complete ? '#ffc25e' : running ? '#74ffb1' : '#ff5c76')
        .multiplyScalar(complete ? 1.45 + Math.sin(time * 4 + i) * 0.42 : running || ready ? 2.55 : 0.27);
    }
    const speed = Math.round(race.player.speed * 3.6);
    if (speed === this.previousSpeed || Math.floor(time * 12) === this.speedFrame) return;
    this.speedFrame = Math.floor(time * 12);
    this.previousSpeed = speed;
    const ctx = this.speedTexture.image.getContext('2d');
    ctx.fillStyle = '#161426';
    ctx.fillRect(0, 0, 384, 128);
    ctx.strokeStyle = '#fc5cb8';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, 378, 122);
    ctx.fillStyle = '#ffe2f6';
    ctx.font = 'bold 64px Consolas, monospace';
    ctx.fillText(String(speed).padStart(3, '0'), 21, 87);
    ctx.font = 'bold 21px Bahnschrift, sans-serif';
    ctx.fillText('KM/H', 153, 85);
    ctx.fillStyle = '#fc76c1';
    ctx.fillText('SPEED TRAP', 214, 48);
    this.speedTexture.needsUpdate = true;
  }
}
