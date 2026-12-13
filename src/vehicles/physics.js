import { BOOST_LEVELS, DRIVE } from '../config.js';
import { clamp, damp, moveToward } from '../core/math.js';

export const COAST = Object.freeze({ throttle: 0, brake: 0, steer: 0, drift: false });

export function boostLevel(charge) {
  return BOOST_LEVELS.filter((level) => charge + 1e-8 >= level.min).length;
}

export function resetMotion(kart, pose) {
  Object.assign(kart, {
    x: pose.x, z: pose.z, prevX: pose.x, prevZ: pose.z, yaw: pose.yaw,
    vx: 0, vz: 0, speed: 0, forward: 0, slip: 0, steering: 0, brake: false,
    drift: false, hold: 0, charge: 0, driftLocked: false, cooldown: 0, grip: DRIVE.normalGrip,
    boost: 0, boostLength: 0, stuck: 0, impact: 0, resetFlash: 0.55, wallContact: false, scraped: false,
    slow: 0, slowFactor: 1, slowSource: -1,
    shield: 0, emp: 0, handling: 0, spin: 0, hook: 0, hookTarget: -1, draft: 1, drag: 1,
  });
}

export function steeringRate(forward) {
  const speed = Math.abs(forward);
  return Math.min(speed / 6, 1) * (2.02 - Math.min(speed / DRIVE.boostSpeed, 1) * 0.61);
}

export function drive(kart, control, dt, driftingAllowed) {
  kart.prevX = kart.x;
  kart.prevZ = kart.z;
  kart.cooldown = Math.max(0, kart.cooldown - dt);
  kart.boost = Math.max(0, kart.boost - dt);
  kart.slow = Math.max(0, kart.slow - dt);
  kart.emp = Math.max(0, kart.emp - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.handling = Math.max(0, kart.handling - dt);
  kart.spin = Math.max(0, kart.spin - dt);
  kart.hook = Math.max(0, kart.hook - dt);
  if (kart.hook === 0) kart.hookTarget = -1;
  if (kart.slow === 0) {
    kart.slowFactor = 1;
    kart.slowSource = -1;
  }
  kart.impact = Math.max(0, kart.impact - dt);
  kart.resetFlash = Math.max(0, kart.resetFlash - dt);
  kart.scraped = false;
  if (!control.drift) kart.driftLocked = false;
  const onRoad = kart.loc.onRoad;
  kart.steering = damp(kart.steering, control.steer, 15, dt);
  if (driftingAllowed && onRoad && control.drift && Math.abs(control.steer) > 0.16
      && kart.forward >= DRIVE.driftMinSpeed && kart.cooldown === 0
      && kart.emp <= 0
      && !kart.drift && !kart.driftLocked) {
    kart.drift = true;
    kart.hold = 0;
    kart.charge = 0;
  }
  if (kart.drift) kart.hold += dt;

  // 转动车身时，车速向量保留惯性。横向摩擦在车身坐标中逐步消除侧滑。
  kart.yaw += kart.steering * steeringRate(kart.forward) * Math.sign(kart.forward)
    * (kart.drift ? 1.22 : 1) * (kart.handling > 0 ? 1.2 : 1) * dt;
  // 地雷不是完全眩晕：车头会左右摆，玩家仍能救车。
  if (kart.spin > 0) kart.yaw += Math.sin((1.4 - kart.spin) * 22 + kart.index) * 1.1 * dt;
  const fx = Math.sin(kart.yaw);
  const fz = -Math.cos(kart.yaw);
  let forward = kart.vx * fx + kart.vz * fz;
  let lateral = kart.vx * -fz + kart.vz * fx;
  const gripScale = kart.handling > 0 ? 1.4 : 1;
  const availableGrip = (kart.drift ? DRIVE.driftGrip : (onRoad ? DRIVE.normalGrip : 8)) * gripScale;
  kart.grip = damp(kart.grip, availableGrip, kart.drift ? 19 : 13, dt);
  lateral *= Math.exp(-kart.grip * dt);
  const slowFactor = kart.slow > 0 ? kart.slowFactor : 1;
  const top = (onRoad ? (kart.boost > 0 ? DRIVE.boostSpeed : DRIVE.topSpeed) : DRIVE.offRoadSpeed) * slowFactor;
  kart.brake = control.brake > 0;
  if (control.brake > 0) {
    forward = forward > 0
      ? Math.max(0, forward - DRIVE.braking * control.brake * dt)
      : Math.max(-DRIVE.reverseSpeed, forward - 8 * control.brake * dt);
  } else if (control.throttle > 0 || kart.boost > 0) {
    const acceleration = (kart.boost > 0
      ? DRIVE.boostAcceleration : DRIVE.acceleration * control.throttle * (kart.drift ? 0.82 : 1))
      * slowFactor * (kart.draft ?? 1);
    if (forward < top) forward = Math.min(top, forward + acceleration * dt);
  } else {
    forward = moveToward(forward, 0, DRIVE.coast * (kart.drag ?? 1) * dt);
  }
  if (forward > top) forward = Math.max(top, forward - (onRoad ? 13 : 23) * dt);
  kart.vx = forward * fx - lateral * fz;
  kart.vz = forward * fz + lateral * fx;
  kart.forward = forward;
  kart.speed = Math.hypot(kart.vx, kart.vz);
  kart.slip = Math.atan2(lateral, Math.max(0.01, forward));
  kart.x += kart.vx * dt;
  kart.z += kart.vz * dt;
  kart.stuck = control.throttle > 0.5 && kart.speed < 1.1 ? kart.stuck + dt : 0;
}

export function settleDrift(kart, control, dt, invalid) {
  if (!kart.drift) return 0;
  if (!invalid && kart.forward >= DRIVE.driftMinSpeed && Math.abs(kart.slip) >= DRIVE.driftMinSlip
      && Math.abs(control.steer) > 0.12 && control.drift) {
    kart.charge += dt * (kart.handling > 0 ? 1.5 : 1);
  }
  if (!invalid && control.drift && kart.hold < DRIVE.driftLimit - 1e-8
      && kart.forward >= DRIVE.driftMinSpeed - 1.5) return 0;

  const level = invalid ? 0 : boostLevel(kart.charge);
  if (level > 0) {
    kart.stats.drifts++;
    kart.stats.driftTime += kart.charge;
    kart.stats.boosts++;
    kart.boostLength = BOOST_LEVELS[level - 1].duration;
    kart.boost = Math.max(kart.boost, kart.boostLength);
  }
  kart.drift = false;
  kart.driftLocked = control.drift;
  kart.cooldown = DRIVE.driftCooldown;
  kart.charge = 0;
  return level;
}

export function slowOnImpact(kart, ratio, hard) {
  kart.vx *= ratio;
  kart.vz *= ratio;
  kart.forward *= ratio;
  kart.speed *= ratio;
  kart.scraped ||= hard;
}
