import * as THREE from 'three';
import { Card, cardstock } from './SpringCard.js';
import { canvasTexture, mesh, PLANE } from './kit.js';
import { TAU } from '../core/math.js';

const charcoal='#292335', cream='#ffe5bb', rim='#fff0d1', hair='#623728';
const paint=['#24b5bd','#ff83ad','#9465d1','#ffab23'];
const under=['#106578','#ba396b','#543b88','#c25619'];
const bright=['#78ecdb','#ffbace','#c8abff','#ffe876'];

function pilot(card,id) {
  const base=paint[id], light=bright[id];
  card.beam(cream,[0,.91,.21],[0,1.32,.21],.48,.26,8);
  card.beam('#d49c71',[0,1.22,.2],[0,1.55,.17],.22,.31,8);
  card.beam(hair,[0,1.38,.18],[0,1.77,.18],.32,.43,10);
  const head=(i,r,y)=>[1.12*r*Math.sin(i*TAU/10),y,.18+r*Math.cos(i*TAU/10)];
  for (let i=-4;i<4;i++) {
    const a=head(i,.41,1.77), b=head(i+1,.41,1.77), tip=head(i+.8,.47,1.31+.087*Math.cos(i*35));
    card.tri(i%2?hair:'#774431',a,b,tip);
    card.tri('#512b26',tip,b,head(i+.45,.32,1.34));
    card.tri('#814b31',a,head(i+.44,.45,1.69),head(i+.1,.51,1.42));
  }
  for (let i=0;i<10;i++) {
    const a=head(i,.512,1.72),b=head(i+1,.512,1.72);
    const top=[0,2.09,.16];
    card.tri(i%3===0?light:base,a,b,top);
    card.beam(rim,a,b,.009,.009,4);
    card.beam(cream,a,top,.006,.006,4);
    card.tri(under[id],a,b,[0,1.75,.18]);
  }
  card.beam(rim,[0,2.08,.16],[0,2.127,.16],.059,.049,8);
  for (const sign of [-1,1]) {
    card.beam(cream,[sign*.3,1.06,.16],[sign*.31,1.09,-.34],.149,.101);
    card.beam(base,[sign*.3,1.09,-.34],[sign*.31,1.14,-.46],.115,.105);
    if (id===1||id===2) {
      const long=id===1;
      const a=[sign*.086,1.94,.16],b=[sign*.365,1.81,.18];
      const t=[sign*(long ? .47:.43),long?2.51:2.23,.14];
      const mid=[sign*.26,2.01,.26];
      card.tri(light,a,t,mid);card.tri(base,b,t,mid);
      card.tri(cream,a,b,mid);card.tri(under[id],a,t,b);
      if (long) {
        card.tri(base,[0,1.32,.69],[sign*.39,1.49,.67],[sign*.36,1.19,.65]);
        card.tri(light,[0,1.34,.69],[sign*.29,1.49,.67],[sign*.39,1.49,.67]);
      }
    }
  }
}

function wing(c,s,base,dark,light) {
  const a=[s*.13,1.12,1.21], b=[s*.49,1.17,1.51], d=[s*.83,1.15,1.35];
  const tip=[s*1.06,1.33,.92], lower=[s*.92,.74,1.32], side=[s*.83,.89,.28];
  c.tri(light,a,b,d);c.tri(base,b,d,lower);c.tri(base,a,d,tip);
  c.tri(dark,d,tip,lower);c.tri(base,tip,side,lower);
  c.tri(light,tip,side,a);
  c.tri(dark,b,[s*.31,.76,1.52],lower);
  c.tri(base,lower,[s*.31,.76,1.52],[s*.89,.61,1.53]);
  for (const [p,q] of [[a,b],[b,d],[d,tip],[tip,side],[d,lower]])c.beam(cream,p,q,.009,.009,4);
  c.beam(dark,[s*.38,.65,1.14],[s*.42,1.14,1.22],.068,.055,5);
}

function tail(c,s,base,dark) {
  const pt=(x,y,z)=>[s*x,y,z];
  const a=pt(.82,.94,1.19),b=pt(.23,.86,1.53),d=pt(.84,.36,1.47);
  c.tri(base,a,b,d);c.tri(dark,a,d,pt(.91,.34,.93));
  c.tri(dark,b,d,pt(.19,.36,1.52));
  c.tri(base,pt(.9,.36,1.47),pt(.61,.21,1.51),b);
  const outline=[[.34,.69],[.73,.83],[.874,.68],[.72,.51],[.41,.54]];
  for (const [r,color,z] of [[1.13,rim,1.554],[1.03,charcoal,1.56],[.89,'#eb1840',1.57],[.67,'#ff5428',1.59]]) {
    const ring=outline.map(([x,y])=>pt(.6+(x-.6)*r,.66+(y-.66)*r,z));
    for (let i=0;i<5;i++)c.tri(color,ring[i],ring[(i+1)%5],pt(.6,.66,z+.006),i%2 ? .95:1.13);
  }
  c.tri('#ffb33e',pt(.459,.687,1.601),pt(.696,.753,1.601),pt(.69,.59,1.601));
  const tube=(j,r,z)=>pt(.316+Math.cos(j*TAU/8)*r,.347+Math.sin(j*TAU/8)*r,z);
  for (let i=0;i<8;i++) {
    c.quad('#ac9886',tube(i,.18,1.36),tube(i+1,.18,1.36),tube(i+1,.166,1.72),tube(i,.166,1.72));
    c.quad(rim,tube(i,.133,1.72),tube(i+1,.133,1.72),tube(i+1,.166,1.72),tube(i,.166,1.72));
    c.quad('#463847',tube(i,.133,1.72),tube(i+1,.133,1.72),tube(i+1,.092,1.58),tube(i,.092,1.58));
    c.tri('#21192a',tube(i,.092,1.58),tube(i+1,.092,1.58),pt(.316,.347,1.56));
  }
}

function wheels(body,material,base) {
  const tire=new Card();
  for (let i=0;i<16;i++) {
    const t=(x,r,k)=>[x,Math.cos(k*TAU/16)*r,Math.sin(k*TAU/16)*r];
    for (const s of [-1,1]) {
      tire.quad(i%2?'#2c2330':'#332936',t(0,.426,i),t(0,.426,i+1),t(s*.164,.416,i+1.3),t(s*.164,.416,i+.3));
      tire.quad('#46384a',t(.164*s,.416,i+.3),t(.164*s,.416,i+1.3),t(.208*s,.358,i+1),t(.208*s,.358,i));
      tire.quad('#201e29',t(.208*s,.358,i),t(.208*s,.358,i+1),t(.208*s,.24,i+1),t(.208*s,.24,i));
      if (i%2===0)tire.beam(cream,t(.224*s,.06,i),t(.224*s,.234,i),.036,.022,4);
    }
  }
  tire.beam(base,[-.215,0,0],[.215,0,0],.25,.25,16);
  tire.beam(charcoal,[-.245,0,0],[.245,0,0],.097,.097,8);
  const geometry=tire.geometry(),result=[];
  for (const side of [-1,1])for (const front of [true,false]) {
    const pivot=new THREE.Group();
    pivot.position.set(side*1.01,.426,front?-.955:1);
    body.add(pivot);
    const wheelSpin=mesh(pivot,geometry,material);
    wheelSpin.scale.x=1.13;
    wheelSpin.castShadow=true;
    result.push({pivot,wheelSpin,front});
  }
  return result;
}

export function springKart(root,body,id) {
  const c=new Card(),material=cardstock(),base=paint[id],dark=under[id],light=bright[id];
  c.box(charcoal,0,.357,0,1.62,.26,2.85);
  c.box(base,0,.53,0,1.66,.22,2.76);
  c.box(charcoal,0,.77,.45,1.04,.37,.99);
  c.box(dark,0,.63,1.13,1.63,.43,.72);
  c.box(base,0,1.108,1.237,.97,.174,.38);
  c.box(light,0,1.203,1.25,1.01,.04,.41);
  c.box(rim,0,1.225,1.46,1.03,.018,.026);
  c.box(charcoal,0,.941,1.344,.82,.159,.1);
  for (const s of [-1,1]) {
    wing(c,s,base,dark,light);
    tail(c,s,base,dark);
    c.tri(base,[s*.84,.87,.48],[s*1.06,.39,.54],[s*.76,.69,-1.51]);
    c.tri(light,[s*.84,.87,.48],[s*.76,.69,-1.51],[s*.48,.72,-.42]);
    c.tri(base,[0,.91,-.66],[s*.81,.55,-.87],[s*.58,.52,-1.63]);
    c.tri(light,[0,.91,-.66],[0,.56,-1.78],[s*.58,.52,-1.63]);
    c.box(cream,s*.587,.59,-1.53,.24,.15,.16);
    c.box(charcoal,s*.655,.36,-1.61,.66,.144,.31);
    c.box(dark,s*.858,.418,0,.29,.33,1.06);
    c.box(cream,s*.995,.49,0,.04,.062,.91);
  }
  pilot(c,id);
  c.mount(body,material);
  const map=canvasTexture(96,96,(ctx)=>{
    const g=ctx.createRadialGradient(48,48,19,48,48,47);
    g.addColorStop(0,'#14112df2');g.addColorStop(.51,'#1c142cbe');g.addColorStop(1,'#190e2400');
    ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
  });
  const shadow=mesh(root,PLANE,new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false}),0,.038,0);
  shadow.scale.set(3.74,4.8,1);shadow.rotation.x=-Math.PI/2;
  return wheels(body,material,base);
}

