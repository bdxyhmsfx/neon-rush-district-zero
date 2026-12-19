import * as THREE from 'three';

const MAX_MINES = 8;
const MAX_CASTS = 12;
const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

const EFFECT_COLORS = {
  boost: '#38e8ff', slow: '#ff4d8d', emp: '#7df9ff', mine: '#ffd166',
  shield: '#8bffb0', chassis: '#b58aff', hook: '#ff8ac8', block: '#8bffb0',
};

// 共用几何体：只创建一次，切图时随场景释放。
const TORUS = new THREE.TorusGeometry(1, 0.07, 5, 32);
const HALO = new THREE.TorusGeometry(1, 0.045, 4, 30);
const ARC = new THREE.TorusGeometry(1, 0.075, 5, 30, Math.PI * 1.35);
const RING = new THREE.TorusGeometry(1, 0.085, 5, 36);
const FLAME_OUTER = new THREE.ConeGeometry(0.22, 1.75, 12);
const FLAME_INNER = new THREE.ConeGeometry(0.14, 1.35, 10);
const FLAME_CORE = new THREE.ConeGeometry(0.075, 0.95, 8);
const DOME = new THREE.SphereGeometry(1, 20, 12);
const SHELL = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1, 1));
const CYL = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
const RAIL = new THREE.BoxGeometry(0.14, 0.1, 3.35);
const RAIL_CORE = new THREE.BoxGeometry(0.05, 0.045, 3.52);

function additive(color, opacity, side = THREE.DoubleSide) {
  return new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, side,
    blending: THREE.AdditiveBlending, toneMapped: false,
  });
}

function lineAdditive(color, opacity) {
  return new THREE.LineBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

// 目标身上的电磁飞镖电弧：7 条绕车身的锯齿折线，随根节点旋转。
function empBoltGeometry() {
  const points = [];
  for (let bolt = 0; bolt < 7; bolt++) {
    let previous = null;
    for (let step = 0; step <= 6; step++) {
      const angle = bolt / 7 * TAU + (step % 2 ? 0.15 : -0.15) + Math.sin(bolt * 2.3 + step * 1.7) * 0.05;
      const radius = 1.12 + (step % 2 ? 0.24 : -0.05) + Math.cos(step * 1.9 + bolt) * 0.04;
      const point = new THREE.Vector3(Math.cos(angle) * radius, 0.16 + step / 6 * 1.96, Math.sin(angle) * radius);
      if (previous) points.push(previous.x, previous.y, previous.z, point.x, point.y, point.z);
      previous = point;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return geometry;
}
const EMP_BOLTS = empBoltGeometry();

// 道具的 3D 反馈：状态驱动（加速 / 护盾 / 减速 / 禁漂 / 磁轨 / 钩索 / 地雷）
// 加上每次使用的短促冲击环与连接光束。数据仍由 Race 持有；这里只做表现。
export class ItemFx {
  constructor(scene, karts, mapId = 'neon') {
    this.time = 0;
    this.lift = mapId === 'neon' ? 0 : 0.16;
    this.groundY = 0.075 + this.lift;
    this.group = new THREE.Group();
    this.group.name = 'item-fx';
    this._up = UP;
    this._v = new THREE.Vector3();
    this._mid = new THREE.Vector3();
    this._q = new THREE.Quaternion();

    // 共用材质
    this.mats = {
      flameOuter: additive('#1b4dff', 0.66), flameInner: additive('#36c4ff', 0.9),
      flameCore: additive('#ecfeff', 1), flameNozzle: additive('#6fe6ff', 0.95),
      shieldDome: additive('#8bffb0', 0.12), shieldLine: lineAdditive('#b6ffcf', 0.62),
      shieldRing: additive('#8bffb0', 0.86), shieldHalo: additive('#8bffb0', 0.3),
      slowArc: additive('#ff4d8d', 0.8), slowUnder: additive('#ff4d8d', 0.42),
      empRing: additive('#7df9ff', 0.82), empArc: lineAdditive('#a9fbff', 0.95),
      chassisRail: additive('#b58aff', 0.76), chassisCore: additive('#f0e4ff', 0.95),
      chassisUnder: additive('#8d5dff', 0.42), chassisWheel: additive('#d5b8ff', 0.86),
      hookOuter: additive('#ff8ac8', 0.24), hookCore: additive('#ffe6f5', 0.9),
      hookLine: lineAdditive('#ff8ac8', 0.72), lockRing: additive('#ff8ac8', 0.9),
      lockHalo: additive('#ffb6dc', 0.36), mineRing: additive('#ffd166', 0.82),
      mineBody: new THREE.MeshBasicMaterial({ color: '#ffd166' }),
      mineCap: additive('#fff0b0', 0.95),
    };

    // 地雷：锥体 + 落地脉冲环 + 竖直标记光柱
    this.mines = Array.from({ length: MAX_MINES }, (_, index) => {
      const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.72, 6), this.mats.mineBody);
      mesh.rotation.x = Math.PI;
      mesh.visible = false;
      const ring = new THREE.Mesh(TORUS, this.mats.mineRing);
      ring.rotation.x = Math.PI / 2;
      ring.visible = false;
      const beacon = new THREE.Mesh(CYL, additive('#ffd166', 0.62));
      beacon.visible = false;
      const beaconTop = new THREE.Mesh(HALO, additive('#fff0b0', 0.9));
      beaconTop.rotation.x = Math.PI / 2;
      beaconTop.visible = false;
      this.group.add(mesh, ring, beacon, beaconTop);
      return { mesh, ring, beacon, beaconTop, index };
    });

    this.rigs = [];
    this.hookBeams = [];
    this.hooks = [];
    for (let i = 0; i < karts.length; i++) this.rigs.push(this.buildRig(i));

    // 一次性使用的冲击环 / 连接光束池
    this.castCursor = 0;
    this.castPool = Array.from({ length: MAX_CASTS }, () => {
      const ring = new THREE.Mesh(RING, additive('#ffffff', 0.85));
      ring.rotation.x = Math.PI / 2;
      ring.visible = false;
      const beam = new THREE.Mesh(CYL, additive('#ffffff', 0.5));
      beam.visible = false;
      this.group.add(ring, beam);
      return { ring, beam, active: false, kind: '', start: 0, duration: 0, x: 0, z: 0, link: null, radius: 0.18 };
    });

    scene.add(this.group);
  }

  buildRig(i) {
    const root = new THREE.Group();
    root.name = 'item-rig-' + i;
    root.position.y = this.lift;
    this.group.add(root);

    // --- 脉冲加速：车尾双喷口，深蓝外焰 + 青色内焰 + 白芯 ---
    const flameGroup = new THREE.Group();
    root.add(flameGroup);
    const flames = [];
    const specs = [
      [FLAME_OUTER, this.mats.flameOuter], [FLAME_INNER, this.mats.flameInner], [FLAME_CORE, this.mats.flameCore],
    ];
    for (const side of [-1, 1]) {
      for (const [geometry, material] of specs) {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.rotation.x = Math.PI / 2;
        // 喷口朝车尾、略向下并向外张开：从追尾相机看是两道向后喷出的长蓝焰，
        // 而不是被车尾挡住的一小团光。
        const tilt = 0.23;
        const spread = side * 0.18;
        const dir = new THREE.Vector3(0, -Math.sin(tilt), Math.cos(tilt)).applyEuler(new THREE.Euler(0, spread, 0));
        const base = new THREE.Vector3(side * 0.55, 0.56, 1.20);
        mesh.rotation.set(Math.PI / 2 + tilt, spread, 0);
        mesh.position.copy(base).addScaledVector(dir, geometry.parameters.height / 2);
        mesh.userData = { height: geometry.parameters.height, base, dir, side };
        flameGroup.add(mesh);
        flames.push(mesh);
      }
      const nozzle = new THREE.Mesh(HALO, this.mats.flameNozzle);
      nozzle.position.set(side * 0.55, 0.56, 1.22);
      nozzle.scale.setScalar(0.27);
      flameGroup.add(nozzle);
    }
    flameGroup.visible = false;

    // --- 折纸护盾：半透明穹顶 + 折纸边线 + 两圈倾斜光环 ---
    const shieldGroup = new THREE.Group();
    root.add(shieldGroup);
    const dome = new THREE.Mesh(DOME, this.mats.shieldDome);
    dome.position.y = 1.0;
    dome.scale.setScalar(1.84);
    shieldGroup.add(dome);
    const shell = new THREE.LineSegments(SHELL, this.mats.shieldLine);
    shell.position.y = 1.0;
    shell.scale.setScalar(1.88);
    shieldGroup.add(shell);
    const shieldRing = new THREE.Mesh(TORUS, this.mats.shieldRing);
    shieldRing.rotation.x = Math.PI / 2;
    shieldRing.position.y = 1.0;
    shieldRing.scale.setScalar(1.55);
    shieldGroup.add(shieldRing);
    const shieldHalo = new THREE.Mesh(TORUS, this.mats.shieldHalo);
    shieldHalo.position.y = 1.0;
    shieldHalo.scale.setScalar(1.55);
    shieldGroup.add(shieldHalo);
    shieldGroup.visible = false;

    // --- 干扰脉冲：目标车身的品红螺旋弧环 + 车底脉冲 ---
    const slowGroup = new THREE.Group();
    root.add(slowGroup);
    const slowArcs = [];
    for (let k = 0; k < 3; k++) {
      const arc = new THREE.Mesh(ARC, this.mats.slowArc);
      arc.rotation.x = Math.PI / 2;
      arc.rotation.z = k * 2.1;
      arc.position.y = 0.42 + k * 0.37;
      arc.scale.setScalar(1.3 + k * 0.065);
      slowGroup.add(arc);
      slowArcs.push(arc);
    }
    const slowUnder = new THREE.Mesh(TORUS, this.mats.slowUnder);
    slowUnder.rotation.x = Math.PI / 2;
    slowUnder.position.y = 0.07;
    slowUnder.scale.setScalar(1.62);
    slowGroup.add(slowUnder);
    slowGroup.visible = false;

    // --- 电磁飞镖：目标车身青色电环 + 绕车锯齿电弧 ---
    const empGroup = new THREE.Group();
    root.add(empGroup);
    const empRingA = new THREE.Mesh(TORUS, this.mats.empRing);
    empRingA.rotation.x = Math.PI / 2;
    empRingA.position.y = 0.52;
    empRingA.scale.setScalar(1.3);
    const empRingB = new THREE.Mesh(TORUS, this.mats.empRing);
    empRingB.rotation.x = Math.PI / 2;
    empRingB.position.y = 1.22;
    empRingB.scale.setScalar(1.42);
    // 两道竖立电弧光环，从追尾视角看像罩住目标车的青色电笼。
    const empHaloA = new THREE.Mesh(TORUS, this.mats.empRing);
    empHaloA.position.y = 1.02;
    empHaloA.scale.setScalar(1.52);
    const empHaloB = new THREE.Mesh(TORUS, this.mats.empRing);
    empHaloB.position.y = 1.02;
    empHaloB.rotation.y = Math.PI / 2;
    empHaloB.scale.setScalar(1.52);
    const empArcs = new THREE.LineSegments(EMP_BOLTS, this.mats.empArc);
    empGroup.add(empRingA, empRingB, empHaloA, empHaloB, empArcs);
    empGroup.visible = false;

    // --- 磁轨底盘：紫色侧轨 + 四轮光环 + 车底环 ---
    const chassisGroup = new THREE.Group();
    root.add(chassisGroup);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(RAIL, this.mats.chassisRail);
      rail.position.set(side * 1.27, 0.5, 0.02);
      const core = new THREE.Mesh(RAIL_CORE, this.mats.chassisCore);
      core.position.set(side * 1.27, 0.5, 0.02);
      chassisGroup.add(rail, core);
    }
    const wheelRings = [];
    for (const side of [-1, 1]) {
      for (const front of [true, false]) {
        const ring = new THREE.Mesh(HALO, this.mats.chassisWheel);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(side * 1.04, 0.47, front ? -1.03 : 1.02);
        ring.scale.setScalar(0.49);
        chassisGroup.add(ring);
        wheelRings.push(ring);
      }
    }
    const chassisUnder = new THREE.Mesh(TORUS, this.mats.chassisUnder);
    chassisUnder.rotation.x = Math.PI / 2;
    chassisUnder.position.y = 0.065;
    chassisUnder.scale.setScalar(1.72);
    chassisGroup.add(chassisUnder);
    chassisGroup.visible = false;

    // --- 尾流钩索：锁定目标时的粉色锁环 ---
    const lock = new THREE.Group();
    root.add(lock);
    const lockRing = new THREE.Mesh(TORUS, this.mats.lockRing);
    lockRing.rotation.x = Math.PI / 2;
    lockRing.position.y = 0.16;
    lockRing.scale.setScalar(1.52);
    const lockHalo = new THREE.Mesh(TORUS, this.mats.lockHalo);
    lockHalo.position.y = 1.08;
    lockHalo.scale.setScalar(1.48);
    lock.add(lockRing, lockHalo);
    lock.visible = false;

    // 光绳与加粗光线束（在世界坐标里连接两辆车）
    const hookGeometry = new THREE.BufferGeometry();
    hookGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const hookLine = new THREE.Line(hookGeometry, this.mats.hookLine);
    hookLine.visible = false;
    this.group.add(hookLine);
    this.hooks.push(hookLine);
    const outer = new THREE.Mesh(CYL, this.mats.hookOuter);
    const core = new THREE.Mesh(CYL, this.mats.hookCore);
    outer.visible = core.visible = false;
    this.group.add(outer, core);
    this.hookBeams.push({ outer, core });

    return {
      root, flameGroup, flames, shieldGroup, dome, shell, shieldRing, shieldHalo,
      slowGroup, slowArcs, slowUnder, empGroup, empRingA, empRingB, empHaloA, empHaloB, empArcs,
      chassisGroup, wheelRings, chassisUnder, lock, lockRing, lockHalo,
    };
  }

  // 在道具真正生效的瞬间触发一次短促冲击；持续状态由 update() 映射。
  trigger(kind, kart, result = null) {
    if (!kart) return;
    const cast = this.castPool[this.castCursor++ % MAX_CASTS];
    const color = EFFECT_COLORS[kind] ?? '#ffffff';
    const duration = kind === 'mine' ? 1.0 : kind === 'boost' ? 0.56 : kind === 'emp' ? 0.8 : 0.72;
    cast.active = true;
    cast.kind = kind;
    cast.start = this.time;
    cast.duration = duration;
    cast.x = kart.x;
    cast.z = kart.z;
    cast.link = null;
    cast.radius = 0.18;
    if (kind === 'boost') {
      const fx = Math.sin(kart.yaw), fz = -Math.cos(kart.yaw);
      cast.x = kart.x - fx * 1.9;
      cast.z = kart.z - fz * 1.9;
    }
    if (kind === 'mine' && result?.mine) {
      // 地雷落在车后，会被自己的车身挡住；把“已布置”的冲击环留在车尾，
      // 让投放者立刻看到反馈。地雷本体另有竖直光柱，后车也能看到。
      const fx = Math.sin(kart.yaw), fz = -Math.cos(kart.yaw);
      cast.x = kart.x - fx * 1.5;
      cast.z = kart.z - fz * 1.5;
    }
    if ((kind === 'slow' || kind === 'emp' || kind === 'hook') && result?.target) {
      const target = result.target;
      cast.x = target.x;
      cast.z = target.z;
      cast.link = { x1: kart.x, z1: kart.z, x2: target.x, z2: target.z };
      cast.radius = kind === 'hook' ? 0.21 : 0.15;
    }
    cast.ring.material.color.set(color);
    cast.beam.material.color.set(color);
  }

  clear() {
    this.castCursor = 0;
    for (const cast of this.castPool) {
      cast.active = false;
      cast.ring.visible = false;
      cast.beam.visible = false;
    }
    for (const mine of this.mines) {
      mine.mesh.visible = mine.ring.visible = mine.beacon.visible = mine.beaconTop.visible = false;
    }
    for (const line of this.hooks) line.visible = false;
    for (const beam of this.hookBeams) beam.outer.visible = beam.core.visible = false;
    for (const rig of this.rigs) {
      rig.flameGroup.visible = rig.shieldGroup.visible = rig.slowGroup.visible = false;
      rig.empGroup.visible = rig.chassisGroup.visible = rig.lock.visible = false;
    }
  }

  // 把一段圆柱从 A 点摆到 B 点（只改 XZ，Y 固定），返回长度。
  placeBeam(mesh, x1, z1, x2, z2, y, radius) {
    this._v.set(x2 - x1, 0, z2 - z1);
    const length = this._v.length();
    if (length < 0.25) return 0;
    mesh.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    this._v.normalize();
    mesh.quaternion.setFromUnitVectors(UP, this._v);
    mesh.scale.set(radius, length, radius);
    return length;
  }

  update(race, time) {
    this.time = time;
    const lift = this.lift;
    const racers = race.karts;
    const on = race.state === 'racing' || race.state === 'finished' || race.state === 'paused';

    // 地雷：锥体 + 脉动地环
    for (let i = 0; i < this.mines.length; i++) {
      const mine = race.mines[i];
      const { mesh, ring, beacon, beaconTop } = this.mines[i];
      mesh.visible = ring.visible = beacon.visible = beaconTop.visible = Boolean(mine);
      if (!mine) continue;
      const armed = mine.age >= mine.armed;
      const pulse = armed ? 0.94 + Math.sin(time * 9 + i) * 0.11 : 0.62;
      mesh.position.set(mine.x, 0.36 + lift, mine.z);
      mesh.rotation.y = time * 1.4 + i;
      mesh.scale.setScalar(pulse);
      ring.position.set(mine.x, this.groundY, mine.z);
      ring.scale.setScalar(armed ? 1.0 + Math.sin(time * 7 + i) * 0.16 : 0.7);
      ring.material.opacity = armed ? 0.78 : 0.45;
      const pillar = (armed ? 2.5 : 1.4) + Math.sin(time * 10 + i) * 0.22;
      beacon.position.set(mine.x, this.lift + 0.55 + pillar / 2, mine.z);
      beacon.scale.set(0.035, pillar, 0.035);
      beaconTop.position.set(mine.x, this.lift + 0.55 + pillar, mine.z);
      beaconTop.scale.setScalar(armed ? 0.46 + Math.sin(time * 12 + i) * 0.07 : 0.28);
    }

    for (let i = 0; i < this.rigs.length; i++) {
      const rig = this.rigs[i];
      const kart = racers[i];
      if (!kart) {
        rig.root.visible = false;
        this.hooks[i].visible = false;
        this.hookBeams[i].outer.visible = this.hookBeams[i].core.visible = false;
        continue;
      }
      rig.root.visible = true;
      rig.root.position.set(kart.x, lift, kart.z);
      rig.root.rotation.y = -kart.yaw;

      // 脉冲加速：蓝色喷焰（随 boost 状态持续；漂移加速也会点燃）
      const boosting = on && kart.boost > 0;
      rig.flameGroup.visible = boosting;
      if (boosting) {
        for (const flame of rig.flames) {
          const side = flame.userData.side;
          const phase = i * 1.7 + (side + 1) * 1.35;
          const length = 0.98 + Math.sin(time * 33 + phase) * 0.22 + Math.sin(time * 57 + phase * 0.7) * 0.09;
          const flare = 1 + Math.sin(time * 27 + phase) * 0.13;
          flame.scale.set(flare, length, flare);
          flame.position.copy(flame.userData.base)
            .addScaledVector(flame.userData.dir, flame.userData.height * length / 2);
        }
      }

      // 折纸护盾
      const shielded = on && kart.shield > 0;
      rig.shieldGroup.visible = shielded;
      if (shielded) {
        const beat = 1 + Math.sin(time * 5 + i) * 0.035;
        rig.dome.scale.setScalar(1.84 * beat);
        rig.dome.material.opacity = 0.11 + (Math.sin(time * 4.2 + i) + 1) * 0.025;
        rig.shell.scale.setScalar(1.88 * beat);
        rig.shell.rotation.y = time * 0.6 + i * 0.8;
        rig.shell.rotation.x = Math.sin(time * 0.5 + i) * 0.14;
        rig.shieldRing.scale.setScalar(1.55 * beat);
        rig.shieldRing.rotation.z = time * 0.9;
        rig.shieldHalo.scale.setScalar(1.55 * beat);
        rig.shieldHalo.rotation.y = time * 0.7;
      }

      // 干扰脉冲：品红弧环螺旋 + 车底脉冲
      const slowed = on && kart.slow > 0;
      rig.slowGroup.visible = slowed;
      if (slowed) {
        for (const [k, arc] of rig.slowArcs.entries()) {
          arc.rotation.z = time * 4.2 + k * 2.1 + i * 0.75;
          arc.scale.setScalar(1.3 + k * 0.065 + Math.sin(time * 8 + k) * 0.025);
        }
        rig.slowUnder.scale.setScalar(1.62 + Math.sin(time * 11 + i) * 0.07);
        rig.slowUnder.rotation.z = time * 1.6;
      }

      // 电磁飞镖：青色电环 + 旋转电弧
      const emped = on && kart.emp > 0;
      rig.empGroup.visible = emped;
      if (emped) {
        rig.empRingA.scale.setScalar(1.3 + Math.sin(time * 10 + i) * 0.06);
        rig.empRingB.scale.setScalar(1.42 + Math.sin(time * 12 + i + 1) * 0.06);
        rig.empRingA.rotation.z = time * 1.5;
        rig.empRingB.rotation.z = -time * 1.2;
        rig.empHaloA.rotation.z = time * 1.8 + i;
        rig.empHaloB.rotation.x = time * 1.3;
        rig.empHaloA.scale.setScalar(1.5 + Math.sin(time * 9 + i) * 0.08);
        rig.empHaloB.scale.setScalar(1.54 + Math.sin(time * 11 + i + 1) * 0.08);
        rig.empArcs.rotation.y = time * 2.9 + i * 0.9;
        rig.empArcs.scale.setScalar(1 + Math.sin(time * 29 + i) * 0.025);
      }

      // 磁轨底盘：紫色侧轨、四轮光环、车底环
      const handling = on && kart.handling > 0;
      rig.chassisGroup.visible = handling;
      if (handling) {
        const beat = 1 + Math.sin(time * 8 + i) * 0.03;
        for (const [k, ring] of rig.wheelRings.entries()) {
          ring.scale.setScalar(0.49 * (1 + Math.sin(time * 11 + k * 1.4 + i) * 0.09));
        }
        rig.chassisUnder.scale.setScalar(1.72 * beat);
        rig.chassisUnder.material.opacity = 0.36 + (Math.sin(time * 6 + i) + 1) * 0.08;
      }

      // 尾流钩索：光绳 + 加粗光束 + 两端锁定环
      const target = on && kart.hook > 0 ? racers[kart.hookTarget] : null;
      const line = this.hooks[i];
      line.visible = Boolean(target);
      if (target) {
        const y = 1.15 + lift;
        const position = line.geometry.attributes.position;
        position.setXYZ(0, kart.x, y, kart.z);
        position.setXYZ(1, target.x, y, target.z);
        position.needsUpdate = true;
        const beam = this.hookBeams[i];
        const pulse = 0.9 + Math.sin(time * 18 + i) * 0.15;
        beam.outer.visible = beam.core.visible = Boolean(this.placeBeam(beam.outer, kart.x, kart.z, target.x, target.z, y, 0.22 * pulse));
        if (beam.outer.visible) this.placeBeam(beam.core, kart.x, kart.z, target.x, target.z, y, 0.065 * pulse);
      } else {
        this.hookBeams[i].outer.visible = this.hookBeams[i].core.visible = false;
      }

      const locked = on && racers.some((other) => other && other.hook > 0 && other.hookTarget === kart.index);
      rig.lock.visible = locked;
      if (locked) {
        rig.lockRing.scale.setScalar(1.52 + Math.sin(time * 10 + i) * 0.09);
        rig.lockRing.rotation.z = time * 2;
        rig.lockHalo.rotation.y = time * 1.8;
      }
    }

    // 一次性冲击环 + 连接光束
    for (const cast of this.castPool) {
      if (!cast.active) {
        cast.ring.visible = false;
        cast.beam.visible = false;
        continue;
      }
      const age = time - cast.start;
      if (age < 0 || age >= cast.duration) {
        cast.active = false;
        cast.ring.visible = false;
        cast.beam.visible = false;
        continue;
      }
      const p = age / cast.duration;
      const ease = 1 - Math.pow(1 - p, 2);
      cast.ring.visible = true;
      cast.ring.position.set(cast.x, this.groundY + 0.01, cast.z);
      cast.ring.scale.setScalar((cast.kind === 'mine' ? 0.9 : 0.55) + ease * 2.7);
      cast.ring.material.opacity = 0.9 * (1 - p) * (1 - p);
      if (cast.link) {
        const visible = Boolean(this.placeBeam(cast.beam, cast.link.x1, cast.link.z1, cast.link.x2, cast.link.z2,
          1.08 + lift, cast.radius * (1 - p * 0.35)));
        cast.beam.visible = visible;
        cast.beam.material.opacity = 0.58 * (1 - p);
      } else {
        cast.beam.visible = false;
      }
    }
  }

  snapshot() {
    const count = (name) => this.rigs.filter((rig) => rig[name].visible).length;
    const rigs = this.rigs.map((rig) => ({
      boost: rig.flameGroup.visible, shield: rig.shieldGroup.visible, slow: rig.slowGroup.visible,
      emp: rig.empGroup.visible, chassis: rig.chassisGroup.visible, lock: rig.lock.visible,
    }));
    return {
      visible: this.group.visible,
      boost: count('flameGroup'), shield: count('shieldGroup'), slow: count('slowGroup'),
      emp: count('empGroup'), chassis: count('chassisGroup'), hook: this.hookBeams.filter((b) => b.outer.visible).length,
      lock: count('lock'), mines: this.mines.filter((mine) => mine.mesh.visible).length,
      rigs,
      casts: this.castPool.filter((cast) => cast.active).map((cast) => ({
        kind: cast.kind, progress: Math.min(1, Math.max(0, (this.time - cast.start) / cast.duration)),
      })),
    };
  }
}
