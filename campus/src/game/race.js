import * as THREE from 'three';
import { DRIVERS, LAPS } from '../core/config.js';
import { Kart } from './kart.js';

const ITEM_BOX = ['boost', 'shield', 'ink', 'homing', 'mine', 'plane'];
const ITEM_LABEL = {
  boost: '加速', shield: '护盾', ink: '墨水瓶', homing: '纸飞机', mine: '图钉', plane: '滑翔翼',
};

export class Race {
  constructor(scene, track) {
    this.scene = scene;
    this.track = track;
    this.laps = LAPS;
    this.karts = [];
    this.itemBoxes = [];
    this.hazards = [];
    this.projectiles = [];
    this.state = 'menu';
    this.countdown = 0;
    this.time = 0;
    this.results = null;
    this.events = [];
    this.player = null;
    this.prepare();
  }

  prepare() {
    for (const k of this.karts) {
      this.scene.remove(k.visual.group);
      disposeObject(k.visual.group);
    }
    for (const box of this.itemBoxes) { this.scene.remove(box.group); disposeObject(box.group); }
    for (const h of this.hazards) { this.scene.remove(h.mesh); disposeObject(h.mesh); }
    this.karts = DRIVERS.map((d, i) => new Kart(d, i, this.scene));
    const gridOrder = [4, 5, 6, 7, 1, 2, 3, 0]; // player starts at the back
    gridOrder.forEach((kartIndex, slot) => {
      const row = Math.floor(slot / 2);
      const col = slot % 2;
      const s = this.track.length - 7 - row * 4.1;
      const lane = col === 0 ? -1.55 : 1.55;
      this.karts[kartIndex].resetAt(this.track, s, lane);
      this.karts[kartIndex].place = slot + 1;
      this.karts[kartIndex].progress = -7 - row * 4.1;
      this.karts[kartIndex].maxProgress = this.karts[kartIndex].progress;
    });
    this.player = this.karts[0];
    this.itemBoxes = [];
    for (const f of [0.18, 0.36, 0.54, 0.72, 0.9]) {
      const p = this.track.sampleAtS(this.track.length * f);
      const box = new THREE.Group();
      const cube = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 1.8, 1.8),
        new THREE.MeshToonMaterial({ color: '#f2d27a', transparent: true, opacity: 0.9 })
      );
      cube.position.y = 1.6;
      box.add(cube);
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 1.9), new THREE.MeshBasicMaterial({ color: '#b8433a' }));
      band.position.y = 1.6;
      box.add(band);
      box.position.set(p.x, 0, p.z);
      this.scene.add(box);
      this.itemBoxes.push({ group: box, s: this.track.length * f, active: true, timer: 0 });
    }
    this.hazards = [];
    this.projectiles = [];
    this.time = 0;
    this.countdown = 3.8;
    this.lastCount = 4;
    this.finishWait = 0;
    this.state = 'menu';
    this.results = null;
  }

  start() {
    this.prepare();
    this.state = 'countdown';
    this.countdown = 3.8;
    this.lastCount = 4;
    this.finishWait = 0;
    this.events.push({ type: 'countdown', value: 3 });
  }

  addEvent(type, value) {
    this.events.push({ type, value });
  }

  /** @param {number} dt @param {{throttle:number,brake:number,steer:number,drift:boolean,item:boolean}} playerControl */
  step(dt, playerControl) {
    for (const k of this.karts) {
      k.shield = Math.max(0, k.shield - dt);
      k.ink = Math.max(0, k.ink - dt);
    }
    this.updateHazards(dt);
    this.updateProjectiles(dt);

    if (this.state === 'countdown') {
      this.countdown -= dt;
      const next = Math.ceil(this.countdown);
      if (next > 0 && next !== this.lastCount) {
        this.lastCount = next;
        this.addEvent('countdown', next);
      }
      if (this.countdown <= 0) {
        this.state = 'racing';
        this.addEvent('go', 0);
      }
      return;
    }
    if (this.state !== 'racing' && this.state !== 'finished') return;

    if (this.state === 'racing') this.time += dt;

    for (const kart of this.karts) {
      let control = { throttle: 0, brake: 0, steer: 0, drift: false, item: false };
      if (kart.finished) {
        control = { throttle: 0.15, brake: 0, steer: 0, drift: false, item: false };
      } else if (kart.isPlayer && !this.autopilot) {
        control = playerControl;
      } else {
        control = this.aiControl(kart, dt);
      }
      if (kart.ink > 0) control = { ...control, steer: control.steer + Math.sin(this.time * 14 + kart.index) * 0.35 };
      kart.step(dt, control, this.track);
      if (kart.isPlayer && control.item) this.useItem(kart);
      this.trackProgress(kart, dt);
    }

    this.collide(dt);
    this.updateItemBoxes(dt);
    this.standings();
    if (this.state === 'racing' && this.player.finished) {
      this.finishWait = (this.finishWait || 0) + dt;
      if (this.finishWait > 8) this.settleRemaining();
    }
    if (this.state === 'racing' && this.karts.every((k) => k.finished)) {
      this.settleRemaining();
    }
  }

  /** Estimate the stragglers so a race cannot hang on one stuck AI. */
  settleRemaining() {
    if (this.state === 'finished') return;
    const total = LAPS * this.track.length;
    for (const k of this.karts) {
      if (k.finished) continue;
      const remaining = Math.max(0, total - k.progress);
      k.finished = true;
      k.finishTime = this.time + Math.max(0.8, remaining / 18);
    }
    this.state = 'finished';
    this.results = this.finishOrder();
    this.addEvent('results', 0);
  }

  trackProgress(kart, dt) {
    const delta = this.track.wrapDelta(kart.s - (kart.prevS ?? kart.s), 0);
    // query returns a wrapped s; use the previous query to accumulate a monotonic progress
    if (kart.prevS == null) kart.prevS = kart.s;
    const d = this.track.wrapDelta(kart.prevS, kart.s);
    kart.prevS = kart.s;
    kart.progress += d;
    kart.maxProgress = Math.max(kart.maxProgress, kart.progress);
    if (kart.finished) return;
    const nextLap = (kart.lap + 1) * this.track.length;
    if (kart.progress > nextLap + 1) {
      kart.lap += 1;
      const lapTime = this.time - kart.lapStart;
      kart.lapTimes.push(lapTime);
      kart.bestLap = Math.min(kart.bestLap, lapTime);
      kart.lapStart = this.time;
      if (kart.isPlayer) this.addEvent('lap', kart.lap);
    }
    if (kart.progress >= LAPS * this.track.length + 1) {
      kart.finished = true;
      kart.finishTime = this.time;
      if (kart.isPlayer) this.addEvent('finish', 0);
    }
  }

  aiControl(kart, dt) {
    const speed = Math.abs(kart.speed);
    const look = 9 + speed * 0.62;
    const s = kart.s + look;
    const p = this.track.sampleAtS(s);
    const ahead = this.track.sampleAtS(kart.s + 18);
    const lane = kart.driver.lane + Math.sin(this.time * 0.35 + kart.index) * 0.35;
    const tx = p.x + p.rx * lane;
    const tz = p.z + p.rz * lane;
    const dx = tx - kart.pos.x;
    const dz = tz - kart.pos.z;
    let err = Math.atan2(dx, dz) - kart.heading;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    const steer = clamp(-err * 1.9, -1, 1);
    const curve = Math.abs(ahead.curvature);
    let target = 30 * (1 - Math.min(0.62, curve * 22));
    target *= 0.93 + kart.driver.skill * 0.1;
    let brake = 0;
    if (speed > target + 2) brake = 0.55;
    const drift = curve > 0.018 && speed > 13 && Math.abs(steer) > 0.2;
    if (!kart.aiTimer) kart.aiTimer = 0.8 + Math.random() * 2;
    kart.aiTimer -= dt;
    let item = false;
    if (kart.item && kart.aiTimer <= 0) {
      item = true;
      kart.aiTimer = 1.2 + Math.random() * 3;
    }
    return {
      throttle: brake ? 0.15 : 1,
      brake,
      steer,
      drift,
      item,
    };
  }

  collide(dt) {
    for (let i = 0; i < this.karts.length; i++) {
      for (let j = i + 1; j < this.karts.length; j++) {
        const a = this.karts[i];
        const b = this.karts[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        const min = 2.2;
        if (d > 0.001 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const nz = dz / d;
          a.pos.x -= nx * push;
          a.pos.z -= nz * push;
          b.pos.x += nx * push;
          b.pos.z += nz * push;
          if (a.shield > 0 && b.shield <= 0) b.spinOut(1.1);
          else if (b.shield > 0 && a.shield <= 0) a.spinOut(1.1);
          else {
            a.speed *= 0.985;
            b.speed *= 0.985;
          }
        }
      }
    }
  }

  updateItemBoxes(dt) {
    for (const box of this.itemBoxes) {
      box.group.rotation.y += dt * 0.9;
      box.group.position.y = Math.sin(this.time * 2 + box.s) * 0.12;
      if (!box.active) {
        box.timer -= dt;
        if (box.timer <= 0) { box.active = true; box.group.visible = true; }
        continue;
      }
      for (const kart of this.karts) {
        if (!kart.finished && Math.hypot(kart.pos.x - box.group.position.x, kart.pos.z - box.group.position.z) < 2.4) {
          box.active = false;
          box.timer = 5;
          box.group.visible = false;
          if (!kart.item) {
            kart.item = ITEM_BOX[Math.floor(Math.random() * ITEM_BOX.length)];
            if (kart.isPlayer) this.addEvent('item', kart.item);
          }
          break;
        }
      }
    }
  }

  useItem(kart) {
    if (!kart.item) return;
    const item = kart.item;
    kart.item = null;
    this.addEvent('use', item);
    if (item === 'boost') {
      kart.useBoost(1.1);
    } else if (item === 'plane') {
      kart.boost = 2.4;
      kart.boostPower = 1.8;
    } else if (item === 'shield') {
      kart.shield = 7;
    } else if (item === 'ink') {
      const target = this.aheadOf(kart);
      if (target) target.ink = 3.6;
    } else if (item === 'homing') {
      const target = this.aheadOf(kart);
      if (target) this.projectiles.push({ from: kart, target, t: 1.25, mesh: null });
    } else if (item === 'mine') {
      const mesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.8, 1.2, 6),
        new THREE.MeshToonMaterial({ color: '#b8433a' })
      );
      mesh.position.set(kart.pos.x - Math.sin(kart.heading) * 3, 0.6, kart.pos.z - Math.cos(kart.heading) * 3);
      this.scene.add(mesh);
      this.hazards.push({ mesh, life: 20, x: mesh.position.x, z: mesh.position.z });
    }
  }

  aheadOf(kart) {
    let best = null;
    let bestD = 70;
    for (const other of this.karts) {
      if (other === kart || other.finished) continue;
      const d = other.progress - kart.progress;
      if (d > 0 && d < bestD) { bestD = d; best = other; }
    }
    return best;
  }

  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      p.t -= dt;
      if (p.t <= 0 && !p.done) {
        p.done = true;
        p.target.spinOut(1.2);
        p.target.speed *= 0.4;
        this.addEvent('hit', p.target.index);
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.done);
  }

  updateHazards(dt) {
    for (const h of this.hazards) {
      h.life -= dt;
      for (const kart of this.karts) {
        if (!kart.finished && Math.hypot(kart.pos.x - h.x, kart.pos.z - h.z) < 1.6) {
          kart.spinOut(1.0);
          h.life = 0;
          break;
        }
      }
    }
    this.hazards = this.hazards.filter((h) => {
      if (h.life <= 0) { this.scene.remove(h.mesh); h.mesh.geometry.dispose(); h.mesh.material.dispose(); return false; }
      return true;
    });
  }

  standings() {
    const order = [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    order.forEach((k, i) => { k.place = i + 1; });
    return order;
  }

  finishOrder() {
    return [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  // Kept for the HUD: emits all transient events once per call.
  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  dispose() {
    for (const k of this.karts) this.scene.remove(k.visual.group);
    for (const box of this.itemBoxes) this.scene.remove(box.group);
    for (const h of this.hazards) this.scene.remove(h.mesh);
    this.karts = [];
    this.itemBoxes = [];
    this.hazards = [];
  }
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function disposeObject(root) {
  root.traverse?.((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) { m.map?.dispose?.(); m.dispose(); }
    }
  });
}
