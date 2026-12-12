import * as THREE from 'three';
import { Batch, ModelBatch } from './kit.js';
import { LEAF, paper, paperSign } from './paper.js';
import { pilotStation } from './CampusPilotGround.js';

const BICYCLE_WHEEL = new THREE.TorusGeometry(.26, .035, 4, 12);
const GREEN = ['#476c4c', '#728d50', '#95a65e', '#b2b876'];
const FLOWERS = ['#cb7759', '#e2b35d', '#e3c8a2', '#b4878b'];

export function campusEntrance(parent, batch, track, placement, spec) {
  const { footprint, w, massingType, sourceName, english, facadeSecondaryColor } = spec;
  const faces = footprint.map(([ax, az], i) => {
    const [bx, bz] = footprint[(i + 1) % footprint.length];
    const length = Math.hypot(bx - ax, bz - az);
    const nx = (bz - az) / length;
    const nz = (ax - bx) / length;
    const x = (ax + bx) / 2;
    const z = (az + bz) / 2;
    const from = track.project(x, z);
    const facesRoad = (from.x - x) * nx + (from.z - z) * nz > 0;
    return { x, z, nx, nz, length, distance: facesRoad ? from.distance : Infinity };
  }).filter((face) => face.length >= 9 && Number.isFinite(face.distance)).sort((a, b) => a.distance - b.distance);
  const face = faces[0];
  if (!face) return;
  const yaw = Math.atan2(-face.nx, face.nz);
  const library = massingType === 'library';
  const width = Math.min(w * (library ? .51 : .44), face.length * .74, library ? 18.4 : 13.0);
  const desiredDepth = library ? 4.7 : 2.5;
  const depth = [desiredDepth, 2.5, 1.25].find((size) => placement.clearsRoad({
    x: face.x + face.nx * size / 2, z: face.z + face.nz * size / 2,
    width: width + .75, depth: size + .12, yaw,
  }));
  if (!depth) return;
  const model = new ModelBatch(batch, { x: face.x, y: .12, z: face.z, yaw });
  const cream = paper(library ? '#e9dcc0' : '#e9cb9e');
  const cut = paper(library ? '#faf0da' : '#f4e4be');
  const trim = paper(library ? '#577b70' : facadeSecondaryColor);
  const glass = paper(library ? '#557b72' : '#596e66');
  const dark = paper('#435c50');
  const columns = library ? [-.46, -.27, .27, .46] : [-.45, .45];
  for (let tier = 0; tier < 3; tier++) {
    const tread = depth * (1 - .19 * tier);
    model.box(tier % 2 ? cut : cream, 0, .12 + tier * .19, tread * .50, width + .55, .22, tread);
  }
  model.box(dark, 0, 2.64, .125, width * .8, 4.02, .20);
  model.box(glass, 0, 2.79, .247, width * .73, 3.52, .045);
  for (const strip of [-.36, -.18, 0, .18, .36]) {
    model.box(trim, strip * width, 2.79, .29, .14, 3.55, .055);
  }
  model.box(trim, 0, 3.19, .31, width * .75, .14, .068);
  for (const side of columns) {
    const x = side * width;
    model.box(cream, x, 2.32, depth * .74, .57, 3.9, .6);
    model.box(cut, x, 4.24, depth * .74, .76, .27, .82);
    model.box(trim, x, .52, depth * .74, .79, .23, .81);
    if (library) {
      model.box(cut, x - .19, 2.36, depth * .74 + .305, .073, 3.52, .055);
      model.box(cut, x + .19, 2.36, depth * .74 + .305, .073, 3.52, .055);
    }
  }
  model.box(trim, 0, 4.55, depth * .49, width + .48, .38, depth);
  model.box(cut, 0, 4.79, depth * .49, width + .65, .12, depth + .08);
  if (library) model.box(paper('#d5b483'), 0, 4.49, depth * .99, width + .57, .075, .065);
  const [x, y, z] = model.point(0, 5.11, depth * 1.007);
  paperSign(parent, sourceName, english, x, y, z, Math.min(width * .72, 9.7), library ? 1.68 : 1.30, yaw, facadeSecondaryColor);
  placement.reserve({
    x: face.x + face.nx * depth / 2, z: face.z + face.nz * depth / 2, width: width + .75, depth, yaw,
  });
  return { ...face, yaw, width, depth };
}

export class CampusScenery {
  constructor(parent, track, placement) {
    this.track = track;
    this.placement = placement;
    this.parent = parent;
    this.regions = new Map();
    this.m = {
      cream: paper('#e9d4ae'), edge: paper('#f5e9c9'), path: paper('#c6b797'), wood: paper('#a67b54'),
      brick: paper('#bb6d51'), pop: paper('#c98f64'), teal: paper('#588178'), dark: paper('#486154'),
      white: paper('#fcf0d0'), lawn: paper('#a9b985'), green: GREEN.map(paper), flowers: FLOWERS.map(paper),
    };
    this.libraryExit();

    this.courtyards();

    for (const region of this.regions.values()) {
      region.batch.flush();
      region.bounds = new THREE.Box3().setFromObject(region.group);
    }
  }

  beside(s, offset, width, depth, turn = true) {
    const pose = this.placement.alongside(s, offset, width, depth, { turn: turn ? Math.sign(offset) * Math.PI / 2 : 0 });
    if (!pose) return null;
    const tile = Math.floor(pose.s / 123);
    if (!this.regions.has(tile)) {
      const group = new THREE.Group();
      this.parent.add(group);
      this.regions.set(tile, { group, batch: new Batch(group) });
    }
    return new ModelBatch(this.regions.get(tile).batch, { ...pose, y: .095 });
  }

  update(players, menu, distance) {
    for (const { group, bounds } of this.regions.values()) {
      group.visible = menu || players.some(({ x, z }) => {
        const dx = Math.max(bounds.min.x - x, x - bounds.max.x, 0);
        const dz = Math.max(bounds.min.z - z, z - bounds.max.z, 0);
        return dx * dx + dz * dz < distance * distance;
      });
    }
  }

  libraryExit() {
    const lawn = this.beside(310, -10.6, 6.3, 5.2);
    if (!lawn) return;
    this.flowerBed(lawn, 0, 0, 0, 5.8, 4.75, 0);
    this.bench(lawn, .19, .26, .51, 2.82);
  }

  courtyards() {
    const entries = [
      [16, -1, '南门导览', 'CAMPUS MAP', false], [33, 1, '校园竞速', 'RACE DAY', false],
      [87, 1, '博易教学区', 'TEACHING HALLS', true], [115, -1, '自行车停放', 'CYCLE PARK', true],
      [153, 1, '校园公告', 'NOTICE BOARD', true], [581, 1, '家和西苑', 'RESIDENCE WEST', true],
      [622, -1, '校园便利站', 'CAMPUS STORE', true], [699, -1, '家和堂', 'DINING HALL', false],
      [747, 1, '校园活动', 'CAMPUS EVENTS', false], [789, -1, '家和东苑', 'RESIDENCE EAST', true],
      [838, 1, '养贤府', 'YANGXIAN COURT', true], [912, -1, '校园服务', 'CAMPUS SERVICES', false],
    ];
    for (const [i, [s, side, title, label, cycles]] of entries.entries()) {
      if (pilotStation(s)) continue;
      const lot = this.beside(s, side * 13.5, 9.85, 6.35);
      if (!lot) continue;
      const { edge, path, dark, teal, brick, cream } = this.m;
      const shade = i % 3 === 0 ? brick : teal;
      lot.box(path, 0, .14, 0, 9.45, .26, 5.77);
      lot.box(edge, 0, .29, 0, 9.18, .10, 5.54);
      lot.box(shade, -1.03, .46, -.52, 4.4, .27, 3.45);
      for (const x of [-3, 1.15]) for (const z of [-1.86, .82]) {
        lot.box(dark, x, 1.63, z, .14, 2.68, .15);
      }
      lot.box(shade, -.95, 2.91, -.81, 4.8, .19, 3.21, 0, -.17);
      lot.box(cream, -.95, 2.74, .82, 4.83, .15, .18);
      paperSign(lot.batch.parent, title, label, ...lot.point(-.9, 2.29, .92), 3.6, .91, lot.yaw, shade.color.getStyle());
      for (const [x, tint] of [[2.8, teal], [3.42, brick], [4.04, dark]]) {
        lot.box(tint, x, .76, -.02, .46, .82, .47);
        lot.box(cream, x, 1.02, .229, .23, .072, .055);
      }
      if (cycles) {
        for (let n = 0; n < 3; n++) this.bicycle(lot, -2.75 + n * 1.72, .31, 1.91, n);
      } else {
        this.bench(lot, .11, .34, 1.65, 2.7);
      }
      this.flowerBed(lot, 3.25, .32, 1.35, 2.35, 1.34, i % 4);
    }
  }

  flowerBed(model, x, y, z, width, depth, variant) {
    const { cream, green, flowers } = this.m;
    model.box(cream, x, y + .16, z, width, .31, depth);
    model.box(green[0], x, y + .35, z, width * .89, .14, depth * .84);
    for (let n = 0; n < 6; n++) {
      const left = x + (n - 2.5) * width * .135;
      const front = z + (n % 2 ? .21 : -.21) * depth;
      model.add(LEAF, green[1 + n % 3], left, y + .54, front, .76, .46, .63, n);
      model.add(LEAF, flowers[(variant + n) % 4], left + .09, y + .72, front + .11, .38, .22, .4, n);
    }
  }

  bench(model, x, y, z, width) {
    const { dark, wood, edge } = this.m;
    for (const side of [-1, 1]) model.box(dark, x + side * width * .35, y + .27, z, .14, .53, .59);
    model.box(wood, x, y + .58, z, width, .12, .67);
    model.box(edge, x, y + .93, z - .41, width, .28, .10);
  }

  bicycle(model, x, y, z, variant) {
    const { dark, wood, flowers } = this.m;
    for (const wheel of [-.38, .38]) model.add(BICYCLE_WHEEL, dark, x + wheel, y + .28, z, 1, 1, 1);
    model.box(flowers[variant], x, y + .46, z, .69, .08, .07, 0, 0, .21);
    model.box(wood, x - .14, y + .63, z, .22, .07, .11);
    model.box(dark, x + .29, y + .55, z, .055, .55, .055, 0, 0, -.23);
    model.box(dark, x + .37, y + .80, z, .29, .05, .072);
  }

}
