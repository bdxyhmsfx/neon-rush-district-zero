export const TAU = 2 * Math.PI;
export const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
export const wrap = (value, period) => ((value % period) + period) % period;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (value, goal, rate, dt) => lerp(value, goal, 1 - Math.exp(-rate * dt));
export const angleDelta = (target, heading) => wrap(target - heading + Math.PI, TAU) - Math.PI;
export const moveToward = (value, goal, maxDelta) => value + clamp(goal - value, -maxDelta, maxDelta);

export function seededRandom(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
