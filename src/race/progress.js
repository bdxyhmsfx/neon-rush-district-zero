import { HALF_WIDTH, LAPS } from '../config.js';
import { clamp } from '../core/math.js';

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
  if (progress.finished !== null || !kart.loc.onRoad) return null;
  const gate = track.gates[progress.next];
  const lapBase = progress.laps * track.length;
  const lower = !progress.started ? -20
    : lapBase + track.gates[progress.next === 0 ? track.gates.length - 1 : progress.next - 1].s;
  const upper = lapBase + (progress.started && progress.next === 0 ? track.length : gate.s);
  const middle = (lower + upper) / 2;
  const candidate = middle + track.signedDistance(middle, kart.loc.s);
  if (candidate >= lower - 4 && candidate <= upper + 3 && candidate <= progress.verified + 5) {
    progress.verified = clamp(candidate, lower, upper);
    progress.safe = Math.min(progress.verified, upper - 2);
  }
  if (progress.verified < upper - 4) return null;
  const crossed = crossingFraction(gate, kart.prevX, kart.prevZ, kart.x, kart.z);
  if (crossed === null) return null;

  const time = tickStart + crossed * dt;
  progress.verified = upper;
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
