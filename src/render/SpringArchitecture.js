import * as THREE from 'three';
import { Card, crown, cardstock } from './SpringCard.js';
import { TAU, seededRandom } from '../core/math.js';
import { canvasTexture, mesh } from './kit.js';
import { ribbon } from './paper.js';

const stone='#ffe7cb', peach='#d79a83', brick='#cd6853', slate='#3c4763';
const brass='#f6b446', red='#c22c52', ink='#26243a', wood='#9a5234', white='#fff8e8';

function pennant(c,x,y,z,w,h) {
  const tip=(x1,y1)=>[x+x1*w,y+y1*h,z];
  for (const [color,start,end] of [[brass,0,.11],[white,.11,.17],[red,.17,1]]) {
    const peak=end===1?1:end+.19;
    for (const edge of [-.5,.5]) {
      c.quad(color,tip(edge,start),tip(0,start+.19),tip(0,peak),tip(edge,end),edge<0?1:.89);
    }
  }
}

function lantern(c,x,y,z,k) {
  for (const [start,end,r,t,color] of [[0,.12,.28,.38,ink],[.12,.7,.29,.46,'#fff5a2'],
    [.7,.79,.55,.55,ink],[.79,1.05,.57,.08,slate],[1.05,1.23,.095,.036,brass]]) {
    c.beam(color,[x,y+start*k,z],[x,y+end*k,z],r*k,t*k,6);
  }
  for (let j=0;j<6;j++) {
    const a=j*TAU/6;
    c.beam(ink,[x+.3*k*Math.cos(a),y+.1*k,z+.3*k*Math.sin(a)],
      [x+.48*k*Math.cos(a),y+.71*k,z+.48*k*Math.sin(a)],.026*k,.026*k,4);
  }
}

export function lamp() {
  const c=new Card();
  c.box(peach,0,.19,0,.74,.38,.74);
  c.box(stone,0,.42,0,.8,.11,.8);
  c.beam(ink,[0,.47,0],[0,1.12,0],.22,.15,8);
  c.beam(ink,[0,1,0],[0,4.35,0],.105,.065,8);
  for (const y of [1.04,3.86,4.25])c.beam(brass,[0,y,0],[0,y+.07,0],.145,.14,8);
  lantern(c,0,4.32,0,1);
  c.beam('#ffe496',[0,4.48,0],[0,4.96,0],.34,.46,6);
  c.box(ink,.56,3.93,0,1.26,.066,.07);
  pennant(c,.67,2.19,0,.71,1.72);

  return c.geometry();
}

function arch(c,x,y,z,r,h,depth) {
  for (const side of [-1,1]) {
    c.box(peach,x+side*(r+.35),y/2,z,.68,y,depth);
    c.box(stone,x+side*(r+.35),y,z,1,.29,depth+.35);
    c.box(stone,x+side*(r+.35),.52,z,.92,1,depth+.22);
  }
  for (let i=0;i<24;i++) {
    const p=(j,k,t)=>[x+Math.cos(j*Math.PI/24)*(r+k),y+Math.sin(j*Math.PI/24)*(h+k),z+t];
    const a=depth/2;
    for (const s of [-a,a]) {
      c.quad(i%2?'#ffe0bd':stone,p(i,0,s),p(i+1,0,s),p(i+1,.66,s),p(i,.66,s));
    }
    for (const k of [0,.66])c.quad(k?peach:'#bb8265',p(i,k,a),p(i+1,k,a),p(i+1,k,-a),p(i,k,-a));
  }
}

export function gateway(parent,stock,r,start) {
  const c=new Card();
  const y=start?5.1:4.65;
  const rise=start?3.7:2.85;
  arch(c,0,y,0,r,rise,1.5);
  for (const side of [-1,1]) {
    const x=side*(r+1.2);
    c.box(brick,x,y*.69,0,1.5,y*1.38,1.5);
    c.box(stone,x,y*1.38,0,1.96,.32,1.96);
    c.box(stone,x,.73,0,1.78,1.46,1.86);
    c.box(stone,x,1.54,0,1.86,.21,1.98);
    c.box(stone,x,5.84,.8,1.7,.22,.36);
    for (const u of [-.61,.61])c.box(stone,x+u,3.71,.77,.21,4.15,.19);
    lantern(c,x,y*1.38+.17,0,1.43);
    pennant(c,x,2.64,.92,1.02,2.96);
    for (let i=0;i<5;i++)c.box(peach,x,1.9+i*.68,-.76,1.48,.08,.08);
    for (let i=0;i<6;i++) {
      const dx=side*(r+2.1+i*.43);
      c.box(ink,dx,1.52,0,.095,2.91,.1);
      c.beam(brass,[dx,2.97,0],[dx,3.26,0],.12,.005,4);
    }
    c.box(ink,side*(r+3.14),2.49,0,2.52,.12,.12);
  }
  c.box(peach,0,y+rise+.77,0,start?10:6,.94,1.37);
  c.box(stone,0,y+rise+1.32,0,start?10.43:6.42,.2,1.58);
  c.mount(parent,stock);
  return y+rise+.68;
}

function terrace() {
  const c=new Card();
  c.box(peach,0,.16,0,13.8,.32,10.35);
  c.box(stone,0,.36,0,13.7,.1,10.31);
  for (let j=0;j<3;j++)c.box(j%2?peach:stone,0,.45+.13*j,3.4-j*.24,5.2,.14,1.22);
  return c;
}

function parasol(c,x,z) {
  c.beam(wood,[x,.4,z],[x,3.84,z],.07,.045);
  for (let j=0;j<10;j++) {
    const p=i=>[x+2.52*Math.cos(i*TAU/10),3.02,z+2.52*Math.sin(i*TAU/10)];
    c.tri(j%2?'#ffc37c':white,[x,3.85,z],p(j),p(j+1));
    c.beam(wood,[x,3.76,z],p(j),.035,.029,4);
  }
  c.beam(ink,[x,.4,z],[x,1.28,z],.14,.07);
  c.beam(wood,[x,1.27,z],[x,1.39,z],.95,.95,10);
  for (const side of [-1,1]) {
    c.box(wood,x+1.37*side,.88,z,.75,.11,.91);
    c.box(wood,x+1.72*side,1.31,z,.11,.86,.91);
    for (const dz of [-.29,.29])c.box(ink,x+side*1.41,.66,z+dz,.59,.5,.09);
  }
}
export function cafe() {
  const c=terrace();
  for (const x of [-3.85,3.85])parasol(c,x,-.65);
  for (const x of [-6.5,6.5]) {
    c.box(stone,x,1.05,-1,.52,1.44,.52);
    lantern(c,x,1.8,-1,.94);
  }
  return c;
}

export function pavilion() {
  const c=terrace();
  c.beam(brick,[0,.41,0],[0,.74,0],4.1,4.1,8);
  c.beam(stone,[0,.74,0],[0,.87,0],4.2,4.2,8);
  for (let j=0;j<8;j++) {
    const a=(j+.5)*TAU/8;
    const pt=(r,y)=>[r*Math.sin(a),y,r*Math.cos(a)];
    c.beam(wood,pt(3.6,.87),pt(3.6,4.27),.2,.16,8);
    c.beam(stone,pt(3.6,.87),pt(3.6,1.37),.34,.29,8);
    c.beam(brass,pt(3.6,3.77),pt(3.6,4.17),.17,.31,8);
    const rim=(k,r,h)=>[Math.sin(a+k)*r,h,Math.cos(a+k)*r];
    c.tri(j%2?slate:'#535b7c',[0,6.08,0],pt(4.92,4.28),rim(TAU/8,4.92,4.28));
    c.beam(brass,[0,6.09,0],pt(4.92,4.29),.054,.054,5);
    c.beam(wood,pt(4.92,4.24),rim(TAU/8,4.92,4.24),.132,.132);
    c.beam(wood,pt(3.6,3.38),rim(.32,3.6,4.24),.094,.094);
  }
  c.beam(brass,[0,6,0],[0,6.79,0],.25,.025);
  c.box(wood,0,1.72,-2.43,4.35,1.7,.48);
  for (let i=0;i<24;i++) {
    const h=.4+.26*Math.sin(i*31)**2;
    for (let j=0;j<2;j++)c.box([red,slate,brass,stone][(i+j)%4],-1.95+i*.17,1+j*.77+h/2,-2.11,.147,h,.26);
  }
  return c;
}

export function cascade() {
  const c=terrace();
  const rand=seededRandom(618);
  c.box('#38b4ba',0,.81,0,12.7,.58,7.8);
  for (const s of [-1,1]) {
    c.box(peach,s*6.4,.93,0,.59,.99,8.3);
    c.box(stone,0,.88,s*3.94,13,.96,.36);
  }
  for (let i=0;i<3;i++) {
    c.box('#956a60',0,1.44+i*.75,-1-i,8-i*1.4,.92,1.22);
    c.box('#6cdae5',0,1.91+i*.75,-1-i,6-i*1.3,.06,1.19);
    for (let j=0;j<28;j++) {
      const x=(j-13.5)*(.184-i*.04);
      c.quad(j%5?'#84d8e6':white,[x,1.93+i*.75,-.42-i],[x+.19,1.93+i*.75,-.42-i],
        [x+.19,1.09+i*.75,.04-i],[x,1.09+i*.75,.04-i]);
    }
  }
  for (let i=0;i<18;i++) {
    const x=(rand()-.5)*11,z=rand()*3+.4;
    c.beam('#72a435',[x,1.1,z],[x,1.15,z],.41,.43,8);
    if (i%3===0)crown(c,x,1.23,z,.26,.25,['#ffeeef','#ff7aaa',red],rand,6);
  }
  return c;
}

export function arcades() {
  const c=new Card(), random=seededRandom(9301);
  c.box(peach,0,.24,0,22,.46,8);
  for (const x of [-6.9,0,6.9]) {
    arch(c,x,3.93,0,3.08,2.54,1.04);
    for (const side of [-1,1]) {
      c.box(wood,x+side*2,.92,-2.14,2.45,.92,.23);
      c.box(wood,x+side*2,.83,-1.64,2.45,.14,.95);
    }
  }
  c.box(stone,0,7.17,0,21.8,.38,1.84);
  for (let i=0;i<42;i++) {
    crown(c,i*.5-10.3,7.54,0,.92,.58,['#bfd553','#629c34','#29643e'],random,7);
    if (i%3)c.beam('#c576ed',[i*.5-10.3,7.61,.89],[i*.5-10.3,6.1-random(),1.22],.27,.03,7);
  }
  return c;
}

export function clockHouse(tower) {
  const c=new Card();
  c.box(brick,0,7,0,30,14,14);
  for (const y of [1,4.2,7.4,10.6,13.8])c.box(stone,0,y,0,30.5,.34,14.55);
  for (const side of [-1,1])for (const x of [-13,-10,-7,-4,4,7,10,13]) {
    c.box(stone,x,7,side*7.05,.26,14,.3);
    for (let i=0;i<4;i++) {
      c.box(slate,x+1.32,2.6+i*3.2,side*7.09,1.78,2.21,.21);
      c.box(stone,x+1.32,2.6+i*3.2,side*7.22,.11,2.21,.12);
    }
  }
  c.box(stone,0,7.56,0,7.4,15.12,15.52);
  c.box(slate,0,7.27,7.81,5.4,13.4,.16);

  for (const x of [-2,0,2])c.box(stone,x,7.68,7.89,.28,13.4,.29);
  for (const side of [-1,1]) {
    c.quad(slate,[-15.7,14,side*7.6],[15.7,14,side*7.6],[11,17,0],[-11,17,0]);
    c.tri(slate,[15.7*side,14,-7.6],[15.7*side,14,7.6],[11*side,17,0]);
  }
  for (const side of [-1,1])for (let j=-2;j<=2;j++) {
    const z=j*2.59;
    for (let row=0;row<4;row++)c.box(slate,side*15.06,row*3.2+2.6,z,.14,2.17,1.84);
    c.box(stone,side*15.19,7,z,.17,13.9,.12);
  }
  if (tower) {
    c.box(brick,0,20,0,6,10,6);
    for (const y of [18,23,25])c.box(stone,0,y,0,6.74,.42,6.74);
    for (const s of [-1,1]) {
      c.beam(stone,[0,20.5,3*s],[0,20.5,3.19*s],1.75,1.75,16);
      c.beam(ink,[0,20.5,3.23*s],[1,21.3,3.23*s],.102,.072);
      c.beam(ink,[0,20.5,3.23*s],[-.62,20.92,3.23*s],.122,.085);
      c.box(stone,s*2.78,20,3,.44,10,.52);
    }
    c.beam(slate,[0,25.2,0],[0,30,0],4.74,.04,4);
    c.beam(brass,[0,29,0],[0,31.57,0],.14,.046);
  }
  return c;
}

export function gymnasium(parent,stock,site) {
  // The glazed facade turns toward the oncoming karts on the main straight.
  const c=new Card();
  c.box(stone,0,10.73,0,55,.44,41.6);
  c.box(brick,0,5.43,0,54,10.86,40);
  c.box(peach,0,.68,0,55,1.36,41);
  for (const s of [-1,1]) {
    c.box(stone,s*27.14,10.64,0,.74,.48,41);
    for (const z of [-19,-12,-4,4,12,19]) {
      c.box(peach,s*27.29,5.26,z,.57,10.45,.83);
      c.box(stone,s*27.32,1.09,z,.92,2.06,1.17);
      c.box(stone,s*27.39,9.85,z,.81,.56,1.26);
    }
    for (const y of [2.61,6.54,9.8])c.box(stone,s*27.25,y,0,.43,.28,40.44);
  }
  for (const side of [-1,1]) {
    c.box(slate,0,7,side*20.07,52,7.72,.24);
    for (let x=-26;x<=26;x+=2) {
      c.box(stone,x,7,side*20.27,.116,7.81,.24);
      if (Math.abs(x)%6===2 && Math.abs(x)>10) {
        c.box(brick,x,5.1,side*20.5,1.65,10.2,1.04);
        c.box(stone,x,10,side*20.62,1.89,.52,1.14);
        pennant(c,x,3.9,side*21.09,1.24,4.9);
      }
    }
    for (const y of [3.1,6.3,9.4])c.box(stone,0,y,side*20.33,53,.23,.33);
    for (let z=-18;z<=18;z+=4) {
      c.box(slate,side*27.06,6,z,.27,7.5,3.34);
      c.box(stone,side*27.24,6,z,.27,7.7,.18);
      c.box(stone,side*27.28,6,z,.27,.2,3.7);
    }

    for (let i=0;i<8;i++) {
      const x=i*7-28, y=11+5*Math.sin(Math.PI*(i+.5)/8);
      const peak=[x+3.5,y+3.86,side*20.84];
      const a=[x,y,side*21.97],b=[x+7,y,side*21.97],mid=[x+3.5,y+1.26,side*13];
      c.tri(stone,peak,a,mid);c.tri('#efba91',peak,b,mid);
      c.tri('#fff3d9',a,[x,y,0],mid);
      c.tri(stone,b,[x+7,y,0],mid);
      c.tri('#ebc0a5',mid,[x,y,0],[x+7,y,0]);
      c.beam(stone,a,peak,.18,.18,5);c.beam(stone,b,peak,.18,.18,5);
      c.box(slate,x+3.5,(10.8+y)/2,side*19.97,7.01,y-10.7,.4);
      c.tri(slate,[x,y,side*20],[x+7,y,side*20],[x+3.5,y+3.7,side*20]);
      for (const dx of [1,3.5,6])c.box(stone,x+dx,(10+y)/2,side*20.24,.14,y-10+.94,.25);
      for (const dx of [0,7]) c.beam(wood,[x+3.5,10.8,side*20.46],[x+dx,y,side*21.8],.24,.18);
      c.beam(wood,[x+3.5,10.8,side*20.46],peak,.21,.16);
      if (i<7) {
        const y2=11+5*Math.sin(Math.PI*(i+1.5)/8);
        c.quad(peach,b,[x+7,y2,side*21.97],[x+7,y2,0],[x+7,y,0]);
      }
    }
  }
  for (let j=0;j<7;j++)c.box(j%2?'#f1c2a8':stone,0,.245+j*.19,23.4-j*.36,17,.31,7.2-j*.72);
  c.box(ink,0,3.88,20.61,13.65,5,.7);
  for (let j=-3;j<=3;j++) {
    c.box('#588898',j*1.83,3.69,21.05,1.67,4.42,.18);
    c.box(brass,j*1.83+.6,3.14,21.22,.066,1.06,.12);
  }
  c.box(stone,0,6.32,22.92,18,.71,6.3);
  c.box(wood,0,5.9,22.92,17.6,.14,6.18);
  for (const s of [-1,1]) {
    c.box(stone,s*7.68,3.37,24.9,.79,5.45,.76);
    c.box(peach,s*7.68,1.31,24.9,1.03,1.75,1.15);
    c.beam(ink,[s*8.14,1.26,27],[s*8.14,2.4,22],.073);
  }
  // Taper the apron along the inside edge of the curved sidewalk.
  const edge = x => 28.2 - .116 * x;
  for (let i = -4; i <= 4; i++) {
    const a = i*2-1, b = a+1.97;
    c.quad(i%2 ? stone : '#f5d2b2', [a,.19,26.89], [b,.19,26.89],
      [b,.14,edge(b)], [a,.14,edge(a)]);
  }
  c.mount(parent,stock,site.x,.02,site.z,site.yaw);
}

export function grandstand(parent,stock) {
  const c=new Card(),rand=seededRandom(16563);
  // Spectator canopy on the far side leaves the track-facing sightline clear.
  for (let i=0;i<9;i++) {
    const y=.54+i*.67,z=36.6+i*1.1;
    c.box(peach,0,y/2,z,74,y,1.15);
    c.box(stone,0,y,z,74,.13,1.15);
    for (let j=-35;j<=35;j++) {
      if (j%12===0)continue;
      const color=[brick,brass,stone,red,slate][Math.floor(rand()*5)];
      c.box(color,j,y+.46,z,.76,.82,.63);
      if (rand()>.41)c.beam('#ffa779',[j,y+.87,z],[j,y+1.32,z],.31,.24,5);
    }
  }
  for (const x of [-36,-24,-12,0,12,24,36]) {
    c.box(slate,x,6.4,46,.41,12.8,.44);
    c.beam(wood,[x,9,46],[x,13,34],.23);
    c.beam(ink,[x,12,46],[x,13,33],.24);
    pennant(c,x,9.4,33,2.57,3.4);
  }
  c.quad(stone,[-38,13.2,32],[38,13.2,32],[38,12,48],[-38,12,48]);
  c.box(brick,0,13.14,32,76,.5,.46);
  for (const side of [-1,1])for (const x of [-46,46]) {
    const z=side*35;
    c.beam(slate,[x,0,z],[x,17,z],.32,.16,8);
    c.box(ink,x,17,z,7,3,.47);
    for (let j=-2;j<=2;j++)for (const dy of [-.66,.66])
      c.box('#fff1b2',x+j*1.32,17+dy,z,1.1,1.07,.62);
  }
  c.mount(parent,stock,2,0,-59);
  const seats=new Card();
  for (let row=0;row<8;row++) {
    const y=.6+row*.78;
    seats.box(peach,0,y*.5,row*1.25,53,y,1.27);
    seats.box(stone,0,y,row*1.25,53,.158,1.3);
    for (let j=-25;j<=25;j++) {
      if (j%11===0)continue;
      const color=[red,brass,slate,'#45a7b8',white][Math.floor(rand()*5)];
      seats.box(color,j,y+.44,row*1.25,.82,.75,.71);
      if (rand()>.25)seats.beam('#ffbe90',[j,y+.81,row*1.25],[j,y+1.36,row*1.25],.31,.27,5);
    }
  }
  for (let x=-26;x<=26;x+=13) {
    seats.box(ink,x,6,10,.52,12,.52);
    seats.beam(wood,[x,8.86,10],[x,12.46,-1],.21);
    seats.beam(ink,[x,11.5,10],[x,12.6,-1],.22);
    pennant(seats,x,9,-1.47,2.36,3.66);
  }
  seats.box(brick,0,12.76,-1.36,56,.48,.33);
  seats.quad(stone,[-28,12.8,-1.4],[28,12.8,-1.4],[28,11.5,11.2],[-28,11.5,11.2]);
  for (const side of [-1,1]) {
    for (let j=0;j<8;j++) {
      seats.box(stone,side*26.66,.78*j+.55,j*1.25,.45,.54,1.28);
      seats.box(brick,side*26.57,.38*j+.15,j*1.25,.19,.77*j+.6,1.25);
    }
  }
  seats.mount(parent,stock,-104,.04,-91);
}

export function promenade(parent,track,stock) {
  const map=canvasTexture(128,512,(ctx)=>{
    const rand=seededRandom(601);
    ctx.fillStyle='#ab7068';ctx.fillRect(0,0,128,512);
    for (let i=0;i<16;i++)for (let j=0;j<4;j++) {
      ctx.fillStyle=['#efb7a3','#f7d7c3','#ffdfc9','#d89589'][Math.floor(rand()*4)];
      ctx.fillRect(j*32,i*32,31,31);
      ctx.fillStyle='#ffffff8e';ctx.fillRect(j*32,i*32,31,1.6);
    }
  });
  map.wrapT=THREE.RepeatWrapping;map.repeat.y=184;map.anisotropy=8;
  const mat=new THREE.MeshLambertMaterial({map,side:THREE.DoubleSide});
  for (const side of [-1,1]) {
    const strip=(a,b,height)=>{
      const at=d=>s=>side*(track.halfWidth(s)+d);
      mesh(parent,ribbon(track,at(side>0?a:b),at(side>0?b:a),height),mat).receiveShadow=true;
    };
    strip(.04,1.67,.197);
    strip(1.67,4.91,.154);
    const curb=new Card();
    const count=Math.ceil(track.length/.95);
    for (let i=0;i<count;i++) {
      const pt=(j,d,h)=>{
        const s=j*track.length/count,p=track.pose(s,side*(track.halfWidth(s)+d));
        return [p.x,h,p.z];
      };
      const color=i%3?stone:'#e6bda9';
      curb.quad(color,pt(i,.012,.179),pt(i,.012,.32),pt(i+1,.012,.32),pt(i+1,.012,.179));
      curb.quad(color,pt(i,.012,.32),pt(i,.32,.32),pt(i+1,.32,.32),pt(i+1,.012,.32));
      curb.quad(peach,pt(i,.32,.32),pt(i,.32,.189),pt(i+1,.32,.189),pt(i+1,.32,.32));
    }
    curb.mount(parent,stock,0,0,0,0,false);
  }
}

export function libraryTrim(root) {
  const c=new Card();
  const z=15.46;
  for (const s of [-1,1]) {
    c.box(brass,s*8.91,13.52,z,1.92,.14,.16);
    pennant(c,s*8.91,6.72,z,1.36,6.76);
    c.box(stone,s*7.65,8.72,z,.49,5.67,.55);
    c.box(peach,s*7.65,11.47,z,.86,.35,.7);
    c.box(stone,s*7.65,11.67,z,.94,.16,.85);
    lantern(c,s*7.62,2.03,15.31,1.6);
    c.box(peach,s*7.62,1.03,15.31,1,2,1);
    c.box(stone,s*7.62,2.01,15.31,1.22,.18,1.22);
  }
  for (let i=0;i<28;i++) {
    const pt=(j,d,v)=>[(7.42+d)*Math.cos(j*Math.PI/28),11.53+(3.36+d)*Math.sin(j*Math.PI/28),z+v];
    for (const [r,width,h,col] of [[0,.16,.33,brass],[.16,.52,.26,stone],[.68,.15,.35,white]]) {
      c.quad(col,pt(i,r,h),pt(i+1,r,h),pt(i+1,r+width,h),pt(i,r+width,h),i%2 ? .91:1);
      c.quad(peach,pt(i,r,h),pt(i+1,r,h),pt(i+1,r,-.63),pt(i,r,-.63));
      c.quad(stone,pt(i,r+width,h),pt(i+1,r+width,h),pt(i+1,r+width,-.63),pt(i,r+width,-.63));
    }
  }
  for (let i=-2;i<=2;i++) {
    const x=i*2.88,y=10.25+Math.cos(i*2)*.94;
    c.beam(brass,[x,14,14.37],[x,y+.54,14.37],.039);
    c.beam('#ffe39a',[x,y-.59,14.37],[x,y+.59,14.37],.44,.61,8);
    c.beam(brass,[x,y+.59,14.37],[x,y+.84,14.37],.64,.12,8);
    c.beam(brass,[x,y-.59,14.37],[x,y-.72,14.37],.5,.14,8);
  }
  c.mount(root,cardstock());
}

