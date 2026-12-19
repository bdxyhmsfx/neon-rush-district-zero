import data from './mathQuestions.json' with { type: 'json' };
import { mathLevelName } from '../quiz/options.js';

export const MATH_QUESTIONS = data.questions;
export const MATH_COUNT = data.count;
export const MATH_PER_LEVEL = data.perLevel;
export const MATH_SOURCES = data.sources;
export const MATH_LEVEL_IDS = data.levels.map((level) => level.id);

const byLevel = new Map();
for (const question of MATH_QUESTIONS) {
  if (!byLevel.has(question.level)) byLevel.set(question.level, []);
  byLevel.get(question.level).push(question);
}

function pick(list, random) {
  return list[Math.floor(random() * list.length)] ?? list[0];
}

export function questionsForLevel(level) {
  return byLevel.get(level) ?? MATH_QUESTIONS;
}

/**
 * 抽一道算术题并返回 UI 通用的题面对象。
 * 题库中每题有 4 个选项、answer 为正确项下标；kind=text 的题按文字题排版。
 */
export function createMathQuestion(random = Math.random, { level = 'primary', id = null } = {}) {
  const resolvedLevel = byLevel.has(level) ? level : 'primary';
  const source = questionsForLevel(resolvedLevel);
  const target = (id && source.find((item) => item.id === id)) ?? pick(source, random);
  const name = mathLevelName(target.level);
  return {
    id: target.id,
    subject: 'math',
    level: target.level,
    levelName: name,
    levelCode: name === '大学' ? 'UNIVERSITY' : target.level.toUpperCase(),
    type: target.type,
    kind: target.kind,
    title: target.prompt,
    subtitle: name + ' · ' + target.type,
    displayKind: target.kind === 'text' ? 'text' : 'calc',
    eyebrow: 'MATH CHALLENGE',
    prompt: '选出正确的答案，答对才获得道具。',
    options: [...target.options],
    answer: target.answer,
    explanation: '答案：' + target.options[target.answer] + ' · ' + target.explain,
  };
}
