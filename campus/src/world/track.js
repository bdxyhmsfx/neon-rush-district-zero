import * as THREE from 'three';

const TAU = Math.PI * 2;

export class Track {
  constructor(points) {
    this.points = points.map((p) => new THREE.Vector2(p.x, p.z));
    this.n = this.points.length;
    this.segments = [];
    this.cum = [0];
    for (let i = 0; i < this.n; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % this.n];
      const dx = b.x - a.x;
      const dz = b.y - a.y;
      const len = Math.hypot(dx, dz);
      this.segments.push({ dx, dz, len, tx: dx / len, tz: dz / len, rx: -dz / len, rz: dx / len });
      this.cum.push(this.cum[i] + len);
    }
    this.length = this.cum[this.n];
    this.samples = this.buildSamples();
    this.checkpoints = [0.25, 0.5, 0.75].map((f) => Math.floor(this.samples.length * f));
    this.startIndex = 0;
  }

  buildSamples() {
    const spacing = 2;
    const count = Math.floor(this.length / spacing);
    const out = [];
    let seg = 0;
    for (let k = 0; k < count; k++) {
      const s = k * spacing;
      while (seg < this.n - 1 && this.cum[seg + 1] < s) seg++;
      const a = this.points[seg];
      const b = this.points[(seg + 1) % this.n];
      const t = (s - this.cum[seg]) / (this.cum[seg + 1] - this.cum[seg] || 1);
      const x = a.x + (b.x - a.x) * t;
      const z = a.y + (b.y - a.y) * t;
      const sg = this.segments[seg];
      out.push({
        x, z, s, index: k,
        tx: sg.tx, tz: sg.tz,
        rx: sg.rx, rz: sg.rz,
        curvature: 0,
      });
    }
    // Smooth curvature over a short window so AI braking is not jittery.
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 5 + out.length) % out.length];
      const b = out[(i + 5) % out.length];
      const cross = a.tx * b.tz - a.tz * b.tx;
      const dot = a.tx * b.tx + a.tz * b.tz;
      out[i].curvature = Math.atan2(cross, dot) / 10;
    }
    return out;
  }

  sampleAtS(s) {
    const n = this.samples.length;
    const f = ((s % this.length) + this.length) % this.length / this.length * n;
    const i = Math.floor(f) % n;
    const j = (i + 1) % n;
    const t = f - Math.floor(f);
    const a = this.samples[i];
    const b = this.samples[j];
    return {
      x: a.x + (b.x - a.x) * t,
      z: a.z + (b.z - a.z) * t,
      tx: a.tx, tz: a.tz, rx: a.rx, rz: a.rz,
      curvature: a.curvature,
      index: i,
    };
  }

  query(x, z, hint = 0) {
    const n = this.samples.length;
    let best = hint;
    let bestD = Infinity;
    const check = (i) => {
      const p = this.samples[(i + n) % n];
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bestD) { bestD = d; best = (i + n) % n; }
    };
    for (let o = -24; o <= 24; o++) check(hint + o);
    if (bestD > 36) {
      for (let i = 0; i < n; i += 4) check(i);
      for (let o = -4; o <= 4; o++) check(best + o);
    }
    const p = this.samples[best];
    const lateral = (x - p.x) * p.rx + (z - p.z) * p.rz;
    return { index: best, s: p.s, lateral, x: p.x, z: p.z, tx: p.tx, tz: p.tz, rx: p.rx, rz: p.rz, curvature: p.curvature };
  }

  /** Signed shortest s delta from a to b (b - a, wrapped to +/- length/2). */
  wrapDelta(a, b) {
    let d = b - a;
    while (d > this.length / 2) d -= this.length;
    while (d < -this.length / 2) d += this.length;
    return d;
  }

  roadWidthAt(s) {
    const t = ((s % this.length) + this.length) % this.length;
    const startZone = Math.min(t, this.length - t);
    if (startZone < 22) return 5.4;
    return 3.6;
  }
}

export class RoadMesh {
  constructor(track) {
    this.track = track;
    this.group = new THREE.Group();
    this.build();
  }

  ribbon(offset, width, y, material) {
    const { samples, n } = { samples: this.track.samples, n: this.track.samples.length };
    const pos = [];
    const uv = [];
    const idx = [];
    for (let i = 0; i < n; i++) {
      const p = samples[i];
      const hw = this.track.roadWidthAt(p.s) + width;
      for (const side of [-1, 1]) {
        pos.push(p.x + p.rx * hw * side + p.rx * offset, y, p.z + p.rz * hw * side + p.rz * offset);
        uv.push(side < 0 ? 0 : 1, p.s / 12);
      }
      if (i < n - 1) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    // close the last quad to sample 0
    const a = (n - 1) * 2;
    idx.push(a, a + 1, 0, a + 1, 1, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    return m;
  }

  build() {
    const roadTex = makeRoadTexture();
    roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(1, 1);
    const roadMat = new THREE.MeshToonMaterial({ color: '#655f54', map: roadTex });
    const edgeMat = new THREE.MeshToonMaterial({ color: '#2f3542' });
    const curbMat = new THREE.MeshToonMaterial({ color: '#b33b32' });
    this.group.add(this.ribbon(0, 0.3, 0.06, roadMat));
    this.group.add(this.ribbon(-0.1, 0.12, 0.09, edgeMat));
    this.group.add(this.ribbon(0.1, 0.12, 0.09, edgeMat));
    // red-white curb ticks
    const tickGeo = new THREE.BoxGeometry(1.4, 0.12, 0.55);
    const tickCount = Math.floor(this.track.length / 7);
    const ticksRed = new THREE.InstancedMesh(tickGeo, curbMat, tickCount * 2);
    const ticksCream = new THREE.InstancedMesh(tickGeo, new THREE.MeshToonMaterial({ color: '#efe3c6' }), tickCount * 2);
    let tr = 0;
    let tc = 0;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let k = 0; k < tickCount; k++) {
      const p = this.track.sampleAtS(k * 7);
      const hw = this.track.roadWidthAt(k * 7) + 0.3;
      for (const side of [-1, 1]) {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(p.tx, p.tz));
        m.compose(new THREE.Vector3(p.x + p.rx * hw * side, 0.1, p.z + p.rz * hw * side), q, new THREE.Vector3(1, 1, 1));
        if (k % 2) ticksRed.setMatrixAt(tr++, m);
        else ticksCream.setMatrixAt(tc++, m);
      }
    }
    ticksRed.count = tr;
    ticksCream.count = tc;
    ticksRed.receiveShadow = true;
    ticksCream.receiveShadow = true;
    ticksRed.frustumCulled = false;
    ticksCream.frustumCulled = false;
    this.group.add(ticksRed, ticksCream);
    this.buildStartLine();
  }

  buildStartLine() {
    const p = this.track.samples[0];
    const yaw = Math.atan2(p.tx, p.tz);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 10; c++) {
        const dark = (r + c) % 2 === 0;
        const tile = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.8), new THREE.MeshBasicMaterial({ color: dark ? '#20242c' : '#f4ead2' }));
        const along = (r - 0.5) * 0.8;
        const across = (c - 4.5) * 1.0;
        tile.position.set(p.x + p.rx * across + p.tx * along, 0.12, p.z + p.rz * across + p.tz * along);
        tile.rotation.y = yaw;
        this.group.add(tile);
      }
    }
  }
}

function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cbbfa5';
  ctx.fillRect(0, 0, 64, 256);
  ctx.strokeStyle = 'rgba(52,45,37,.18)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * 32);
    ctx.lineTo(64, i * 32 + 6);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(43,48,58,.55)';
  for (let i = 0; i < 16; i++) ctx.fillRect(30, i * 16 + 4, 3, 7);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
