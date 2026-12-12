import * as THREE from 'three';
import { angleDelta, clamp, damp } from '../core/math.js';

const DRIVING_NEAR = 0.13;
const CAMPUS_OVERVIEW_NEAR = 80;

// 相机逻辑从 Graphics 里抽出来，才能一人一台；参数差异只留在 split 上。
export class CameraRig {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(63, 1, DRIVING_NEAR, 920);
    this.target = new THREE.Vector3();
    this.idealTarget = new THREE.Vector3();
    this.idealPosition = new THREE.Vector3();
    this.cameraYaw = 0;
    this.shake = 0;
    this.initialized = false;
    this.split = false;
  }

  setSplit(split) {
    this.split = split;
  }

  jolt(amount = 1) {
    this.shake = Math.max(this.shake, amount);
  }

  resize(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  update(track, kart, dt, blend, { menu = false, environmentTime = 0, shakeEnabled = true } = {}) {
    const x = kart.prevX + (kart.x - kart.prevX) * blend;
    const z = kart.prevZ + (kart.z - kart.prevZ) * blend;
    const speed = kart.speed;
    const finishing = kart.progress.finished !== null;
    let heading = kart.yaw;
    if (kart.drift && speed > 4) heading += angleDelta(Math.atan2(kart.vx, -kart.vz), heading) * 0.59;
    const campusOverview = menu && track.course.id === 'pingfeng';
    const snap = campusOverview || !this.initialized || kart.resetFlash > 0.48
      || Math.hypot(this.camera.position.x - x, this.camera.position.z - z) > 19;
    if (snap) this.cameraYaw = heading;
    this.cameraYaw += angleDelta(heading, this.cameraYaw) * (1 - Math.exp(-dt * 5));
    const fx = Math.sin(this.cameraYaw);
    const fz = -Math.cos(this.cameraYaw);
    if (campusOverview) {
      const wide = this.camera.aspect > 1.24;
      this.idealPosition.set(wide ? 248 : 275, 424, wide ? 548 : 600);
      this.idealTarget.set(wide ? -54 : 14, wide ? -9 : -28, 1);
    } else if (menu && track.course.id === 'wallwatch') {
      const shift = .45 * Math.sin(environmentTime*.19);
      this.idealPosition.set(x+3.35+shift*.43,2.15,z-6.58);
      this.idealTarget.set(x+1.02+shift*.65,1.91,z+4.1);
    } else if (menu) {
      const orbit = 0.45 * Math.sin(environmentTime * 0.21);
      this.idealPosition.set(x + fx * (4.1 + orbit) - fz * 5.9, 2.33, z + fz * (4.1 + orbit) + fx * 5.9);
      this.idealTarget.set(x - fx * 2.65 - fz * 1.32, 1.25, z - fz * 2.65 + fx * 1.32);
    } else {
      // 半屏横向视野更窄，拉远半米并抬高 FOV，弯心才不会贴着屏幕边缘。
      const spring = track.course.id === 'pingfeng';
      const neon = track.course.id === 'neon';
      const distance = neon ? (this.split ? 7.68 : 6.04) + speed*.038 : spring ? (this.split ? 7.68 : 6.32) + speed*.034 : (this.split ? 7.75 : 6.49) + speed * 0.038;
      const offset = finishing ? 2.55 : 0;
      this.idealPosition.set(x - fx * distance - fz * offset, neon ? 2.95 + speed*.017 : spring ? 2.83 + speed*.018 : 2.89 + speed * 0.018, z - fz * distance + fx * offset);
      this.idealTarget.set(x + fx * 4.3, neon ? 1.86 : spring ? 1.84 : 2.13, z + fz * 4.3);
    }
    const rate = snap ? 1 : 1 - Math.exp(-dt * 12);
    this.camera.position.lerp(this.idealPosition, rate);
    this.target.lerp(this.idealTarget, rate);
    if (!menu) {
      // 限制插值后的实际镜头位置，避免急弯时穿过隧道内墙。
      const projection = track.project(this.camera.position.x, this.camera.position.z, kart.loc.index);
      const width = track.halfWidth(projection.s);
      const maxLateral = track.railing(projection.s, Math.sign(projection.lateral)) ? width - 0.75 : width + 1.8;
      const shift = projection.lateral - clamp(projection.lateral, -maxLateral, maxLateral);
      this.camera.position.x -= projection.rx * shift;
      this.camera.position.z -= projection.rz * shift;
    }
    if (!menu && shakeEnabled && this.shake > 0.005) {
      this.camera.position.y += Math.sin(environmentTime * 93) * this.shake * 0.085;
    }
    this.camera.lookAt(this.target);
    const base = menu ? 48 : this.split ? 70 : track.course.id === 'neon' ? 54 : 55;
    const goalFov = campusOverview ? (this.camera.aspect > 1.24 ? 53 : 59)
      : menu ? 48 : base + speed * (this.split ? 0.045 : 0.075) + (kart.boost > 0 ? 8.3 : 0);
    const near = campusOverview ? CAMPUS_OVERVIEW_NEAR : DRIVING_NEAR;
    const fov = campusOverview || !this.initialized ? goalFov : damp(this.camera.fov, goalFov, 4.5, dt);
    if (near !== this.camera.near || Math.abs(fov - this.camera.fov) > 0.015) {
      this.camera.near = near;
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.initialized = true;
    this.shake = Math.max(0, this.shake - dt * 4.2);
  }
}
