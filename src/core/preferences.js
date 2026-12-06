import { DEFAULT_SETTINGS, QUALITY } from '../config.js';
import { clamp } from './math.js';
import { sanitizeKeymap } from './keymap.js';

const SETTINGS_KEY = 'neon-rush.settings.v1';
const RECORD_KEY = 'neon-rush.record.v1';
const KEYMAP_KEY = 'neon-rush.keymap.v1';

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
  for (const key of ['volume', 'effects']) {
    if (Number.isFinite(stored[key])) settings[key] = clamp(stored[key], 0, 1);
  }
  for (const key of ['bloom', 'shake', 'muted']) {
    if (typeof stored[key] === 'boolean') settings[key] = stored[key];
  }
  if (Object.hasOwn(QUALITY, stored.quality)) settings.quality = stored.quality;
  return settings;
}

export const saveSettings = (settings) => save(SETTINGS_KEY, settings);
export const saveRecord = (record) => save(RECORD_KEY, record);
export const saveKeymap = (keymap) => save(KEYMAP_KEY, keymap);

export function loadKeymap() {
  return sanitizeKeymap(read(KEYMAP_KEY));
}

export function loadRecord() {
  const previous = read(RECORD_KEY);
  return { time: validTime(previous.time), lap: validTime(previous.lap) };
}
