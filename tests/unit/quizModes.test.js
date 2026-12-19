import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS } from '../../src/config.js';
import { loadSettings } from '../../src/core/preferences.js';
import { COMMON_WORDS, COMMON_COUNT, WORD_COUNT, createQuestion } from '../../src/modes/wordChallenge/questions.js';
import {
  MATH_COUNT, MATH_QUESTIONS, MATH_SOURCES, createMathQuestion, questionsForLevel,
} from '../../src/modes/mathChallenge/questions.js';
import { createQuizQuestion } from '../../src/modes/quiz/index.js';
import {
  DEFAULT_QUIZ_SETTINGS, MATH_LEVELS, WORD_LEVELS,
  normalizeMathLevel, normalizeQuizSubject, normalizeWordLevel,
} from '../../src/modes/quiz/options.js';

test('the math bank has 50 unique questions per stage', () => {
  assert.equal(MATH_COUNT, 200);
  assert.equal(MATH_QUESTIONS.length, 200);
  assert.equal(new Set(MATH_QUESTIONS.map((q) => q.id)).size, 200);
  for (const level of ['primary', 'middle', 'high', 'university']) {
    const list = questionsForLevel(level);
    assert.equal(list.length, 50, level + ' should have 50 questions');
    assert.deepEqual(new Set(list.map((q) => q.type)), new Set(['口算', '简单计算']));
  }
  assert.equal(MATH_SOURCES.length >= 3, true);
});

test('every math question has four unique options and a valid answer', () => {
  for (const q of MATH_QUESTIONS) {
    assert.equal(q.options.length, 4, q.id);
    assert.equal(new Set(q.options).size, 4, q.id);
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4, q.id);
    assert.ok(q.prompt && q.options[q.answer] && q.explain, q.id);
    assert.ok(['口算', '简单计算'].includes(q.type), q.id);
    assert.ok(['calc', 'text'].includes(q.kind), q.id);
  }
});

test('math questions keep their level and UI display kind', () => {
  const calc = createMathQuestion(() => 0, { level: 'university' });
  assert.equal(calc.subject, 'math');
  assert.equal(calc.level, 'university');
  assert.equal(calc.options.length, 4);
  assert.ok(calc.title && calc.subtitle && calc.explanation);
  assert.ok(['calc', 'text'].includes(calc.displayKind));

  // 固定 id 可以让 UI / E2E 稳定抽到文字题或算式题。
  const text = MATH_QUESTIONS.find((q) => q.kind === 'text');
  const pinned = createMathQuestion(() => 0.9, { level: text.level, id: text.id });
  assert.equal(pinned.id, text.id);
  assert.equal(pinned.displayKind, 'text');
  assert.equal(pinned.title, text.prompt);

  const fallback = createMathQuestion(() => 0, { level: 'not-a-level' });
  assert.equal(fallback.level, 'primary');
});

test('the math bank covers the requested stage labels and topics', () => {
  assert.deepEqual(MATH_LEVELS.map((level) => level.name), ['小学', '初中', '高中', '大学']);
  const university = questionsForLevel('university');
  assert.ok(university.some((q) => /极限|导数|积分|偏导|级数/.test(q.prompt)));
  const high = questionsForLevel('high');
  assert.ok(high.some((q) => /导数|数列|三角|椭圆|双曲线/.test(q.prompt)));
});

test('word questions only draw from the common-word pool', () => {
  assert.equal(COMMON_COUNT, COMMON_WORDS.length);
  assert.ok(COMMON_COUNT > 1000);
  assert.ok(COMMON_COUNT < WORD_COUNT);
  assert.ok(COMMON_WORDS.every((entry) => entry.common === true && entry.frequencyRank <= 8000));
  const commonWords = new Set(COMMON_WORDS.map((entry) => entry.word));
  for (let seed = 0; seed < 40; seed++) {
    const q = createQuestion(() => seed / 40, { level: seed % 2 === 0 ? 4 : 6 });
    assert.ok(commonWords.has(q.word), q.word);
    assert.equal(q.subject, 'word');
    assert.equal(q.title, q.word);
    assert.ok(q.subtitle && q.explanation.includes(q.word));
  }
  const four = createQuestion(() => 0.25, { level: 4 });
  assert.equal(four.level, 4);
  assert.equal(four.levelName, '四级');
  const six = createQuestion(() => 0.25, { level: 6 });
  assert.equal(six.level, 6);
  assert.equal(six.levelName, '六级');
});

test('the unified factory dispatches word and math questions', () => {
  const word = createQuizQuestion(() => 0.1, { subject: 'word', wordLevel: 6 });
  assert.equal(word.subject, 'word');
  assert.equal(word.level, 6);
  const math = createQuizQuestion(() => 0.1, { subject: 'math', mathLevel: 'high' });
  assert.equal(math.subject, 'math');
  assert.equal(math.level, 'high');
  assert.equal(math.eyebrow, 'MATH CHALLENGE');
  // 未知学科回到默认的单词模式。
  assert.equal(createQuizQuestion(() => 0.1, { subject: 'unknown' }).subject, 'word');
});

test('quiz option defaults and normalizers keep stored values valid', () => {
  assert.deepEqual(DEFAULT_QUIZ_SETTINGS, { quizSubject: 'word', wordLevel: 4, mathLevel: 'primary' });
  assert.equal(DEFAULT_SETTINGS.quizSubject, 'word');
  assert.equal(DEFAULT_SETTINGS.wordLevel, 4);
  assert.equal(DEFAULT_SETTINGS.mathLevel, 'primary');
  assert.deepEqual(WORD_LEVELS.map((level) => level.id), [4, 6]);
  assert.equal(normalizeQuizSubject('math'), 'math');
  assert.equal(normalizeQuizSubject('bad'), 'word');
  assert.equal(normalizeWordLevel('6'), 6);
  assert.equal(normalizeWordLevel(5), 4);
  assert.equal(normalizeMathLevel('university'), 'university');
  assert.equal(normalizeMathLevel('phd'), 'primary');
});

test('settings persist the chosen subject and both difficulty levels', () => {
  const data = JSON.stringify({
    quizSubject: 'math', wordLevel: 6, mathLevel: 'high', wordQuiz: true,
  });
  const previous = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (key) => (key === 'neon-rush.settings.v1' ? data : null),
    setItem() {},
  };
  try {
    const settings = loadSettings();
    assert.equal(settings.quizSubject, 'math');
    assert.equal(settings.wordLevel, 6);
    assert.equal(settings.mathLevel, 'high');
    assert.equal(settings.wordQuiz, true);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }

  const bad = JSON.stringify({ quizSubject: 'history', wordLevel: 9, mathLevel: 'kindergarten' });
  globalThis.localStorage = {
    getItem: () => bad,
    setItem() {},
  };
  try {
    const settings = loadSettings();
    assert.equal(settings.quizSubject, 'word');
    assert.equal(settings.wordLevel, 4);
    assert.equal(settings.mathLevel, 'primary');
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});
