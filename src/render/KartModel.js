import * as THREE from 'three';
import { clamp, lerp } from '../core/math.js';
import { Batch, PLANE, box, canvasTexture, glow, mesh, metal, softTexture } from './kit.js';

const tireGeometry = new THREE.CylinderGeometry(0.43, 0.43, 0.39, 20, 1);
const rimGeometry = new THREE.CylinderGeometry(0.265, 0.265, 0.025, 16);
const rimRing = new THREE.TorusGeometry(0.278, 0.023, 5, 18);
const tailPipe = new THREE.CylinderGeometry(0.16, 0.17, 0.45, 12);
const helmetShape = new THREE.SphereGeometry(0.32, 18, 12);
const helmetVisor = new THREE.SphereGeometry(0.325, 18, 10, 0, Math.PI, 0.84, 0.73);

let shared;
function kartMaterials() {
  if (shared) return shared;
  const carbon = canvasTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#444a55';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 4) {
      for (let y = 0; y < h; y += 4) {
        ctx.fillStyle = (x + y) % 8 === 0 ? '#343a44' : '#5c636e';
        ctx.fillRect(x, y, 3, 3);
      }
    }
  });
  carbon.wrapS = carbon.wrapT = THREE.RepeatWrapping;
  carbon.repeat.set(4, 4);
  shared = {
    carbon: new THREE.MeshStandardMaterial({ color: '#748394', map: carbon, roughness: 0.45, metalness: 0.48 }),
    dark: metal('#171c26', 0.53), tire: metal('#161b23', 0.92, 0.01),
    tread: metal('#2b3441', 0.86, 0.08), steel: metal('#67768a', 0.34, 0.7),
    glass: metal('#2e7ca5', 0.2, 0.73),
    shadow: new THREE.MeshBasicMaterial({ map: softTexture(), color: '#070912', transparent: true,
      opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  };
  return shared;
}

function beveledPanel(points, height) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], -points[0][1]);
  for (const [x, z] of points.slice(1)) shape.lineTo(x, -z);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelThickness: 0.06, bevelSize: 0.07,
  });
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

export class KartModel {
  constructor(parent, driver, index) {
    const m = kartMaterials();
    this.color = new THREE.Color(driver.color);
    this.purple = new THREE.Color('#ae6eff');
    this.charge = new THREE.Color();
    this.root = new THREE.Group();
    this.chassis = new THREE.Group();
    this.root.add(this.chassis);
    parent.add(this.root);
    const group = this.chassis;
    const accent = metal(driver.color, 0.39, 0.55);
    this.led = glow(driver.color, 1.7);
    this.tail = glow('#ff3850', 1.25);
    this.reverse = glow('#788ba2', 0.5);
    this.pipeGlow = glow(driver.color, 1.55);

    const frontWidth = [0.44, 0.3, 0.51, 0.74][index];
    const nose = index === 1 ? -1.9 : -1.7;
    const hull = beveledPanel([
      [-frontWidth, nose], [frontWidth, nose], [0.9, -0.57], [0.95, 0.78],
      [0.67, 1.46], [-0.67, 1.46], [-0.95, 0.78], [-0.9, -0.57],
    ], 0.32);
    mesh(group, hull, m.carbon, 0, 0.31, 0).castShadow = true;
    const hood = beveledPanel([[-frontWidth, nose + 0.12], [frontWidth, nose + 0.12],
      [0.73, -0.58], [0.46, -0.28], [-0.46, -0.28], [-0.73, -0.58]], 0.14);
    mesh(group, hood, accent, 0, 0.65, 0).castShadow = true;
    box(group, m.dark, 0, 0.4, nose + 0.07, 1.7, 0.13, 0.3);
    box(group, m.steel, 0, 0.38, 1.5, 1.76, 0.14, 0.24);

    this.wheels = [];
    for (const side of [-1, 1]) {
      box(group, m.steel, side * 0.83, 0.47, -0.39, 0.68, 0.11, 0.14);
      box(group, m.steel, side * 0.83, 0.47, 0.89, 0.68, 0.11, 0.18);
      box(group, m.dark, side * 0.91, 0.53, 0.0, 0.24, 0.34, 1.12);
      box(group, this.led, side * 1.032, 0.58, 0.01, 0.045, 0.071, 1.14);
      box(group, accent, side * 0.67, 0.66, 0.67, 0.27, 0.25, 0.98);
      box(group, this.led, side * 0.53, 0.74, nose + 0.32, 0.36, 0.082, 0.13, side * 0.21);
      box(group, this.tail, side * 0.6, 0.69, 1.48, 0.39, 0.077, 0.08);
      box(group, this.reverse, side * 0.44, 0.55, 1.528, 0.13, 0.059, 0.03);
      const pipe = mesh(group, tailPipe, m.steel, side * 0.39, 0.43, 1.44);
      pipe.rotation.x = Math.PI / 2;
      const core = mesh(group, rimGeometry, this.pipeGlow, side * 0.39, 0.43, 1.675);
      core.rotation.x = Math.PI / 2;
      core.scale.set(0.46, 1, 0.46);
      box(group, m.steel, side * 0.52, 0.9, 1.05, 0.105, 0.66, 0.16);

      for (const front of [true, false]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 1.04, 0.46, front ? -1.03 : 1.02);
        group.add(pivot);
        const spin = new THREE.Group();
        pivot.add(spin);
        mesh(spin, tireGeometry, m.tire, 0, 0, 0).rotation.z = Math.PI / 2;
        mesh(spin, rimGeometry, m.steel, side * 0.211, 0, 0).rotation.z = Math.PI / 2;
        mesh(spin, rimRing, this.led, side * 0.233, 0, 0).rotation.y = Math.PI / 2;
        const treadBatch = new Batch(spin);
        for (let spoke = 0; spoke < 5; spoke++) {
          const theta = spoke * Math.PI * 2 / 5;
          treadBatch.box(accent, side * 0.232, Math.sin(theta) * 0.115, Math.cos(theta) * 0.115,
            0.032, 0.056, 0.26, 0, -theta);
        }
        for (let tread = 0; tread < 12; tread++) {
          const theta = tread * Math.PI / 6;
          treadBatch.box(m.tread, 0, Math.cos(theta) * 0.427, Math.sin(theta) * 0.427, 0.32, 0.025, 0.055, 0, theta);
        }
        treadBatch.flush();
        this.wheels.push({ pivot, spin, front });
      }
    }

    const wingWidth = [1.91, 2.04, 1.72, 1.58][index];
    box(group, m.carbon, 0, 1.24, 1.15, wingWidth, 0.095, 0.48).rotation.x = -0.12;
    box(group, this.led, 0, 1.25, 1.405, wingWidth * 0.92, 0.052, 0.032);
    if (index === 2) box(group, accent, 0, 1.42, 1.22, wingWidth * 0.87, 0.075, 0.24);
    for (const side of [-1, 1]) {
      box(group, accent, side * wingWidth / 2, 1.24, 1.17, 0.093, 0.28, 0.5);
    }
    box(group, m.dark, 0, 0.79, 0.32, 0.65, 0.29, 0.75);
    box(group, m.glass, 0, 0.86, -0.42, 0.63, 0.25, 0.055).rotation.x = -0.38;
    const helmet = mesh(group, helmetShape, accent, 0, 1.15, 0.18);
    helmet.scale.set(0.95, 1.02, 1.13);
    const visor = mesh(group, helmetVisor, m.glass, 0, 1.15, 0.18);
    visor.rotation.y = Math.PI;
    visor.scale.copy(helmet.scale);
    box(group, m.steel, 0, 0.85, -0.17, 0.46, 0.08, 0.12);

    const decal = canvasTexture(384, 128, (ctx) => {
      ctx.fillStyle = '#101727';
      ctx.fillRect(0, 0, 384, 128);
      ctx.fillStyle = driver.color;
      ctx.fillRect(0, 0, 384, 7);
      ctx.font = 'bold 74px Bahnschrift, sans-serif';
      ctx.fillText(driver.id, 15, 90);
      ctx.font = 'bold 28px Consolas, monospace';
      ctx.fillStyle = '#ecf9ff';
      ctx.fillText(driver.callsign, 115, 65, 252);
      ctx.fillStyle = driver.color;
      ctx.fillRect(115, 78, 250, 3);
    });
    const plate = new THREE.MeshBasicMaterial({ map: decal });
    const rear = mesh(group, PLANE, plate, 0, 0.82, 1.514);
    rear.scale.set(1.25, 0.36, 1);
    const bonnet = mesh(group, PLANE, plate, 0, 0.813, -0.86);
    bonnet.scale.set(0.9, 0.3, 1);
    bonnet.rotation.x = -Math.PI / 2;
    const shadow = mesh(this.root, PLANE, m.shadow, 0, 0.015, 0.11);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(4.1, 5, 1);
  }

  update(kart, dt, blend) {
    this.root.position.set(lerp(kart.prevX, kart.x, blend), 0.026, lerp(kart.prevZ, kart.z, blend));
    this.root.rotation.y = -kart.yaw;
    this.chassis.rotation.z = -kart.steering * clamp(kart.speed / 26, 0, 1) * 0.065;
    this.chassis.rotation.x = kart.brake && kart.forward > 1 ? -0.045 : 0;
    this.chassis.position.y = kart.resetFlash > 0 ? Math.sin(kart.resetFlash * 25) ** 2 * 0.09 : 0;
    const charge = clamp(kart.charge / 1.6, 0, 1);
    this.charge.copy(this.color).lerp(this.purple, kart.drift ? 0.5 + charge * 0.5 : 0);
    this.led.color.copy(this.charge).multiplyScalar(kart.boost > 0 ? 3.2 : 1.55 + charge * 1.6);
    this.tail.color.set('#ff3142').multiplyScalar(kart.brake ? 3.5 : 0.95);
    this.reverse.color.set('#dcf0ff').multiplyScalar(kart.forward < -0.2 ? 2.4 : 0.15);
    this.pipeGlow.color.copy(this.color).lerp(this.reverse.color, kart.boost > 0 ? 0.4 : 0)
      .multiplyScalar(kart.boost > 0 ? 3.8 : 1.15 + kart.speed / 44);
    for (const wheel of this.wheels) {
      wheel.spin.rotation.x -= kart.forward * dt / 0.43;
      if (wheel.front) wheel.pivot.rotation.y = -kart.steering * 0.39;
    }
  }
}
