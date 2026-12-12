import * as THREE from 'three';
import { NightBlock, cyan, pink, gold, frost, iris, ink, metal, edge, body, glassBridge, portal, tower } from './NightArchitecture.js';
import { MIRROR } from './NightRoad.js';
import { Batch, PLANE, canvasTexture, ribbon, softTexture } from './kit.js';
import { TAU, seededRandom } from '../core/math.js';

function beacon(c,group,p,poster) {
  c.at(p);
  c.beam(ink,[0,-8,0],[0,16.64,0],4.9,4.9,24);
  for(let i=0;i<14;i++){
    const a=TAU*i/14;
    const x=4.92*Math.sin(a),z=4.92*Math.cos(a);
    c.beam(i%3===0?pink:metal,[x,.06,z],[x,17,z],.09,.09,4);
  }
  for(const y of [6.83,16.61]){
    c.ring(metal,0,y,0,5.67,.54,1);
    c.ring(y<10?cyan:pink,0,y+.16,0,5.71,.19,.12);
    c.ring(frost,0,y+.66,0,5.12,.072,.2);
  }
  c.beam(body,[0,16.71,0],[0,25,0],3.95,3.95,16);
  for(let k=0;k<7;k++)c.ring(k%2?metal:iris,0,18+k,0,4.03,.11,.13,20);
  const wrap=new THREE.CylinderGeometry(5.25,5.25,9.12,48,1,true);
  wrap.getAttribute('uv').array.forEach((v,i,uv)=>{ if(i%2===0)uv[i]=2*v; });
  poster.map.wrapS=THREE.RepeatWrapping;
  const screen=new THREE.Mesh(wrap,poster);
  screen.position.set(p.x,12,p.z);
  screen.rotation.y=-p.yaw-1.98;
  screen.layers.enable(MIRROR);
  group.add(screen);
  c.finish();
}

function pit(c,index) {
  c.box(ink,0,1.77,0,5.39,3.35,.24);
  for (const d of [-1,1]) {
    c.box(metal,d*2.62,1.87,.24,.18,3.62,.47);
    c.box(index%2?pink:cyan,d*2.61,1.93,.49,.054,3.24,.056);
    c.box(body,d*1.61,.67,.43,1.84,1.24,.54);
    c.box(edge,d*1.61,1.34,.43,1.89,.1,.61);
    for(let n=0;n<4;n++){
      c.box(d>0?'#ce3c59':'#3352a7',d*1.61,.28+.28*n,.728,1.72,.21,.05);
      c.box(edge,d*1.61,.31+.28*n,.761,1,.037,.023);
      c.box(n%2===0?gold:metal,d*(1.09+n*.32),1.6,.52,.23,.43,.28);
    }
  }
  c.box(frost,0,3.19,.41,4.86,.087,.44);
  for(let n=0;n<3;n++){
    c.beam(ink,[0,n*.31,.86],[0,n*.31+.28,.86],.53,.53,12);
    c.beam(metal,[0,n*.31+.09,.86],[0,n*.31+.13,.86],.54,.54,12);
  }
  c.finish();
}

function foldedStar(c) {
  c.box(body,0,.42,0,6.4,.82,6.4);
  c.box(iris,0,.86,0,5.97,.11,5.97);
  c.box(metal,0,1.11,0,5.8,.44,5.8);
  const p=(i,r,t)=>[r*Math.sin(i*Math.PI/2),5.1+r*Math.cos(i*Math.PI/2),t];
  for(let i=0;i<4;i++){
    for(let d of [-1,1]){
      c.tri([cyan,iris,gold,pink][i],p(i,3.72,0),p(i+1,3.72,0),p(i+1,2.17,d),.46);
      c.tri([frost,pink,cyan,iris][i],p(i,3.72,0),p(i,2.17,d),p(i+1,2.17,d),.69);
      c.beam(frost,p(i,3.72,0),p(i+1,3.72,0),.04,.04,4);
    }
  }
}

function skyPlaza(c,track) {
  c.at(track.pose(590,-14),-Math.PI/2);
  c.box(body,0,-4.18,0,64,8.48,10.7);
  for (let j=0;j<4;j++) {
    c.box(metal,0,.19+j*.21,3.87-j*.53,43,.21,.54);
    c.box(j%2?iris:cyan,0,.24+j*.21,4.15-j*.53,43,.041,.05);
  }
  c.box(body,0,.53,-1.84,43,.83,7.78);
  c.finish();
  c.at(track.pose(589,-14.81),-.98,.94);
  foldedStar(c);
  for(let s of [574,582,597,605]){
    c.at(track.pose(s,-13.3),-Math.PI/2,.94);
    bed(c,true,s);
  }
  c.finish();
}

function rosette(c,x,y,z,size,petals,leaves=false) {
  const phase=c.random()*TAU;
  for (let j=0;j<petals;j++) {
    const a=phase+j*TAU/petals;
    const tint=leaves?['#26b6b5','#5acbaa','#b0db59','#35b1b0'][j%4]:['#ff76b9','#ff92d5','#ff5db0','#ffadd6'][j%4];
    const r=size*(.64+c.random()*.51);
    const v=(t,k,h)=>[x+Math.cos(a+t)*k*r,y+h*r,z+Math.sin(a+t)*k*r];
    const b=v(0,.06,0),m=v(0,.5,.34),p=v(0,1,leaves?.76+c.random()*.74:.56+c.random()*.31);
    for(const s of [-1,1]){
      const q=v(s*.57,.63,.57);
      c.tri(tint,b,q,m,s>0?1.2:.72);
      c.tri(tint,m,q,p,s>0?1.66:1.14);
    }
  }
}

function cherry(c,i){
  const bark='#713658';
  c.beam(bark,[0,.56,0],[.13,3.04,.16],.32,.195);
  for(let j=0;j<6;j++){
    const a=j*TAU/5+i;
    const u=j===5?0:1.68*Math.cos(a), v=j===5?0:1.36*Math.sin(a);
    const h=j===5?6.16:4.4+c.random()*1.23;
    c.beam(bark,[.12,2.19+c.random()*.8,.13],[u,h,v],.19,.076,5);
    for(let n=0;n<7;n++){
      const x=u+(c.random()-.5)*1.74,z=v+(c.random()-.5)*1.66,y=h+c.random()*.88;
      const r=.51+c.random()*.58;
      const t=['#f440ae','#ed89dd','#ff9dca','#d156b8','#fa609b'][n%5];
      for(let k=0;k<6;k++){
        const p=j=>[x+Math.cos(j*TAU/6)*r,y+(j%2)*.22,z+Math.sin(j*TAU/6)*r];
        c.tri(t,p(k),p(k+1),[x+.15,y+r*.83,z],1.56);
        c.tri(t,p(k),p(k+1),[x,y-r*.67,z],.84);
      }
      if(n<4)rosette(c,x,y-.25,z,.89,5);
    }
  }
}

function bed(c,tree,i){
  c.box(metal,0,.35,0,4.55,.62,1.42);
  c.box(edge,0,.67,0,4.65,.1,1.48);
  c.box(ink,0,.73,0,4.4,.04,1.31);
  for(const x of [-1.25,0,1.25])c.box(body,x,.39,.721,.05,.52,.036);
  for(let n=0;n<6;n++){
    const x=n*.73-1.82;
    rosette(c,x,.75,-.17,.55+c.random()*.23,6,true);
    rosette(c,x,.97,.31,.4,5);
  }
  if(tree)cherry(c,i);
  for(const d of [-1,1]){
    c.box(ink,d*2.14,1,.47,.43,.83,.43);
    c.box(gold,d*2.14,1.13,.47,.45,.42,.45);
    c.box(edge,d*2.14,1.44,.47,.49,.07,.49);
    c.box(ink,d*2.14,1.24,.47,.47,.024,.47);
  }
}

function bench(c,shelter) {
  for(const d of [-1,1]){
    c.box(ink,d*.89,.37,0,.13,.63,.69);
    c.box(body,d*.89,.87,-.33,.1,.91,.12);
    if(shelter){
      c.beam(metal,[d*1.75,0,-.88],[d*1.75,2.93,-.88],.13,.13,4);
      c.beam(edge,[d*1.75,2,-.88],[d*1.75,3.12,.59],.097,.097,4);
      c.box(cyan,d*1.75,2.16,-.78,.063,1.52,.1);
    }
  }
  for(let j=-1;j<2;j++){
    c.box('#e49a69',0,.65,j*.22,2.47,.091,.204);
    c.box('#f1a676',0,1.04+j*.217,-.36,2.47,.18,.083);
  }
  if(shelter){
    c.box(metal,0,3.2,0,4.24,.23,2.27);
    c.box(cyan,0,3.07,.48,3.34,.04,.39);
    c.box(edge,0,3.2,1.14,4.26,.08,.06);
  }
}
function lamp(c,side,blue){
  c.box(body,0,.48,0,.49,.91,.49);
  c.box(metal,0,3.18,0,.18,5.22,.18);
  c.box(blue?cyan:pink,-side*.096,3.08,0,.033,3.86,.068);
  c.beam(metal,[0,5.7,0],[-side*1.02,6.38,0],.146,.114,5);
  c.box(ink,-side*1.27,6.31,0,1.22,.21,.55);
  c.box(gold,-side*1.27,6.18,0,.93,.096,.47);
  const x=side*.69;
  c.box(edge,x,5.48,0,1.32,.052,.08);
  for(const sign of [-1,1]){
    const u=x+.5*sign;
    c.quad(sign>0?'#d63b97':'#ac3286',[x,2.95,0],[u,3.39,0],[u,5.43,0],[x,5.43,0]);
    for (let h of [3.46,3.78])c.quad(h>3.5?frost:pink,[x,h,.021],[x,h+.105,.021],[u,h+.535,.021],[u,h+.43,.021]);
  }
}
function cafe(c){
  c.beam(metal,[0,.12,0],[0,3,0],.06);
  c.beam('#d5a381',[0,.83,0],[0,.94,0],.73,.73,10);
  for(let i=0;i<8;i++){
    const p=n=>[Math.sin(n*TAU/8)*1.73,2.61,Math.cos(n*TAU/8)*1.73];
    c.tri(i%2?'#f97cab':'#ffd7ae',p(i),p(i+1),[0,3.4,0]);
    c.beam(gold,[0,3.26,0],p(i),.021,.023,4);
  }
  for(let d of [-1,1]){
    c.box('#da7e65',d,.53,0,.62,.12,.66);
    for(const sign of [-1,1]){
      for(let x of [-.24,.24])c.box(ink,d+x,.27,sign*.25,.061,.56,.061);
      c.box(body,d*1.27,.81,sign*.25,.062,.66,.062);
    }
    for(let n=0;n<3;n++)c.box('#df876e',d*1.28,.77+.14*n,0,.11,.109,.66);

  }
}

function arrow(c,sign,tint){
  c.box(ink,0,1.03,0,3.24,1.29,.29);
  c.frame(0,1.03,.17,3.13,1.18,.047,metal);
  for(const dx of [-.89,0,.89]){
    const p=(x,y)=>[dx+x*sign,1.03+y,.21];
    for (const d of [-1,1]) c.quad(tint,p(-.04,0),p(.39,0),p(-.03,d*.47),p(-.46,d*.47));
    c.box(body,dx,.22,0,.09,.46,.17);
  }
}

function tramway(c,track){
  // Elevated monorail on a separate curved alignment above the boulevard.
  const point=(s,d,h)=>{
    const p=track.pose(s,10+7*Math.cos((s-76)*.042)+d);
    return [p.x,h,p.z];
  };
  c.at({x:0,z:0,yaw:0},0,2.1);
  for(let s=18;s<172;s+=2){
    for (let side of [-1,1]){
      const a=(v,h)=>point(s+v,side*2.26,h);
      c.quad(metal,a(0,10.9),a(2,10.9),a(2,11.84),a(0,11.84));
      c.beam(side<0?pink:cyan,a(0,11.86),a(2,11.86),.083,.083,4);
      c.beam(ink,a(0,12.25),a(2,12.25),.063,.063,4);
    }
    c.quad(body,point(s,-2.26,10.9),point(s,2.26,10.9),point(s+2,2.26,10.9),point(s+2,-2.26,10.9));
    if((s-18)%20===0){
      const base=track.pose(s,11.53);
      const fork=[base.x,8.8,base.z];
      c.beam(metal,[base.x,-2,base.z],fork,.57,.51,7);
      c.beam(cyan,[base.x,8.6,base.z],fork,.55,.55,7);
      c.beam(body,fork,point(s,0,11.38),.54,.89,6);
    }
  }
}

// Shared luminous shop graphics. Line art stays readable at racing speed.
function screen(index) {
  const tex=canvasTexture(512,288,(g,w,h)=>{
    const rand=seededRandom(728+index);
    const accent=['#11ecff','#fa56e7','#9b87ff','#ffb857'][index];
    const sky=g.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#100c38');sky.addColorStop(1,index===3?'#ff7c4a':'#8834ad');
    g.fillStyle=sky;g.fillRect(0,0,w,h);
    g.lineWidth=3;g.strokeStyle=accent;g.shadowBlur=14;g.shadowColor=accent;
    g.strokeRect(7,7,w-14,h-14);
    const line=(pts,closed=true)=>{
      g.beginPath();for(const [x,y] of pts)g.lineTo(x,y);
      if(closed)g.closePath();
      g.stroke();
    };
    if(index===0){
      // A wireframe whale.
      const pts=[[54,133],[85,89],[176,78],[275,117],[367,121],[410,62],[478,44],[440,114],[466,158],[398,154],[369,135],[267,170],[212,167],[249,220],[177,173],[97,179]];
      g.strokeStyle='#94fdff';line(pts);g.lineWidth=1.6;
      for(const [i,j] of [[0,2],[0,14],[1,15],[2,14],[2,12],[3,12],[3,11],[4,11],[6,4],[4,7],[4,9],[0,12],[14,12],[8,10]])line([pts[i],pts[j]],false);
      g.fillStyle='white';g.fillRect(101,120,9,8);
    }else if(index===1){
      for(const sign of [-1,1]){
        const x=p=>256+p*sign;
        line([[256,204],[x(101),147],[x(113),33],[x(45),84],[256,76]],false);
        line([[256,204],[x(36),162],[x(101),147],[x(45),84],[x(36),162]]);
        line([[x(13),166],[x(54),128],[x(27),132]]);
      }
    }else if(index===2){
      for(let i=0;i<3;i++){
        const y=118+i*18,x=143+i*108;
        g.strokeStyle=['#78fdff','#ff7de8','#bda2ff'][i];
        line([[x-51,y-30],[x,y-57],[x+51,y-30],[x+51,y+30],[x,y+57],[x-51,y+30]]);
        line([[x-51,y-30],[x,y],[x+51,y-30]],false);line([[x,y],[x,y+57]],false);
      }
    }else{
      g.fillStyle='#ffdc77';g.beginPath();g.arc(256,137,92,0,TAU);g.fill();
      for(let i=0;i<48;i++)g.fillRect(rand()*510,85+rand()*144,4,2);
      for(let i=0;i<18;i++){
        g.fillStyle=rand()>.5?'#814282':'#401e68';g.fillRect(i*29,110+rand()*80,28,135);
      }
    }
    g.fillStyle='#ffeffc';g.font='bold 24px Consolas,monospace';g.textAlign='center';
    g.fillText(['O C E A N   /   0 7','K I T S U N E','N O V A   L A B','S U N S E T'][index],256,256);
    for(let j=0;j<h;j+=4){g.fillStyle='#120c3729';g.fillRect(0,j,w,1)}
  });
  return new THREE.MeshBasicMaterial({map:tex,color:new THREE.Color(2.4,2.25,2.37)});
}

export function buildNightCity(parent,track) {
  const group=new THREE.Group();
  group.name='District Zero • night promenade';
  parent.add(group);
  const c=new NightBlock(group);
  const elevated=track.districts.find(d=>d.key==='sky');
  const pavement=new THREE.MeshBasicMaterial({color:'#777195',side:THREE.DoubleSide});
  const trim=new THREE.MeshBasicMaterial({color:'#d5bbdc',side:THREE.DoubleSide});
  const pavementMap=canvasTexture(256,256,(g,w,h)=>{
    g.fillStyle='#60617f';g.fillRect(0,0,w,h);
    for(let i=0;i<4;i++)for(let j=0;j<9;j++){
      g.fillStyle=['#eeddf3','#cac2dc','#dacbe3'][(i*17+j)%3];
      g.fillRect(i*64+1,j*32-16*(i%2),62,31);
    }
  });
  pavementMap.wrapT=THREE.RepeatWrapping;
  pavement.map=pavementMap;
  for(const d of [-1,1]){
    for(const {key,start,end} of track.districts){
      if(key==='tunnel')continue;
      const outside=key==='sky'?10.5:13.84;
      const a=d*7.28;
      group.add(ribbon(track,start,end,a,d*outside,.109,.109,pavement,.7),
        ribbon(track,start,end,a,a,-.2,.11,trim,.7),
        ribbon(track,start,end,a,a+.22*d,.12,.12,trim,.7));
    }
  }

  for(const s of [46,112,314,692,794]){
    c.at(track.pose(s));glassBridge(c);c.finish();
  }
  for(const s of [554,636,707]){
    c.at(track.pose(s));portal(c,iris,true);c.finish();
  }
  for(let s=166;s<278;s+=4.84){
    c.at(track.pose(s),0,-.01);
    // The tunnel has a lower ceiling than the open-road crystal gates.
    const first=c.positions.length;
    portal(c,s%14<6?cyan:pink);
    for(let j=first+1;j<c.positions.length;j+=3)c.positions[j]*=.705;
    c.finish();
  }
  c.at(track.pose(154));portal(c,pink,true);c.finish();
  tramway(c,track);c.finish();
  for(const [n,[x,z]] of [[57,35],[39,-14],[-168,-73],[-183,-37],[114,-169],[143,58],[-80,61],[-112,-115],[2,-124]].entries()){
    if(track.project(x,z).distance<15)continue;
    c.at({x,z,yaw:0});tower(c,n);c.finish();
  }

  const ads=[0,1,2,3].map(screen);
  const batch=new Batch(group);
  const pools=new Batch(group);
  const shade=softTexture();
  const pool=(color,opacity,lit=true)=>new THREE.MeshBasicMaterial({
    color,map:shade,transparent:true,opacity,depthWrite:false,
    blending:lit?THREE.AdditiveBlending:THREE.NormalBlending
  });
  const shadow=pool('#0a0521',.82,false);
  const honey=pool('#ff9852',.47),rose=pool('#ff2b98',.23);
  const bulbs=new NightBlock(group);
  // The avenue's centreline landmark rests on the solid roof of the tunnel.
  c.at(track.pose(192),0,6.86);
  tower(c,-1);c.finish();
  for(const [s,d] of [[628,15.8],[384,-20],[753,17.8]])beacon(c,group,track.pose(s,d),ads[0]);
  skyPlaza(c,track);
  for(let j=0;j<8;j+=2)for(const d of [-1,1]){
    c.at(track.pose(-26+7.4*j,d*10.67),d*Math.PI/2,.11);
    pit(c,j/2);
  }
  for(const [i,s] of [4,22,39,57,77,98,122,138,306,345,366,427,469,565,596,635,673,718,739,769,805].entries()){
    for (const d of [-1,1]){
      if((d===1&&i%3===0)||(s===635&&d>0)||(s===596&&d<0))continue;
      const p=track.pose(s,d*(s>525&&s<721?14.8:12.94));
      const turn=d*1.09;
      c.at(p,turn);
      const y=7.24+(i%4)*1.95;
      const id=(i+(d>0?1:2))%4;
      const hue=[cyan,pink,iris,gold][id];
      c.box(ink,0,y,0,8.64,4.97,.56);
      c.frame(0,y,.29,8.34,4.76,.096,hue);
      c.box(metal,0,y/2,-.41,.38,y,.42);
      batch.add(PLANE,ads[id],...c.point([0,y,.34]),8.19,4.58,1,c.a);
    }
    if(i%4===3)c.finish();
  }
  c.finish();
  batch.flush();

  for(const d of [-1,1]){
    for(let i=0;i<Math.floor(track.length/6);i++){
      const s=6*i+(d<0?1.8:4);
      const key=track.district(s).key;
      if(key==='tunnel'||key==='sky'||s<33||s>805)continue;
      if([34,108,142,154,280,406,744].some(v=>Math.abs(s-v)<3.1))continue;
      const curve=Math.abs(track.curvature(s));
      if(curve>.051)continue;
      const isPort=key==='port';
      const p=track.pose(s,d*(track.railing(s,d)?10.37:9.39));
      const turn=d*Math.PI/2;
      c.at(p,turn,.108);
      pools.add(PLANE,shadow,p.x,.135,p.z,3.15,6.25,1,p.yaw,-Math.PI/2);
      bulbs.at(p,turn,.11);
      if(isPort&&i%3!==0){
        c.box(body,0,.55,0,3.66,1.05,.96);
        for(let x=-1.5;x<1.7;x+=.64)c.box(gold,x,.69,.49,.31,.36,.035);
      }else if(i%6===1)bench(c,key==='market');
      else if(i%6===5&&curve<.024&&!track.railing(s,d))cafe(c);
      else {
        const tree=curve<.032&&i%3===0&&!isPort;
        bed(c,tree,i);
        for(const end of [-1,1]){
          bulbs.box(gold,end*2.14,1.13,.47,.45,.42,.45);
          pools.add(PLANE,honey,...c.point([end*2.05,.04,.44]),2.32,2.47,1,p.yaw,-Math.PI/2);
        }
        if(tree){
          bulbs.box(pink,0,4.86,0,3.5,1.2,1.37);
          pools.add(PLANE,rose,...c.point([0,.037,.44]),3.12,5.4,1,p.yaw,-Math.PI/2);
        }
      }
      if(i%2===1 && curve<.033 && Math.abs(s+2.89-108)>2){
        c.at(track.pose(s+2.89,d*9.3),0,.1);
        lamp(c,d,i%4===1);
        bulbs.at(track.pose(s+2.89,d*9.3),0,.1);
        bulbs.box(gold,-d*1.27,6.18,0,.93,.096,.47);
        bulbs.box(pink,d*.69,4.18,0,1,1.97,.03);
      }
      if(i%6===5)c.finish(false);
    }
    c.finish(false);
  }

  // Low-cost coloured highlights in the mirror in place of every flower triangle.
  bulbs.finish().layers.set(MIRROR);
  pools.flush();
  for(let s=5;s<track.length;s+=7.4){
    const curve=track.curvature(s+2);
    if(Math.abs(curve)<.018||s<31||s>807)continue;
    const d=curve<0?1:-1;
    c.at(track.pose(s,d*8.78),d*1.23,.15);
    arrow(c,-d,curve<0?pink:cyan);
    if(c.positions.length>3300)c.finish();
  }
  c.finish();

  for(let s=elevated.start+6;s<elevated.end;s+=9){
    for(let d of [-1,1]){
      c.at(track.pose(s,d*9.55),d*Math.PI/2,.09);
      if(d<0&&s>559&&s<621)continue;
      if(s%27<9)bed(c,s%54<9,0);
      else {
        c.box(body,0,.63,0,7.72,1.21,.48);
        c.box(pink,0,1.22,.26,7.52,.084,.064);
        c.box(cyan,0,.27,.26,7.52,.09,.064);
      }
    }
    if(s%45<9)c.finish(false);
  }
  c.finish(false);

  // Art meshes are static. Skip distant blocks for both views, and keep the
  // tallest landmarks in the skyline even at lower detail settings.
  const chunks=group.children.filter(obj=>obj.material===c.material&&
    obj.geometry.boundingSphere.radius<42&&obj.geometry.boundingSphere.center.y<10);
  return (views,quality)=>{
    const distance=quality==='low'?87:quality==='medium'?138:192;
    for(const obj of chunks){
      const {center,radius}=obj.geometry.boundingSphere;
      obj.visible=views.some(v=>(center.x-v.x)**2+(center.z-v.z)**2<(distance+radius)**2);
    }
  };
}
