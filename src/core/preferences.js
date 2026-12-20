import { DEFAULT_SETTINGS, QUALITY } from '../config.js';
import { clamp } from './math.js';
import { sanitizeKeymap } from './keymap.js';
import { normalizeItemSettings } from '../items/items.js';
import { normalizeQuizSubject, normalizeWordLevel, normalizeMathLevel } from '../modes/quiz/options.js';

const SETTINGS_KEY = 'neon-rush.settings.v1';
const RECORD_KEY = 'neon-rush.record.v1';
const KEYMAP_KEY = 'neon-rush.keymap.v1';
const COURSE_KEY = 'neon-rush.course.v1';

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)) ?? {}; }
  catch { return {}; }
}

function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* 浏览器禁用本地存储时，设置和成绩仍在本次会话中有效。 */ }
}

const validTime = (value) => Number.isFinite(value) && value > 0 ? value : null;

export function loadSettings() {
  const stored = read(SETTINGS_KEY);
  const settings = { ...DEFAULT_SETTINGS };
  for (const key of ['volume', 'effects', 'musicVolume']) {
    if (Number.isFinite(stored[key])) settings[key] = clamp(stored[key], 0, 1);
  }
  for (const key of ['bloom', 'shake', 'muted', 'music', 'wordQuiz']) {
    if (typeof stored[key] === 'boolean') settings[key] = stored[key];
  }
  settings.quizSubject = normalizeQuizSubject(stored.quizSubject, settings.quizSubject);
  settings.wordLevel = normalizeWordLevel(stored.wordLevel, settings.wordLevel);
  settings.mathLevel = normalizeMathLevel(stored.mathLevel, settings.mathLevel);
  if (Object.hasOwn(QUALITY, stored.quality)) settings.quality = stored.quality;
  const items = normalizeItemSettings(stored);
  settings.itemsEnabled = items.enabled;
  settings.itemsDisabled = items.disabled;
  settings.itemStrength = items.strength;
  return settings;
}

export const saveSettings = (settings) => save(SETTINGS_KEY, settings);
const recordKey = (mapId) => mapId === 'neon' ? RECORD_KEY : RECORD_KEY + '.' + mapId;
export const saveRecord = (record, mapId = 'neon') => save(recordKey(mapId), record);
export const saveKeymap = (keymap) => save(KEYMAP_KEY, keymap);
export const loadCourse = () => read(COURSE_KEY).id;
export const saveCourse = (id) => save(COURSE_KEY, { id });

export function loadKeymap() {
  return sanitizeKeymap(read(KEYMAP_KEY));
}

export function loadRecord(mapId = 'neon') {
  const previous = read(recordKey(mapId));
  return { time: validTime(previous.time), lap: validTime(previous.lap) };
}
