export const STEP = 1 / 120;
export const LAPS = 3;
export const SCALE = 0.42;
export const ROAD_HALF = 3.6;
export const START_HALF = 5.4;
export const PLAYER_COUNT = 8;

export const PHYS = {
  topSpeed: 30,
  accel: 15,
  brake: 32,
  reverse: 7,
  coast: 4.2,
  offroadFactor: 0.52,
  steerLow: 2.25,
  steerHigh: 1.15,
  grip: 12,
  driftGrip: 4.8,
  driftMin: 11,
  driftCharge: 1.0,
  boostTime: [0.75, 1.3, 1.85],
  boostPower: [1.32, 1.52, 1.72],
  radius: 1.15,
  gravity: 22,
};

export const DRIVERS = [
  { id: 'zhiyuan', name: '纸鸢', en: 'Paper Kite', color: '#3aa6c9', accent: '#f4e4c1', skill: 0.96, lane: -0.2 },
  { id: 'modian', name: '墨点', en: 'Ink Dot', color: '#2f3b52', accent: '#e8d9b8', skill: 0.93, lane: 1.4 },
  { id: 'zhejiao', name: '折角', en: 'Fold', color: '#e0603c', accent: '#f6e7c8', skill: 0.90, lane: -1.5 },
  { id: 'chigui', name: '尺规', en: 'Ruler', color: '#d8a52c', accent: '#3a3a3a', skill: 0.87, lane: 0.8 },
  { id: 'dingshu', name: '钉书', en: 'Staple', color: '#7f8f5a', accent: '#f0e6c8', skill: 0.84, lane: -0.9 },
  { id: 'jiaodai', name: '胶带', en: 'Tape', color: '#b46a9f', accent: '#f4e8d2', skill: 0.81, lane: 1.9 },
  { id: 'miaohong', name: '描红', en: 'Trace', color: '#c94f4f', accent: '#f6e2c4', skill: 0.78, lane: -1.8 },
  { id: 'tongzhang', name: '铜章', en: 'Seal', color: '#4d7d78', accent: '#efe1bf', skill: 0.75, lane: 0.3 },
];

export const QUALITY = {
  low: { shadows: false, outline: false, pixelRatio: 1, trees: 70, windows: false },
  medium: { shadows: true, outline: true, pixelRatio: 1.5, trees: 120, windows: true },
  high: { shadows: true, outline: true, pixelRatio: 2, trees: 180, windows: true },
};
