import { HALF_WIDTH } from '../config.js';
import { angleDelta, clamp, lerp, wrap } from '../core/math.js';
import { PINGFENG_COURSE } from './pingfeng.js';
import { WALLWATCH_DISTRICTS, WALLWATCH_POINTS } from './wallwatch.js';

// 顺时针的街区环线。赛道坐标以米为单位，驾驶使用同一水平面。
const POINTS = [
  [-132, 15], [-100, 15], [-60, 15], [-12, 15], [30, 15],
  [51, 6], [69, 5], [88, 20], [109, 21], [133, 2],
  [145, -26], [145, -73], [133, -111], [108, -125], [83, -114],
  [77, -91], [84, -72], [66, -54], [30, -52], [-22, -52],
  [-83, -56], [-128, -57], [-158, -43], [-165, -17], [-154, 6],
];

const DISTRICTS = [
  { key: 'garage', title: '地下竞速基地', label: 'START GRID', color: '#4beeff', node: 0, fog: '#0a1124' },
  { key: 'market', title: '霓虹商业街', label: 'NOVA AVENUE', color: '#ff49a7', node: 1, fog: '#1c102c' },
  { key: 'tunnel', title: '数据流隧道', label: 'DATA TRANSIT', color: '#7d93ff', node: 4, fog: '#0c1230' },
  { key: 'port', title: '机械工业港', label: 'MECH DOCK', color: '#ffae45', node: 9, fog: '#211523' },
  { key: 'core', title: '能源核心区', label: 'PULSE REACTOR', color: '#a768ff', node: 12, fog: '#1c1037' },
  { key: 'sky', title: '空中都市高架', label: 'SKY VIADUCT', color: '#71f2ff', node: 17, fog: '#101b35' },
  { key: 'sprint', title: '终点冲刺街区', label: 'FINAL STRAIGHT', color: '#f350a7', node: 21, fog: '#151229' },
];

const GATE_NODES = [0, 2, 4, 9, 11, 12, 16, 21];

export const COURSES = Object.freeze({
  wallwatch: {
    id: 'wallwatch', title: '希干西纳', event: '进击的巨人 · 希干西纳', brand: 'WALLWATCH GP',
    heading: ['Attack', 'on Titan'], name: '希干西纳', subtitle: '进击的巨人',
    color: '#e9bd70', points: WALLWATCH_POINTS, districts: WALLWATCH_DISTRICTS,
    gateNodes: [0, 8, 20, 30, 40, 54, 84], continuousRails: true,
    // 三个固定问号箱位置；改 at（赛道比例）或 s（米）即可调整。
    itemRows: [{ at: 0.16, count: 5 }, { at: 0.47, count: 5 }, { at: 0.77, count: 5 }],
  },
  neon: {
    id: 'neon', title: '零号街区', event: '零号街区环线', brand: 'DISTRICT ZERO GP',
    heading: ['NEON', 'RUSH'], name: '霓虹疾驰', subtitle: '零号街区',
    color: '#72f4ff', points: POINTS, districts: DISTRICTS, gateNodes: GATE_NODES,
    itemRows: [{ at: 0.14, count: 5 }, { at: 0.45, count: 5 }, { at: 0.74, count: 5 }],
  },
  pingfeng: {
    id: 'pingfeng', title: '屏峰环线', event: '纸艺校园 · 示意地图', brand: 'PINGFENG CAMPUS GP',
    heading: ['PAPER', 'KART'], name: '屏峰纸艺竞速', subtitle: '屏峰环线',
    color: '#c4dba6', points: PINGFENG_COURSE.plan,
    districts: PINGFENG_COURSE.districts.map(({ name, en, ...district }) =>
      ({ ...district, title: name, label: en.toUpperCase(), fog: '#d5cfaf' })),
    checkpoints: PINGFENG_COURSE.checkpoints, variableWidth: true, continuousRails: true,
    roadsideProps: false,
    itemRows: [{ at: 0.13, count: 5 }, { at: 0.43, count: 5 }, { at: 0.72, count: 5 }],
  },
});

function paperCurve(a, b, c, d, t) {
  const component = (axis) => {
    const [p0, p1, p2, p3] = [a[axis], b[axis], c[axis], d[axis]];
    return p1 + 0.5 * ((p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
      + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  };
  return { x: component(0), z: component(1) };
}

// Catmull–Rom 插值的参数间隔按弦长的平方根计算，减少长短相邻段过冲。
function curvePoint(a, b, c, d, t) {
  const ab = Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]));
  const bc = Math.sqrt(Math.hypot(c[0] - b[0], c[1] - b[1]));
  const cd = Math.sqrt(Math.hypot(d[0] - c[0], d[1] - c[1]));
  const component = (axis) => {
    const start = b[axis];
    const end = c[axis];
    const m0 = bc * ((start - a[axis]) / ab - (end - a[axis]) / (ab + bc) + (end - start) / bc);
    const m1 = bc * ((end - start) / bc - (d[axis] - start) / (bc + cd) + (d[axis] - end) / cd);
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * start + (t3 - 2 * t2 + t) * m0
      + (-2 * t3 + 3 * t2) * end + (t3 - t2) * m1;
  };
  return { x: component(0), z: component(1) };
}

export class Track {
  constructor(course = COURSES.neon) {
    this.course = course;
    const { points, districts, checkpoints, gateNodes, variableWidth } = course;
    const interpolate = variableWidth ? paperCurve : curvePoint;
    const resolution = variableWidth ? 24 : 42;
    const dense = [];
    const nodeDistances = [];
    let length = 0;
    for (let i = 0; i <= points.length; i++) {
      const neighbours = [-1, 0, 1, 2].map((offset) => points[wrap(i + offset, points.length)]);
      for (let j = 0; j < (i === points.length ? 1 : resolution); j++) {
        const point = interpolate(...neighbours, j / resolution);
        const last = dense.at(-1);
        if (last) length += Math.hypot(point.x - last.x, point.z - last.z);
        dense.push({ ...point, s: length });
        if (j === 0) nodeDistances.push(length);
      }
    }
    this.length = length;
    this.count = Math.ceil(length / 1.1);
    this.spacing = length / this.count;
    this.points = [];
    let cursor = 0;
    for (let i = 0; i < this.count; i++) {
      const s = i * this.spacing;
      while (dense[cursor + 1].s < s) cursor++;
      const a = dense[cursor];
      const b = dense[cursor + 1];
      const t = (s - a.s) / (b.s - a.s);
      this.points.push({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), s });
    }
    for (const [i, point] of this.points.entries()) {
      const a = this.points[wrap(i - 1, this.count)];
      const b = this.points[(i + 1) % this.count];
      point.yaw = Math.atan2(b.x - a.x, a.z - b.z);
    }
    this.districts = districts.map((region, i) => ({
      ...region, start: nodeDistances[region.node],
      end: i === districts.length - 1 ? length : nodeDistances[districts[i + 1].node],
    }));
    const gateDistances = checkpoints?.map((fraction) => fraction * length) ?? gateNodes.map((node) => nodeDistances[node]);
    this.gates = gateDistances.map((s) => ({ ...this.pose(s), halfWidth: this.halfWidth(s) }));
  }

  distanceAhead(from, to) {
    return wrap(to - from, this.length);
  }

  signedDistance(from, to) {
    return wrap(to - from + this.length / 2, this.length) - this.length / 2;
  }

  pose(s, offset = 0) {
    s = wrap(s, this.length);
    const index = Math.min(this.count - 1, Math.floor(s / this.spacing));
    const a = this.points[index];
    const b = this.points[(index + 1) % this.count];
    const t = (s - a.s) / this.spacing;
    const yaw = a.yaw + angleDelta(b.yaw, a.yaw) * t;
    const fx = Math.sin(yaw);
    const fz = -Math.cos(yaw);
    return {
      x: lerp(a.x, b.x, t) - fz * offset, z: lerp(a.z, b.z, t) + fx * offset,
      yaw, fx, fz, rx: -fz, rz: fx, s, index,
    };
  }

  curvature(s) {
    return angleDelta(this.pose(s + 3).yaw, this.pose(s - 3).yaw) / 6;
  }

  district(s) {
    s = wrap(s, this.length);
    return this.districts.find((zone) => s < zone.end) ?? this.districts.at(-1);
  }

  halfWidth(s) {
    if (!this.course.variableWidth) return HALF_WIDTH;
    const distance = wrap(s, this.length);
    const index = this.districts.findIndex((zone) => distance < zone.end);
    const zone = this.districts[index];
    const previous = this.districts[wrap(index - 1, this.districts.length)];
    const t = clamp((distance - zone.start) / 15, 0, 1);
    return lerp(previous.width, zone.width, t * t * (3 - 2 * t)) / 2;
  }

  project(x, z, hint = null) {
    const local = hint !== null;
    const begin = local ? hint - 17 : 0;
    const end = local ? hint + 18 : this.count;
    let bestDistance = Infinity;
    let bestIndex = 0;
    let bestT = 0;
    for (let i = begin; i < end; i++) {
      const index = wrap(i, this.count);
      const a = this.points[index];
      const b = this.points[(index + 1) % this.count];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
      const distance = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
        bestT = t;
      }
    }
    const pose = this.pose((bestIndex + bestT) * this.spacing);
    const lateral = (x - pose.x) * pose.rx + (z - pose.z) * pose.rz;
    return { ...pose, lateral, distance: Math.sqrt(bestDistance), onRoad: bestDistance <= this.halfWidth(pose.s) ** 2 };
  }

  railing(s, side) {
    if (this.course.continuousRails) return true;
    const { key, start, end } = this.district(s);
    if (key === 'tunnel' || key === 'sky') return true;
    if (key === 'core') return side < 0 || (s > start + 11 && s < end - 14);
    if (key === 'port') return side === 1;
    return false;
  }
}
