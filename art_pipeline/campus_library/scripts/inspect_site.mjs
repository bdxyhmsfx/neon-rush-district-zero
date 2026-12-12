// Audit the independent asset against the existing lot and stored camera poses.
// This script reads the game data without attaching the library to a game scene.
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { BUILDINGS } from '../../../src/track/pingfeng.js';
import { COURSES, Track } from '../../../src/track/Track.js';
import { containsPoint, RoadsidePlacement } from '../../../src/render/RoadsidePlacement.js';

const readJSON = (relative) => JSON.parse(readFileSync(new URL(relative, import.meta.url), 'utf8'));
const manifest = process.argv[2]
  ? JSON.parse(readFileSync(process.argv[2], 'utf8'))
  : readJSON('../asset_manifest.json');
const lot = BUILDINGS.find(({ id }) => id === 'library');
const track = new Track(COURSES.pingfeng);
const roadside = new RoadsidePlacement(track);
const yaw = lot.yaw - Math.PI;
const c = Math.cos(yaw);
const s = Math.sin(yaw);
const worldPoint = ([x, z]) => [lot.x + c * x - s * z, lot.z + s * x + c * z];
const round = (value) => Math.round(value * 1000) / 1000;

function clearance(accepts) {
  if (!accepts(0)) return 0;
  let near = 0;
  let far = 80;
  for (let n = 0; n < 20; n++) {
    const middle = (near + far) / 2;
    if (accepts(middle)) near = middle;
    else far = middle;
  }
  return round(near);
}

const siteFace = worldPoint([0, lot.depth / 2]);
const frontNormal = [-s, c];
function oldPorchRectangle(depth) {
  return { x: siteFace[0] + frontNormal[0] * depth / 2, z: siteFace[1] + frontNormal[1] * depth / 2,
    width: 18.4 + .75, depth: depth + .12, yaw };
}
const oldPorchDepth = [4.7, 2.5, 1.25].find((depth) => roadside.clearsRoad(oldPorchRectangle(depth)));
const moduleChecks = Object.fromEntries(Object.entries(manifest.parts).map(([name, part]) => {
  const polygon = part.projectedHullXZ.map(worldPoint);
  return [name, { clearance: clearance((margin) => roadside.clearsPolygon(polygon, margin)),
    insideOriginalBody: polygon.every(([x, z]) => containsPoint(lot.footprint, x, z)) }];
}));
const stairTip = worldPoint([0, manifest.projections.frontmostStepZ]);
const nearest = track.project(...stairTip);
const stepDistance = track.halfWidth(nearest.s) + 1.26;

const measurements = readJSON('../../../docs/screenshots/campus-library-landscape/after/measurements.json');
const dome = manifest.parts.Dome.bounds;
const domeX = (dome.min[0] + dome.max[0]) / 2;
const domeZ = (dome.min[2] + dome.max[2]) / 2;
const landmarks = { domeCrown: [domeX, dome.max[1], domeZ],
  domeFrontShoulder: [domeX, dome.min[1] + 2.05, dome.max[2]],
  entrySign: manifest.mounts.Nameplate.center };

function cameraProjection(frame, cameraSpec) {
  const [width, height] = frame.viewport;
  const camera = new PerspectiveCamera(cameraSpec.fov,
    (frame.mode === 'duo' ? width / 2 : width) / height, cameraSpec.near, cameraSpec.far);
  camera.position.fromArray(cameraSpec.xyz);
  camera.lookAt(...cameraSpec.target);
  camera.updateMatrixWorld(true);
  return Object.fromEntries(Object.entries(landmarks).map(([name, [x, y, z]]) => {
    const [worldX, worldZ] = worldPoint([x, z]);
    const point = new Vector3(worldX, y, worldZ).project(camera);
    return [name, { ndc: [round(point.x), round(point.y)],
      inFrustum: Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1 && Math.abs(point.z) <= 1 }];
  }));
}

const ids = ['03-library-approach', '04-reading-court', '05-library-exit', '06-split-screen', '07-campus-menu'];
const cameraChecks = Object.fromEntries(ids.map((name) => {
  const frame = measurements.frames[name];
  return [name, { station: frame.s, secondStation: frame.second,
    cameras: frame.cameras.map((camera) => cameraProjection(frame, camera)) }];
}));

const result = {
  site: {
    center: [lot.x, 0, lot.z], buildingWidth: lot.w, buildingDepth: lot.depth,
    originalWallHeight: lot.heightEstimate,
    originalDomeTop: round(lot.heightEstimate + .1 + 1 + 7.25),
    sourcePlanYaw: lot.yaw, newPlanYaw: yaw, threeRotationY: -yaw, originalBodyXZ: lot.footprint,
    originalFacadeCenterXZ: siteFace.map(round), frontNormalXZ: frontNormal.map(round),
    maxOriginalPorchDepth: oldPorchDepth,
    originalBodyClearance: clearance((margin) => roadside.clearsPolygon(lot.footprint, margin)),
    originalPorchClearance: clearance((margin) => roadside.clearsRoad(oldPorchRectangle(oldPorchDepth), margin)),
  },
  newBuilding: {
    minimumClearance: Math.min(...Object.values(moduleChecks).map(({ clearance }) => clearance)),
    stairTipXZ: stairTip.map(round), stairStation: round(nearest.s), stairTipCenterDistance: round(nearest.distance),
    protectedHalfWidthAtStairs: round(stepDistance), moduleChecks,
  },
  cameraChecks,
};
console.log(JSON.stringify(result, null, 2));
if (result.newBuilding.minimumClearance <= 0) process.exitCode = 1;
