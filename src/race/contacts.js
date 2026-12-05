import { DRIVE, HALF_WIDTH } from '../config.js';
import { slowOnImpact } from '../vehicles/physics.js';

export function pushOut(a, b, radius, fixed = false) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= radius) return false;
  const nx = distance > 0.0001 ? dx / distance : Math.cos(a.yaw);
  const nz = distance > 0.0001 ? dz / distance : Math.sin(a.yaw);
  const push = (radius - distance + 0.005) * (fixed ? 1 : 0.5);
  a.x += nx * push;
  a.z += nz * push;
  if (!fixed) {
    b.x -= nx * push;
    b.z -= nz * push;
  }
  const closing = -((a.vx - (fixed ? 0 : b.vx)) * nx + (a.vz - (fixed ? 0 : b.vz)) * nz);
  if (closing > 0.6 || fixed) {
    const hard = closing > 6;
    const ratio = hard ? 0.69 : 0.94;
    slowOnImpact(a, ratio, hard);
    if (!fixed) slowOnImpact(b, ratio, hard);
  }
  return closing > 2;
}

export function railContact(kart, track) {
  const { lateral, s, rx, rz } = kart.loc;
  const side = Math.sign(lateral);
  const limit = HALF_WIDTH + 0.95 - DRIVE.radius;
  if (Math.abs(lateral) <= limit || !track.railing(s, side)) {
    kart.wallContact = false;
    return false;
  }
  const overlap = lateral - side * limit;
  kart.x -= overlap * rx;
  kart.z -= overlap * rz;
  const outward = (kart.vx * rx + kart.vz * rz) * side;
  const hit = outward > 2 && !kart.wallContact;
  if (outward > 0) {
    kart.vx -= outward * side * rx;
    kart.vz -= outward * side * rz;
    slowOnImpact(kart, hit ? 0.68 : 0.92, outward > 5 || kart.drift);
  }
  kart.wallContact = true;
  return hit;
}
