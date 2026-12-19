// 答题挑战的学科与难度选项。UI、设置保存和出题器共用，避免字符串散落。
export const QUIZ_SUBJECTS = Object.freeze(['word', 'math']);

export const QUIZ_SUBJECT_LABELS = Object.freeze({
  word: '单词',
  math: '算术',
});

// 单词：CET-4 / CET-6，只从常用词池抽题（见 words.cet46.json 的 common 字段）。
export const WORD_LEVELS = Object.freeze([
  { id: 4, name: '四级', code: 'CET-4', desc: '大学英语四级常用词' },
  { id: 6, name: '六级', code: 'CET-6', desc: '大学英语六级常用词' },
]);

// 算术：四个学段，每段 50 题；大学仅覆盖非数学专业微积分。
export const MATH_LEVELS = Object.freeze([
  { id: 'primary', name: '小学', code: 'PRIMARY', desc: '四则运算、分数小数与基础几何' },
  { id: 'middle', name: '初中', code: 'MIDDLE', desc: '有理数、代数、方程与平面几何' },
  { id: 'high', name: '高中', code: 'HIGH', desc: '函数、三角、数列、解析几何与导数' },
  { id: 'university', name: '大学', code: 'UNIVERSITY', desc: '非数学专业微积分与基础偏导' },
]);

export const DEFAULT_QUIZ_SETTINGS = Object.freeze({
  quizSubject: 'word',
  wordLevel: 4,
  mathLevel: 'primary',
});

export function normalizeQuizSubject(value, fallback = 'word') {
  return QUIZ_SUBJECTS.includes(value) ? value : fallback;
}

export function normalizeWordLevel(value, fallback = 4) {
  const level = Number(value);
  return WORD_LEVELS.some((item) => item.id === level) ? level : fallback;
}

export function normalizeMathLevel(value, fallback = 'primary') {
  return MATH_LEVELS.some((item) => item.id === value) ? value : fallback;
}

export function wordLevelName(level) {
  return WORD_LEVELS.find((item) => item.id === Number(level))?.name ?? '';
}

export function mathLevelName(level) {
  return MATH_LEVELS.find((item) => item.id === level)?.name ?? '';
}
