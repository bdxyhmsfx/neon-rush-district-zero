import test from 'node:test';
import assert from 'node:assert/strict';
import { DRIVE, STEP } from '../../src/config.js';
import { Race, STATE } from '../../src/race/Race.js';
import { createProgress, crossingFraction, rankKarts, updateProgress } from '../../src/race/progress.js';
import { pushOut, railContact } from '../../src/race/contacts.js';
import { Track } from '../../src/track/Track.js';
import { AIController, DEMO_PROFILE, targetSpeed } from '../../src/vehicles/AIController.js';
import { boostLevel, COAST, drive, resetMotion, settleDrift } from '../../src/vehicles/physics.js';

const track = new Track();
const gas = { ...COAST, throttle: 1 };
const brake = { ...COAST, brake: 1 };

function seconds(race, duration, input = COAST) {
  for (let i = 0; i < Math.round(duration / STEP); i++) race.step(STEP, input);
}

function practiceKart() {
  const pose = track.pose(44);
  const kart = { loc: { onRoad: true }, stats: { drifts: 0, driftTime: 0, boosts: 0 } };
  resetMotion(kart, pose);
  kart.resetFlash = 0;
  return kart;
}

test('closed course has eight ordered gates and consistent lane projection', () => {
  assert.ok(track.length >= 650 && track.length <= 850);
  assert.deepEqual(track.pose(0), track.pose(track.length));
  assert.equal(track.gates.length, 8);
  assert.equal(track.districts.length, 7);
  assert.ok(track.gates.every((gate, i) => i === 0 || gate.s > track.gates[i - 1].s));
  for (let s = 0; s < track.length; s += 3.5) {
    const sample = track.pose(s, 6.5);
    const projected = track.project(sample.x, sample.z, sample.index);
    assert.ok(projected.onRoad && Math.abs(projected.lateral - 6.5) < 0.17);
    assert.ok(Math.abs(track.signedDistance(s, projected.s)) < 0.5);
    const shoulder = track.pose(s, 8.2);
    assert.equal(track.project(shoulder.x, shoulder.z, shoulder.index).onRoad, false);
  }
});

test('vehicle accelerates, steers, coasts, brakes, reverses and slows off road', () => {
  const kart = practiceKart();
  const yaw = kart.yaw;
  for (let i = 0; i < 170; i++) drive(kart, gas, STEP, true);
  assert.ok(kart.speed > 29.95 && kart.forward <= DRIVE.topSpeed);
  drive(kart, { ...gas, steer: 1 }, STEP, true);
  assert.ok(kart.yaw > yaw);
  for (let i = 0; i < 60; i++) drive(kart, COAST, STEP, true);
  const rolling = kart.forward;
  assert.ok(rolling < 27 && rolling > 24);
  for (let i = 0; i < 130; i++) drive(kart, brake, STEP, true);
  assert.ok(kart.forward < -6.8 && kart.forward >= -DRIVE.reverseSpeed);
  for (let i = 0; i < 210; i++) drive(kart, gas, STEP, true);
  kart.loc.onRoad = false;
  for (let i = 0; i < 90; i++) drive(kart, gas, STEP, true);
  assert.ok(kart.speed >= 11.9 && kart.speed <= DRIVE.offRoadSpeed + 0.01);
});

test('drift creates measurable slip and releases a finite, tiered boost', () => {
  const kart = practiceKart();
  for (let i = 0; i < 112; i++) drive(kart, gas, STEP, true);
  const input = { ...gas, steer: 0.72, drift: true };
  for (let i = 0; i < 90; i++) {
    drive(kart, input, STEP, true);
    settleDrift(kart, input, STEP, false);
  }
  assert.ok(kart.drift && Math.abs(kart.slip) > DRIVE.driftMinSlip);
  assert.equal(boostLevel(kart.charge), 1);
  assert.equal(settleDrift(kart, gas, STEP, false), 1);
  assert.equal(kart.boost, 0.8);
  assert.equal(kart.stats.drifts, 1);
  assert.deepEqual([0.69, 0.7, 1.5, 2.2].map(boostLevel), [0, 1, 2, 3]);
  for (let i = 0; i < 70; i++) drive(kart, gas, STEP, true);
  assert.equal(kart.boost, 0);
  assert.ok(kart.speed > DRIVE.topSpeed, 'speed should recover smoothly after the boost');
  for (let i = 0; i < 60; i++) drive(kart, gas, STEP, true);
  assert.ok(kart.speed <= DRIVE.topSpeed + 0.01);
});

test('Space on a straight, interrupted and very brief drifts award nothing', () => {
  const kart = practiceKart();
  for (let i = 0; i < 135; i++) drive(kart, gas, STEP, true);
  drive(kart, { ...gas, drift: true }, STEP, true);
  assert.equal(kart.drift, false);
  const input = { ...gas, drift: true, steer: -0.75 };
  drive(kart, input, STEP, true);
  assert.equal(kart.drift, true);
  assert.equal(settleDrift(kart, gas, STEP, false), 0);
  for (let i = 0; i < 98; i++) {
    drive(kart, input, STEP, true);
    settleDrift(kart, input, STEP, false);
  }
  assert.ok(kart.charge >= 0.7);
  assert.equal(settleDrift(kart, input, STEP, true), 0);
  assert.equal(kart.boost, 0);
});

test('swept gates distinguish a fast crossing, reversing and out-of-lane travel', () => {
  const gate = track.gates[0];
  const near = track.pose(-1);
  const far = track.pose(3);
  const a = crossingFraction(gate, near.x, near.z, far.x, far.z);
  assert.ok(a > 0.2 && a < 0.32);
  assert.equal(crossingFraction(gate, far.x, far.z, near.x, near.z), null);
  assert.equal(crossingFraction(gate, gate.x, gate.z, gate.x, gate.z), null);
  const shift = 8.2;
  assert.equal(crossingFraction(gate, near.x + gate.rx * shift, near.z + gate.rz * shift,
    far.x + gate.rx * shift, far.z + gate.rz * shift), null);
  assert.ok(crossingFraction(gate, near.x, near.z, far.x, far.z)
    < crossingFraction(gate, track.pose(-2).x, track.pose(-2).z, far.x, far.z));
});

test('skips and repeat crossing cannot count and reset preserves progress', () => {
  const race = new Race(track);
  race.start();
  seconds(race, 3);
  seconds(race, 1.4, gas);
  const kart = race.player;
  assert.equal(kart.progress.next, 1);
  assert.equal(kart.progress.laps, 0);
  for (const gateNumber of [2, 0, 7]) {
    const gate = track.gates[gateNumber];
    kart.loc = { ...track.pose(gate.s + 1), onRoad: true };
    kart.x = kart.loc.x;
    kart.z = kart.loc.z;
    const prev = track.pose(gate.s - 2);
    kart.prevX = prev.x;
    kart.prevZ = prev.z;
    assert.equal(updateProgress(kart, track, race.time, STEP), null);
  }
  const saved = structuredClone(kart.progress);
  race.reset(kart);
  assert.deepEqual(kart.progress, saved);
  assert.ok(Math.abs(track.signedDistance(saved.safe, kart.loc.s)) < 0.22);
  assert.equal(kart.forward, 0);
  assert.equal(kart.prevX, kart.x);
});

// 将车辆从上一帧位置直接放到下一帧位置，并按实际运动投影更新 loc。
// 用于单测检测门在路肩外漏过、随后回到路面时的补记行为。
function placeKart(kart, fromS, fromLane, toS, toLane) {
  const from = track.pose(fromS, fromLane);
  const to = track.pose(toS, toLane);
  kart.prevX = from.x;
  kart.prevZ = from.z;
  kart.x = to.x;
  kart.z = to.z;
  kart.loc = track.project(to.x, to.z, to.index);
  return kart;
}

test('a gate clipped at the shoulder is recovered after rejoining the road', () => {
  // 霓虹街区 CP1 在 s=72.1，半宽 7m。贴边压到 9m 处会短暂驶出路面。
  const progress = { ...createProgress(-7.2), started: true, next: 1, verified: 70, safe: 68, lapStart: 0 };
  const player = { index: 0, progress, loc: { onRoad: true } };
  placeKart(player, 70, 9, 75, 9);
  assert.equal(updateProgress(player, track, 10.2, STEP), null);
  assert.equal(progress.next, 1);

  // 回到路面时已经越过门线 6m：补记 CP1，并把 verified 同步到当前位置。
  placeKart(player, 75, 9, 78, 0);
  assert.deepEqual(updateProgress(player, track, 10.25, STEP), { type: 'gate' });
  assert.equal(progress.next, 2);
  assert.ok(Math.abs(progress.verified - 78) < 0.2);
  assert.ok(progress.safe >= 72);

  // 下一帧继续正常累积，不会因为 verified 停在旧门而卡死。
  placeKart(player, 78, 0, 81, 0);
  assert.equal(updateProgress(player, track, 10.3, STEP), null);
  assert.ok(Math.abs(progress.verified - 81) < 0.2);
});

test('teleporting over a gate or past the next one cannot be backfilled as a shortcut', () => {
  const progress = { ...createProgress(-7.2), started: true, next: 1, verified: 20, safe: 18, lapStart: 0 };
  const player = { index: 0, progress, loc: { onRoad: true } };
  // 从 CP1 前 50m 直接跳到门后 25m：没有接近过这扇门，不记分。
  placeKart(player, 20, 9, 97, 0);
  assert.equal(player.loc.onRoad, true);
  assert.equal(updateProgress(player, track, 10.2, STEP), null);
  assert.equal(progress.next, 1);
  assert.equal(progress.verified, 20);

  // 即使已经接近过 CP1，直接跳过 CP2 才回到路面也不能一次补两扇门。
  const skipped = { ...createProgress(-7.2), started: true, next: 1, verified: 70, safe: 68, lapStart: 0 };
  const cheater = { index: 0, progress: skipped, loc: { onRoad: true } };
  placeKart(cheater, 70, 9, track.gates[2].s + 5, 0);
  assert.equal(updateProgress(cheater, track, 10.2, STEP), null);
  assert.equal(skipped.next, 1);
  assert.equal(skipped.verified, 70);
});

test('missing the start line on the shoulder can still begin the race on rejoin', () => {
  const progress = createProgress(-7.2);
  const player = { index: 0, progress, loc: { onRoad: true } };
  placeKart(player, -1, 9, 5, 0);
  assert.equal(player.loc.onRoad, true);
  assert.deepEqual(updateProgress(player, track, 4.1, STEP), { type: 'gate' });
  assert.equal(progress.started, true);
  assert.equal(progress.next, 1);
  assert.ok(Math.abs(progress.verified - 5) < 0.2);
  assert.equal(progress.lapStart, 4.1);
});

test('backfilling a clipped gate restores the affected player rank', () => {
  const progress = { ...createProgress(-7.2), started: true, next: 1, verified: 70, safe: 68, lapStart: 0 };
  const karts = [
    { index: 0, progress, loc: { onRoad: true } },
    { index: 1, progress: { ...createProgress(-7.2), started: true, next: 2, verified: 95 } },
    { index: 2, progress: { ...createProgress(-7.2), started: true, next: 2, verified: 85 } },
    { index: 3, progress: { ...createProgress(-7.2), started: true, next: 2, verified: 70 } },
  ];
  // 漏门期间仍停留在 CP0 区间，被三辆 AI 超过而显示第 4。
  assert.equal(rankKarts(karts).indexOf(karts[0]) + 1, 4);
  placeKart(karts[0], 70, 9, 78, 0);
  assert.equal(updateProgress(karts[0], track, 10.25, STEP).type, 'gate');
  // 补记 CP1 后进入第二区间，凭 78m 已验证距离回到第 3。
  assert.equal(rankKarts(karts).indexOf(karts[0]) + 1, 3);
});

test('contacts prevent overlap and route guardrails absorb lateral motion', () => {
  const a = { x: 0, z: 0, vx: 10, vz: 0, forward: 10, speed: 10, yaw: 0 };
  const b = { x: 1, z: 0, vx: 0, vz: 0, forward: 0, speed: 0, yaw: 0 };
  assert.equal(pushOut(a, b, DRIVE.radius * 2), true);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= DRIVE.radius * 2);
  assert.ok(a.scraped && a.speed < 10);
  const rail = track.pose(track.districts[2].start + 10, 7.6);
  a.loc = track.project(rail.x, rail.z, rail.index);
  a.x = rail.x;
  a.z = rail.z;
  a.vx = rail.rx * 10;
  a.vz = rail.rz * 10;
  assert.equal(railContact(a, track), true);
  assert.ok(track.project(a.x, a.z, rail.index).onRoad);
});

test('countdown and a paused race freeze physics, elapsed time and boosts', () => {
  const race = new Race(track);
  race.start();
  const initial = [race.player.x, race.player.z];
  seconds(race, 1, gas);
  assert.deepEqual([race.player.x, race.player.z], initial);
  race.pause();
  seconds(race, 2, gas);
  assert.equal(race.state, STATE.PAUSED);
  assert.ok(Math.abs(race.countdown - 2) < 1e-8);
  race.resume();
  seconds(race, 2.54, gas);
  assert.equal(race.state, STATE.RACING);
  race.pause();
  const { time, player } = race;
  const position = [player.x, player.z];
  seconds(race, 2, gas);
  assert.equal(race.time, time);
  assert.deepEqual([player.x, player.z], position);
  race.start();
  assert.equal(race.time, 0);
  assert.deepEqual([race.player.x, race.player.z], initial);
});

test('AI slows for bends and four physics-driven vehicles finish all three laps', () => {
  const race = new Race(track);
  assert.ok(targetSpeed(track, 70, DEMO_PROFILE) > targetSpeed(track, 425, DEMO_PROFILE));
  race.start();
  race.player.ai = new AIController(DEMO_PROFILE);
  for (let i = 0; i < 11500 && race.state !== STATE.RESULTS; i++) race.step(STEP);
  assert.equal(race.state, STATE.RESULTS);
  assert.ok(race.karts.every((kart) => kart.progress.laps === 3 && kart.progress.finished > 90));
  assert.ok(race.player.stats.boosts > 0);
  assert.equal(race.karts[3].stats.boosts, 0);
  const sorted = rankKarts(race.karts);
  assert.ok(sorted.every((kart, i) => i === 0 || kart.progress.finished > sorted[i - 1].progress.finished));
});

test('parked player does not finish or inherit an AI time', () => {
  const race = new Race(track);
  race.start();
  seconds(race, 130);
  assert.equal(race.state, STATE.RACING);
  assert.equal(race.player.progress.finished, null);
  assert.equal(race.player.progress.laps, 0);
  assert.ok(race.karts.slice(1).every((kart) => kart.progress.finished !== null));
  assert.equal(race.standing().at(-1), race.player);
});
