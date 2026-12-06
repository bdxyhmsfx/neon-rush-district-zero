import { angleDelta, clamp, damp } from '../core/math.js';
import { COAST, steeringRate } from './physics.js';

export const DEMO_PROFILE = { top: 29, grip: 15, brake: 12, look: 0.35, lane: -0.4, pass: 3.8, drift: 2 };

export function targetSpeed(track, s, profile) {
  let speed = profile.top;
  for (let distance = 2; distance < 42; distance += 4) {
    const curve = Math.abs(track.curvature(s + distance));
    const cornerSpeed = Math.sqrt(profile.grip / Math.max(curve, 0.001));
    speed = Math.min(speed, Math.sqrt(cornerSpeed ** 2 + 2 * profile.brake * Math.max(0, distance - 3)));
  }
  return Math.max(10, speed);
}

export class AIController {
  constructor(profile) {
    this.profile = profile;
    this.lane = profile.lane;
    this.passLane = profile.lane;
    this.passTime = 0;
    this.cooldown = 0;
    this.driftTime = 0;
    this.state = 'FOLLOW_TRACK';
  }

  control(kart, karts, track, dt) {
    if (kart.progress.finished !== null) {
      this.state = 'FINISHED';
      return COAST;
    }
    const profile = this.profile;
    const { s, lateral, onRoad, yaw } = kart.loc;
    const halfWidth = track.halfWidth(s);
    const turn = Math.abs(track.curvature(s + 7));
    let speed = targetSpeed(track, s, profile);
    this.state = speed < profile.top - 1 ? 'APPROACH_CORNER' : 'FOLLOW_TRACK';
    if (turn > 0.023) this.state = 'CORNERING';
    else if (kart.speed < speed - 2) this.state = 'ACCELERATE';

    this.passTime = Math.max(0, this.passTime - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    let leader = null;
    let gap = 18;
    const traffic = karts.filter((other) => other !== kart && other.progress.finished === null);
    for (const other of traffic) {
      const distance = track.signedDistance(s, other.loc.s);
      if (distance > 0 && distance < gap && Math.abs(other.loc.lateral - lateral) < 2.65
          && (other.speed < speed + 0.75 || distance < 4)) {
        leader = other;
        gap = distance;
      }
    }
    if (leader && onRoad && turn < 0.046 && this.cooldown === 0 && this.passTime === 0) {
      const side = lateral <= leader.loc.lateral ? -1 : 1;
      for (const direction of [side, -side]) {
        const laneLimit = halfWidth - 2.2;
        const lane = clamp(leader.loc.lateral + direction * 3.45, -laneLimit, laneLimit);
        const blocked = traffic.some((other) => {
          const distance = track.signedDistance(s, other.loc.s);
          return distance > -4 && distance < 17 && Math.abs(other.loc.lateral - lane) < 2.7;
        });
        if (!blocked) {
          this.passLane = lane;
          this.passTime = 1.6 + profile.pass * 0.22;
          this.cooldown = this.passTime + 0.75;
          break;
        }
      }
    }
    this.lane = damp(this.lane, this.passTime > 0 ? this.passLane : profile.lane, 1.9, dt);
    if (this.passTime > 0) this.state = 'OVERTAKE';
    if (leader && (gap < 7 || this.passTime === 0)) {
      speed = Math.min(speed, Math.max(5, leader.speed + (gap - 4.3) * 1.35));
      if (gap < 7) this.state = 'AVOID_COLLISION';
    }

    const recovering = !onRoad || Math.abs(angleDelta(yaw, kart.yaw)) > 1.35;
    if (recovering) {
      speed = Math.min(speed, 9);
      this.state = 'RECOVER';
    }
    const look = 5.8 + kart.speed * profile.look;
    const target = track.pose(s + look, recovering ? 0 : this.lane);
    const direction = Math.atan2(target.x - kart.x, kart.z - target.z);
    const error = angleDelta(direction, kart.yaw);
    const rate = Math.max(0.65, steeringRate(kart.forward));
    const curvature = 2 * Math.sin(error) / Math.max(4, Math.hypot(target.x - kart.x, target.z - kart.z));
    const steer = clamp(curvature * kart.speed / rate + error * 0.75 - kart.slip * 0.45, -1, 1);

    const driftZone = track.district(s).key === 'core' || track.district(s).key === 'tunnel';
    const mayStart = profile.drift && !recovering && !leader && driftZone && turn > 0.026
      && turn < 0.071 && kart.speed > 16 && Math.abs(lateral) < 2.7 && kart.cooldown === 0;
    const drift = kart.drift
      ? this.driftTime < (profile.drift === 2 ? 1.55 : 1.15) && Math.abs(lateral) < halfWidth - 2
      : Boolean(mayStart && Math.abs(steer) > 0.22);
    this.driftTime = drift ? this.driftTime + dt : 0;
    return {
      steer, drift,
      throttle: clamp((speed - kart.forward + 0.55) * 0.34, 0, 1),
      brake: clamp((kart.forward - speed - 0.85) * 0.25, 0, 1),
    };
  }
}
