import test from 'node:test';
import assert from 'node:assert/strict';
import { DRIVE, STEP } from '../../src/config.js';
import { Race, STATE } from '../../src/race/Race.js';
import { crossingFraction, rankKarts, updateProgress } from '../../src/race/progress.js';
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
