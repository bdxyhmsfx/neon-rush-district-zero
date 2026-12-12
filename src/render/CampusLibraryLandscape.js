import * as THREE from 'three';
import { clamp, lerp } from '../core/math.js';
import { box, mesh } from './kit.js';
import { paper, paperSign, prism } from './paper.js';
import { band, beveledPlot, corridor, facingRoad, LIBRARY_END, localPoint, PILOT_END,
  WALK_INNER, WALK_OUTER } from './CampusPilotGround.js';

const COURT_STATION = 248;
const BLEND_END = LIBRARY_END - 15;

function walkEdge(s, wide, narrow) {
  return lerp(wide, narrow, clamp((s - BLEND_END) / (LIBRARY_END - BLEND_END), 0, 1));
}

export function layLibraryGround(ground, track, entrance, joinWidth, apron) {
  const walkInner = (s) => walkEdge(s, WALK_INNER, 2.08);
  const walkOuter = (s) => walkEdge(s, WALK_OUTER, 3.04);
  for (const side of [-1, 1]) {
    const name = side < 0 ? 'Outer' : 'Library';
    const strip = (label, start, end, a, b, kind) => ground.add(`${name} ${label}`,
      band(track, start, end, side, a, b), kind);
    strip('approach green ribbon', PILOT_END, LIBRARY_END, () => 1.96, (s) => walkInner(s) - .014, 'verge');
    strip('approach sidewalk', PILOT_END, LIBRARY_END, walkInner, walkOuter, 'walk');
    const lawnWidth = (s) => {
      const p = track.pose(s);
      const w = track.halfWidth(s);
      const curvedLimit = .70 / Math.max(.016, side * track.curvature(s)) - w;
      const border = side < 0 ? 28 + 3 * Math.sin((s - 162) / 24) : 20;
      let width = Math.min(border, curvedLimit);
      if (side > 0 && entrance && s > 230 && s < 284) {
        const { x, z, nx, nz } = entrance;
        const wall = ((x - p.x) * nx + (z - p.z) * nz) / (p.rx * nx + p.rz * nz) - w;
        const blend = Math.min(1, (s - 230) / 15, (284 - s) / 10);
        width = lerp(width, Math.min(width, wall - .05), blend);
      }
      width = lerp(joinWidth(side), width, clamp((s - PILOT_END) / 9, 0, 1));
      width = lerp(width, 7.2, clamp((s - BLEND_END) / (LIBRARY_END - BLEND_END), 0, 1));
      return Math.max(walkOuter(s) + .32, width);
    };
    for (const [i, [start, end]] of [[PILOT_END, 194], [194, 226], [226, 267], [267, LIBRARY_END]].entries()) {
      strip(`garden ${i + 1}`, start, end, (s) => walkOuter(s) + .035, lawnWidth,
        i % 2 === 0 ? 'meadow' : 'lawn');
    }
  }

  const bend = facingRoad(track, 190, -1, 8.25);
  ground.add('Bend rest terrace', beveledPlot(bend, 9.8, 4.1, .64), 'court', .217);
  const court = facingRoad(track, COURT_STATION, -1, 12.9);
  ground.add('Library reading court base', beveledPlot(court, 21.8, 12.6, 1.0), 'court', .217);
  ground.add('Library reading court paving', beveledPlot(court, 21.0, 11.8, .85), 'walk', .236);
  const foot = facingRoad(track, COURT_STATION, -1, WALK_OUTER - .23);
  const [x, z] = localPoint(court, 0, 5.51);
  ground.add('Library reading court link', corridor(foot, { x, z }, 4.4, 7.3), 'walk', .224);

  const turnout = facingRoad(track, 281, -1, 8.0);
  ground.add('Library east rest terrace', beveledPlot(turnout, 8.8, 4.8, .6), 'court', .215);
  if (apron) {
    ground.add('Library step apron', apron.polygon, 'court', apron.height);
  } else if (entrance) {
    const [x, z] = localPoint(entrance, 0, entrance.depth - .29);
    ground.add('Library step apron', beveledPlot({ x, z, yaw: entrance.yaw }, entrance.width + 1.0, 1.35, .24),
      'court', .216);
  }
  return court;
}

function pageY(u, z, level) {
  return level + .19 * (1 - Math.exp(-u * 7)) + .39 * u * u - .40 * z;
}

function pageStrip(positions, side, u0, u1, z0, z1, level, width, thickness = 0) {
  const face = (a, b, c, d, flip = false) => {
    if (flip !== (side < 0)) positions.push(...a, ...d, ...c, ...a, ...c, ...b);
    else positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  };
  const point = (u, z, offset = 0) => [side * (.06 + width * u), pageY(u, z, level) + offset, z];
  const cells = Math.max(2, Math.ceil((u1 - u0) * 8));
  for (let i = 0; i < cells; i++) {
    const u = lerp(u0, u1, i / cells);
    const v = lerp(u0, u1, (i + 1) / cells);
    const a = point(u, z0), b = point(u, z1), c = point(v, z1), d = point(v, z0);
    face(a, b, c, d);
    if (!thickness) continue;
    const e = point(u, z0, -thickness), f = point(u, z1, -thickness);
    const g = point(v, z1, -thickness), h = point(v, z0, -thickness);
    face(e, f, g, h, true);
    face(a, e, h, d);
    face(b, c, g, f);
    if (i === 0) face(a, b, f, e);
    if (i === cells - 1) face(d, h, g, c);
  }
}

function pageMesh(parent, positions, color) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const uv = [];
  for (let i = 0; i < positions.length; i += 3) uv.push((positions[i] + 2.7) / 5.4, (positions[i + 2] + 1.5) / 3);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return mesh(parent, geometry, paper(color));
}

export function buildReadingCourt(parent, placement, ground, court) {
  const [x, z] = localPoint(court, 0, -1.26);
  const footprint = { x, z, yaw: court.yaw + .73, width: 6.5, depth: 4.45 };
  if (!placement.keep(footprint)) return null;
  const group = new THREE.Group();
  group.scale.y = 1.52;
  group.name = 'Open Book Sculpture';
  group.position.set(x, ground.heightAt(x, z), z);
  group.rotation.y = -footprint.yaw;
  parent.add(group);
  const levels = [
    [6.48, 4.42, .0, .22, '#c4a77f'], [6.12, 4.09, .22, .13, '#e3d1b4'],
    [5.68, 3.77, .35, .62, '#648476'], [5.78, 3.87, .97, .12, '#e4d7b5'],
  ];
  for (const [width, depth, height, thickness, color] of levels) {
    const polygon = beveledPlot({ x: 0, z: 0, yaw: 0 }, width, depth, .35);
    mesh(group, prism(polygon, thickness), paper(color), 0, height, 0).receiveShadow = true;
  }
  box(group, paper('#637b64'), 0, 1.26, -.53, 4.71, .38, 2.20);
  box(group, paper('#ab875b'), 0, 1.50, 0, .18, .21, 2.77);
  for (const [level, width, depth, thickness, color] of [
    [1.59, 2.59, 1.46, .12, '#ac2243'], [1.68, 2.51, 1.40, .15, '#c1a980'],
    [1.78, 2.46, 1.36, .08, '#dfcaa6'], [1.84, 2.40, 1.31, .042, '#f0e5c9'],
  ]) {
    const positions = [];
    for (const side of [-1, 1]) pageStrip(positions, side, 0, 1, -depth, depth, level, width, thickness);
    pageMesh(group, positions, color).castShadow = level === 1.59;
  }
  for (const [width,level,bend] of [[2.28,1.91,.39],[1.97,1.97,.83],[1.45,2.04,1.33]]) {
    const sheet = [];
    for (const side of [-1,1]) pageStrip(sheet,side,0,1,-1.26,1.26,level,width,.055);
    for(let i=0;i<sheet.length;i+=3){
      const t=Math.abs(sheet[i])/width;
      sheet[i+1]+=bend*t*(1.44-.44*t);
    }
    pageMesh(group,sheet,'#fff0cd');
  }
  const lines = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const z = -1.02 + i * .265;
      pageStrip(lines, side, .15, i % 3 ? .86 : .72, z, z + .029, 1.858, 2.40);
    }
  }
  pageMesh(group, lines, '#a49271');
  const bookmark = [];
  pageStrip(bookmark, 1, .30, .40, .63, 1.37, 1.862, 2.40);
  pageMesh(group, bookmark, '#c06657');
  paperSign(group, '折页书庭', 'THE OPEN BOOK', 0, .64, 1.951, 3.50, .49, 0, '#42695d');
  return footprint;
}

export function placeLibraryProps(props, ground, track, court) {
  const { at, beside, planter } = props;
  for (const [name, s, side, offset, scale] of [
    ['RoundCourtyardTree', 167, -1, 11.5, 1.1], ['GinkgoTree', 174, 1, 10.1, .97],
    ['ColumnarStreetTree', 183, -1, 7.6, .84], ['BroadleafTree', 189, 1, 15, 1.09],
    ['RoundCourtyardTree', 199, -1, 12.6, 1.07], ['GinkgoTree', 213, -1, 12.8, 1.10],
    ['ColumnarStreetTree', 217, 1, 10.6, .83], ['BroadleafTree', 230, -1, 12.4, 1.13],
    ['ColumnarStreetTree', 234, 1, 6.6, .76], ['GinkgoTree', 274, -1, 14.5, 1.07],
    ['RoundCourtyardTree', 277, 1, 6.6, .87], ['BroadleafTree', 290, -1, 12.6, .96],
  ]) beside(name, s, side, offset, scale, { shadow: name === 'GinkgoTree' && s >= 213 });

  for (const [s, side, offset] of [[166, -1, 4.16], [181, 1, 4.08], [200, -1, 4.04],
    [215, 1, 4.10], [233, -1, 4.05], [268, -1, 4.23], [286, 1, 4.16]]) {
    beside('PromenadeLamp', s, side, offset, 1.1);
  }
  for (const [i, [s, side, offset]] of [[171, -1, 6.5], [197, 1, 6.2], [217, -1, 6.5],
    [229, 1, 5.3], [272, 1, 5.5], [285, -1, 6.0]].entries()) {
    planter('RectangularPlanter', facingRoad(track, s, side, offset), 1.20, i);
    const hedgeShift = side > 0 ? 5.6 : 4.1;
    beside('LowHedge', s + hedgeShift, side, offset + .92, 1.29);
  }
  for (const [s, side, offset] of [[163, 1, 6.3], [179, -1, 8.1], [206, -1, 6.9], [226, -1, 8.0], [293, 1, 6.55]]) {
    beside('FloweringShrub', s, side, offset, 1.25);
  }
  beside('BackrestBench', 190, -1, 8.7, 1.22);
  beside('WayfindingSign', 186, 1, 5.78, 1.27, { labels: ['图书馆', '博易教学区', '运动场'] });
  beside('TeachingNoticeBoard', 224, 1, 6.4, 1.25, { labels: ['图书馆公告'] });
  beside('CourtyardBench', 282, -1, 8.4, 1.20);
  beside('WayfindingSign', 290, 1, 5.8, 1.18, { labels: ['运动场', '图书馆', '南门'] });

  const place = (name, u, v, scale, options, angle = 0) => {
    const [x, z] = localPoint(court, u, v);
    return at(name, x, z, court.yaw + angle, scale, options);
  };
  for (const side of [-1, 1]) {
    const [x, z] = localPoint(court, side * 6.9, 3.15);
    planter('TerracedPlanter', { x, z, yaw: court.yaw }, 1.26, side + 1);
    place('BackrestBench', side * 6.3, .4, 1.22, {}, side * .43);
    place('PromenadeLamp', side * 4.5, 3.6, 1.08);
    const [tx, tz] = localPoint(court, side * 8, -3.7);
    if (place('PolygonTreeWell', side * 8, -3.7, 1.32)) {
      place(side < 0 ? 'GinkgoTree' : 'RoundCourtyardTree', side * 8, -3.7, 1.08,
        { nest: true, base: ground.heightAt(tx, tz) + .252 * 1.32, shadow: side < 0 }, side * .36);
    }
  }
  place('CampusMapKiosk', -9.1, 2.15, 1.24, { labels: ['屏峰校园导览'] }, -.18);
  place('LayeredRoundShrub', 8.9, 1.7, 1.24);
}
