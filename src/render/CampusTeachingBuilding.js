import { Box3, Color, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import teachingGlb from '../../art_pipeline/pilot/teaching_building.glb?inline';
import { disposeEmbeddedGlb, loadEmbeddedGlb } from './EmbeddedGlb.js';
import { canvasTexture, mesh } from './kit.js';

export const TEACHING_BUILDING_SITE = 'yuwen';
const SHEET_Y = .012;
const LOT_MARGIN = .60;
const UP = new Vector3(0, 1, 0);
const ROOF_SEAM = new Color('#a54e38');
const SHADOW_MATERIALS = new Set(['Honey card', 'Ivory card', 'Terracotta shadow', 'Terracotta card', 'Sandstone paving']);

function addContactShade(model, bounds) {
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const map = canvasTexture(96, 96, (ctx, w, h) => {
    ctx.fillStyle = '#fff';
    ctx.filter = 'blur(7px)';
    ctx.fillRect(9, 10, w - 18, 64);
  });
  const material = new MeshBasicMaterial({
    map, color: '#70604c', transparent: true, opacity: .27, depthWrite: false,
  });
  // Keep a soft contact shade when the track's player-centred shadow map is out of range.
  const shade = mesh(model, new PlaneGeometry(size.x, size.z), material,
    center.x, bounds.min.y - .005, center.z);
  shade.rotation.x = -Math.PI / 2;
}

export class CampusTeachingBuilding {
  constructor({ parent, site, placement, fallback, fallbackWindows }) {
    this.parent = parent;
    this.site = site;
    this.placement = placement;
    this.fallback = fallback;
    this.fallbackWindows = fallbackWindows;
    this.model = null;
    this.disposed = false;
    this.info = { state: 'loading' };
  }

  fitToLot(model) {
    const building = model.getObjectByName('TeachingBuilding');
    const plaza = model.getObjectByName('FrontPlaza');
    if (!building || !plaza) throw new Error('GLB is missing the building or plaza');

    const bounds = new Box3().setFromObject(model);
    const plazaBounds = new Box3().setFromObject(plaza);
    const size = bounds.getSize(new Vector3());
    const { x, z, w, depth, heightEstimate, yaw } = this.site;
    const heading = yaw - Math.PI / 2;
    // Turn the front toward the road. Local width now fits the lot's longer side.
    const scale = Math.min((depth - LOT_MARGIN) / size.x, (w - LOT_MARGIN) / size.z,
      (heightEstimate + 1.2) / size.y);
    const footprint = { x, z, yaw: heading, width: size.x * scale, depth: size.z * scale };
    if (!Number.isFinite(scale) || scale <= 0 || !this.placement.clearsRoad(footprint)) {
      throw new Error('The complete building and plaza do not clear the protected road');
    }

    const materials = new Set();
    model.traverse((object) => {
      if (!object.isMesh) return;
      const parts = [object.material].flat();
      object.castShadow = parts.some((material) => SHADOW_MATERIALS.has(material.name));
      object.receiveShadow = true;
      for (const material of parts) materials.add(material);
    });
    for (const material of materials) {
      if (material.map) material.map.anisotropy = 8;
      if (material.name === 'Terracotta shadow') material.color.lerp(ROOF_SEAM, .54);
    }
    addContactShade(model, bounds);
    const center = bounds.getCenter(new Vector3());
    center.y = bounds.min.y;
    center.multiplyScalar(scale).applyAxisAngle(UP, -heading);
    model.position.set(x - center.x, SHEET_Y - center.y, z - center.z);
    model.rotation.y = -heading;
    model.scale.setScalar(scale);
    model.name = 'Pingfeng Teaching Building';
    const front = model.localToWorld(new Vector3((bounds.min.x + bounds.max.x) / 2, .181, plazaBounds.max.z));
    return { footprint, scale, groundY: SHEET_Y, front: { x: front.x, y: front.y, z: front.z } };
  }

  async load(onChange) {
    const started = performance.now();
    let model;
    try {
      model = await loadEmbeddedGlb(teachingGlb);
      if (this.disposed) {
        disposeEmbeddedGlb(model);
        return;
      }
      const fit = this.fitToLot(model);
      this.parent.add(model);
      this.model = model;
      this.fallback.visible = false;
      this.fallbackWindows.visible = false;
      this.info = { state: 'ready', loadMs: performance.now() - started, ...fit };
    } catch (error) {
      if (model) disposeEmbeddedGlb(model);
      if (this.disposed) return;
      this.info = { state: 'error' };
      console.warn('屏峰环线郁文楼 GLB 加载失败', error);
    }
    onChange(this.info.state);
  }

  dispose() {
    this.disposed = true;
    if (this.model) disposeEmbeddedGlb(this.model);
    this.model = null;
  }
}
