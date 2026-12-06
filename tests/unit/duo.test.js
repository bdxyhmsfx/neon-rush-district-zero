import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../../src/config.js';
import { MODE, Race, STATE } from '../../src/race/Race.js';
import { Track } from '../../src/track/Track.js';
import { AIController, DEMO_PROFILE } from '../../src/vehicles/AIController.js';
import { COAST } from '../../src/vehicles/physics.js';

const track = new Track();
const gas = { ...COAST, throttle: 1 };

function create(mode = MODE.DUO) {
  const events = [];
  const race = new Race(track, (type, value) => events.push({ type, value }), { mode });
  race.start();
  for (let i = 0; i < Math.round(3.2 / STEP); i++) race.step(STEP, COAST);
  assert.equal(race.state, STATE.RACING);
  return { race, events };
}

test('duo puts two humans on the same rear row with both AI ahead', () => {
  const { race } = create();
  assert.equal(race.mode, MODE.DUO);
  assert.equal(race.players.length, 2);
  assert.deepEqual(race.players.map((kart) => kart.index), [0, 1]);
  assert.ok(race.players.every((kart) => kart.human));
  assert.ok(Math.abs(race.players[0].progress.safe - race.players[1].progress.safe) < 0.05);
  assert.ok(race.karts[2].progress.safe > race.players[0].progress.safe + 4);
  assert.ok(race.karts[3].progress.safe > race.players[0].progress.safe + 4);
  assert.ok(race.karts[2].ai instanceof AIController);
  assert.ok(race.karts[3].ai instanceof AIController);
  assert.equal(race.player, race.players[0]);
});

test('duo reads two independent control streams', () => {
  const { race } = create();
  const before = race.players.map((kart) => kart.speed);
  for (let i = 0; i < 60; i++) race.step(STEP, [gas, COAST]);
  assert.ok(race.players[0].speed > before[0] + 5);
  assert.ok(race.players[1].speed < 1.5);
  assert.ok(race.players[1].forward < 0.5);
  assert.notEqual(race.controls[0].throttle, race.controls[1].throttle);
});

test('duo does not finish when only player one crosses the line', () => {
  const { race } = create();
  race.players[0].progress.finished = race.time + 1;
  for (let i = 0; i < 5; i++) race.step(STEP, [COAST, COAST]);
  assert.equal(race.state, STATE.RACING);
  assert.equal(race.players[1].progress.finished, null);
});

test('duo reaches results only after both humans finish', () => {
  const { race, events } = create();
  race.players.forEach((kart) => { kart.ai = new AIController(DEMO_PROFILE); });
  for (let i = 0; i < 12000 && race.state !== STATE.RESULTS; i++) race.step(STEP, [COAST, COAST]);
  assert.equal(race.state, STATE.RESULTS);
  assert.ok(race.players.every((kart) => kart.progress.finished !== null));
  const finishes = events.filter((event) => event.type === 'finish');
  assert.equal(finishes.length, 2);
  assert.deepEqual(finishes.map((event) => event.value.slot).sort(), [0, 1]);
});
