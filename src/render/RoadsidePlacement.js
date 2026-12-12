import { clamp } from '../core/math.js';

export const WALLWATCH_SHOULDER = 12.6;
export const NEON_APRON = 12.5;
const OUTWARD_STEPS = [0, 2.4, 5.5, 9];

function rectangle({ x, z, width, depth, yaw = 0 }) {
  const ux = Math.cos(yaw);
  const uz = Math.sin(yaw);
  return { x, z, ux, uz, vx: -uz, vz: ux, hw: width / 2, hd: depth / 2 };
}

function overlaps(a, b) {
  const x = b.x - a.x;
  const z = b.z - a.z;
  const bound = a.hw + a.hd + b.hw + b.hd + 0.22;
  if (Math.abs(x) > bound || Math.abs(z) > bound) return false;
  return [[a.ux, a.uz], [a.vx, a.vz], [b.ux, b.uz], [b.vx, b.vz]].every(([nx, nz]) => {
    const radius = (r) => r.hw * Math.abs(r.ux * nx + r.uz * nz) + r.hd * Math.abs(r.vx * nx + r.vz * nz);
    return Math.abs(x * nx + z * nz) < radius(a) + radius(b) + 0.22;
  });
}

function boxDistanceSquared(x, z, hw, hd) {
  return Math.max(0, Math.abs(x) - hw) ** 2 + Math.max(0, Math.abs(z) - hd) ** 2;
}

function crossesBox(ax, az, dx, dz, hw, hd) {
  let low = 0;
  let high = 1;
  for (const [origin, step, half] of [[ax, dx, hw], [az, dz, hd]]) {
    if (Math.abs(step) < 1e-9) {
      if (Math.abs(origin) > half) return false;
      continue;
    }
    const a = (-half - origin) / step;
    const b = (half - origin) / step;
    low = Math.max(low, Math.min(a, b));
    high = Math.min(high, Math.max(a, b));
  }
  return low <= high;
}

function segmentTouches(rect, segment, clearance) {
  const { a, b, radius, minX, maxX, minZ, maxZ } = segment;
  const extentX = Math.abs(rect.ux) * rect.hw + Math.abs(rect.vx) * rect.hd + clearance;
  const extentZ = Math.abs(rect.uz) * rect.hw + Math.abs(rect.vz) * rect.hd + clearance;
  if (rect.x + extentX < minX || rect.x - extentX > maxX || rect.z + extentZ < minZ || rect.z - extentZ > maxZ) return false;
  const ax = (a.x - rect.x) * rect.ux + (a.z - rect.z) * rect.uz;
  const az = (a.x - rect.x) * rect.vx + (a.z - rect.z) * rect.vz;
  const bx = (b.x - rect.x) * rect.ux + (b.z - rect.z) * rect.uz;
  const bz = (b.x - rect.x) * rect.vx + (b.z - rect.z) * rect.vz;
  const { hw, hd } = rect;
  const range = (radius + clearance) ** 2;
  if (boxDistanceSquared(ax, az, hw, hd) <= range || boxDistanceSquared(bx, bz, hw, hd) <= range) return true;
  const dx = bx - ax;
  const dz = bz - az;
  if (crossesBox(ax, az, dx, dz, hw, hd)) return true;
  const squared = dx * dx + dz * dz;
  if (squared < 1e-12) return false;
  for (const x of [-hw, hw]) {
    for (const z of [-hd, hd]) {
      const t = clamp(((x - ax) * dx + (z - az) * dz) / squared, 0, 1);
      if ((ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2 <= range) return true;
    }
  }
  return false;
}

export function protectedHalfWidth(track, s) {
  if (track.course.id === 'wallwatch') return WALLWATCH_SHOULDER;
  if (track.course.id === 'neon') {
    const zone = track.district(s).key;
    if (zone === 'tunnel' || zone === 'sky') return track.halfWidth(s) + 1.38;
    return NEON_APRON;
  }
  return track.halfWidth(s) + 1.26;
}

export function containsPoint(polygon, x, z) {
  let inside = false;
  for (let i = 0, previous = polygon.length - 1; i < polygon.length; previous = i++) {
    const [ax, az] = polygon[previous];
    const [bx, bz] = polygon[i];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
}

export class RoadsidePlacement {
  constructor(track) {
    this.track = track;
    this.occupied = [];
    this.placed = [];
    // A capsule per sampled edge covers bends, changing widths, and the start/finish seam.
    this.corridor = track.points.map((a, index) => {
      const b = track.points[(index + 1) % track.count];
      const radius = Math.max(protectedHalfWidth(track, a.s), protectedHalfWidth(track, b.s));
      return {
        a, b, radius,
        minX: Math.min(a.x, b.x) - radius, maxX: Math.max(a.x, b.x) + radius,
        minZ: Math.min(a.z, b.z) - radius, maxZ: Math.max(a.z, b.z) + radius,
      };
    });
  }

  reserve(footprint) {
    this.occupied.push(rectangle(footprint));
  }

  clearsRoad(footprint, clearance = 0.20) {
    const rect = rectangle(footprint);
    return !this.corridor.some((segment) => segmentTouches(rect, segment, clearance));
  }

  clearsPolygon(polygon, clearance = 0.20) {
    const xs = polygon.map(([x]) => x);
    const zs = polygon.map(([, z]) => z);
    const limits = [Math.min(...xs) - clearance, Math.max(...xs) + clearance,
      Math.min(...zs) - clearance, Math.max(...zs) + clearance];
    const edges = polygon.map(([ax, az], index) => {
      const [bx, bz] = polygon[(index + 1) % polygon.length];
      return rectangle({ x: (ax + bx) / 2, z: (az + bz) / 2, width: Math.hypot(bx - ax, bz - az),
        depth: 0, yaw: Math.atan2(bz - az, bx - ax) });
    });
    return !this.corridor.some((segment) => {
      const { a, b, minX, maxX, minZ, maxZ } = segment;
      if (limits[0] > maxX || limits[1] < minX || limits[2] > maxZ || limits[3] < minZ) return false;
      return containsPoint(polygon, a.x, a.z) || containsPoint(polygon, b.x, b.z)
        || edges.some((edge) => segmentTouches(edge, segment, clearance));
    });
  }

  keep(footprint) {
    const rect = rectangle(footprint);
    if (this.occupied.some((other) => overlaps(other, rect)) || !this.clearsRoad(footprint)) return false;
    this.occupied.push(rect);
    this.placed.push(footprint);
    return true;
  }

  alongside(s, lateral, width, depth, { turn = 0, offsets = OUTWARD_STEPS } = {}) {
    const sign = Math.sign(lateral) || 1;
    for (const offset of offsets) {
      const pose = this.track.pose(s, lateral + sign * offset);
      const footprint = { ...pose, width, depth, yaw: pose.yaw + turn };
      if (this.keep(footprint)) return footprint;
    }
    return null;
  }
}
