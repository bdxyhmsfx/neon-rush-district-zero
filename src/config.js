import { DEFAULT_QUIZ_SETTINGS } from './modes/quiz/options.js';

export const STEP = 1 / 60;
export const LAPS = 3;
export const HALF_WIDTH = 7;

export const DRIVE = Object.freeze({
  topSpeed: 30,
  acceleration: 13,
  braking: 26,
  coast: 4,
  reverseSpeed: 7,
  offRoadSpeed: 12,
  boostSpeed: 40,
  boostAcceleration: 23,
  driftMinSpeed: 12,
  driftMinSlip: 0.12,
  driftLimit: 3,
  driftCooldown: 0.5,
  normalGrip: 17,
  driftGrip: 5.4,
  radius: 1.18,
});

export const BOOST_LEVELS = [
  { min: 0.7, duration: 0.8 },
  { min: 1.5, duration: 1.2 },
  { min: 2.2, duration: 1.5 },
];

export const DRIVERS = [
  { id: '01', name: '零号脉冲', callsign: 'ZERO PULSE', color: '#00d9ff', lane: -2.75 },
  { id: '02', name: '赤影', callsign: 'RED SHIFT', color: '#ff5367', lane: 2.75,
    ai: { top: 29.5, grip: 13.7, brake: 14, look: 0.33, lane: 1.55, pass: 3.6, drift: 1 } },
  { id: '03', name: '紫电', callsign: 'VIOLET STORM', color: '#b58aff', lane: -2.75,
    ai: { top: 28, grip: 16, brake: 12, look: 0.37, lane: -1.35, pass: 2.6, drift: 2 } },
  { id: '04', name: '金属蜂', callsign: 'GOLD WASP', color: '#ffb547', lane: 2.75,
    ai: { top: 26, grip: 12, brake: 9, look: 0.44, lane: 0.1, pass: 1.1, drift: 0 } },
];

export const DEFAULT_SETTINGS = { volume: 0.72, effects: 0.7, musicVolume: 0.55, music: true, quality: 'medium', bloom: true, shake: true, muted: false, itemsEnabled: true, itemsDisabled: {}, itemStrength: {}, wordQuiz: false, ...DEFAULT_QUIZ_SETTINGS };
export const QUALITY = {
  low: { ratio: 0.57, cap: 0.88, shadow: 0, particles: 130, bloomScale: 0.48, distance: 330 },
  medium: { ratio: 0.88, cap: 1.25, shadow: 512, particles: 260, bloomScale: 0.57, distance: 470 },
  high: { ratio: 1.1, cap: 1.6, shadow: 2048, particles: 440, bloomScale: 0.84, distance: 640 },
};
