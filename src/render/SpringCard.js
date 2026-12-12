import * as THREE from 'three';
import { canvasTexture } from './kit.js';
import { seededRandom, TAU } from '../core/math.js';

// One vertex-colour sheet per design. Keep facets flat, including the back of a fold.
export class Card {
  constructor() {
    this.positions = [];
    this.colors = [];
    this.color = new THREE.Color();
  }

  tri(tint, a, b, c, gain = 1) {
    this.positions.push(...a, ...b, ...c);
    const { r, g, b: blue } = this.color.set(tint).multiplyScalar(gain);
    for (let i = 0; i < 3; i++) this.colors.push(r, g, blue);
  }

  quad(tint, a, b, c, d, gain = 1) {
    this.tri(tint, a,b,c, gain);
    this.tri(tint, a,c,d, gain);
  }

  box(tint, x,y,z, w,h,d, rotation = 0) {
    const pt = (u,v,t) => [x + w*u*Math.cos(rotation) - d*t*Math.sin(rotation), y + h*v,
      z + w*u*Math.sin(rotation) + d*t*Math.cos(rotation)];
    const corners = [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]];
    const lo = corners.map(([u,t]) => pt(u,-.5,t));
    const hi = corners.map(([u,t]) => pt(u,.5,t));
    this.quad(tint, ...lo, .73);
    this.quad(tint, ...hi.reverse());
    hi.reverse();
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      this.quad(tint,lo[i],hi[i],hi[j],lo[j]);
    }
  }

  beam(tint, a,b, r, tip=r, n=6) {
    const axis = new THREE.Vector3().subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a)).normalize();
    const u = new THREE.Vector3(...(Math.abs(axis.z)>.95?[1,0,0]:[0,0,1])).cross(axis).normalize();
    const v = axis.clone().cross(u);
    const ring = (p,radius) => Array.from({length:n}, (_,i) => new THREE.Vector3(...p)
      .addScaledVector(u,radius*Math.cos(i*TAU/n)).addScaledVector(v,radius*Math.sin(i*TAU/n)).toArray());
    const lo=ring(a,r), hi=ring(b,tip);
    for (let i=0;i<n;i++) {
      const j=(i+1)%n;
      this.quad(tint,lo[i],lo[j],hi[j],hi[i]);
      if (i>0 && j>0) {
        this.tri(tint,hi[0],hi[i],hi[j]);
        this.tri(tint,lo[0],lo[j],lo[i]);
      }
    }
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3));
    const uv=[];
    for (let i=0;i<this.positions.length;i+=3) {
      const x=this.positions[i], y=this.positions[i+1], z=this.positions[i+2];
      uv.push(x*.27-z*.13,y*.29+z*.26);
    }
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.computeVertexNormals();
    return geometry;
  }

  mount(parent, material, x=0,y=0,z=0, yaw=0, shadows=true) {
    const item = new THREE.Mesh(this.geometry(), material);
    item.position.set(x,y,z);
    item.rotation.y=-yaw;
    item.castShadow = shadows;
    item.receiveShadow = true;
    parent.add(item);
    return item;
  }
}

// Paper fibres in model space. Opaque shadow casters need no texture binding.
// Fade the grain when a pixel covers more than a fibre, especially in split screen.
export function cardstock() {
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true, side: THREE.DoubleSide, flatShading: true,
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 fibreUV;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>', '#include <uv_vertex>\n fibreUV = uv * vec2(152., 227.);');
    shader.fragmentShader = 'varying vec2 fibreUV;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      vec3 bits = fract(floor(fibreUV).xyx * .1031);
      bits += dot(bits, bits.yzx + 33.33);
      float fibre = fract((bits.x + bits.y) * bits.z) - .5;
      diffuseColor.rgb *= 1.0 + .20 * fibre * (1. - smoothstep(.55, 1.8, length(fwidth(fibreUV))));
      if (diffuseColor.r > .95 && diffuseColor.g > .79 && diffuseColor.b < .45)
        totalEmissiveRadiance += vec3(.64,.38,.095);`);
  };
  return material;
}

export function roadTexture() {
  const rand=seededRandom(173);
  const map=canvasTexture(512,512,(ctx,w,h)=>{
    ctx.fillStyle='#696371';
    ctx.fillRect(0,0,w,h);
    const img=ctx.getImageData(0,0,w,h);
    for (let i=0;i<w*h;i++) {
      const u=(i%w)/w;
      const k=(rand()-.5)*37+Math.sin(30*u)*2-11*Math.pow(Math.cos(u*Math.PI*4),8);
      for (let j=0;j<3;j++) img.data[i*4+j]+=k;
    }
    ctx.putImageData(img,0,0);
    for (let i=0;i<3000;i++) {
      ctx.fillStyle=i%2?'#ffc6a22a':'#29203430';
      ctx.fillRect(rand()*w,rand()*h,1+rand(),1+rand()*4);
    }
  });
  map.wrapT=THREE.RepeatWrapping;
  map.repeat.y=140;
  map.anisotropy=8;
  return map;
}

// Reuse a small cut-paper relief at several scales for canopy clusters and shrubbery.
export function crown(card, x,y,z, r,h, colors, random, n=11) {
  const peak=[x,y+h,z];
  const underside=[x,y-h*.54,z];
  const ring = (k,f,inset) => Array.from({length:n},(_,i)=>{
    const a=(i+inset)*TAU/n;
    const rad=r*k*(.88+random()*.21);
    return [x+Math.cos(a)*rad,y+h*(f+random()*.24),z+Math.sin(a)*rad];
  });
  const shoulder=ring(.66,.53,.2);
  const rim=ring(1,-.07,0);
  for (let i=0;i<n;i++) {
    const j=(i+1)%n;
    const a=rim[i], b=rim[j], u=shoulder[i], v=shoulder[j];
    const tip=[(a[0]+b[0])*.54-x*.08,y-h*(.18+random()*.31),(a[2]+b[2])*.54-z*.08];
    card.tri(colors[0],peak,v,u,.8+random()*.32);
    card.tri(colors[1],u,v,b,.77+random()*.35);
    card.tri(colors[1],a,u,b,.72+random()*.36);
    card.tri(colors[1],a,b,tip,.94);
    card.tri(colors[2],a,tip,underside);
    card.tri(colors[2],tip,b,underside);
  }
}

