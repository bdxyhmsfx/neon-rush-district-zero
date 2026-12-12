import { garrisonKart } from './CitadelKart.js';
import { springKart } from './SpringKart.js';
import * as THREE from 'three';
import { clamp, lerp } from '../core/math.js';
import { PLANE, canvasTexture, mesh } from './kit.js';
let shade;

function contactMaterial() {
  shade ??= new THREE.MeshBasicMaterial({
    map: canvasTexture(96,96,(ctx)=>{
      const g=ctx.createRadialGradient(48,48,14,48,48,47);
      g.addColorStop(0,'#160e27ec');
      g.addColorStop(0.65,'#1a102584');
      g.addColorStop(1,'#66584100');
      ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
    }),
    transparent: true, depthWrite: false,
  });
  return shade;
}

export class PaperKart {
  constructor(parent, driver, variant, mapId = 'pingfeng') {
    const castle = mapId === 'wallwatch';
    this.roadHeight = castle ? .029 : .184;
    const root = this.root = new THREE.Group();
    const body = this.body = new THREE.Group();
    root.add(body);
    parent.add(root);
    root.visible = false;
    if (!castle) {
      this.wheels = springKart(root,body,variant);
      return;
    }
    this.wheels=garrisonKart(root,body,variant,driver.id);
    const shadow = mesh(root, PLANE, contactMaterial(),0,.028,0);
    shadow.scale.set(4.33,4.8,1);
    shadow.rotation.x=-Math.PI/2;
  }

  update(kart, dt, blend) {
    this.root.position.set(lerp(kart.prevX, kart.x, blend), this.roadHeight, lerp(kart.prevZ, kart.z, blend));
    this.root.rotation.y = -(kart.yaw);
    this.body.rotation.z = -kart.steering * clamp(kart.speed / 24, 0, 1) * .085;
    this.body.rotation.x = kart.brake && kart.forward > 1 ? -.039 : 0;
    this.body.position.y = kart.resetFlash > 0 ? Math.sin(kart.resetFlash * 25) ** 2 * .064 : 0;
    for (const wheel of this.wheels) {
      wheel.wheelSpin.rotation.x -= kart.forward * dt / .42;
      if (wheel.front) wheel.pivot.rotation.y = -kart.steering * .44;
    }
  }
}
