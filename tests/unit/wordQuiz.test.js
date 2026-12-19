import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../../src/config.js';
import { Race, STATE } from '../../src/race/Race.js';
import { Track } from '../../src/track/Track.js';
import { createQuestion, WORD_COUNT } from '../../src/modes/wordChallenge/questions.js';
import { COAST } from '../../src/vehicles/physics.js';

test('the bundled CET4/6 pool is large enough for a quiz', () => {
  assert.ok(WORD_COUNT >= 2000);
});

test('each question has four unique meanings and one valid answer', () => {
  for (let seed = 0; seed < 20; seed++) {
    const question = createQuestion(() => seed / 20);
    assert.equal(question.options.length, 4);
    assert.equal(new Set(question.options).size, 4);
    assert.ok(question.answer >= 0 && question.answer < 4);
    assert.ok(question.word && question.meaning !== '');
    assert.ok(question.options[question.answer]);
  }
});

test('a question can be pinned to a CET level', () => {
  const question = createQuestion(() => 0.5, { level: 4 });
  assert.equal(question.level, 4);
});

function racing(track, seedRandom = () => 0) {
  const events = [];
  const race = new Race(track, (type, value) => events.push({ type, value }), { wordQuiz: true });
  race.random = seedRandom;
  race.start();
  for (let i = 0; i < Math.ceil(4 / STEP); i++) race.step(STEP, COAST);
  assert.equal(race.state, STATE.RACING);
  return { race, events };
}

function standOn(race, kart, box) {
  kart.x = box.x;
  kart.z = box.z;
  kart.loc = { ...kart.loc, ...{} };
}

test('a human pickup opens a quiz instead of granting an item', () => {
  const { race, events } = racing(new Track());
  const kart = race.player;
  const box = race.itemBoxes[0];
  standOn(race, kart, box);
  race.updateItemBoxes(STEP);
  assert.equal(kart.item, null);
  assert.ok(kart.quiz?.rank >= 1 && kart.quiz.rank <= 4);
  assert.equal(box.cooldown > 0, true);
  assert.equal(events.filter((event) => event.type === 'itemQuiz').length, 1);
  assert.equal(events.filter((event) => event.type === 'itemPickup').length, 0);
});

test('a wrong answer leaves the karts empty and clears the quiz', () => {
  const { race } = racing(new Track());
  const kart = race.player;
  standOn(race, kart, race.itemBoxes[0]);
  race.updateItemBoxes(STEP);
  assert.equal(race.resolveQuiz(kart, false), null);
  assert.equal(kart.quiz, null);
  assert.equal(kart.item, null);
});

test('a correct answer awards the weighted item and can refresh an old one', () => {
  const { race, events } = racing(new Track(), () => 0);
  const kart = race.player;
  standOn(race, kart, race.itemBoxes[0]);
  race.updateItemBoxes(STEP);
  assert.equal(race.resolveQuiz(kart, true), 'boost');
  assert.equal(kart.item, 'boost');
  const first = events.findLast((event) => event.type === 'itemPickup');
  assert.equal(first.value.source, 'quiz');
  assert.equal(first.value.refreshed, false);

  kart.pickupRow = null;
  standOn(race, kart, race.itemBoxes[5]);
  race.updateItemBoxes(STEP);
  assert.equal(race.resolveQuiz(kart, true), 'boost');
  assert.equal(kart.item, 'boost');
  const second = events.findLast((event) => event.type === 'itemPickup');
  assert.equal(second.value.source, 'quiz');
  assert.equal(second.value.refreshed, true);
});

test('a quiz blocks item use until it is resolved', () => {
  const { race } = racing(new Track());
  const kart = race.player;
  kart.item = 'shield';
  kart.quiz = { rank: 3, box: null };
  assert.equal(race.useItem(kart), null);
  assert.equal(kart.item, 'shield');
  assert.equal(race.resolveQuiz(kart, false), null);
  assert.equal(kart.item, 'shield');
});

test('turning the mode off clears a pending quiz', () => {
  const { race } = racing(new Track());
  const kart = race.player;
  standOn(race, kart, race.itemBoxes[0]);
  race.updateItemBoxes(STEP);
  assert.ok(kart.quiz);
  race.setWordQuiz(false);
  assert.equal(kart.quiz, null);
});
