import { libraryTrim } from './SpringArchitecture.js';
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import buildingUrl from '../../art_pipeline/campus_library/models/campus_library.glb?inline';
import manifest from '../../art_pipeline/campus_library/asset_manifest.json';
import { localPoint, WALK_OUTER } from './CampusPilotGround.js';
import { disposeEmbeddedGlb, loadEmbeddedGlb } from './EmbeddedGlb.js';
import { canvasTexture, mesh, softTexture } from './kit.js';
import { prism } from './paper.js';
import { containsPoint } from './RoadsidePlacement.js';

const BASE_Y = .072;
const APRON_HEIGHT = .212;
const BODY = ['MainHall', 'LeftWing', 'RightWing'];
const MESH_GROUPS = {
  'Library central hall': ['MainHall', 'HallRoof'],
  'Library dome': ['Dome'],
  'Library west wing': ['LeftWing', 'LeftWingRoof'],
  'Library east wing': ['RightWing', 'RightWingRoof'],
  'Library entrance': ['Entrance', 'Stairs', 'Nameplate', 'NameplateLettering'],
};

function distanceToOutline(polygon, x, z) {
  let distance = Infinity;
  for (const [i, [ax, az]] of polygon.entries()) {
    const [bx, bz] = polygon[(i + 1) % polygon.length];
    const dx = bx - ax;
    const dz = bz - az;
    const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    distance = Math.min(distance, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return containsPoint(polygon, x, z) ? -distance : distance;
}

function roadClearance(placement, polygons) {
  let low = 0;
  let high = 24;
  for (let i = 0; i < 14; i++) {
    const middle = (low + high) / 2;
    if (polygons.every((polygon) => placement.clearsPolygon(polygon, middle))) low = middle;
    else high = middle;
  }
  return Math.floor(low * 100) / 100;
}

function staircaseApron(transform, placement) {
  const { track } = placement;
  const nominalEdge = manifest.projections.frontmostStepZ;
  // Tuck a few centimetres under the first tread and into the outside edge of the existing walk.
  const ends = [-6.13, 6.13].map((u) => localPoint(transform, u, nominalEdge - .09));
  const [a, b] = ends.map(([x, z]) => track.project(x, z).s);
  const sections = Math.ceil(Math.abs(b - a) / .8);
  const walk = Array.from({ length: sections + 1 }, (_, i) => {
    const s = b + (a - b) * i / sections;
    const { x, z } = track.pose(s, track.halfWidth(s) + WALK_OUTER - .55);
    return [x, z];
  });
  return { polygon: [...ends, ...walk], height: APRON_HEIGHT };
}

function fitToLot(site, placement) {
  const transform = { x: site.x, z: site.z, yaw: site.yaw - Math.PI };
  const project = (outline) => outline.map(([x, z]) => localPoint(transform, x, z));
  const outlines = Object.fromEntries(Object.entries(manifest.parts)
    .map(([name, part]) => [name, project(part.projectedHullXZ)]));
  outlines['Spring arch'] = project([[-10,14], [10,14], [10,16.1], [-10,16.1]]);
  const apron = staircaseApron(transform, placement);
  const allOutlines = [...Object.values(outlines), apron.polygon];
  const liesOnLot = [...BODY, 'HallRoof', 'LeftWingRoof', 'RightWingRoof', 'Dome']
    .every((name) => outlines[name].every(([x, z]) => containsPoint(site.footprint, x, z)));
  if (!liesOnLot || !allOutlines.every((polygon) => placement.clearsPolygon(polygon, .28))) {
    throw new Error('Library footprint or stair approach outside the protected site');
  }
  const [x, z] = localPoint(transform, 0, manifest.projections.frontmostStepZ);
  const station = placement.track.project(x, z).s;
  return { transform, outlines, apron, info: {
    position: [transform.x, BASE_Y, transform.z], rotationY: -transform.yaw, scale: 1,
    dimensions: manifest.dimensions,
    stair: { x, z, station },
    bodyClearance: roadClearance(placement, BODY.map((name) => outlines[name])),
    buildingClearance: roadClearance(placement, Object.values(outlines)),
    apronClearance: roadClearance(placement, [apron.polygon]),
  } };
}

function addFooting(root) {
  // Match the building's own plinth, including the front and rear steps, on the flat book page.
  const pieces = Object.values(manifest.footprint).map((polygon) => prism(polygon, BASE_Y)
    .translate(0, .001 - BASE_Y, 0));
  const base = mesh(root, mergeGeometries(pieces), new THREE.MeshLambertMaterial({ color: '#cbbb9d' }));
  base.receiveShadow = true;
  base.name = 'Library plinth footing';
  for (const piece of pieces) piece.dispose();
}

function addContactShade(root) {
  const { mainHallXZ, leftWingXZ, rightWingXZ } = manifest.footprint;
  const map = canvasTexture(256, 192, (ctx, width, height) => {
    const x = (u) => width * (.5 + u / 52);
    const y = (v) => height * (.5 + (v + .25) / 35);
    ctx.filter = 'blur(5px)';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    for (const polygon of [mainHallXZ, leftWingXZ, rightWingXZ]) {
      ctx.beginPath();
      for (const [i, [u, v]] of polygon.entries()) {
        if (i === 0) ctx.moveTo(x(u), y(v));
        else ctx.lineTo(x(u), y(v));
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  });
  const shade = (map, opacity) => new THREE.MeshBasicMaterial({ map, color: '#515f4c',
    transparent: true, opacity, depthWrite: false });
  const body = mesh(root, new THREE.PlaneGeometry(52, 35), shade(map, .29), 0, .156 - BASE_Y, -.25);
  body.rotation.x = -Math.PI / 2;
  body.name = 'Library soft plinth shade';
  const entry = mesh(root, new THREE.PlaneGeometry(13.8, 1.4), shade(softTexture(), .23),
    0, APRON_HEIGHT + .003 - BASE_Y, manifest.projections.frontmostStepZ + .12);
  entry.rotation.x = -Math.PI / 2;
  entry.name = 'Library stair contact shade';
}

function retireFallback(fallback) {
  const original = new Set();
  const unused = new Set();
  fallback.visible = false;
  fallback.traverse((object) => {
    original.add(object);
    if (object.geometry) unused.add(object.geometry);
  });
  let scene = fallback;
  while (scene.parent) scene = scene.parent;
  scene.traverse((object) => {
    if (!original.has(object)) unused.delete(object.geometry);
  });
  // An early loading frame can upload the old walls and porch before the GLB is ready.
  for (const geometry of unused) geometry.dispose();
}

function prepareModel(scene) {
  scene.updateMatrixWorld(true);
  const source = scene.getObjectByName(manifest.name);
  if (!source || new THREE.Box3().setFromObject(source).min.y !== 0) throw new Error('Missing grounded CampusLibrary node');
  const meshes = new Map();
  scene.traverse((object) => { if (object.isMesh) meshes.set(object.name, object); });
  if (meshes.size !== manifest.meshCount || [...meshes.keys()].some((name) => !manifest.parts[name])) {
    throw new Error('Unexpected meshes in the library asset');
  }
  const bounds = new THREE.Box3();
  for (const [name, { bounds: expected }] of Object.entries(manifest.parts)) {
    const part = meshes.get(name);
    if (!part?.material?.map || !source.getObjectByName(name)) throw new Error(`Missing library module ${name}`);
    bounds.setFromObject(part, true);
    if (bounds.min.distanceTo(new THREE.Vector3(...expected.min)) > .002
      || bounds.max.distanceTo(new THREE.Vector3(...expected.max)) > .002) {
      throw new Error(`Library module does not match its measured footprint: ${name}`);
    }
  }
  const { map, side } = meshes.get('MainHall').material;
  map.anisotropy = 8;
  const paper = new THREE.MeshLambertMaterial({ map, side, color: new THREE.Color().setRGB(.95, .95, .92),
    emissiveMap: map, emissive: '#fff3e2', emissiveIntensity: .14 });
  const dome = paper.clone();
  dome.color.setRGB(.69,1.45,1.48);
  dome.emissiveIntensity=.24;
  const root = new THREE.Group();
  root.name = 'CampusLibrary';
  for (const [name, names] of Object.entries(MESH_GROUPS)) {
    const parts = names.map((part) => {
      const object = meshes.get(part);
      return object.geometry.clone().applyMatrix4(object.matrixWorld);
    });
    const piece = mesh(root, mergeGeometries(parts), name === 'Library dome' ? dome : paper);
    for (const part of parts) part.dispose();
    piece.name = name;
    piece.castShadow = true;
    // The dome's thin overlapping folds alias in the medium quality shadow map.
    // Their own atlas tones and faceted normals carry the shading at this distance.
    piece.receiveShadow = name !== 'Library dome';
  }
  for (const object of meshes.values()) object.geometry.dispose();
  for (const material of new Set([...meshes.values()].map((object) => object.material))) material.dispose();
  libraryTrim(root);
  addFooting(root);
  addContactShade(root);
  return root;
}

// Keep one CPU copy of the immutable asset. Releasing the last scene drops its GPU allocations.
let template;
let cachedModel;
let owners = 0;
let parses = 0;

function libraryModel() {
  if (!template) {
    parses++;
    template = loadEmbeddedGlb(buildingUrl).then((scene) => {
      try {
        cachedModel = prepareModel(scene);
        return cachedModel;
      } catch (error) {
        disposeEmbeddedGlb(scene);
        throw error;
      }
    }).catch((error) => {
      template = null;
      throw error;
    });
  }
  return template;
}

export class CampusLibraryBuilding {
  constructor({ parent, site, placement, fallback, fallbackWindows }) {
    this.parent = parent;
    this.site = site;
    this.placement = placement;
    this.fallback = fallback;
    this.fallbackWindows = fallbackWindows;
    this.info = { state: 'loading' };
    this.disposed = false;
  }

  load(onChange) {
    this.ready ??= this.attach(onChange);
    return this.ready;
  }

  async attach(onChange) {
    const started = performance.now();
    owners++;
    try {
      const cached = Boolean(template);
      const source = await libraryModel();
      if (this.disposed) return;
      const fit = fitToLot(this.site, this.placement);
      const { transform } = fit;
      const model = source.clone(true);
      model.position.set(transform.x, BASE_Y, transform.z);
      model.rotation.y = -transform.yaw;
      this.parent.add(model);
      this.fit = fit;
      this.model = model;
      retireFallback(this.fallback);
      this.info = { state: 'ready', ...fit.info, batchedMeshes: Object.keys(MESH_GROUPS).length,
        cached, parses, loadMs: performance.now() - started };
    } catch (error) {
      if (this.disposed) return;
      this.info = { state: 'fallback', error: error.message };
      console.warn('屏峰图书馆 GLB 加载失败，继续使用原建筑', error);
    }
    onChange(this.info.state);
  }

  cameraClearance([x, y, z]) {
    if (!this.fit) return null;
    const distances = Object.entries(this.fit.outlines)
      .filter(([name]) => y >= (manifest.parts[name]?.bounds.min[1] ?? 0) + BASE_Y
        && y <= (manifest.parts[name]?.bounds.max[1] ?? 16) + BASE_Y)
      .map(([, polygon]) => distanceToOutline(polygon, x, z));
    return distances.length ? Math.min(...distances) : null;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.model?.removeFromParent();
    this.model = null;
    if (this.ready) owners--;
    if (owners === 0 && cachedModel) disposeEmbeddedGlb(cachedModel, { closeBitmaps: false });
  }
}
