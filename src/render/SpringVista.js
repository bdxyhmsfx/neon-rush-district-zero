import * as THREE from 'three';
import { seededRandom, TAU } from '../core/math.js';
import { Card, crown } from './SpringCard.js';

// A folded panorama sits behind the book. Keep the menu's silhouette unobstructed.
export function panorama(parent, stock) {
  const vista = new THREE.Group();
  parent.add(vista);
  const random=seededRandom(93721);
  const peaks=new Card(), cloud=new Card(), belt=new Card();
  for (let layer=0;layer<3;layer++) {
    const n=189, rows=[];
    const rx=536-layer*80,rz=396-layer*80;
    for (let i=0;i<n;i++) {
      const a=TAU*i/n;
      const h=(1+Math.sin(a*11)*.12+Math.sin(a*25)*.11+Math.cos(a*6)*.11+random()*.29)*(60-layer*25);
      const point=(d,y,dt=0)=>[(rx+d)*Math.cos(a+dt),y,(rz+d)*Math.sin(a+dt)];
      rows.push([point(0,h),point(-15-random()*7,h*.66,(random()-.5)*.024),
        point(-25-random()*8,h*.33),point(-34,-10)]);
    }
    const colors=[['#94cbde','#8ab5d1'],['#76b7aa','#629eaa'],['#85b451','#579357']][layer];
    for (let i=0;i<n;i++) {
      const a=rows[i],b=rows[(i+1)%n];
      const base=colors[Number(i%3===0)];
      for (let j=0;j<3;j++) {
        peaks.tri(base,a[j],a[j+1],b[j],.8+random()*.5);
        peaks.tri(base,b[j],a[j+1],b[j+1],.6+random()*.53);
      }
    }
  }
  for (let j=0;j<23;j++) {
    const a=j*TAU/23;
    const x=Math.sin(a)*474, z=Math.cos(a)*354;
    const y=54+random()*74;
    for (let i=-2;i<=2;i++) {
      const dx=Math.cos(a)*i*14,dz=-Math.sin(a)*i*14;
      const r=i===0?23:17;
      const h=i===0?17:6+random()*5;
      crown(cloud,x+dx,y,z+dz,r,h,['#fffefa','#fff3f2','#e7dcee'],random,7);
    }
  }
  for (let i=0;i<480;i++) {
    const a=i*TAU/480;
    const r=random()*26;
    const x=(340+r)*Math.cos(a),z=(204+r)*Math.sin(a);
    // Keep the treeline outside the rectangular book and all playable ground.
    const k=Math.max(1,Math.min(357/Math.abs(x),196/Math.abs(z)));
    const h=random()*11+4;
    const palette=i%3?['#a1c64a','#75a438','#45744b']:['#7cae4b','#35825b','#215244'];
    crown(belt,x*k,h*.35,z*k,7+random()*6,h,palette,random,7);
    if (i%3===0)crown(belt,x*k,2,z*k,12,6,palette,random,6);
  }
  peaks.mount(vista,new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,fog:false}),0,0,0,0,false);
  cloud.mount(vista,new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,fog:true}),0,0,0,0,false);
  belt.mount(vista,stock,0,0,0,0,false);
  return vista;
}

