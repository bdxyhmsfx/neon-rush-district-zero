import * as THREE from 'three';
import { Card } from './SpringCard.js';
import { MIRROR } from './NightRoad.js';
import { TAU, seededRandom } from '../core/math.js';

export const cyan = new THREE.Color(.05,3.3,5.4);
export const pink = new THREE.Color(5.2,.11,2.19);
export const gold = new THREE.Color(5.4,2.29,.62);
export const iris = new THREE.Color(1.13,.39,5.2);
export const frost = new THREE.Color(1.73,3.85,6);
export const ink='#171633', metal='#495377', edge='#8799c1', body='#2d3155';

// Build folded geometry in local coordinates and merge within a city block.
// Face shading is baked into vertex colours, so a lamp needs no point light.
export class NightBlock extends Card {
  constructor(parent) {
    super();
    this.parent=parent;
    this.random=seededRandom(5131);
    this.material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
    this.at({x:0,z:0,yaw:0});
  }
  at(p,turn=0,height=0){
    this.x=p.x;this.z=p.z;this.y=height;
    this.a=p.yaw+turn;this.sn=Math.sin(this.a);this.cs=Math.cos(this.a);
    return this;
  }
  point([x,y,z]){
    return [this.x+x*this.cs-z*this.sn,y+this.y,this.z+z*this.cs+x*this.sn];
  }
  tri(t,a,b,c,gain=1) {
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
    const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const light=Math.abs(nx*.32+ny*.93+nz*.56)/(Math.hypot(nx,ny,nz)||1);
    super.tri(t,this.point(a),this.point(b),this.point(c),gain*(t.isColor?1:.45+light*.85));
  }
  finish(reflect=true){
    if(!this.positions.length)return;
    const item=this.mount(this.parent,this.material,0,0,0,0,false);
    if(reflect)item.layers.enable(MIRROR);
    item.geometry.computeBoundingSphere();
    this.positions=[];this.colors=[];
    return item;
  }
  // Open bars with a rectangular outline, facing the arriving driver.
  frame(x,y,z,w,h,thick,t) {
    for(const d of [-1,1]){
      this.box(t,x+d*w/2,y,z,thick,h,.09);
      this.box(t,x,y+d*h/2,z,w+thick,thick,.09);
    }
  }
  ring(t,x,y,z,r,h,width,n=32){
    const point=(i,r,v)=>[x+r*Math.cos(i*TAU/n),v,z+r*Math.sin(i*TAU/n)];
    for(let i=0;i<n;i++){
      this.quad(t,point(i,r,y),point(i+1,r,y),point(i+1,r,y+h),point(i,r,y+h));
      this.quad(t,point(i,r,y),point(i+1,r,y),point(i+1,r-width,y),point(i,r-width,y));
    }
  }
}

export function glassBridge(c){
  c.box(ink,0,8.2,0,29,.69,4.36);
  c.box(metal,0,11.62,0,29,.41,4.41);
  for(const d of [-1,1]){
    c.box(cyan,0,8.29,d*2.19,28.7,.083,.075);
    c.box(edge,0,11.68,d*2.24,28.7,.17,.08);
    c.box(gold,0,11.31,d*1.61,28,.16,.41);
    c.box(ink,0,9.01,d*1.94,28.6,.07,.09);
    c.box(metal,d*12.3,4,0,.92,8,3.8);
    for(let j=0;j<16;j++){
      const x=(j-7.5)*1.75;
      const hue=['#629bdb','#6faed5','#967dc7','#e2abb7'][Math.floor((j+2)/4)%4];
      c.quad(hue,[x-.88,8.54,d*1.24],[x+.88,8.54,d*1.24],[x+.88,11.43,d*1.24],[x-.88,11.43,d*1.24],.84);
      c.tri('#85d7fd',[x-.87,8.55,d*1.25],[x-.87,11.42,d*1.25],[x+.63,11.42,d*1.25],.75);
      c.box(body,x-.87,9.96,d*1.92,.094,3.23,.12);
      c.box(j%3?gold:frost,x,11.08,d*1.38,1.69,.15,.12);
      c.box(j%2?cyan:gold,x,8.72,d*1.4,1.29,.06,.05);
      c.box(metal,x,10.67,d*1.41,.068,1.04,.12);
      c.box(gold,x,10.19,d*1.42,.4,.15,.29);
      if(j%4===1)c.box('#193343',x,8.83,d*1.43,.57,.63,.48);
    }
    for(let k=-4;k<4;k++){
      const x=k*3.5;
      c.box(ink,x,9.92,d*2.08,.16,3.22,.22);
      c.beam(body,[x,k%2?8.39:11.48,d*2.08],[x+3.5,k%2?11.48:8.39,d*2.08],.096,.096,4);
    }
  }
  for(let i=-2;i<=2;i++)c.box(i%2?pink:cyan,i*4.85,7.81,0,2.93,.08,.14);
}

// Paired triangular folds around a tall, clipped arch.
export function portal(c,tint,heavy=false){
  const elbow=heavy?4.68:5.72;
  const path=[[-8.18,.08],[-8.18,elbow],[-5.82,7.47],[-3.7,8.64],[3.7,8.64],[5.82,7.47],[8.18,elbow],[8.18,.08]];
  const hue=[pink,iris,cyan,frost,cyan,iris,pink];
  const inner=(p,z)=>[...p,z];
  const outer=([x,y],z)=>[x*(heavy?1.25:1.055),y*(heavy?1.24:1.06),z];
  for(let i=0;i<7;i++){
    const a=path[i],b=path[i+1];
    const r=heavy?1.2:.43;
    c.quad(body,inner(a,-r),inner(a,r),inner(b,r),inner(b,-r));
    c.quad(ink,outer(a,-r),outer(a,r),outer(b,r),outer(b,-r));
    for (const d of [-1,1]){
      const u=inner(a,d*r),v=inner(b,d*r),w=outer(b,d*r),q=outer(a,d*r);
      const mid=u.map((n,j)=>(n+v[j]+w[j]+q[j])/4+(j===2?d*r*.6:0));
      c.tri(heavy?hue[i]:metal,u,v,mid,.29);
      c.tri(heavy?hue[(i+1)%7]:body,v,w,mid,.14);
      c.tri(heavy?hue[6-i]:edge,w,q,mid,.43);
      c.tri(heavy?hue[(i+2)%7]:metal,q,u,mid,.10);
      c.beam(heavy?frost:tint,u,v,.081,.081,5);
      c.beam(heavy?pink:tint,q,w,.048,.048,4);
    }
  }
}

export function tower(c,n) {
  const height=n===-1?36:n%2?46:35, accent=n%2?cyan:pink;
  c.beam(body,[0,n===-1?0:-8,0],[0,height,0],6.3,4,12);
  for(let y=2;y<height;y+=2.6){
    const r=6.3-2.3*(y+8)/(height+8);
    c.ring(y>height-6?accent:metal,0,y,0,r+.07,.18,.23,12);
  }
  for(let j=0;j<8;j++) {
    const a=j*TAU/8;
    c.beam(j%2?accent:iris,[6.5*Math.cos(a),0,6.5*Math.sin(a)],[4.1*Math.cos(a),height,4.1*Math.sin(a)],.106);
  }
  for(const [dy,r,h,t] of [[0,11,.44,metal],[-.28,10.5,.28,cyan],[.46,11,.33,accent],[2,6,.26,pink],[-3,7,.18,frost]]){
    c.ring(t,0,height*.69+dy,0,r,h,.68,48);
  }
  for(const s of [-1,0,1]){
    c.beam(s===0?cyan:iris,[s*2,height,0],[s*2,height+10-Math.abs(s)*4,0],.18,.054);
    c.box(pink,s*2,height+10-Math.abs(s)*4,0,.3,.39,.3);
  }
}

