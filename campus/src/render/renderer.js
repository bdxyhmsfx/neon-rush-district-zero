import * as THREE from 'three';
import { QUALITY } from '../core/config.js';

export class RendererView {
  constructor(canvas, qualityName = 'medium') {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dfe6ea');
    this.scene.fog = new THREE.FogExp2('#dfe6ea', 0.0022);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1400);
    this.camera.position.set(0, 20, 30);

    const hemi = new THREE.HemisphereLight('#f7f1e2', '#7f8a80', 0.95);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff3d6', 1.65);
    sun.position.set(110, 180, 70);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -150;
    sun.shadow.camera.right = 150;
    sun.shadow.camera.top = 150;
    sun.shadow.camera.bottom = -150;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 420;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;

    this.setQuality(qualityName);
  }

  setQuality(name) {
    const q = QUALITY[name] || QUALITY.medium;
    this.quality = q;
    this.qualityName = name;
    this.renderer.shadowMap.enabled = q.shadows;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.pixelRatio));
    this.resize();
  }

  resize() {
    const w = innerWidth;
    const h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  follow(kart, dt, menu = false) {
    if (!kart) return;
    const fx = Math.sin(kart.heading);
    const fz = Math.cos(kart.heading);
    const speed = Math.abs(kart.speed);
    const back = 12.4 + Math.min(3.4, speed * 0.09);
    const height = 6.6 + Math.min(1.6, speed * 0.035);
    const driftOff = kart.drift.active ? -kart.steer * 1.2 : 0;
    const desired = new THREE.Vector3(
      kart.pos.x - fx * back + Math.cos(kart.heading) * driftOff,
      height,
      kart.pos.z - fz * back - Math.sin(kart.heading) * driftOff
    );
    const k = 1 - Math.exp(-dt * (menu ? 1.2 : 5.5));
    this.camera.position.lerp(desired, k);
    const look = new THREE.Vector3(kart.pos.x + fx * 8.5, 2.4, kart.pos.z + fz * 8.5);
    this.camera.lookAt(look);
    this.sun.target.position.set(kart.pos.x, 0, kart.pos.z);
    this.sun.position.set(kart.pos.x + 90, 160, kart.pos.z + 60);
  }

  orbit(time, center = new THREE.Vector3(), radius = 34, height = 13) {
    this.camera.position.set(
      center.x + Math.cos(time * 0.08 + 0.6) * radius,
      height,
      center.z + Math.sin(time * 0.08 + 0.6) * radius
    );
    this.camera.lookAt(center.x, 5, center.z);
    this.sun.target.position.set(center.x, 0, center.z);
    this.sun.position.set(center.x + 90, 160, center.z + 60);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
