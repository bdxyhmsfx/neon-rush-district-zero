import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../../src/config.js';
import { Race, STATE } from '../../src/race/Race.js';
import { Track, COURSES } from '../../src/track/Track.js';
import { createItemBoxes, DEFAULT_BOX_COUNT } from '../../src/items/boxes.js';
import { ITEM_DEFS, ITEM_STRENGTH, normalizeItemSettings, weightedItemId } from '../../src/items/items.js';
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
  const pickups = events.filter((event) => event.type === 'itemPickup');
  assert.equal(pickups.length, 1);
  assert.equal(pickups[0].value.refreshed, false);
  assert.equal(pickups[0].value.source, 'box');
  const count = kart.stats.items;
  race.step(STEP, COAST);
  assert.equal(kart.item, 'boost', 'the same row must not double-pick');
  assert.equal(kart.stats.items, count);
});

test('holding an item can be refreshed by a later box row', () => {
  const { race, events } = racing(new Track(), () => 0.4);
  const kart = race.player;
  kart.item = 'boost';
  kart.pickupRow = null;
  const box = race.itemBoxes[10];
  standOn(kart, box);
  kart.loc = race.track.project(kart.x, kart.z);
  race.updateItemBoxes(STEP);
  assert.ok(kart.item, 'a held item must not block a later pickup');
  assert.equal(box.cooldown > 0, true);
  const pickups = events.filter((event) => event.type === 'itemPickup');
  assert.equal(pickups.length, 1);
  assert.equal(pickups[0].value.refreshed, true);
  assert.equal(pickups[0].value.source, 'box');
});

test('first place cannot roll emp or hook, while lower ranks can', () => {
  const onlyAhead = normalizeItemSettings({
    disabled: Object.fromEntries(Object.keys(ITEM_DEFS).map((id) => [id, id !== 'emp' && id !== 'hook'])),
  });
  assert.equal(weightedItemId(1, onlyAhead, () => 0.99), null);
  onlyAhead.disabled.boost = false;
  assert.equal(weightedItemId(1, onlyAhead, () => 0.99), 'boost');
  assert.ok(['emp', 'hook'].includes(weightedItemId(4, onlyAhead, () => 0.99)));
});

test('item strength is clamped and scales the effect window', () => {
  const settings = normalizeItemSettings({ strength: { boost: 99 } });
  assert.equal(settings.strength.boost, 5);
  assert.equal(settings.strength.slow, ITEM_STRENGTH.slow);
  const { race } = racing(new Track());
  race.setItemSettings({ strength: { boost: 4 } });
  const kart = race.player;
  kart.item = 'boost';
  race.useItem(kart);
  assert.equal(kart.boostLength, ITEM_DEFS.boost.window.duration * 2);
});

test('the master switch stops pickups and clears the slot', () => {
  const { race } = racing(new Track());
  const kart = race.player;
  kart.item = 'shield';
  race.setItemSettings({ enabled: false });
  assert.equal(kart.item, null);
  const box = race.itemBoxes[0];
  standOn(kart, box);
  kart.loc = race.track.project(kart.x, kart.z);
  race.updateItemBoxes(STEP);
  assert.equal(kart.item, null);
  assert.equal(box.cooldown, 0);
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

test('the catalog exposes seven distinct item effects', () => {
  assert.deepEqual(Object.keys(ITEM_DEFS), ['boost', 'slow', 'emp', 'mine', 'shield', 'chassis', 'hook']);
  for (const definition of Object.values(ITEM_DEFS)) {
    assert.ok(definition.name && definition.icon && definition.color);
    assert.equal(typeof definition.use, 'function');
  }
});

test('shield absorbs one slow and then expires', () => {
  const { race } = racing(new Track(), () => 0);
  const kart = race.player;
  for (const other of race.karts) if (other !== kart) other.shield = 2;
  kart.item = 'slow';
  const result = race.useItem(kart);
  assert.equal(result, 'slow');
  const target = race.karts.find((other) => other !== kart);
  assert.equal(target.shield, 0);
  assert.equal(target.slow, 0);
});

test('emp locks the nearest kart ahead and blocks item use', () => {
  const { race } = racing(new Track());
  const kart = race.player;
  kart.progress.verified = 100;
  race.karts[1].progress.verified = 20;
  race.karts[2].progress.verified = 118;
  race.karts[3].progress.verified = 150;
  kart.item = 'emp';
  assert.equal(race.useItem(kart), 'emp');
  const target = race.karts[2];
  assert.equal(target.emp, ITEM_DEFS.emp.window.duration);
  target.item = 'boost';
  assert.equal(race.useItem(target), null);
  assert.equal(target.item, 'boost');
});

test('mine can be dropped, spins a rival, and is eaten by a shield', () => {
  const { race } = racing(new Track());
  const kart = race.player;
  kart.item = 'mine';
  assert.equal(race.useItem(kart), 'mine');
  assert.equal(race.mines.length, 1);
  const mine = race.mines[0];
  const rival = race.karts[1];
  rival.x = mine.x;
  rival.z = mine.z;
  rival.shield = 2;
  race.updateMines(0.7);
  assert.equal(rival.shield, 0);
  assert.equal(rival.spin, 0);

  kart.item = 'mine';
  race.useItem(kart);
  const second = race.mines[0];
  rival.x = second.x;
  rival.z = second.z;
  race.updateMines(0.7);
  assert.ok(rival.spin > 0);
  assert.ok(rival.slow > 0);
  assert.equal(rival.slowFactor, ITEM_DEFS.mine.window.factor);
});

test('chassis sets a handling window without changing top speed', () => {
  const { race } = racing(new Track());
  const kart = race.player;
  kart.item = 'chassis';
  assert.equal(race.useItem(kart), 'chassis');
  assert.equal(kart.handling, ITEM_DEFS.chassis.window.duration);
  assert.equal(kart.boost, 0);
});

test('hook only fires with a target ahead and breaks after 35 m', () => {
  const { race } = racing(new Track());
  const kart = race.player;
  kart.progress.verified = 100;
  race.karts[1].progress.verified = 120;
  kart.item = 'hook';
  assert.equal(race.useItem(kart), 'hook');
  assert.equal(kart.hookTarget, race.karts[1].index);
  race.updateItemStatus();
  assert.ok(kart.draft > 1);
  race.karts[1].progress.verified = 140;
  race.updateItemStatus();
  assert.equal(kart.hook, 0);
  assert.equal(kart.draft, 1);
});

test('emp and hook stay in the slot when nobody is ahead', () => {
  const { race } = racing(new Track());
  const kart = race.player;
  kart.progress.verified = 10_000;
  kart.item = 'emp';
  assert.equal(race.useItem(kart), null);
  assert.equal(kart.item, 'emp');
  kart.item = 'hook';
  assert.equal(race.useItem(kart), null);
  assert.equal(kart.item, 'hook');
});
