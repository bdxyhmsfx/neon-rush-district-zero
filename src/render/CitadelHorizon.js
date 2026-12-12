import * as THREE from 'three';
import { canvasTexture } from './kit.js';
import { Block, stone, sides } from './CitadelPrint.js';

// Draw a continuous print for the folded head. Coordinates run from the
// crown to the jaw. The centre of the print wraps the projecting nose.
function facePrint(){
  return canvasTexture(1024,512,c=>{
    c.translate(512,0);c.scale(2,2);
    function fill(col,path){
      c.fillStyle=col;c.fill(new Path2D(path));
    }
    const red='#8d2632',light='#f38765',ivory='#f8d6b6',deep='#2c1724';
    c.fillStyle=red;c.fillRect(-256,0,512,256);
    for(const s of sides){
      c.save();c.scale(s,1);
      fill('#c74939','M0 0H165L135 82L84 170L54 219L0 254Z');
      fill(ivory,'M0 0H137L119 16Q93 21 82 53L65 82L40 84L11 107L0 95Z');
      fill('#a43933','M1 0H120Q65 7 64 73L52 70L16 88L4 76Z');
      for(let i=0;i<7;i++){
        const x=i*7+5;
        fill('#f97551','M'+x+' 3l1 68 4 -46Z');
        fill('#731f30','M'+x+' 93l-1 -42 5 32Z');
      }
      fill(ivory,'M72 88Q80 51 112 41L126 60L97 95L81 154L114 192L76 233L33 256L38 224L62 190L58 160L27 142Z');
      fill(red,'M85 94L121 58L98 137L76 171L72 147Z');
      fill('#591725','M3 108L24 90L55 82L70 96L62 129L38 153L4 147Z');
      fill(deep,'M8 107L44 90L64 102L53 128L25 132Z');
      fill('#f5c39b','M13 108L52 102L40 115L24 115Z');
      fill('#190e1e','M24 104Q31 129 38 103Z');
      fill('#fffbea','M27 106L34 106L31 112Z');
      fill('#ffc99a','M0 87L66 64L74 90L43 82L6 105Z');
      fill('#752535','M2 93L45 78L64 82L25 94L9 106Z');
      fill('#ee8a69','M19 127L64 115L42 139L26 144Z');
      fill('#ffdab0','M24 132L74 109L52 131L38 137Z');
      for(let i=0;i<5;i++){
        const y=i*8;
        fill(light,'M36 '+(162+y)+'L86 '+(134+y)+'l-37 26Z');
      }
      fill('#a45549','M0 207L48 200L26 236L0 249Z');
      fill(ivory,'M0 221L32 213L25 245L0 256Z');
      c.restore();
    }
    fill(ivory,'M-6 96L7 96L18 148L11 161L0 156L-14 160L-19 148Z');
    fill(deep,'M0 127L13 153L0 149L-12 153Z');
    fill(deep,'M-55 184Q0 142 55 184L40 216Q0 206 -40 216Z');
    for(let j=-6;j<=6;j++){
      const x=j*7, y=165+j*j*.43;
      c.fillStyle=ivory;c.fillRect(x-3,y,6.1,190-y+j*j*.18);c.fillRect(x-3,192+j*j*.18,6.1,14-j*j*.16);
    }
  });
}

function buildHead(){
  const levels=[[0,1,1],[.045,6,7],[.13,10,10],[.26,12.5,12.5],[.35,13,14],
    [.42,12.7,12.8],[.51,13.1,14],[.59,12.2,14],[.68,11,13],[.78,10.3,12.6],[.89,8,11.9],[.97,5.8,10],[1,1,7]];
  const pos=[],uv=[],indices=[];
  for(const [j,[v,w,d]] of levels.entries()){
    for(let i=0;i<=40;i++){
      const a=(i/40-.5)*Math.PI*2;
      const nose=Math.max(0,1-Math.abs(a)*4)*Math.max(0,1-Math.abs(v-.59)*5)*3.2;
      const k=pos.length/3;
      pos.push(Math.sin(a)*w,34*(1-v),Math.cos(a)*d+nose+v*2);
      uv.push(i/40,1-v);
      if(i&&j)indices.push(k-42,k-1,k,k-42,k,k-41);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return new THREE.Mesh(geo,new THREE.MeshLambertMaterial({map:facePrint(),side:THREE.DoubleSide}));
}

function watcher(parent,mat,head,offset,turn){
  const b=new Block(parent,mat);
  const pivot=new THREE.Group();parent.add(pivot);
  pivot.position.set(offset,40,-21);
  pivot.rotation.set(.16,turn,.06);
  pivot.add(head.clone());
  b.at({x:offset,z:-21,yaw:0});
  b.beam('#9c3834',[0,27,0],[0,50,0],22,10,12);
  for(const s of sides){
    b.beam('#9f3534',[s*38,31,-1],[s*7,40,0],10,12,10);
    for(let j=0;j<6;j++)
      b.beam(j%2?'#c95647':'#f49975',[s*(18+j*4),38-j,6],[s*(5+j),54-j,1],1.2,.4);
    // Each digit wraps over the parapet and casts its own shaded lower fold.
    for(let i=0;i<4;i++){
      const x=s*(24+i*4.5),y=44+Math.sin(i)*1.3,z=5.6+Math.sin(i)*1.15;
      b.beam('#b7433b',[x,36,2],[x,y,21+z],3.1,2.62,8);
      b.beam('#e47458',[x,y-1,16],[x,y,21+z],2.48,2.36,8);
      b.beam('#a43935',[x,y+.6,20+z],[x-.45*s,y-5,22+z],2.46,2.1,8);
      b.beam('#ce5e47',[x-.45*s,y-4.4,22+z],[x-s,y-9+i*.7,20+z],2.2,1.59,8);
      b.beam('#fdad84',[x,y+1.9,21+z],[x,y-2.5,23.6+z],.68,.22);
    }
  }
  b.flush(false);
}

export function horizon(parent,materials,head=buildHead()){
  for(const [x,z,angle,offset,turn] of [[-48,182,Math.PI,-22,-.17],[-242,0,-Math.PI/2,-50,.15],
      [-48,-201,0,4,-.24],[146,0,Math.PI/2,-65,-.1]]){
    const segment=new THREE.Group();parent.add(segment);
    segment.position.set(x,0,z);segment.rotation.y=-angle;
    const b=new Block(segment,materials);
    for(let j=-8;j<=8;j++){
      const u=j*24;
      b.box('#9d7d75',u,19.8,-3.2,24,42,6);
      for(let row=0;row<2;row++)b.panel((row+j)%3?5:6,u,10.5+row*20,-.15,24,20,'#dcc9c7');
      b.box('#a38079',u,40.4,-2,24,1.5,5.3);
      b.box('#e0c1a8',u,41.2,-1.6,24,.58,5.2);
      b.box(stone,u+12,21,-.1,3.2,43,5);
      b.box('#e2c4ac',u+12,42,.1,3.7,1.3,5.5);
      b.box('#85646a',u+12,17,2.55,1.8,35,1.4);
      if(!(j%3))b.panel(8,u,27,1,14,23);
    }
    b.flush(false);
    watcher(segment,materials,head,offset,turn);
  }
}
