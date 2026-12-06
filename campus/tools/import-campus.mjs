#!/usr/bin/env node
// Build-time import of the Pingfeng campus snapshot.
// The game never fetches the campus service at runtime; this script converts
// the checked-in JSON snapshot into a plain ES module.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const sourceDir = path.join(root, 'data', 'source');

const read = (name) => JSON.parse(fs.readFileSync(path.join(sourceDir, name), 'utf8'));
const campuses = read('campuses.json');
const buildingsRaw = read('buildings.json');
const boundsRaw = read('bounds.json');
const labelsRaw = read('label3d.json');
const routesRaw = read('routes.json');

const CAMPUS_ID = 459599;
const SCALE = 0.42;
const SNAPSHOT_DATE = '2026-12-06';
const CENTER = routesRaw.center;

const mPerLon = 111320 * Math.cos((CENTER.lat * Math.PI) / 180);
const mPerLat = 110540;
const toLocal = (lon, lat) => ({
  x: (lon - CENTER.lon) * mPerLon,
  z: (lat - CENTER.lat) * mPerLat,
});

const campus = campuses.result.find((c) => c.id === CAMPUS_ID);
if (!campus) throw new Error('Pingfeng campus not in snapshot');

const buildings = buildingsRaw.result.filter((b) => b.campusId === CAMPUS_ID);
const bounds = boundsRaw.result
  .filter((b) => b.bound && Array.isArray(b.bound.points) && b.bound.points.length >= 3)
  .map((b) => {
    const pts = b.bound.points.map((p) => toLocal(p.x, p.y));
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cz = pts.reduce((s, p) => s + p.z, 0) / pts.length;
    return { id: b.id, parentId: b.parentId, pts, cx, cz };
  })
  .filter((b) => Math.hypot(b.cx, b.cz) < 2000);

const boundsById = new Map(bounds.map((b) => [b.id, b]));

const LANDMARK_IDS = new Set([459740, 459728, 459749, 459796, 464387, 459815, 459741, 459729, 459745]);
const TYPE_DEFAULTS = {
  DORMITORY: { floors: 6, color: '#e7c9a9', roof: '#a34a3a', kind: 'dorm' },
  TECH: { floors: 5, color: '#d9cbb2', roof: '#6d7370', kind: 'teach' },
  BGL: { floors: 4, color: '#e9dfc8', roof: '#8a5a44', kind: 'public' },
  OTHER: { floors: 2, color: '#d8d2c2', roof: '#7b7468', kind: 'facility' },
  SCENERY: { floors: 1, color: '#cbd3bd', roof: '#7f8a6a', kind: 'scenery' },
};

const palette = ['#e7c9a9', '#d9cbb2', '#e9dfc8', '#d7b7a0', '#cfd8cd', '#e4d6b8'];
const roofPalette = ['#a34a3a', '#6d7370', '#8a5a44', '#4f7c78', '#9b6b3f'];

function simplify(points, tolerance) {
  if (points.length <= 4) return points;
  const sqTol = tolerance * tolerance;
  const sqSegDist = (p, a, b) => {
    let x = a.x, z = a.z;
    let dx = b.x - x, dz = b.z - z;
    if (dx !== 0 || dz !== 0) {
      const t = ((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz);
      if (t > 1) { x = b.x; z = b.z; }
      else if (t > 0) { x += dx * t; z += dz * t; }
    }
    dx = p.x - x; dz = p.z - z;
    return dx * dx + dz * dz;
  };
  const sqDistToPoly = (p, first, last) => {
    let min = Infinity;
    for (let i = first; i < last; i++) min = Math.min(min, sqSegDist(p, points[i], points[i + 1]));
    return min;
  };
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let max = 0, index = -1;
    for (let i = first + 1; i < last; i++) {
      const d = sqDistToPoly(points[i], first, last);
      if (d > max) { max = d; index = i; }
    }
    if (max > sqTol) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function normalizeRing(points) {
  const out = [];
  for (const p of points) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p.x - q.x, p.z - q.z) > 0.25) out.push(p);
  }
  if (out.length > 2) {
    const a = out[0], b = out[out.length - 1];
    if (Math.hypot(a.x - b.x, a.z - b.z) < 0.25) out.pop();
  }
  if (out.length < 3) return null;
  const area = out.reduce((s, p, i) => {
    const q = out[(i + 1) % out.length];
    return s + p.x * q.z - q.x * p.z;
  }, 0);
  return area > 0 ? out : out.reverse();
}

const specs = [];
for (const b of buildings) {
  const bound = boundsById.get(b.id);
  if (!bound) continue;
  const def = TYPE_DEFAULTS[b.placeType] || TYPE_DEFAULTS.OTHER;
  const name = b.name || b.code || '校园建筑';
  const isLandmark = LANDMARK_IDS.has(b.id) || /图书馆|体育馆|南门|家和堂|集贤廊|养贤府|博易/.test(name);
  const floorJitter = ((b.id * 7) % 3) - 1;
  const floors = Math.max(1, def.floors + (b.placeType === 'DORMITORY' ? floorJitter : 0));
  const height = floors * (b.placeType === 'DORMITORY' ? 3.0 : 3.6);
  const hasPhoto = b.imageURL && !b.imageURL.includes('default.jpg');
  const evidence = isLandmark ? (hasPhoto ? 'A' : 'B') : hasPhoto ? 'B' : 'C';
  const confidence = isLandmark ? 'high' : hasPhoto ? 'medium' : 'low';
  specs.push({
    sourceId: b.id,
    sourceName: name,
    sourceType: b.placeType || 'OTHER',
    sourceCampusId: CAMPUS_ID,
    sourceSnapshotDate: SNAPSHOT_DATE,
    x: +(bound.cx * SCALE).toFixed(2),
    z: +(bound.cz * SCALE).toFixed(2),
    footprint: bound.pts.map((p) => ({ x: +(p.x * SCALE).toFixed(2), z: +(p.z * SCALE).toFixed(2) })),
    floorsEstimate: floors,
    heightEstimate: +(height * SCALE).toFixed(2),
    roofType: def.kind === 'scenery' ? 'flat' : b.placeType === 'DORMITORY' ? 'gable' : 'flat',
    massingType: def.kind,
    facadePrimaryColor: isLandmark ? '#efe3cb' : palette[b.id % palette.length],
    facadeSecondaryColor: '#b8a98f',
    roofColor: isLandmark ? '#4f7c78' : roofPalette[b.id % roofPalette.length],
    windowPattern: def.kind === 'dorm' ? 'ribbon' : 'grid',
    entranceType: isLandmark ? 'canopy' : 'simple',
    landmarkDetails: isLandmark ? ['entrance', 'label', 'roof rail'] : [],
    evidenceLevel: evidence,
    confidence,
    hasPhoto,
  });
}

// Keep only small facilities that did not match a building point as paper props.
const buildingIds = new Set(buildings.map((b) => b.id));
const extras = bounds
  .filter((b) => !buildingIds.has(b.id) && b.pts.length >= 4)
  .map((b) => ({
    sourceId: b.id,
    sourceName: b.parentId ? '附楼' : '校园设施',
    sourceType: 'FACILITY',
    x: +(b.cx * SCALE).toFixed(2),
    z: +(b.cz * SCALE).toFixed(2),
    footprint: b.pts,
    heightEstimate: 2.2,
    roofType: 'flat',
    evidenceLevel: 'D',
    confidence: 'low',
    hasPhoto: false,
  }));

// Stitch the walking route, drop duplicate joins, simplify, then resample.
const raw = [];
for (let si = routesRaw.routes.length - 1; si >= 0; si--) {
  const seg = routesRaw.routes[si];
  for (const p of (seg.path || []).slice().reverse()) {
    const q = toLocal(p.x, p.y);
    const last = raw[raw.length - 1];
    if (!last || Math.hypot(q.x - last.x, q.z - last.z) > 0.5) raw.push(q);
  }
}
const closed = [];
for (const p of raw) {
  const first = closed[0];
  if (!first || Math.hypot(p.x - first.x, p.z - first.z) > 2) closed.push(p);
}
const world = closed.map((p) => ({ x: p.x * SCALE, z: p.z * SCALE }));

// Closed centripetal Catmull-Rom (Barry-Goldman); uniform CR overshoots
// tight campus corners and folds the road back over itself.
const cr = (p0, p1, p2, p3, u) => {
  const knot = (ti, a, b) => ti + Math.pow(Math.max(1e-4, Math.hypot(b.x - a.x, b.z - a.z)), 0.5);
  const t0 = 0;
  const t1 = knot(t0, p0, p1);
  const t2 = knot(t1, p1, p2);
  const t3 = knot(t2, p2, p3);
  const t = t1 + (t2 - t1) * u;
  const mix = (a, b, ta, tb) => ({
    x: ((tb - t) / (tb - ta)) * a.x + ((t - ta) / (tb - ta)) * b.x,
    z: ((tb - t) / (tb - ta)) * a.z + ((t - ta) / (tb - ta)) * b.z,
  });
  const a1 = mix(p0, p1, t0, t1);
  const a2 = mix(p1, p2, t1, t2);
  const a3 = mix(p2, p3, t2, t3);
  const b1 = mix(a1, a2, t0, t2);
  const b2 = mix(a2, a3, t1, t3);
  return mix(b1, b2, t1, t2);
};
const dense = [];
{
  let ring = world;
  for (let pass = 0; pass < 3; pass++) {
    const next = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      next.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 });
      next.push({ x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
    }
    ring = next;
  }
  dense.push(...ring);
}
// arc-length resample at 2 m
const dists = [0];
for (let i = 1; i <= dense.length; i++) {
  const a = dense[i - 1], b = dense[i % dense.length];
  dists.push(dists[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
}
const total = dists[dists.length - 1];
const spacing = 2;
const count = Math.floor(total / spacing);
const track = [];
for (let k = 0; k < count; k++) {
  const d = k * spacing;
  let i = 1;
  while (i < dists.length && dists[i] < d) i++;
  const a = dense[(i - 1) % dense.length], b = dense[i % dense.length];
  const span = dists[i] - dists[i - 1] || 1;
  const t = (d - dists[i - 1]) / span;
  track.push({ x: +(a.x + (b.x - a.x) * t).toFixed(2), z: +(a.z + (b.z - a.z) * t).toFixed(2) });
}

// The navigation legs share service roads, which creates small out-and-back
// loops. Erase any loop that returns within 1.8 m of an earlier point so the
// race line is a simple ring rather than a figure-eight.
{
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < track.length - 15; i++) {
      for (let j = i + 15; j < Math.min(track.length, i + 200); j++) {
        if (Math.hypot(track[i].x - track[j].x, track[i].z - track[j].z) < 1.8) {
          track.splice(i + 1, j - i - 1);
          changed = true;
          break;
        }
      }
      if (changed) break;
    }
  }
}
let perimeter = 0;
for (let i = 0; i < track.length; i++) {
  const a = track[i], b = track[(i + 1) % track.length];
  perimeter += Math.hypot(b.x - a.x, b.z - a.z);
}

const vr = [
  { id: 461516, name: '屏峰校区正门', type: '360', x: 120.03480056586409, lat: 30.221918547185922 },
  { id: 461517, name: '图书馆720全景', type: '720', x: 120.03408801216824, lat: 30.225564676459683 },
  { id: 461518, name: '图书馆360全景', type: '360', x: 120.03469777994212, lat: 30.224069590194645 },
  { id: 461519, name: '体育场720全景', type: '720', x: 120.03831825665588, lat: 30.226985439860172 },
  { id: 464788, name: '屏峰体育馆', type: '360', x: 120.03919428819722, lat: 30.22590098491544 },
  { id: 464789, name: '家和堂全景', type: '360', x: 120.0406482240495, lat: 30.228751614711328 },
  { id: 464790, name: '集贤廊风光', type: '360', x: 120.04396138867799, lat: 30.22989934958035 },
  { id: 466070, name: '健行楼二楼报告厅', type: '360', x: 120.03661789561204, lat: 30.225442742681636 },
  { id: 466071, name: '理学院报告厅', type: '360', x: 120.0354419836965, lat: 30.223092065938246 },
].map((v) => {
  const p = toLocal(v.x, v.lat);
  return { ...v, x: +(p.x * SCALE).toFixed(1), z: +(p.z * SCALE).toFixed(1) };
});

const labels = labelsRaw.result.map((l) => {
  const p = toLocal(l.location.x, l.location.y);
  return { id: l.id, name: l.name, x: +(p.x * SCALE).toFixed(1), z: +(p.z * SCALE).toFixed(1) };
});

const payload = {
  meta: {
    campus: campus.name,
    campusId: CAMPUS_ID,
    center: { lon: CENTER.lon, lat: CENTER.lat },
    scale: SCALE,
    snapshotDate: SNAPSHOT_DATE,
    source: 'https://map.zjut.edu.cn/#/home?campus=459599',
    disclaimer: '基于校园地图公开数据构建的纸艺微缩模型，不是精确三维数字孪生。',
  },
  stats: {
    buildings: specs.length,
    footprints: bounds.length,
    extras: extras.length,
    vr: vr.length,
    labels: labels.length,
    routeMetersReal: Math.round(routesRaw.routes.reduce((s, r) => s + (r.distance || 0), 0)),
    trackMeters: Math.round(perimeter),
  },
  track: track,
  buildings: specs,
  extras,
  vr,
  labels,
};

const out = `// Generated by tools/import-campus.mjs. Do not edit by hand.\nexport default ${JSON.stringify(payload)};\n`;
fs.writeFileSync(path.join(root, 'src', 'data', 'campus.js'), out);
console.log(JSON.stringify(payload.stats, null, 2));
console.log('buildings with footprints:', specs.length, 'extras:', extras.length, 'track points:', track.length);
