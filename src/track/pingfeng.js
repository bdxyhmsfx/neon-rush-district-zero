export const CAMPUS = {
  id: 459599,
  mapUrl: 'https://map.zjut.edu.cn/#/home?campus=459599',
  referenceChecked: '2026-12-06',
  layout: 'schematic',
  coordinateSystem: 'local-game-metres',
};

export const PLAN = [
  [-235, 91], [-242, 60], [-251, 22], [-249, -14], [-263, -48], [-250, -72],
  [-222, -95], [-180, -83], [-149, -91], [-112, -115], [-63, -114], [-15, -115],
  [36, -108], [86, -108], [125, -93], [146, -60], [184, -60], [209, -42],
  [189, -20], [208, 1], [245, -8], [271, 20], [267, 52], [291, 75], [276, 107],
  [234, 119], [154, 119], [76, 126], [3, 130], [-72, 125], [-131, 117], [-181, 123],
  [-226, 122],
];

export const DISTRICTS = [
  { key: 'gate', name: '南门发车', en: 'South Gate', node: 0, width: 13, color: '#bb523d' },
  { key: 'teaching', name: '博易教学区', en: 'Teaching Halls', node: 2, width: 9.5, color: '#b96847' },
  { key: 'library', name: '图书馆广场', en: 'Library Court', node: 6, width: 10, color: '#57785d' },
  { key: 'stadium', name: '运动场长直', en: 'Stadium Straight', node: 9, width: 11.6, color: '#3d7f81' },
  { key: 'west', name: '家和西苑', en: 'Jiahe West', node: 14, width: 7.8, color: '#a98142' },
  { key: 'hall', name: '家和堂', en: 'Jiahe Hall', node: 17, width: 9.3, color: '#c06345' },
  { key: 'east', name: '东苑与养贤府', en: 'Eastern Residence', node: 20, width: 8.9, color: '#6e8157' },
  { key: 'return', name: '留和回程直道', en: 'Return Straight', node: 25, width: 11.2, color: '#5d7c6a' },
];

export const PINGFENG_COURSE = {
  plan: PLAN, districts: DISTRICTS, checkpoints: [0, 0.25, 0.5, 0.75],
};

const PALETTES = {
  hall: ['#eab58d', '#bd745a'], school: ['#e3c18e', '#a77357'], library: ['#e4ce9f', '#728c7d'],
  gym: ['#ddd7b2', '#658c87'], dorm: ['#e1a97f', '#ac6450'],
};

const MARKERS = [
  ['boyi', '博易楼', 'Boyi Hall', -216, 2, 29, 37, 4, 'school', 0.08],
  ['law', '法学楼', 'Law Building', -211, -44, 39, 29, 4, 'school', -0.12],
  ['yuwen', '郁文楼', 'Yuwen Hall', -282, -2, 20, 35, 4, 'school', 0],
  ['library', '屏峰图书馆', 'Pingfeng Library', -175, -53, 49, 35, 6, 'library', 0.1],
  ['gym', '屏峰体育馆', 'Pingfeng Gymnasium', 16, -148, 56, 42, 3, 'gym', 0.28],
  ['west-a', '家和西苑', 'Jiahe West', 97, -66, 29, 23, 5, 'dorm', -0.05],
  ['west-b', '西苑宿舍', 'West Residence', 120, -24, 32, 22, 5, 'dorm', 0],
  ['hall', '家和堂', 'Jiahe Dining Hall', 220, -75, 36, 25, 3, 'hall', 0.11],
  ['east-a', '家和东苑', 'Jiahe East', 258, -38, 26, 29, 5, 'dorm', -0.04],
  ['east-b', '东苑宿舍', 'East Residence', 286, -29, 24, 28, 5, 'dorm', -0.04],
  ['east-c', '东苑宿舍', 'East Residence', 310, 4, 23, 33, 5, 'dorm', 0.04],
  ['yangxian', '养贤府', 'Yangxian Court', 234, 54, 36, 30, 3, 'hall', 0.07],
  ['jixian', '集贤廊', 'Jixian Walk', -150, 84, 47, 12, 1, 'hall', 0],
  ['service', '校园服务站', 'Campus Services', -172, 29, 23, 29, 3, 'school', 0.12],
];

function outline(x, z, w, d, yaw, type) {
  const shape = type === 'library' || type === 'school'
    ? [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.22], [0.27, 0.22], [0.27, 0.5], [-0.5, 0.5]]
    : [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return shape.map(([u, v]) => [x + u * w * c - v * d * s, z + u * w * s + v * d * c]);
}

export const BUILDINGS = MARKERS.map(([id, name, en, x, z, w, depth, floors, type, yaw]) => {
  const confirmedLevels = type === 'library' || type === 'gym';
  const [facadePrimaryColor, facadeSecondaryColor] = PALETTES[type];
  return {
    id, sourceId: null, sourceName: name, english: en, sourceCampusId: CAMPUS.id,
    sourceType: 'schematic', x, z, w, depth, yaw,
    footprint: outline(x, z, w, depth, yaw, type),
    floorsEstimate: floors, floorsEvidence: confirmedLevels ? 'university-publication' : 'stylized-template',
    heightEstimate: floors * 2.48 + 0.65, heightEvidence: 'game-scale',
    roofType: type === 'library' ? 'folded-dome' : type === 'gym' ? 'twin-fold' : 'flat',
    massingType: type, facadePrimaryColor, facadeSecondaryColor,
    windowRows: floors, windowColumns: Math.round(w / 4.2), windowPattern: 'inset-paper',
    entranceType: type === 'dorm' ? 'stairs' : 'canopy',
    evidenceLevel: confirmedLevels ? 'B' : 'D', confidence: confirmedLevels ? 'medium' : 'low',
  };
});
