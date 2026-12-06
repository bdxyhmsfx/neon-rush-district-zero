import * as THREE from 'three';
import { clamp, lerp } from '../core/math.js';
import { Batch, PLANE, box, canvasTexture, mesh } from './kit.js';
import { LEAF, paper, prism } from './paper.js';

const TIRE = new THREE.CylinderGeometry(.421,.421,.38,12);
const HUB = new THREE.CylinderGeometry(.27,.27,.05,12);
let shade;

function contactMaterial() {
  shade ??= new THREE.MeshBasicMaterial({
    map: canvasTexture(96,96,(ctx)=>{
      const g=ctx.createRadialGradient(48,48,14,48,48,47);
      g.addColorStop(0,'#4d402dae');
      g.addColorStop(0.65,'#66584154');
      g.addColorStop(1,'#66584100');
      ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
    }),
    transparent: true, depthWrite: false,
  });
  return shade;
}

export class PaperKart {
  constructor(parent, driver, variant) {
    const pilot = { ...driver, ink: '#4d4735', accent: '#f4e2be' };
    const root = this.root = new THREE.Group();
    const body = this.body = new THREE.Group();
    root.add(body);
    parent.add(root);
    root.visible = false;
    const pigment=paper(pilot.color);
    const backing=paper(pilot.ink);
    const cream=paper(pilot.accent);
    const cut=paper('#f0dbad');
    const wheel=paper('#4b493f');
    const x=.62-variant%4*.075;
    const nose=-1.83+(variant%3)*.16;
    const outline=[[-x,nose],[x,nose],[.91,-.67],[.91,.81],[.59,1.46],[-.59,1.46],[-.91,.81],[-.91,-.67]];
    mesh(body,prism(outline.map(([u,v])=>[u*1.025,v*1.02]),.13),backing,0,.31,0);
    mesh(body,prism(outline,.245),pigment,0,.427,0);
    const hood=[[-x*.78,nose+.18],[x*.78,nose+.18],[.62,-.51],[.32,-.36],[-.32,-.36],[-.62,-.51]];
    mesh(body,prism(hood,.095),cream,0,.664,0);
    const hoodFold=box(body,pigment,0,.751,-1.04,.21,.032,1.02);
    hoodFold.rotation.x=.07;
    this.wheels=[];
    const batch=new Batch(body);
    for (const side of [-1,1]) {
      batch.box(cut,side*.875,.556,.02,.215,.32,1.38);
      batch.box(backing,side*1.003,.511,0,.055,.1,1.43);
      batch.box(backing,side*.65,.85,1.12,.169,.52,.21);
      batch.box(pigment,side*.92,1.081,1.21,.075,.27,.54);
      for(const front of [true,false]){
        const pivot=new THREE.Group();
        pivot.position.set(side*1.04,.427,front?-.99:1.02);
        body.add(pivot);
        const wheelSpin=new THREE.Group();
        pivot.add(wheelSpin);
        mesh(wheelSpin,TIRE,wheel).rotation.z=Math.PI/2;
        mesh(wheelSpin,HUB,cream,side*.197,0,0).rotation.z=Math.PI/2;
        const spokes=new Batch(wheelSpin);
        for(let i=0;i<6;i++){
          const th=i*Math.PI/3;
          spokes.box(backing,side*.226,Math.sin(th)*.105,Math.cos(th)*.105,.035,.027,.215,0,th);
        }
        spokes.flush();
        this.wheels.push({pivot,wheelSpin,front});
      }
    }
    batch.box(backing,0,1.07,1.16,1.8,.122,.51);
    batch.box(cream,0,1.137,1.16,1.76,.045,.46);
    batch.box(backing,0,.78,.26,.91,.22,.68);
    batch.flush();
    const pilotBody=mesh(body,LEAF,cut,0,1.01,.33);
    pilotBody.scale.set(.87,1.03,.76);
    const head=mesh(body,LEAF,pigment,0,1.39,.3);
    head.scale.set(.73,.79,.73);
    box(body,backing,0,1.39,.009,.51,.157,.105);
    box(body,cream,0,1.455,.006,.4,.045,.11);
    const idMap=canvasTexture(128,80,(ctx)=>{
      ctx.fillStyle=pilot.accent;ctx.fillRect(0,0,128,80);
      ctx.strokeStyle=pilot.ink;ctx.lineWidth=4;ctx.strokeRect(5,5,118,70);
      ctx.fillStyle=pilot.ink;ctx.font='bold 55px Arial';ctx.textAlign='center';ctx.fillText(pilot.id,64,58);
    });
    const id=new THREE.MeshBasicMaterial({map:idMap,side:THREE.DoubleSide});
    const back=mesh(body,PLANE,id,0,.66,1.49);
    back.scale.set(.56,.36,1);
    const front=mesh(body,PLANE,id,0,.766,-1.17);
    front.rotation.x=-Math.PI/2;
    front.scale.set(.5,.31,1);
    const shadow = mesh(root, PLANE, contactMaterial(),0,.005,0);
    shadow.scale.set(4.33,4.8,1);
    shadow.rotation.x=-Math.PI/2;
  }

  update(kart, dt, blend) {
    this.root.position.set(lerp(kart.prevX, kart.x, blend), .18, lerp(kart.prevZ, kart.z, blend));
    this.root.rotation.y = -(kart.yaw);
    this.body.rotation.z = -kart.steering * clamp(kart.speed / 24, 0, 1) * .085;
    for (const wheel of this.wheels) {
      wheel.wheelSpin.rotation.x -= kart.forward * dt / .42;
      if (wheel.front) wheel.pivot.rotation.y = -kart.steering * .44;
    }
  }
}
