import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { seededRandom } from '../core/math.js';
import { canvasTexture, mesh } from './kit.js';
import { paper, prism } from './paper.js';
import { containsPoint } from './RoadsidePlacement.js';

export const PILOT_START = 27;
export const PILOT_END = 157;
export const LIBRARY_END = 298;
export const WALK_INNER = 2.42;
export const WALK_OUTER = 5.10;

const SURFACES = {
  lawn: { color: '#96b782', height: .151, edge: '#c6bf92' },
  meadow: { color: '#a5bd8c', height: .142, edge: '#c6bf92' },
  verge: { color: '#829e6c', height: .119, edge: '#c6bf92' },
  walk: { color: '#f1e7d1', height: .205, edge: '#dcc8a5', paving: true },
  court: { color: '#e5d6bf', height: .222, edge: '#cbbb96', paving: true },
};

export function pilotStation(s, margin = 0) {
  return s >= PILOT_START - margin && s <= PILOT_END + margin;
}

export function libraryStation(s) {
  return s >= PILOT_END && s <= LIBRARY_END;
}

export function facingRoad(track, s, side, setback) {
  const pose = track.pose(s, side * (track.halfWidth(s) + setback));
  return { ...pose, yaw: pose.yaw + side * Math.PI / 2 };
}

export function band(track, start, end, side, inner, outer) {
  const length = Math.ceil((end - start) / 1.45);
  const stations = Array.from({ length: length + 1 }, (_, i) => start + (end - start) * i / length);
  const edge = (sequence, offset) => sequence.map((s) => {
    const { x, z } = track.pose(s, side * (track.halfWidth(s) + offset(s)));
    return [x, z];
  });
  return [...edge(stations, inner), ...edge(stations.reverse(), outer)];
}

export function localPoint({ x, z, yaw }, u, v) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [x + c * u - s * v, z + s * u + c * v];
}

export function beveledPlot(pose, width, depth, bevel = .35) {
  const u = width / 2;
  const v = depth / 2;
  const b = Math.min(u * .4, v * .4, bevel);
  return [[-u + b, -v], [u - b, -v], [u, -v + b], [u, v - b], [u - b, v], [-u + b, v],
    [-u, v - b], [-u, -v + b]].map(([x, z]) => localPoint(pose, x, z));
}

export function corridor(from, to, startWidth, endWidth) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  const p = (point, width) => [[point.x - width * dz / (2 * length), point.z + width * dx / (2 * length)],
    [point.x + width * dz / (2 * length), point.z - width * dx / (2 * length)]];
  return [...p(from, startWidth), ...p(to, endWidth).reverse()];
}

function groundTexture(paving) {
  const random = seededRandom(paving ? 8014 : 41857);
  const map = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = paving ? '#c9c5ba' : '#f0f0e8';
    ctx.fillRect(0, 0, w, h);
    if (paving) {
      for (let row = 0; row < 6; row++) {
        for (let col = -1; col < 4; col++) {
          const value = 229 + Math.floor(random() * 23);
          const x = col * 64 + (row % 2) * 32;
          const y = row * h / 6;
          ctx.fillStyle = `rgb(${value},${value},${value - 2})`;
          ctx.fillRect(x + 1.1, y + 1.1, 61.8, h / 6 - 2.2);
          ctx.fillStyle = '#fffc';
          ctx.fillRect(x + 1.1, y + 1.1, 61.8, .9);
        }
      }
    } else {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = '#485f4711';
        ctx.fillRect(0, i * 64, w, 31);
      }
    }
    for (let i = 0; i < 3600; i++) {
      ctx.fillStyle = i % 4 ? '#55594416' : '#ffffff75';
      ctx.fillRect(random() * w, random() * h, .5 + random() * 3.8, .35 + random() * .45);
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

export class CampusPilotGround {
  constructor(parent, placement) {
    this.parent = parent;
    this.placement = placement;
    this.layers = new Map();
    this.mats = new Map();
    this.maps = new Map();
    this.surfaces = [];
    this.rejected = [];
  }

  material(kind) {
    if (!this.mats.has(kind)) {
      const { color, paving = false } = SURFACES[kind];
      if (!this.maps.has(paving)) this.maps.set(paving, groundTexture(paving));
      this.mats.set(kind, new THREE.MeshLambertMaterial({ color, map: this.maps.get(paving) }));
    }
    return this.mats.get(kind);
  }

  add(name, polygon, kind, height = SURFACES[kind].height) {
    if (!this.placement.clearsPolygon(polygon, .28)) {
      this.rejected.push(name);
      return false;
    }
    const style = SURFACES[kind];
    const base = style.paving ? .024 : .033;
    const lip = style.paving ? .067 : .046;
    this.layer(polygon, base, height - lip, paper(style.edge), 10);
    this.layer(polygon, height - lip, height, this.material(kind), style.paving ? 3.2 : 7.8);
    this.surfaces.push({ name, polygon, height });
    return true;
  }

  layer(polygon, bottom, top, material, repeat) {
    const geometry = prism(polygon, top - bottom);
    geometry.translate(0, bottom, 0);
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / repeat, position.getZ(i) / repeat);
    if (!this.layers.has(material)) this.layers.set(material, { pieces: [], top: 0 });
    const layer = this.layers.get(material);
    layer.pieces.push(geometry);
    layer.top = Math.max(layer.top, top);
  }

  heightAt(x, z) {
    let height = .019;
    for (const surface of this.surfaces) {
      if (containsPoint(surface.polygon, x, z)) height = Math.max(height, surface.height);
    }
    return height;
  }

  flush() {
    for (const [material, { pieces, top }] of this.layers) {
      const surface = mesh(this.parent, mergeGeometries(pieces), material);
      // Fill depth before the underlying book sheet to avoid shading hidden paper layers.
      surface.renderOrder = -1 - top;
      surface.receiveShadow = true;
      for (const piece of pieces) piece.dispose();
    }
    this.layers.clear();
  }
}
