import { SpringGarden } from './SpringGarden.js';
import * as THREE from 'three';
import { Batch, COLUMN, PLANE, canvasTexture, mesh, softTexture } from './kit.js';
import { CampusAssetLibrary, CAMPUS_ASSETS, assetFootprint } from './CampusAssetLibrary.js';
import { band, beveledPlot, CampusPilotGround, corridor, facingRoad, LIBRARY_END, localPoint, PILOT_END, PILOT_START,
  WALK_INNER, WALK_OUTER } from './CampusPilotGround.js';
import { buildReadingCourt, layLibraryGround, placeLibraryProps } from './CampusLibraryLandscape.js';
import { LEAF, paper } from './paper.js';

const GREEN = ['#63885c', '#87a775', '#9cba79'];
const BED_FLOWERS = ['CreamGoldFlowers', 'RoseLilacFlowers', 'CampusMixedFlowers'];

function lawnWidth(track, s, side, front) {
  const p = track.pose(s);
  const width = track.halfWidth(s);
  const inside = Math.max(.02, side * track.curvature(s));
  const curveLimit = .76 / inside - width;
  let boundary;
  if (side < 0) {
    const transition = Math.min(1, Math.max(0, (s - 61) / 20), Math.max(0, (123 - s) / 18));
    boundary = (p.x - (-282 + (front.x + .05 + 282) * transition)) / p.rx - width;
  } else {
    const transition = Math.min(1, Math.max(0, (s - 40) / 18));
    boundary = (-225 - 8.5 * transition - p.x) / p.rx - width;
  }
  return Math.max(5.4, Math.min(26, curveLimit, boundary));
}

function layGround(ground, track, yuwen, cycle) {
  for (const side of [-1, 1]) {
    const sideName = side < 0 ? 'west' : 'east';
    const strip = (name, kind, start, end, a, b) => ground.add(`${sideName} ${name}`,
      band(track, start, end, side, a, b), kind);
    strip('roadside green ribbon', 'verge', PILOT_START, PILOT_END, () => 1.96, () => WALK_INNER - .015);
    strip('continuous sidewalk', 'walk', PILOT_START, PILOT_END, () => WALK_INNER, () => WALK_OUTER);
    for (const [index, [start, end]] of [[27, 61], [61, 113], [113, 157]].entries()) {
      strip(`lawn ${index + 1}`, index === 1 ? 'lawn' : 'meadow', start, end,
        () => WALK_OUTER + .035, (s) => lawnWidth(track, s, side, yuwen));
    }
  }

  ground.add('Outer shaded meadow', [[-312, 66], [-286, 65], [-277, 55], [-275, 26],
    [-276, 14], [-293, 14], [-294, -17], [-281, -18], [-276, -33], [-279, -56],
    [-281, -71], [-302, -74], [-313, -62]], 'meadow', .104);

  const yuwenStation = track.project(yuwen.x, yuwen.z).s;
  const sidewalk = (s, side) => track.pose(s, side * (track.halfWidth(s) + WALK_OUTER - .25));
  ground.add('Yuwen main approach', corridor(sidewalk(yuwenStation, -1), yuwen, 4.7, 4.1), 'court', .231);
  ground.add('Yuwen forecourt', beveledPlot({ x: yuwen.x + 6.55, z: yuwen.z, yaw: -Math.PI / 2 }, 14.1, 5.5), 'court');
  ground.add('Boyi entry apron', corridor(sidewalk(93, 1), { x: -232.96, z: .64 }, 3.4, 5.1), 'court');
  ground.add('South Gate orientation court', beveledPlot(facingRoad(track, 39, 1, 7.2), 12.5, 4.8), 'court');
  ground.add('Bicycle court', beveledPlot(cycle, 11.1, 7.5), 'court');
  const [x, z] = localPoint(cycle, 0, 3.42);
  ground.add('Bicycle court link', corridor(sidewalk(cycle.s, 1), { x, z }, 2.7, 3.3), 'walk', .211);
  ground.add('Bend garden turnout', beveledPlot(facingRoad(track, 140, -1, 7.1), 8.2, 4.75), 'court');
}

function words(ctx, text, x, y, size, color, maxWidth) {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px "Microsoft YaHei UI", sans-serif`;
  ctx.fillText(text, x, y, maxWidth);
}

function signTexture(content, panel) {
  const height = Math.max(52, Math.round(384 * panel.height / panel.width));
  return canvasTexture(384, height, (ctx, w, h) => {
    ctx.fillStyle = '#f0e7d5';
    ctx.fillRect(0, 0, w, h);
    if (panel.name.startsWith('arrow')) {
      words(ctx, content, 21, h * .71, h * .59, '#365c4d', w - 42);
      return;
    }
    ctx.fillStyle = '#44735f';
    ctx.fillRect(0, 0, w, 42);
    words(ctx, content, 16, 30, 25, '#fff2db', w - 32);
    if (panel.name === 'campus_map') {
      ctx.fillStyle = '#a6b991';
      for (const [x, y, width, depth] of [[21, 58, 129, 71], [202, 70, 132, 55], [20, 153, 177, 51], [258, 142, 96, 57]]) {
        ctx.beginPath();
        ctx.roundRect(x, y, width, depth, 9);
        ctx.fill();
      }
      ctx.strokeStyle = '#756656';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(57, 224);
      ctx.bezierCurveTo(173, 192, 142, 158, 212, 140);
      ctx.bezierCurveTo(280, 121, 302, 105, 283, 56);
      ctx.stroke();
      for (const [name, x, y] of [['南门', 60, 219], ['郁文楼', 149, 167], ['博易楼', 230, 131], ['图书馆', 278, 67]]) {
        ctx.fillStyle = '#b46d51';
        ctx.beginPath();
        ctx.arc(x, y - 6, 6, 0, Math.PI * 2);
        ctx.fill();
        words(ctx, name, x + 10, y, 18, '#304f42', 82);
      }
    } else {
      words(ctx, '博易教学区 · 郁文楼', 18, 84, 24, '#365c4d', w - 36);
      words(ctx, '步行入口与自行车停放导览', 18, 126, 20, '#81614c', w - 36);
      ctx.fillStyle = '#b8795b';
      ctx.fillRect(18, 147, w - 36, 4);
    }
  });
}

function buildSigns(parent, entries) {
  const front = new THREE.Vector3(0, 0, 1);
  for (const { name, x, y, z, yaw, scale, labels } of entries) {
    if (!labels) continue;
    const anchor = new THREE.Group();
    anchor.position.set(x, y, z);
    anchor.rotation.y = -yaw;
    anchor.scale.setScalar(scale);
    parent.add(anchor);
    for (const [i, panel] of CAMPUS_ASSETS[name].panels.entries()) {
      const material = new THREE.MeshBasicMaterial({ map: signTexture(labels[i], panel) });
      const plate = mesh(anchor, PLANE, material);
      const normal = new THREE.Vector3(...panel.normal).normalize();
      plate.position.fromArray(panel.center).addScaledVector(normal, .008);
      plate.quaternion.setFromUnitVectors(front, normal);
      plate.scale.set(panel.width, panel.height, 1);
    }
  }
}

function propPlacement(track, placement, ground, selectTile) {
  const entries = [];
  const skipped = [];
  function put(name, pose, scale = 1, { labels, nest = false, base, shadow = false } = {}) {
    const { x, z, yaw } = pose;
    const tile = selectTile(name, x, z);
    const dynamicShadow = shadow && ['CampusCycleShelter', 'BlossomTree', 'GinkgoTree'].includes(name);
    const item = { name, x, z, yaw, scale, shadow: dynamicShadow, tile, labels, y: base ?? ground.heightAt(x, z) };
    const footprint = assetFootprint(item);
    if (!(nest ? placement.clearsRoad(footprint) : placement.keep(footprint))) {
      skipped.push({ name, x, z });
      return false;
    }
    entries.push(item);
    return true;
  }

  const beside = (name, s, side, offset, scale, opts) => put(name, facingRoad(track, s, side, offset), scale, opts);
  const at = (name, x, z, yaw, scale, opts) => put(name, { x, z, yaw }, scale, opts);
  function planter(name, pose, scale, variety) {
    if (!put(name, pose, scale)) return;
    const surface = ground.heightAt(pose.x, pose.z);
    for (const [i, slot] of CAMPUS_ASSETS[name].planting_areas.entries()) {
      const [u, elevation, v] = slot.center;
      const offsets = slot.width > 1.8 ? [-.52, .52] : [0];
      const flowerScale = Math.min(.89, slot.depth) * scale;
      for (const offset of offsets) {
        const [x, z] = localPoint(pose, (u + offset) * scale, v * scale);
        at(BED_FLOWERS[(i + variety) % 3], x, z, pose.yaw, flowerScale, { nest: true, base: surface + elevation * scale });
      }
    }
  }
  return { entries, skipped, beside, at, planter };
}

function stageProps(track, placement, ground, yuwen, cycle) {
  const { entries, skipped, beside, at, planter } = propPlacement(track, placement, ground, (name, x, z) => {
    const foliage = ['trees', 'flowers', 'shrubs'].includes(CAMPUS_ASSETS[name].category);
    return foliage && track.project(x, z).s >= 86 ? 1 : 0;
  });

  beside('CampusMapKiosk', 38, 1, 7.5, 1.2, { labels: ['屏峰校园导览'] });
  beside('TeachingNoticeBoard', 43.6, 1, 7.7, 1.05, { labels: ['校园公告'] });
  beside('WayfindingSign', 48, -1, 6.5, 1.10, { labels: ['郁文楼', '南门', '图书馆'] });
  beside('WayfindingSign', 120, 1, 5.9, 1.12, { labels: ['自行车停放', '博易教学区', '图书馆'] });
  for (const [name, s, side, offset, scale] of [
    ['BroadleafTree', 31, -1, 9.1, .88], ['ColumnarStreetTree', 38, -1, 8.1, .75],
    ['RoundCourtyardTree', 42, -1, 14.0, 1.15], ['BroadleafTree', 49, -1, 11.7, .97],
    ['GinkgoTree', 56, -1, 15.3, 1.04], ['RoundCourtyardTree', 63, -1, 10.7, .88],
    ['ColumnarStreetTree', 48, 1, 9.8, .81], ['BroadleafTree', 55, 1, 10.2, .93],
    ['RoundCourtyardTree', 66, 1, 8.1, .86], ['ColumnarStreetTree', 76, 1, 9.4, .78],
    ['BroadleafTree', 105, 1, 10.4, 1.02], ['RoundCourtyardTree', 112, 1, 11.7, .84],
    ['ColumnarStreetTree', 120, -1, 10.8, .78], ['GinkgoTree', 130, -1, 15.0, 1.02],
    ['BroadleafTree', 140, -1, 12.1, 1.08], ['RoundCourtyardTree', 151, -1, 10.1, .93],
  ]) beside(name, s, side, offset, scale, { shadow: true });

  for (const [i, [s, side, offset]] of [[35, -1, 6.3], [43, -1, 6.65], [52, -1, 6.55], [69, -1, 6.2], [69.5, 1, 6.3],
    [77, -1, 9.1], [118, -1, 6.7], [133, -1, 6.1], [141, 1, 6.05], [149, 1, 6.1]].entries()) {
    planter('RectangularPlanter', facingRoad(track, s, side, offset), 1.06, i);
    if (i % 3 !== 0) beside('LowHedge', s + 2.85, side, offset - .05, 1.06);
  }
  for (const [s, side, offset] of [[32, -1, 4.0], [46, 1, 4.02], [62, -1, 4.19], [83, 1, 4.04],
    [103, -1, 4.14], [126, 1, 4.02], [138, -1, 4.24], [154, 1, 4.04]]) {
    beside('CampusStreetLamp', s, side, offset, .96);
  }

  for (const side of [-1, 1]) {
    const z = yuwen.z + side * 5.1;
    planter('TerracedPlanter', { x: yuwen.x + 6.5, z, yaw: -Math.PI / 2 }, 1.28, side + 1);
    at('PromenadeLamp', yuwen.x + 8.40, yuwen.z + side * 2.85, -Math.PI / 2, .94);
    at('BackrestBench', yuwen.x + 6.65, yuwen.z + side * 8.0, side > 0 ? Math.PI : 0, 1.16);
    at('FloweringShrub', yuwen.x + 9.8, yuwen.z + side * 5.9, -.76, 1.18);
    at('LowHedge', yuwen.x + 6.65, yuwen.z + side * 9.35, .1, 1.28);
  }
  at('BlossomTree', yuwen.x - 1.9, yuwen.z + 24.0, -.43, 1.13, { shadow: true });
  at('RoundCourtyardTree', yuwen.x - .40, yuwen.z - 19.9, .46, 1.10);
  at('LayeredRoundShrub', yuwen.x + 4.9, yuwen.z + 16.8, .18, 1.13);
  at('LayeredRoundShrub', yuwen.x + 7.8, yuwen.z - 16.0, .23, 1.06);
  if (at('PolygonTreeWell', yuwen.x + 11.7, yuwen.z + 9.3, .17, 1.26)) {
    at('ColumnarStreetTree', yuwen.x + 11.7, yuwen.z + 9.3, .6, .73,
      { nest: true, shadow: true, base: ground.heightAt(yuwen.x + 11.7, yuwen.z + 9.3) + .252 * 1.26 });
  }
  beside('CourtyardBench', 74, -1, 6.35, 1.12);
  beside('CourtyardBench', 110, -1, 7.70, 1.13);
  beside('FloweringShrub', 115.9, -1, 8.45, 1.08);
  beside('CourtyardBench', 140, -1, 7.62, 1.14);
  planter('TerracedPlanter', facingRoad(track, 144, -1, 7.55), 1.06, 2);
  beside('PromenadeLamp', 137.5, -1, 6.5, 1.02);
  beside('TeachingNoticeBoard', 101, 1, 8.1, .99, { labels: ['博易教学区'] });

  const [cx, cz] = localPoint(cycle, -.45, -.89);
  const base = ground.heightAt(cx, cz);
  if (at('CampusCycleShelter', cx, cz, cycle.yaw, 1.40, { shadow: true })) {
    const dock = (name, u, v, scale, extra = 0, turn = 0) => {
      const [x, z] = localPoint(cycle, u, v);
      at(name, x, z, cycle.yaw + turn, scale, { nest: true, base: base + extra });
    };
    dock('ModularCycleRack', -.68, -.96, 1.62, .178);
    dock('ModularCycleRack', 3.45, 1.7, 1.15, 0, Math.PI / 2);
    for (const [i, x] of [-2.08, -1.12, -.12, .92, 2.0].entries()) {
      dock('CampusBicycle', x, -.72, .98, .182, (i % 3 - 1) * .07);
    }
    dock('CampusBicycle', 3.52, 1.46, 1.04, .083, Math.PI / 2);
  }
  planter('RectangularPlanter', facingRoad(track, 125.5, 1, 7.4), 1.05, 0);
  return { entries, skipped };
}

function contactShadows(parent, entries) {
  const material = new THREE.MeshBasicMaterial({ map: softTexture(), color: '#505c4d',
    transparent: true, opacity: .24, depthWrite: false });
  const batch = new Batch(parent);
  for (const item of entries) {
    const { name, x, z, width, depth, yaw } = { ...item, ...assetFootprint(item) };
    const category = CAMPUS_ASSETS[name].category;
    if (category === 'flowers') continue;
    batch.add(PLANE, material, x, item.y + .012, z, width * 1.14, depth * 1.14, 1, yaw, -Math.PI / 2);
    if (category === 'trees' && !item.shadow) {
      batch.add(PLANE, material, x - .72, item.y + .013, z - .94, width * .75, depth * 1.55, 1, .50, -Math.PI / 2);
    }
  }
  batch.flush();
}

function simpleTrees(parent, placement, ground, entries = null) {
  const trees = entries ?? [[-294, 38, 4.5], [-303, 31, 6.0], [-294, 22, 5.8], [-306, 14, 6.8],
    [-304, -16, 5.72], [-299, -25, 6.9], [-290, -29, 4.9], [-302, -37, 5.8], [-314, -48, 7.4],
    [-290, -50, 4.65], [-306, -59, 6.2]].map(([x, z, height], i) => ({ x, z, height, yaw: i * 1.11 }));
  const batch = new Batch(parent);
  let count = 0;
  for (const { x, z, yaw, height, maxWidth = Infinity } of trees) {
    const crown = Math.min(height * .76, maxWidth);
    if (!entries && !placement.keep({ x, z, yaw, width: crown + .55, depth: crown + .55 })) continue;
    const y = ground.heightAt(x, z);
    batch.add(COLUMN, paper('#856e51'), x, y + height * .29, z, height * .08, height * .58, height * .08);
    batch.add(LEAF, paper(GREEN[count % 3]), x, y + height * .67, z, crown, height * .65, crown, yaw);
    batch.add(LEAF, paper(GREEN[(count + 1) % 3]), x + .32, y + height * .88, z, crown * .78, height * .5, crown * .8,
      yaw + .36, .15);
    count++;
  }
  batch.flush();
  return count;
}

function clearance(check, upper = 12) {
  let low = .20;
  let high = upper;
  for (let i = 0; i < 11; i++) {
    const mid = (low + high) / 2;
    if (check(mid)) low = mid;
    else high = mid;
  }
  return Math.floor(low * 100) / 100;
}

export class CampusPilotLandscape {
  constructor(parent, track, placement, libraryEntrance) {
    this.root = new THREE.Group();
    this.root.name = 'South Gate to Boyi pilot landscape';
    parent.add(this.root);
    this.track = track;
    this.placement = placement;
    this.libraryEntrance = libraryEntrance;
    this.disposed = false;
    this.info = { state: 'loading' };
  }

  async load(building, libraryBuilding, onChange) {
    const started = performance.now();
    const library = this.library = new CampusAssetLibrary();
    await Promise.all([building.ready, libraryBuilding.ready]);
    if (this.disposed) return;
    const yuwen = building.info.front ?? { x: building.site.x + building.site.w / 2, z: building.site.z };
    const cycle = facingRoad(this.track, 121.5, 1, 12.2);
    const ground = new CampusPilotGround(this.root, this.placement);
    layGround(ground, this.track, yuwen, cycle);
    const { entries, skipped } = stageProps(this.track, this.placement, ground, yuwen, cycle);
    const backdropTrees = simpleTrees(this.root, this.placement, ground);
    const pilotSurfaces = ground.surfaces.slice();
    const pilotRejected = ground.rejected.slice();
    const readingCourt = layLibraryGround(ground, this.track, this.libraryEntrance,
      (side) => lawnWidth(this.track, PILOT_END, side, yuwen), libraryBuilding.fit?.apron);
    const book = buildReadingCourt(this.root, this.placement, ground, readingCourt);
    const libraryProps = propPlacement(this.track, this.placement, ground,
      (_name, x, z) => this.track.project(x, z).s < 226 ? 2 : 3);
    placeLibraryProps(libraryProps, ground, this.track, readingCourt);
    const allEntries = [...entries, ...libraryProps.entries];
    const wingSurfaces = ground.surfaces.slice(pilotSurfaces.length);
    ground.flush();
    this.spring = new SpringGarden(this.root, this.track, this.placement);
    onChange('loading');
    const parsed = await library.ready;
    if (this.disposed) return;
    let state = 'fallback';
    let batches = 0;
    if (parsed) {
      try {
        batches = library.addTo(this.root, allEntries);
        buildSigns(this.root, allEntries);
        contactShadows(this.root, allEntries);
        state = 'ready';
      } catch (error) {
        library.dispose();
        console.warn('屏峰环线公共资产布置失败', error);
      }
    }
    if (state === 'fallback') {
      const available = allEntries.filter((item) => CAMPUS_ASSETS[item.name].category === 'trees');
      simpleTrees(this.root, this.placement, ground, available.map((item) => ({
        ...item, height: CAMPUS_ASSETS[item.name].dimensions.height * item.scale * .79,
        maxWidth: Math.min(CAMPUS_ASSETS[item.name].dimensions.width, CAMPUS_ASSETS[item.name].dimensions.depth)
          * .84 * item.scale,
      })));
    }
    this.info = {
      state, loadMs: performance.now() - started, range: [PILOT_START, PILOT_END], yuwen, backdropTrees, batches,
      assets: entries.reduce((totals, entry) => ({ ...totals, [entry.name]: (totals[entry.name] ?? 0) + 1 }), {}),
      rejectedProps: skipped, rejectedSurfaces: pilotRejected,
      roadClear: entries.every((item) => this.placement.clearsRoad(assetFootprint(item))),
      propClearance: clearance((margin) => entries.every((item) => this.placement.clearsRoad(assetFootprint(item), margin))),
      groundClearance: clearance((margin) => pilotSurfaces.every((surface) => this.placement.clearsPolygon(surface.polygon, margin))),
      buildingClearance: building.info.footprint && clearance(
        (margin) => this.placement.clearsRoad(building.info.footprint, margin), 25),
      surfaces: pilotSurfaces.map(({ name }) => name),
      library: {
        range: [PILOT_END, LIBRARY_END],
        book: Boolean(book),
        instances: libraryProps.entries.length,
        rejectedProps: libraryProps.skipped,
        rejectedSurfaces: ground.rejected.slice(pilotRejected.length),
        roadClear: Boolean(book) && this.placement.clearsRoad(book)
          && libraryProps.entries.every((item) => this.placement.clearsRoad(assetFootprint(item)))
          && wingSurfaces.every((surface) => this.placement.clearsPolygon(surface.polygon)),
        propClearance: book && clearance((margin) => this.placement.clearsRoad(book, margin)
          && libraryProps.entries.every((item) => this.placement.clearsRoad(assetFootprint(item), margin))),
        groundClearance: clearance((margin) => wingSurfaces.every(
          ({ polygon }) => this.placement.clearsPolygon(polygon, margin))),
        surfaces: wingSurfaces.map(({ name }) => name),
      },
    };
    onChange(state);
  }

  dispose() {
    this.disposed = true;
    this.library?.dispose();
  }
}
