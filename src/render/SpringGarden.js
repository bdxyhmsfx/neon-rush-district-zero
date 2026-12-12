import * as THREE from 'three';
import { seededRandom, TAU } from '../core/math.js';
import { Batch, canvasTexture } from './kit.js';
import { Card, cardstock, crown } from './SpringCard.js';
import { pavilion, cascade, cafe, clockHouse, lamp, promenade, arcades } from './SpringArchitecture.js';

const grove = [
  ['#c6de58','#86b935','#336435'], ['#abd439','#639933','#204c38'],
  ['#ffccdc','#fc83a5','#bd496a'], ['#98cf66','#438b49','#225044'],
];
const flowers = [
  ['#b72256','#f8598d','#ff98b5','#ffe4df'],
  ['#6036a1','#8f50db','#c285ff','#f8d6ff'],
  ['#dc691f','#ffa721','#ffd83e','#fff9a0'],
  ['#d8a568','#fff8d7','#ffffff','#fffaf7'],
];

// Botanical cutouts are painted once. They sit in intersecting folds, with no camera-facing billboards.
function petalSheet(random) {
  const map=canvasTexture(1024,512,(ctx)=>{
    const poly=(color,...points)=>{
      ctx.beginPath();
      for (const [x,y] of points)ctx.lineTo(x,y);
      ctx.closePath();ctx.fillStyle=color;ctx.fill();
    };
    for (let k=0;k<8;k++) {
      ctx.save();
      ctx.translate((k%4)*256, k<4?0:256);
      ctx.beginPath();ctx.rect(2,2,252,252);ctx.clip();
      for (let i=0;i<48;i++) {
        ctx.save();
        ctx.translate(124+(random()-.5)*140,218+random()*30);
        ctx.rotate((random()-.5)*1.86);
        const h=45+random()*112;
        poly(i%3?'#497924':'#245939',[0,0],[-18,-h*.43],[0,-h]);
        poly(i%3?'#9cc836':'#70a63a',[0,0],[16,-h*.62],[0,-h]);
        ctx.restore();
      }
      const bloom=(x,y,r,palette,count)=>{
        ctx.save(); ctx.translate(x,y);ctx.rotate(random()*6);
        for (let p=0;p<count;p++) {
          ctx.rotate(TAU/count);
          poly(palette[0],[0,3],[-.53*r,-r*.62],[0,-r*1.05],[r*.48,-r*.74]);
          poly(palette[1],[0,1],[-.49*r,-r*.60],[-.27*r,-r],[0,-r*.87]);
          poly(palette[2],[0,1],[0,-r*.87],[.33*r,-r],[.49*r,-r*.66]);
          poly(palette[3],[-.27*r,-r],[0,-r*.87],[.33*r,-r],[0,-r*.78]);
        }
        ctx.fillStyle='#ffb128';ctx.beginPath();ctx.arc(0,0,r*.21,0,TAU);ctx.fill();
        ctx.restore();
      };
      if (k<4) {
        for (let i=0;i<4;i++) {
          const x=42+i*57, y=47+random()*60;
          poly('#487823',[x-4,y],[x+3,y],[x+7,210],[x-4,210]);
          if (k===1)for (let j=0;j<8;j++)bloom(x+(j%2?6:-6),y-22+j*12,11+j,flowers[1],5);
          else if (k===0)for (let j=0;j<10;j++)bloom(x+Math.cos(j*2.4)*Math.sqrt(j)*12,y+Math.sin(j*2.4)*Math.sqrt(j)*12,23,flowers[0],5);
          else bloom(x,y,30+random()*10,flowers[k],k===2?5:9);
        }
        for (let j=0;j<6;j++)bloom(30+j*38,148+random()*45,15+random()*12,flowers[(j%4===0)?3:k],6);
      } else {
        ctx.clearRect(0,0,256,256);
        for (let i=0;i<76;i++) {
          const a=2.4*i, r=Math.sqrt(i)*11;
          const x=128+r*Math.cos(a),y=125+r*.83*Math.sin(a);
          if (k===6)bloom(x,y,14+random()*20,flowers[0],5);
          else{
            ctx.save();ctx.translate(x,y);ctx.rotate((random()-.5)*1.8);
            const [light,mid,dark]=grove[k-4];
            poly(dark,[0,0],[-24,15],[-16,31],[0,53],[22,24],[16,9]);
            poly(mid,[0,0],[-22,14],[-13,27],[-16,28],[0,50]);
            poly(i%3?light:mid,[0,0],[15,9],[22,21],[16,22],[0,50]);
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }
  });
  return new THREE.MeshBasicMaterial({map,alphaTest:.44,side:THREE.DoubleSide});
}

function folds(k, n) {
  const g=new THREE.BufferGeometry(), p=[],uv=[];
  const u=(k%4)*.25,v=k<4 ? .5:0;
  for (let j=0;j<n;j++) {
    const a=j*Math.PI/n,x=.54*Math.cos(a),z=.54*Math.sin(a);
    p.push(-x,0,-z, x,0,z, x,1,z+.08, -x,0,-z, x,1,z+.08, -x,1,-z+.08);
    for (const [s,t] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]])uv.push(u+.003+s*.244,v+.005+t*.49);
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  return g;
}

function maple(index,random) {
  const card=new Card(), foliage=[];
  const wood='#774333';
  const joint=[.15,2.45,.17];
  card.beam(wood,[0,0,0],joint,.42,.29,7);
  card.beam(wood,joint,[-.27,5.7,0],.3,.14);
  for (let j=0;j<6;j++) {
    const a=TAU*j/6;
    card.beam('#713826',[Math.cos(a)*.72,.03,Math.sin(a)*.72],[0,1,0],.14,.23,4);
  }
  for (let j=0;j<10;j++) {
    const a=j*2.4, spread=j<6?2.13:j<9?1.35:0;
    const x=spread*Math.sin(a),z=spread*Math.cos(a),y=4.7+random()*.75+Math.floor(j/6)*1.6+(j===9?1.2:0);
    const joint2=[x*.65,y-1.35,z*.65];
    card.beam(wood,[.1,2.1+(j%4)*.48,.1],joint2,.21,.15,5);
    card.beam(wood,joint2,[x,y,z],.15,.09,5);
    const r=1.45+random()*.65;
    const colors=grove[index];
    crown(card,x,y,z,r,1.32,colors,random);
    if (j<6)crown(card,x*.84,y-.65,z*.84,r*.83,1,[colors[1],colors[2],colors[2]],random,8);
    for (let m=0;m<5;m++) {
      const angle=a+(m-2)*.84;
      foliage.push([x+r*.88*Math.sin(angle),y-.78+random()*.32,z+r*.88*Math.cos(angle),-angle]);
    }
  }
  return {geometry:card.geometry(),foliage};
}

function shadowMap(random) {
  const map=canvasTexture(256,256,(ctx)=>{
    const g=ctx.createRadialGradient(128,128,15,128,128,124);
    g.addColorStop(0,'#23152ac4');g.addColorStop(.6,'#29214086');g.addColorStop(1,'#37263900');
    ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
    for (let i=0;i<320;i++) {
      const r=random()*107,a=random()*TAU;
      ctx.fillStyle='#1c15305a';ctx.beginPath();
      ctx.ellipse(128+r*Math.cos(a),128+r*Math.sin(a),5+random()*12,4+random()*4,a,0,TAU);ctx.fill();
    }
  });
  return new THREE.MeshBasicMaterial({map,opacity:.53,transparent:true,depthWrite:false});
}

// High lateral boughs frame the chase camera. Only the trunk occupies pedestrian height.
function bough(id,random) {
  const card=new Card(),foliage=[];
  const wood='#89442b';
  card.beam(wood,[0,0,0],[.45,3.6,0],.47,.31,8);
  card.beam('#a85c34',[.45,3.57,0],[2.84,5.91,.1],.33,.205,7);
  card.beam(wood,[2.79,5.84,.08],[6.03,7.32,.31],.225,.09,7);
  card.beam(wood,[.37,3.27,0],[-1.67,6,-.9],.26,.13,7);
  for (let i=0;i<13;i++) {
    const x=-1+i*.55, z=Math.sin(i*2.4)*1.94;
    const y=(x<2?6.57:7.18)+random()*1.46;
    const r=1.68+random()*.89;
    const u=Math.max(.45,Math.min(x,5.9));
    const joint=u<=2.84 ? [u,3.57+(u-.45)*.98,.04] : [u,5.84+(u-2.79)*.46,.19];
    card.beam(wood,joint,[x,y,z],.14,.05,5);
    crown(card,x,y,z,r,1.36,grove[id],random);
    for (let j=0;j<6;j++) {
      const a=TAU*j/6;
      foliage.push([x+r*.77*Math.sin(a),y-1.1+random()*.57,z+r*.77*Math.cos(a),-a]);
    }
  }
  return {geometry:card.geometry(),foliage};
}

function bench() {
  const c=new Card();
  for (const s of [-1,1]) {
    c.box('#272438',s*1.17,.45,0,.14,.9,.81);
    c.box('#272438',s*1.17,1,-.36,.12,1.12,.14);
    c.box('#272438',s*1.17,.99,0,.12,.13,.82);
  }
  for (let i=0;i<4;i++) {
    c.box('#c47842',0,.68,i*.21-.31,3.02,.12,.19);
    c.box('#bf6837',0,.88+i*.2,-.33,3.02,.169,.12);
  }
  return c.geometry();
}

function sapling(id) {
  const c=new Card(),rand=seededRandom(8623+id);
  c.beam('#764635',[0,.02,0],[0,5,0],.39,.19,5);
  for (let i=0;i<4;i++) {
    const a=i*TAU/3;
    const x=i===3?0:Math.cos(a)*1.59,z=i===3?0:Math.sin(a)*1.59;
    crown(c,x,i===3?6.19:4.53,z,2.4,2.26,grove[id],rand,7);
    if (i<3)c.beam('#704333',[0,2.54,0],[x,4.48,z],.19,.1,4);
  }
  return c.geometry();
}

function edging() {
  const c=new Card();
  c.box('#cb947c',0,.23,0,1.23,.4,1.068);
  c.box('#ffe6ce',0,.445,0,1.31,.114,1.049);
  c.box('#607832',0,.51,0,1.11,.061,1.07);
  return c.geometry();
}

function knotGarden() {
  const c=new Card();
  c.beam('#d7996a',[0,0,0],[0,.39,0],2.35,2.35,12);
  c.beam('#ffead4',[0,.39,0],[0,.55,0],2.4,2.4,12);
  c.beam('#ac5541',[0,.55,0],[0,1.23,0],1.68,1.27,8);
  c.beam('#ffda8a',[0,1.23,0],[0,1.5,0],1.36,1.34,8);
  c.beam('#4b9ead',[0,2.04,0],[0,3.61,0],1.04,1.04,10);
  c.beam('#69c7b8',[0,3.61,0],[0,4.02,0],1.04,.3,10);
  for (let j=0;j<4;j++) {
    const a=j*TAU/4;
    const pt=i=>{
      const t=TAU*i/24,x=Math.cos(t)*1.82,y=Math.sin(t)*1.82;
      return [x*Math.cos(a)+y*.4,2.94+y*(j===1 ? .09:.87),x*Math.sin(a)+y*(j===1 ? .91:.31)];
    };
    for (let i=0;i<24;i++)c.beam('#ffc351',pt(i),pt(i+1),.084,.084,5);
  }
  c.beam('#ffc560',[-.62,1.47,0],[.92,5.32,0],.086);
  return c;
}

export class SpringGarden {
  constructor(parent,track,placement) {
    this.group=new THREE.Group();
    parent.add(this.group);
    this.track=track;
    this.placement=placement;

    this.cells=new Map();
    const random=this.random=seededRandom(61351);
    this.stock=cardstock();
    this.petal=petalSheet(random);
    this.shade=shadowMap(random);
    this.cuts=Array.from({length:8},(_,i)=>folds(i,i<4?3:1));
    this.shadow=new THREE.PlaneGeometry();
    this.trees=grove.map((_,i)=>maple(i,random));
    this.bushes=grove.map((colors)=>{
      const b=new Card();
      crown(b,0,.48,0,.71,.46,colors,random,8);
      crown(b,.32,.36,-.27,.5,.38,colors,random,7);
      return b.geometry();
    });
    this.lamp=lamp();
    this.edging=edging();
    this.saplings=grove.map((_,i)=>sapling(i));
    this.design();
    for (const cell of this.cells.values()) {
      for (const part of ['main','close','detail']) {
        cell[part].flush();
        for (const m of cell[part].parent.children) {
          m.receiveShadow=m.material===this.stock;
          m.castShadow=m.material===this.stock && part==='main';
        }
      }
    }
  }

  tile(x,z) {
    const a=Math.floor(x/60), b=Math.floor(z/60), key=a+','+b;
    if (!this.cells.has(key)) {
      const cell={x:a*60+30,z:b*60+30};
      for (const part of ['main','close','detail']) {
        const group=new THREE.Group();
        this.group.add(group);
        cell[part]=new Batch(group);
      }
      this.cells.set(key,cell);
    }
    return this.cells.get(key);
  }

  update(players,menu,quality) {
    for (const cell of this.cells.values()) {
      let distance=Infinity;
      for (const player of players) distance=Math.min(distance,Math.hypot(cell.x-player.x,cell.z-player.z));
      cell.main.parent.visible=menu||distance<(quality==='low'?130:212);
      cell.close.parent.visible=!menu&&distance<(quality==='low'?73:103);
      cell.detail.parent.visible=!menu&&distance<(quality==='high'?92:72);
    }
  }

  tree(x,z,scale,id,far=false) {
    const yaw=this.random()*TAU;
    const {main,close,detail}=this.tile(x,z);
    const tree=this.trees[id];
    main.add(far?this.saplings[id]:tree.geometry,this.stock,x,.015,z,scale,scale,scale,yaw);
    if (far) {
      close.add(this.shadow,this.shade,x,.211,z,9*scale,8*scale,1,0,-Math.PI/2);
      return;
    }
    for (const [dx,y,dz,a] of tree.foliage) {
      detail.add(this.cuts[4+id],this.petal,x+scale*(dx*Math.cos(yaw)-dz*Math.sin(yaw)),y*scale,
        z+scale*(dx*Math.sin(yaw)+dz*Math.cos(yaw)),1.56*scale,1.46*scale,1.56*scale,a+yaw);
    }
    close.add(this.shadow,this.shade,x,.237,z,4*scale,4*scale,1,0,-Math.PI/2);
    close.add(this.shadow,this.shade,x-5.4*scale,.228,z-5.8*scale,12*scale,11*scale,1,0,-Math.PI/2);
  }

  bed(p,id,size=1,border=false) {
    const {close}=this.tile(p.x,p.z);
    if (border)close.add(this.edging,this.stock,p.x,0,p.z,1,1,1,p.yaw);
    const y=border ? .415:.16;
    close.add(this.bushes[id%2],this.stock,p.x,y,p.z,size,.63*size,size,p.yaw);
    close.add(this.shadow,this.shade,p.x,.232,p.z,size*2.6,size*2.2,1,p.yaw,-Math.PI/2);
    close.add(this.cuts[id],this.petal,p.x,y+.117,p.z,1.33*size,1.03*size,1.2*size,p.yaw+.32+Math.sin(p.x)*.41);
  }

  design() {
    const {track,placement,random,stock,group}=this;
    const sidePose=(s,side,d)=>track.pose(s,side*(track.halfWidth(s)+d));
    const allow=(p,width,depth)=>placement.keep({...p,width,depth});
    const plots=[ [26,-1,arcades],[188,-1,pavilion],[248,-1,arcades],[318,-1,cafe],
      [511,-1,pavilion],[596,-1,cascade],[649,1,cafe],[709,1,pavilion],[792,1,arcades],
      [861,1,cafe],[934,-1,cascade],[978,1,pavilion],[1020,-1,cafe],[1078,1,cascade],
      [1145,-1,arcades],[1185,1,cafe],[1235,-1,pavilion],[1275,1,cascade],[1315,-1,cafe],
      [1390,1,arcades],[1448,-1,pavilion] ];
    for (const [s,side,make] of plots) {
      const width=make===arcades?23:14;
      const p=placement.alongside(s,side*(track.halfWidth(s)+(s===248?24:10.8)),width,10.5,
        {turn:side*Math.PI/2,offsets:[0,3,7,12]});
      if (!p)continue;
      const block=make();
      block.mount(group,stock,p.x,0,p.z,p.yaw);
      for (let j=-5;j<=5;j+=2) {
        const x=p.x+j*Math.cos(p.yaw)-4*Math.sin(p.yaw), z=p.z+j*Math.sin(p.yaw)+4*Math.cos(p.yaw);
        if (Math.abs(j)>2)this.bed({x,z,yaw:p.yaw},(j+5)%3,1.3);
      }
    }
    for (const [s,side] of [[55,1],[158,-1],[209,-1],[610,1],[714,1],
      [825,-1],[921,1],[1045,1],[1123,-1],[1210,1],[1300,-1],[1405,-1]]) {
      const p=placement.alongside(s,side*(track.halfWidth(s)+33),32,16,{turn:side*Math.PI/2,offsets:[0,10,22,32]});
      if (p)clockHouse(s===158||s===1210).mount(group,stock,p.x,0,p.z,p.yaw);
    }
    const globe=placement.alongside(240,track.halfWidth(229)+8.3,5,5,{offsets:[0,2,5,8]});
    if (globe)knotGarden().mount(group,stock,globe.x,.11,globe.z,globe.yaw);
    // Use the existing road border as a datum. Leave sight lines to the library, the book and the field.
    for (const side of [-1,1]) {
      const feature=(s)=>side<0 && s>359 && s<491 || side>0 && ((s>212&&s<274)||(s>293&&s<503))
        ||side<0 && ((s>226&&s<264)||(s>75&&s<105));
      for (let s=side===1?4:10;s<track.length;s+=8+random()*4) {
        if (feature(s))continue;
        const scale=(.83+random()*.44)*(s>960?1.16:1);
        const pink=(s>1000?random()<.33:random()<.28);
        const p=placement.alongside(s,side*(track.halfWidth(s)+5.4*scale+1.4),9.2*scale,9.2*scale,
          {offsets:[0,2.8,6,11]});
        if (p)this.tree(p.x,p.z,scale,pink?2:[0,1,3][Math.floor(random()*3)]);
      }
      for (let s=side===1?7:15;s<track.length;s+=16) {
        if ((side<0&&s>440&&s<459)||track.gates.some(g=>Math.abs(s-g.s)<3))continue;
        const p=sidePose(s,side,2.31);
        if (!allow(sidePose(s,side,2.68),1.93,1.14))continue;
        this.tile(p.x,p.z).main.add(this.lamp,stock,p.x,.1,p.z,1,1,1,p.yaw+(side>0?0:Math.PI));
      }
      for (let s=1;s<track.length;s+=1.06) {
        const open=side>0?[37,90,121,255,329,620,768,854]:[87,190,248,281,319,451,1020,1145,1315];
        if ((side<0&&s>440&&s<459)||open.some(v=>Math.abs(v-s)<3)||s%27<3)continue;
        const p=sidePose(s,side,2.28);
        const scale=.65+random()*.42;
        if (!placement.clearsRoad({...p,width:1.6,depth:1.6},.2))continue;
        const id=[0,0,3,2,2,1,0,3,1,0,2,0,3,1,1,2,3][Math.floor((s+side*4+12)/2.55)%17];
        if (track.gates.some(g=>Math.abs(s-g.s)<1.72))continue;
        if (Math.abs(s-(side===1?7:15)-16*Math.round((s-(side===1?7:15))/16))<.61)continue;
        this.bed(p,id,scale,Math.abs(track.curvature(s))<.058 && s%27<23);
      }
    }

    // Add pairs of flowering trees in the larger approaches, including the threshold of the sports centre.
    for (const [s,side,d] of [[60,1,6.4],[66,-1,6.9],[74,1,7.6],[195,1,6.7],[216,1,7.8],[236,-1,6.72],
      [279,-1,5.5],[294,1,7.9],[332,1,6.5],[389,-1,9],[401,-1,7.62],[414,-1,6.32],[474,-1,8.11],[490,1,7.6]]) {
      const p=sidePose(s,side,d);
      if (allow(p,5.98,5.98))this.tree(p.x,p.z,.72,s%3?2:0);
    }
    const canopy=[1,2,0].map(id=>bough(id,random));
    const seat=bench();
    for (const side of [-1,1]) {
      const positions=side===1?[59,202,279,378]:[65,211,275,389,404];
      for (let s=side>0?5:12;s<track.length;s+=14.3+random()*5)positions.push(s);
      for (const s of positions) {
        if (track.gates.some(g=>Math.min(Math.abs(s-g.s),track.length-Math.abs(s-g.s))<11))continue;
        const special=Number.isInteger(s);
        if (!special && side<0 && s>363 && s<489)continue;
        if (!special && side===1 && ((s>190&&s<506)||(s>63&&s<102)))continue;
        if (side===-1 && ((s>69&&s<101)||(s>218&&s<270)))continue;
        const p=sidePose(s,side,special?4.51:3.31);
        if (!allow(p,1.44,1.54))continue;
        const {main,close,detail}=this.tile(p.x,p.z);
        const ix=special?1:random()<.39?1:random()<.58?0:2;
        const angle=p.yaw+(side>0?Math.PI:0);
        const {geometry,foliage}=canopy[ix];
        const scale=.91+random()*.21;
        main.add(geometry,stock,p.x,.12,p.z,scale,scale,scale,angle);
        for (const [x,y,z,a] of foliage) {
          detail.add(this.cuts[[5,6,4][ix]],this.petal,p.x+scale*(x*Math.cos(angle)-z*Math.sin(angle)),
            y*scale,p.z+scale*(x*Math.sin(angle)+z*Math.cos(angle)),1.65*scale,1.62*scale,1.65*scale,a+angle);
        }
        const shade=sidePose(s,side,-1.6);
        close.add(this.shadow,this.shade,shade.x-1.9,.215,shade.z-2.1,14,11,1,angle,-Math.PI/2);
        close.add(this.shadow,this.shade,p.x,.24,p.z,5,4,1,0,-Math.PI/2);
        if (s>951||s<174||s>521&&s<710) {
          const q=sidePose(s+3.5,side,5.71);
          if (allow(q,1.08,3.11))this.tile(q.x,q.z).close.add(seat,stock,q.x,.125,q.z,1,1,1,q.yaw+side*Math.PI/2);
        }
      }
    }

    // Low planting groups on both sides of the paths, leaving long views into the stadium.
    const accent=seededRandom(97651);
    for (const side of [-1,1]) {
      for (let s=2;s<track.length;s+=6+accent()*6) {
        if ((s>233&&s<269)||(s>410&&s<472)||(s>76&&s<98))continue;
        const distance=5.95+accent()*1.58;
        const patch=sidePose(s,side,distance);
        if (!allow(patch,2.3,5.5))continue;
        const {close,main}=this.tile(patch.x,patch.z);
        close.add(this.shadow,this.shade,patch.x,.234,patch.z,4,9,1,patch.yaw,-Math.PI/2);
        for (let j=-2;j<=2;j++) {
          const p=sidePose(s+j,side,distance+.27*Math.sin(j*2));
          const k=1.25+accent()*.55;
          if (!placement.clearsRoad({...p,width:2.8,depth:2.8}))continue;
          main.add(this.bushes[j%2?1:3],stock,p.x,.019,p.z,k,k*.93,k,p.yaw+j);
          if (j%2)close.add(this.cuts[accent()>.5?1:0],this.petal,p.x,.89,p.z,1.55,1.07,1.55,p.yaw);
        }
      }
    }

    // Continuous middle-distance foliage behind the promenade, including the back straight.
    for (let i=0;i<1850;i++) {
      const x=random()*633-303,z=random()*342-170;
      const p=track.project(x,z);
      if (p.distance<18||((x+118)/40)**2+((z-52)/25)**2<1)continue;
      const k=.65+random()*.97;
      if (allow({x,z},8.6*k,8.6*k))this.tree(x,z,k,[0,1,3,1,0,2][i%6],true);
    }
    promenade(group,track,stock);
  }
}

