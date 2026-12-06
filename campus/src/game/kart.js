import * as THREE from 'three';
import { PHYS } from '../core/config.js';

export class Kart {
  constructor(driver, index, scene) {
    this.driver = driver;
    this.index = index;
    this.isPlayer = index === 0;
    this.pos = new THREE.Vector3();
    this.prev = new THREE.Vector3();
    this.heading = 0;
    this.prevHeading = 0;
    this.speed = 0;
    this.lateral = 0;
    this.steer = 0;
    this.drift = { active: false, charge: 0, tier: 0, dir: 0 };
    this.boost = 0;
    this.boostPower = 1;
    this.spin = 0;
    this.shield = 0;
    this.ink = 0;
    this.lap = 0;
    this.progress = 0;
    this.maxProgress = 0;
    this.place = index + 1;
    this.finished = false;
    this.finishTime = 0;
    this.lapStart = 0;
    this.bestLap = Infinity;
    this.lapTimes = [];
    this.trackInfo = null;
    this.s = 0;
    this.visual = createKartModel(driver);
    scene.add(this.visual.group);
  }

  resetAt(track, s, lane = 0) {
    const p = track.sampleAtS(s);
    this.pos.set(p.x + p.rx * lane, 0.1, p.z + p.rz * lane);
    this.prev.copy(this.pos);
    this.heading = Math.atan2(p.tx, p.tz);
    this.prevHeading = this.heading;
    this.speed = 0;
    this.lateral = 0;
    this.drift.active = false;
    this.drift.charge = 0;
    this.boost = 0;
    this.spin = 0;
    this.s = s;
    this.trackInfo = track.query(this.pos.x, this.pos.z, p.index);
    this.progress = 0;
    this.maxProgress = 0;
    this.lap = 0;
    this.finished = false;
    this.syncVisual(1);
  }

  /** Put the kart back on the racing line without losing laps or progress. */
  respawn(track) {
    const info = this.trackInfo || track.query(this.pos.x, this.pos.z, 0);
    const p = track.sampleAtS(info.s);
    this.pos.set(p.x, 0.08, p.z);
    this.prev.copy(this.pos);
    this.heading = Math.atan2(p.tx, p.tz);
    this.prevHeading = this.heading;
    this.speed = 0;
    this.spin = 0;
    this.boost = 0;
    this.drift.active = false;
    this.drift.charge = 0;
    this.s = info.s;
    this.prevS = info.s;
    this.trackInfo = track.query(this.pos.x, this.pos.z, info.index);
    this.syncVisual(1);
  }

  step(dt, control, track) {
    this.prev.copy(this.pos);
    this.prevHeading = this.heading;
    if (this.spin > 0) {
      this.spin -= dt;
      this.speed *= Math.pow(0.02, dt);
      this.heading += dt * 3.2;
      this.integrate(dt);
      return;
    }

    const maxSpeed = PHYS.topSpeed * (this.boost > 0 ? this.boostPower : 1);
    if (this.boost > 0) this.boost -= dt;

    // steering: less lock at speed, still readable
    const rate = PHYS.steerLow + (PHYS.steerHigh - PHYS.steerLow) * Math.min(1, Math.abs(this.speed) / 28);
    const target = control.steer;
    this.steer += (target - this.steer) * Math.min(1, dt * 12);
    const driftMul = this.drift.active ? 1.32 : 1;
    this.heading -= this.steer * rate * driftMul * dt * (this.speed < -0.2 ? -1 : 1);

    // longitudinal
    if (control.throttle > 0.05) {
      this.speed += PHYS.accel * control.throttle * dt;
    } else if (control.brake > 0.05) {
      this.speed -= (this.speed > 0.1 ? PHYS.brake : PHYS.accel * 0.4) * control.brake * dt;
    } else {
      this.speed = approach(this.speed, 0, PHYS.coast * dt);
    }
    if (this.speed < -PHYS.reverse) this.speed = -PHYS.reverse;
    if (this.speed > maxSpeed) this.speed = approach(this.speed, maxSpeed, 14 * dt);

    // drift state
    const canDrift = control.drift && Math.abs(this.speed) > PHYS.driftMin && Math.abs(control.steer) > 0.2;
    if (canDrift && !this.drift.active) {
      this.drift.active = true;
      this.drift.charge = 0;
      this.drift.tier = 0;
      this.drift.dir = Math.sign(control.steer);
      this.speed *= 0.97;
    }
    if (this.drift.active) {
      if (!control.drift || Math.abs(control.steer) < 0.12) {
        this.endDrift();
      } else {
        this.drift.charge += dt;
        if (this.drift.charge > 2.1) this.drift.tier = 2;
        else if (this.drift.charge > 1.15) this.drift.tier = 1;
        this.speed -= this.speed * 0.035 * dt;
      }
    }

    // integrate with a tiny slip so drifting reads on screen
    this.integrate(dt);
    const info = track.query(this.pos.x, this.pos.z, this.trackInfo?.index ?? 0);
    this.trackInfo = info;
    this.s = info.s;
    this.lateral = info.lateral;
    const half = track.roadWidthAt(info.s);
    if (Math.abs(info.lateral) > half) {
      this.speed *= Math.pow(PHYS.offroadFactor, dt);
    }
    this.pos.y = 0.08;
    this.visual.group.rotation.y = this.heading;
  }

  integrate(dt) {
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const rx = -Math.cos(this.heading);
    const rz = Math.sin(this.heading);
    // a small sideways component while drifting; otherwise grip pulls back
    const slip = this.drift.active ? Math.sin(this.drift.dir * 0.24) * 0.18 : 0;
    this.pos.x += (fx * this.speed + rx * slip * this.speed) * dt;
    this.pos.z += (fz * this.speed + rz * slip * this.speed) * dt;
  }

  endDrift() {
    if (!this.drift.active) return;
    const tier = this.drift.tier;
    this.drift.active = false;
    if (tier > 0) {
      this.boost = PHYS.boostTime[tier - 1];
      this.boostPower = PHYS.boostPower[tier - 1];
    }
    this.drift.charge = 0;
    this.drift.tier = 0;
  }

  useBoost(strength = 1) {
    this.boost = Math.max(this.boost, 1.15 * strength);
    this.boostPower = Math.max(this.boostPower, 1.45);
  }

  spinOut(time = 1.2) {
    this.spin = Math.max(this.spin, time);
    this.speed *= 0.25;
    this.drift.active = false;
  }

  syncVisual(alpha) {
    const g = this.visual.group;
    g.position.lerpVectors(this.prev, this.pos, alpha);
    g.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), lerpAngle(this.prevHeading, this.heading, alpha));
    this.visual.wheels.forEach((w) => { w.rotation.x += this.speed * 0.06; });
    const lean = this.drift.active ? -this.steer * 0.08 : 0;
    this.visual.body.rotation.z = lean;
  }
}

function approach(v, target, amount) {
  if (Math.abs(target - v) <= amount) return target;
  return v + Math.sign(target - v) * amount;
}

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function createKartModel(driver) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const paper = new THREE.MeshToonMaterial({ color: driver.color });
  const accent = new THREE.MeshToonMaterial({ color: driver.accent });
  const dark = new THREE.MeshToonMaterial({ color: '#282b32' });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.55, 3.05), paper);
  hull.position.y = 0.66;
  hull.castShadow = true;
  body.add(hull);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.82, 1.05, 4), paper);
  nose.rotation.x = Math.PI / 2;
  nose.rotation.y = Math.PI / 4;
  nose.position.set(0, 0.66, 1.95);
  nose.castShadow = true;
  body.add(nose);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.28, 1.2), accent);
  deck.position.set(0, 0.98, -0.15);
  body.add(deck);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 0.9), dark);
  seat.position.set(0, 1.05, -0.55);
  body.add(seat);

  const driverBody = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), accent);
  driverBody.position.set(0, 1.35, -0.35);
  driverBody.castShadow = true;
  body.add(driverBody);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshToonMaterial({ color: '#efd2ae' }));
  head.position.set(0, 1.78, -0.28);
  body.add(head);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.55, 4), paper);
  hat.position.set(0, 2.12, -0.28);
  body.add(hat);

  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.5), accent);
  spoiler.position.set(0, 1.2, -1.55);
  body.add(spoiler);
  for (const x of [-0.8, 0.8]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.1), dark);
    strut.position.set(x, 1.0, -1.5);
    body.add(strut);
  }

  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.38, 10);
  const wheelMat = new THREE.MeshToonMaterial({ color: '#23262c' });
  const hubMat = new THREE.MeshToonMaterial({ color: '#efe3c8' });
  for (const [x, z] of [[-0.98, 1.0], [0.98, 1.0], [-0.98, -1.05], [0.98, -1.05]]) {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, wheelMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    w.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.42, 8), hubMat);
    hub.rotation.z = Math.PI / 2;
    w.add(hub);
    w.position.set(x, 0.46, z);
    group.add(w);
    wheels.push(w);
  }

  return { group, body, wheels };
}
