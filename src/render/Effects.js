import * as THREE from 'three';
import { TAU, seededRandom } from '../core/math.js';
import { BOX } from './kit.js';

const COLORS = {
  violet: new THREE.Color('#ba60ff'), blue: new THREE.Color('#68faff'),
  pink: new THREE.Color('#ff6aa8'), dust: new THREE.Color('#a48c87'),
  spark: new THREE.Color('#ffc565'), white: new THREE.Color('#effbff'),
};
const PAPER_COLORS = {
  wallwatch: {
    blue: new THREE.Color('#ffc47c'), violet: new THREE.Color('#dbc4a5'),
    pink: new THREE.Color('#f3a28e'), dust: new THREE.Color('#baa284'),
    spark: new THREE.Color('#f2ab5d'), white: new THREE.Color('#ffedc2'),
  },
  pingfeng: {
    blue: new THREE.Color('#bce6b6'), violet: new THREE.Color('#fbdfae'),
    pink: new THREE.Color('#f0a6ad'), dust: new THREE.Color('#b0aa81'),
    spark: new THREE.Color('#df9a65'), white: new THREE.Color('#fff4cf'),
  },
};
const CAPACITY = 440;
const TRAIL_CAPACITY = 144;

export class Effects {
  constructor(scene, mapId = 'neon') {
    this.colors = PAPER_COLORS[mapId] ?? COLORS;
    const paper = mapId !== 'neon';
    this.random = seededRandom(1953);
    this.pool = Array.from({ length: CAPACITY }, () => ({ life: 0 }));
    this.trailPool = Array.from({ length: TRAIL_CAPACITY }, () => ({ life: 0 }));
    this.positions = new Float32Array(CAPACITY * 3);
    this.tint = new Float32Array(CAPACITY * 3);
    this.alpha = new Float32Array(CAPACITY);
    this.size = new Float32Array(CAPACITY);
    this.count = 260;
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('tint', new THREE.BufferAttribute(this.tint, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('fade', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: paper ? THREE.NormalBlending : THREE.AdditiveBlending,
      vertexShader: [
        'attribute vec3 tint; attribute float fade; attribute float size; varying vec4 vTint;',
        'void main() { vec4 view = modelViewMatrix * vec4(position, 1.0); vTint = vec4(tint, fade);',
        'gl_Position = projectionMatrix * view; gl_PointSize = clamp(size * 540.0 / max(1.0,-view.z), 1.0, 34.0); }',
      ].join('\n'),
      fragmentShader: [
        'varying vec4 vTint; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0;',
        paper
          ? 'float cut = 1.0 - smoothstep(.75, 1.0, abs(p.x) + abs(p.y)*.9); gl_FragColor = vec4(vTint.rgb, vTint.a*cut); }'
          : 'float glow = max(0.0, 1.0 - dot(p,p)); gl_FragColor = vec4(vTint.rgb * 1.65, vTint.a * glow * glow); }',
      ].join('\n'),
    });
    this.points = new THREE.Points(this.geometry, material);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.trails = new THREE.InstancedMesh(BOX, new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0.66, depthWrite: false, blending: THREE.AdditiveBlending,
    }), TRAIL_CAPACITY);
    this.trails.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.trails.frustumCulled = false;
    scene.add(this.trails);
    this.transform = new THREE.Object3D();
    this.color = new THREE.Color();
    this.clear();
  }

  clear() {
    this.cursor = 0;
    this.trailCursor = 0;
    this.frame = 0;
    for (const p of this.pool) p.life = 0;
    for (const p of this.trailPool) p.life = 0;
    this.sync();
  }

  put(x, y, z, vx, vy, vz, life, color, size) {
    const p = this.pool[this.cursor++ % this.count];
    Object.assign(p, { x, y, z, vx, vy, vz, life, maxLife: life, color, size });
  }

  burst(kart, type) {
    const celebrate = type === 'finish';
    const color = celebrate || type === 'reset' || type === 'shield' || type === 'boost' || type === 'hook'
      ? this.colors.blue
      : type === 'emp' || type === 'chassis' ? this.colors.violet
        : type === 'slow' ? this.colors.pink : this.colors.spark;
    const count = celebrate ? 72 : 23;
    for (let i = 0; i < count; i++) {
      const theta = this.random() * TAU;
      const velocity = (celebrate ? 11 : 6) * (0.3 + this.random());
      this.put(kart.x, celebrate ? 1.9 : 0.53, kart.z, Math.sin(theta) * velocity, this.random() * 5.6,
        Math.cos(theta) * velocity, (celebrate ? 1.1 : 0.42) + this.random() * 0.55,
        i % 4 === 1 && celebrate ? this.colors.violet : color, celebrate ? 0.14 : 0.092);
    }
  }

  step(karts, dt) {
    this.frame++;
    if (this.frame % 3 === 0) {
      for (const kart of karts) {
        if (kart.speed < 6) continue;
        const boosting = kart.boost > 0;
        const sliding = kart.drift;
        const handling = kart.handling > 0;
        if (!boosting && !sliding && !handling && kart.loc.onRoad && !kart.brake) continue;
        const color = boosting ? this.colors.blue : sliding || handling ? this.colors.violet
          : kart.brake ? this.colors.spark : this.colors.dust;
        const fx = Math.sin(kart.yaw);
        const fz = -Math.cos(kart.yaw);
        for (const side of [-1, 1]) {
          const width = boosting ? 0.42 : handling ? 1.12 : 0.9;
          const x = kart.x - fx * 1.27 - fz * side * width;
          const z = kart.z - fz * 1.27 + fx * side * width;
          this.put(x, boosting ? 0.46 : 0.15, z,
            -fx * (boosting ? 12 : 3) + (this.random() - 0.5) * 2.3, 0.7 + this.random(),
            -fz * (boosting ? 12 : 3) + (this.random() - 0.5) * 2.3, 0.28 + this.random() * 0.28,
            color, boosting ? 0.19 : 0.104);
          if (sliding || boosting || handling) {
            const trail = this.trailPool[this.trailCursor++ % TRAIL_CAPACITY];
            Object.assign(trail, { x, z, yaw: Math.atan2(kart.vx, -kart.vz), color,
              length: kart.speed * 0.047, life: boosting ? 0.28 : handling ? 0.44 : 0.75 });
          }
        }
      }
    }
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.03, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.vy -= 4.8 * dt;
    }
    for (const p of this.trailPool) p.life -= dt;
  }

  sync() {
    let used = 0;
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      this.positions.set([p.x, p.y, p.z], used * 3);
      this.tint.set([p.color.r, p.color.g, p.color.b], used * 3);
      this.alpha[used] = p.life / p.maxLife;
      this.size[used] = p.size;
      used++;
    }
    this.geometry.setDrawRange(0, used);
    for (const attribute of Object.values(this.geometry.attributes)) attribute.needsUpdate = true;

    let trails = 0;
    for (const p of this.trailPool) {
      if (p.life <= 0) continue;
      this.transform.position.set(p.x, 0.042, p.z);
      this.transform.rotation.y = -p.yaw;
      this.transform.scale.set(0.095, 0.009, p.length);
      this.transform.updateMatrix();
      this.trails.setMatrixAt(trails, this.transform.matrix);
      this.trails.setColorAt(trails, this.color.copy(p.color).multiplyScalar(p.life * 1.2));
      trails++;
    }
    this.trails.count = trails;
    this.trails.instanceMatrix.needsUpdate = true;
    if (this.trails.instanceColor) this.trails.instanceColor.needsUpdate = true;
  }
}
