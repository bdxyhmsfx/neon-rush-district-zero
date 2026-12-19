import { createQuestion as createWordQuestion } from '../wordChallenge/questions.js';
import { createMathQuestion } from '../mathChallenge/questions.js';
import { normalizeMathLevel, normalizeWordLevel, normalizeQuizSubject } from './options.js';

export * from './options.js';
export { createMathQuestion } from '../mathChallenge/questions.js';
export { createQuestion as createWordQuestion } from '../wordChallenge/questions.js';

/**
 * 统一出题入口：按设置选择单词（CET-4/6）或算术（四学段）题。
 * 返回字段对 UI 统一：subject/title/subtitle/displayKind/prompt/options/answer/explanation。
 */
export function createQuizQuestion(random = Math.random, {
  subject = 'word', wordLevel = 4, mathLevel = 'primary',
} = {}) {
  if (normalizeQuizSubject(subject) === 'math') {
    return createMathQuestion(random, { level: normalizeMathLevel(mathLevel) });
  }
  return createWordQuestion(random, { level: normalizeWordLevel(wordLevel) });
}
