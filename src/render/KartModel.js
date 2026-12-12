import * as THREE from 'three';
import { MIRROR } from './NightRoad.js';
import { clamp, lerp } from '../core/math.js';
import { Batch, PLANE, canvasTexture, glow, mesh, metal, softTexture } from './kit.js';

const tireGeometry = new THREE.CylinderGeometry(0.447, 0.447, 0.45, 24, 1);
const rimGeometry = new THREE.CylinderGeometry(0.265, 0.265, 0.025, 16);
const rimRing = new THREE.TorusGeometry(0.278, 0.023, 5, 18);
const tailPipe = new THREE.CylinderGeometry(0.16, 0.17, 0.45, 12);
const helmetShape = new THREE.SphereGeometry(0.362, 24, 16);
const helmetVisor = new THREE.SphereGeometry(0.368, 24, 12, 0, Math.PI, 0.84, 0.73);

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
      opacity: 0.94, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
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
    this.white = new THREE.Color(1,1,1);
    this.root = new THREE.Group();
    this.chassis = new THREE.Group();
    this.root.add(this.chassis);
    parent.add(this.root);
    const group = this.chassis;
    const trim = new Batch(group);
    const accent = metal(driver.color, 0.34, 0.50);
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
    trim.box(m.dark, 0, 0.4, nose + 0.07, 1.7, 0.13, 0.3);
    trim.box(m.steel, 0, 0.38, 1.5, 1.76, 0.14, 0.24);
    trim.box(m.carbon, 0, .72, 1.29, 1.5, .30, .55);
    trim.box(m.dark, 0, .25, 1.53, 1.73, .18, .39);
    trim.box(this.led, 0, .31, 1.735, 1.20, .04, .033);

    this.wheels = [];
    for (const side of [-1, 1]) {
      trim.box(m.steel, side * 0.83, 0.47, -0.39, 0.68, 0.11, 0.14);
      trim.box(m.steel, side * 0.83, 0.47, 0.89, 0.68, 0.11, 0.18);
      trim.box(m.dark, side * 0.91, 0.53, 0.0, 0.24, 0.34, 1.12);
      trim.box(this.led, side * 1.032, 0.58, 0.01, 0.045, 0.071, 1.14);
      trim.box(accent, side * 0.67, 0.66, 0.67, 0.27, 0.25, 0.98);
      trim.box(this.led, side * 0.53, 0.74, nose + 0.32, 0.36, 0.082, 0.13, side * 0.21);
      trim.box(this.tail, side * 0.625, 0.73, 1.647, 0.474, 0.095, 0.08);
      trim.box(this.reverse, side * 0.76, 0.56, 1.63, 0.13, 0.059, 0.03);
      trim.box(m.steel, side * .68, .87, 1.41, .25, .14, .56, 0, .13);
      for (let vent = 0; vent < 4; vent++) {
        trim.box(vent % 3 === 0 ? this.led : m.steel, side * 1.04, .52, -.27 + vent * .15, .052, .15, .046, 0, .34);
        trim.box(m.steel, side * (.28 + vent * .095), .69, 1.566, .045, .13, .044, 0, 0, -.32 * side);
      }
      const pipe = mesh(group, tailPipe, m.steel, side * 0.425, 0.406, 1.44);
      pipe.rotation.x = Math.PI / 2;
      const core = mesh(group, rimGeometry, this.pipeGlow, side * 0.425, 0.406, 1.675);
      core.rotation.x = Math.PI / 2;
      core.scale.set(0.39, 1, 0.39);
      trim.box(m.steel, side * 0.52, 0.9, 1.05, 0.105, 0.66, 0.16, 0, -.23);

      for (const front of [true, false]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 1.04, 0.46, front ? -1.03 : 1.02);
        group.add(pivot);
        const spin = new THREE.Group();
        pivot.add(spin);
        mesh(spin, tireGeometry, m.tire, 0, 0, 0).rotation.z = Math.PI / 2;
        mesh(spin, rimGeometry, m.steel, side * 0.24, 0, 0).rotation.z = Math.PI / 2;
        mesh(spin, rimRing, this.led, side * 0.255, 0, 0).rotation.y = Math.PI / 2;
        const treadBatch = new Batch(spin);
        for (let spoke = 0; spoke < 5; spoke++) {
          const theta = spoke * Math.PI * 2 / 5;
          treadBatch.box(accent, side * 0.253, Math.sin(theta) * 0.115, Math.cos(theta) * 0.115,
            0.032, 0.056, 0.26, 0, -theta);
        }
        for (let tread = 0; tread < 12; tread++) {
          const theta = tread * Math.PI / 6;
          treadBatch.box(m.tread, 0, Math.cos(theta) * 0.448, Math.sin(theta) * 0.448, 0.418, 0.018, 0.04, 0, theta);
        }
        treadBatch.flush();
        this.wheels.push({ pivot, spin, front });
      }
    }

    const wingWidth = [1.91, 2.04, 1.72, 1.58][index];
    trim.box(m.dark, 0, 1.24, 1.15, wingWidth, 0.145, 0.48, 0, -0.12);
    trim.box(this.led, 0, 1.25, 1.405, wingWidth * 0.92, 0.069, 0.072);
    if (index === 1 || index === 2) {
      trim.box(accent, 0, 1.42, 1.22, wingWidth * .87, .075, .24, 0, index === 1 ? -.16 : 0);
    }
    for (const side of [-1, 1]) {
      trim.box(accent, side * wingWidth / 2, 1.24, 1.17, .093, .28 + index * .039, .5, 0, -index * .095);
    }
    trim.box(m.dark, 0, 0.79, 0.32, 0.65, 0.29, 0.75);
    trim.box(m.glass, 0, .86, -.42, .63, .25, .055, 0, -.38);
    const helmet = mesh(group, helmetShape, accent, 0, 1.32, 0.16);
    helmet.scale.set(0.95, 1.02, 1.13);
    const visor = mesh(group, helmetVisor, m.glass, 0, 1.32, 0.16);
    visor.rotation.y = Math.PI;
    visor.scale.copy(helmet.scale);
    trim.box(m.steel, 0, 0.85, -0.17, 0.46, 0.08, 0.12);
    trim.box(m.carbon,0,.884,1.04,1.5,.1,.89);
    for(let n=0;n<5;n++)trim.box(m.dark,0,.951,.83+n*.126,.79,.035,.066);
    trim.box(this.led,0,.94,1.452,.88,.036,.085);
    for(const s of [-1,1]){
      trim.box(accent,s*.85,.94,.49,.23,.16,1.25,0,-.06);
      trim.box(accent,s*.945,1.29,1.2,.135,.29,.58);
      trim.box(m.steel,s*.66,.54,1.61,.49,.055,.093);
      trim.box(this.tail,s*.64,.56,1.685,.37,.046,.043);
      trim.box(m.dark,s*.803,.93,1.002,.17,.12,.43);
      trim.box(this.led,s*.746,.997,.74,.036,.024,1.28);
      const lip = mesh(group, rimRing, m.steel, s*.425,.406,1.68);
      lip.scale.setScalar(.52);
      for(let n=0;n<4;n++)trim.box(m.dark,s*(.055+n*.063),.37,1.732,.029,.25,.15);
    }
    trim.flush();
    // Local pools of light remain visible with bloom disabled or in split view.
    for(const s of [-1,1]){
      const mat=new THREE.MeshBasicMaterial({map:m.shadow.map,color:driver.color,transparent:true,opacity:.68,
        blending:THREE.AdditiveBlending,depthWrite:false});
      const light=mesh(this.root,PLANE,mat,s*.455,.022,1.69);
      light.rotation.x=-Math.PI/2;
      light.scale.set(1.35,2.27,1);
      light.renderOrder=2;
    }
    this.chassis.traverse(o=>{
      if(o.material===this.led||o.material===this.tail||o.material===this.pipeGlow)o.layers.enable(MIRROR);
    });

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

    const bonnet = mesh(group, PLANE, plate, 0, 0.813, -0.86);
    bonnet.scale.set(0.9, 0.3, 1);
    bonnet.rotation.x = -Math.PI / 2;
    const shadow = mesh(this.root, PLANE, m.shadow, 0, 0.015, 0.11);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(4.61, 5.56, 1);
    for(const wheel of this.wheels){
      const contact=mesh(this.root, PLANE,m.shadow,wheel.pivot.position.x,.03,wheel.pivot.position.z);
      contact.scale.set(1.17,1.89,1);
      contact.rotation.x=-Math.PI/2;
    }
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
    this.tail.color.set('#ff1023').multiplyScalar(kart.brake ? 4.3 : 1.48);
    this.reverse.color.set('#dcf0ff').multiplyScalar(kart.forward < -0.2 ? 2.4 : 0.15);
    this.pipeGlow.color.copy(this.color).lerp(this.white, kart.boost > 0 ? 0.86 : 0.46)
      .multiplyScalar(kart.boost > 0 ? 6.8 : 3.32 + kart.speed / 44);
    for (const wheel of this.wheels) {
      wheel.spin.rotation.x -= kart.forward * dt / 0.43;
      if (wheel.front) wheel.pivot.rotation.y = -kart.steering * 0.39;
    }
  }
}
