import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../../src/config.js';
import { Race, STATE } from '../../src/race/Race.js';
import { Track, COURSES } from '../../src/track/Track.js';
import { createItemBoxes, DEFAULT_BOX_COUNT } from '../../src/items/boxes.js';
import { ITEM_DEFS } from '../../src/items/items.js';
import { COAST, drive } from '../../src/vehicles/physics.js';

function racing(track, seedRandom = () => 0.5) {
  const events = [];
  const race = new Race(track, (type, value) => events.push({ type, value }));
  race.random = seedRandom;
  race.start();
  for (let i = 0; i < Math.ceil(4 / STEP); i++) race.step(STEP, COAST);
  assert.equal(race.state, STATE.RACING);
  return { race, events };
}

function standOn(kart, box) {
  kart.x = box.x;
  kart.z = box.z;
}

test('every course has three rows of five pass-through boxes on the road', () => {
  for (const id of ['wallwatch', 'neon', 'pingfeng']) {
    const track = new Track(COURSES[id]);
    const boxes = createItemBoxes(track);
    assert.equal(boxes.length, 3 * DEFAULT_BOX_COUNT, id);
    assert.equal(new Set(boxes.map((box) => box.row)).size, 3, id);
    for (const box of boxes) {
      assert.ok(track.project(box.x, box.z).onRoad, id + ' box ' + box.id + ' is off road');
      assert.ok(box.radius >= 1.4);
      assert.ok(Math.abs(box.offset) + 1.075 * box.scale < track.halfWidth(box.s));
      const next = boxes[boxes.indexOf(box)+1];
      if (next && next.row === box.row) assert.ok(next.offset - box.offset > 2.15 * box.scale);
    }
  }
});

test('touching a box grants one random item and starts its respawn', () => {
  const track = new Track();
  const { race, events } = racing(track, () => 0);
  const kart = race.player;
  const box = race.itemBoxes[0];
  standOn(kart, box);
  race.step(STEP, COAST);
  assert.equal(kart.item, 'boost');
  assert.equal(box.cooldown > 0, true);
  assert.equal(events.filter((event) => event.type === 'itemPickup').length, 1);
  const count = kart.stats.items;
  race.step(STEP, COAST);
  assert.equal(kart.item, 'boost', 'holding an item must not pick a second one');
  assert.equal(kart.stats.items, count);
});

test('boost item applies a timed speed window', () => {
  const track = new Track();
  const { race } = racing(track);
  const kart = race.player;
  kart.item = 'boost';
  assert.equal(race.useItem(kart), 'boost');
  assert.equal(kart.item, null);
  assert.equal(kart.boostLength, ITEM_DEFS.boost.window.duration);
  assert.equal(kart.stats.items, 1);
  const before = kart.speed;
  for (let i = 0; i < 60; i++) race.step(STEP, { ...COAST, throttle: 1 });
  assert.ok(kart.speed > before);
  assert.ok(kart.boost > 0);
});

test('slow item picks another kart and clamps its speed', () => {
  const track = new Track();
  const { race } = racing(track, () => 0);
  const kart = race.player;
  kart.item = 'slow';
  assert.equal(race.useItem(kart), 'slow');
  const targets = race.karts.filter((other) => other !== kart && other.slow > 0);
  assert.equal(targets.length, 1);
  const target = targets[0];
  assert.equal(target.slowFactor, ITEM_DEFS.slow.window.factor);
  target.loc = { ...target.loc, onRoad: true };
  for (let i = 0; i < 120; i++) drive(target, { ...COAST, throttle: 1 }, STEP, true);
  assert.ok(target.speed <= 30 * ITEM_DEFS.slow.window.factor + 0.6);
  assert.ok(target.slow > 0);
});

test('slow item never targets the user or a finished kart', () => {
  const track = new Track();
  const { race } = racing(track, () => 0);
  const kart = race.player;
  for (const other of race.karts) if (other !== kart) other.progress.finished = 1;
  kart.item = 'slow';
  assert.equal(race.useItem(kart), 'slow');
  assert.ok(race.karts.every((other) => other === kart || other.slow === 0));
});

test('a quick use cannot collect a neighbouring box during the same pass', () => {
  const { race } = racing(new Track(COURSES.pingfeng), () => 0);
  const k = race.player;
  const [left, right] = race.itemBoxes.slice(5);
  standOn(k, right);
  k.loc = race.track.project(k.x, k.z);
  race.updateItemBoxes(STEP);
  assert.ok(right.cooldown > 0 && left.cooldown === 0);
  race.useItem(k);
  standOn(k, left);
  race.updateItemBoxes(STEP);
  assert.equal(k.item, null);
  assert.equal(left.cooldown, 0);
  standOn(k, race.itemBoxes[10]);
  k.loc = race.track.project(k.x, k.z);
  race.updateItemBoxes(STEP);
  assert.equal(k.item, 'boost');
});
