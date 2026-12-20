import { HALF_WIDTH, LAPS } from '../config.js';
import { clamp } from '../core/math.js';

// 车辆在检测门附近被挤出路肩时，允许回到路面后补记刚错过的门。
// 补记要求此前确实接近过这扇门，并且补记点必须在下一扇门之前，
// 避免一次传送 / 抄近道同时刷过多个检查点。
const GATE_RECOVERY = 18;

export function createProgress(spawn) {
  return { started: false, laps: 0, next: 0, verified: spawn, safe: spawn,
    lapStart: null, best: null, lapTimes: [], finished: null };
}

// 对一个物理更新内的运动线段求交，同时检查穿越方向及检测门的宽度。
export function crossingFraction(gate, x0, z0, x1, z1) {
  const before = (x0 - gate.x) * gate.fx + (z0 - gate.z) * gate.fz;
  const after = (x1 - gate.x) * gate.fx + (z1 - gate.z) * gate.fz;
  if (before >= 0 || after < 0) return null;
  const fraction = -before / (after - before);
  const x = x0 + (x1 - x0) * fraction;
  const z = z0 + (z1 - z0) * fraction;
  const lateral = (x - gate.x) * gate.rx + (z - gate.z) * gate.rz;
  return Math.abs(lateral) <= (gate.halfWidth ?? HALF_WIDTH) ? fraction : null;
}

export function updateProgress(kart, track, tickStart, dt) {
  const progress = kart.progress;
  if (progress.finished !== null) return null;
  const gates = track.gates;
  const gateIndex = progress.next;
  const gate = gates[gateIndex];
  const lapBase = progress.laps * track.length;
  const lower = !progress.started ? -20
    : lapBase + gates[gateIndex === 0 ? gates.length - 1 : gateIndex - 1].s;
  const upper = lapBase + (progress.started && gateIndex === 0 ? track.length : gate.s);
  const middle = (lower + upper) / 2;
  const candidate = middle + track.signedDistance(middle, kart.loc.s);
  // 即使此刻在路肩外，也继续记录已行驶到的位置：恢复路面后排名不会停在旧值。
  if (candidate >= lower - 4 && candidate <= upper + 3 && candidate <= progress.verified + 5) {
    progress.verified = clamp(candidate, lower, upper);
    progress.safe = Math.min(progress.verified, upper - 2);
  }
  const ready = progress.verified >= upper - 4;
  const crossed = ready ? crossingFraction(gate, kart.prevX, kart.prevZ, kart.x, kart.z) : null;
  // 正常过门用线段插值时刻。若在门附近驶出路面、回到路面时已经越过门线，
  // 只要此前确实接近过这扇门、且还没到下一扇门，就把门补记为当前帧通过。
  const nextGate = gateIndex === gates.length - 1
    ? lapBase + track.length
    : gateIndex === 0
      ? (progress.started ? lapBase + track.length : 0) + gates[1].s
      : lapBase + gates[gateIndex + 1].s;
  let recovered = false;
  if (crossed === null && kart.loc.onRoad && candidate > upper) {
    const beforeNextGate = candidate < nextGate - 1.5;
    const nearGate = !progress.started || progress.verified >= upper - GATE_RECOVERY - 4;
    recovered = beforeNextGate && nearGate;
  }
  if (crossed === null && !recovered) return null;

  const time = crossed === null ? tickStart : tickStart + crossed * dt;
  // 补记时车辆已越过门线一段距离；把已验证距离同步到当前位置，否则下一扇门仍会卡住。
  progress.verified = crossed === null ? clamp(candidate, upper, nextGate - 1.5) : upper;
  progress.safe = upper + 1.5;
  progress.next = (progress.next + 1) % track.gates.length;
  if (gate !== track.gates[0]) return { type: 'gate' };
  if (!progress.started) {
    progress.started = true;
    progress.lapStart = time;
    return { type: 'gate' };
  }
  const lapTime = time - progress.lapStart;
  progress.lapTimes.push(lapTime);
  progress.best = Math.min(progress.best ?? Infinity, lapTime);
  progress.lapStart = time;
  progress.laps++;
  if (progress.laps === LAPS) {
    progress.finished = time;
    return { type: 'finish', time };
  }
  return { type: 'lap', lap: progress.laps + 1 };
}

export function rankKarts(karts, gateCount = 8) {
  return [...karts].sort((a, b) => {
    const pa = a.progress;
    const pb = b.progress;
    if (pa.finished !== null || pb.finished !== null) {
      return (pa.finished ?? Infinity) - (pb.finished ?? Infinity) || a.index - b.index;
    }
    return pb.laps - pa.laps || sector(pb, gateCount) - sector(pa, gateCount)
      || pb.verified - pa.verified || a.index - b.index;
  });
}

function sector(progress, gateCount) {
  if (!progress.started) return -1;
  return (progress.next + gateCount - 1) % gateCount;
}
