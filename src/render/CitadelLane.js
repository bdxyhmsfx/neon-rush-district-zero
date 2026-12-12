import { seededRandom } from '../core/math.js';
import { crown } from './SpringCard.js';
import { Block, oak, tar, bone, stone, brass, fire, ice, rose, sides } from './CitadelPrint.js';

function crate(b,x,y,z,d){
  b.box('#995632',x,y+d/2,z,d,d,d);
  b.panel(11,x,y+d/2,z+d*.51,d,d);
  for(const s of sides){
    const t=x+s*d*.51;
    b.print(11,[t,y,z-d/2],[t,y,z+d/2],[t,y+d,z+d/2],[t,y+d,z-d/2]);
  }
}

function lamp(b,side,flag,night){
  const color=night?(side===1?ice:rose):fire;
  b.box(tar,0,.52,0,.47,1.04,.47);
  b.box(brass,0,.91,0,.52,.11,.52);
  b.beam(tar,[0,.98,0],[0,4.16,0],.14,.087);
  b.box(tar,0,4.1,0,.57,.22,.57);
  b.beam(color,[0,4.17,0],[0,4.98,0],.33,.53,4);
  b.beam(tar,[0,4.98,0],[0,5.46,0],.76,.06,4);
  for(const s of sides)for(const t of sides)
    b.beam(tar,[s*.23,4.16,t*.23],[s*.36,5,t*.36],.038,.043,4);
  if(flag){
    b.box(oak,side*1.12,4.71,0,2.3,.11,.13);
    b.panel(flag,side*1.33,3.2,0,2.21,2.96);
    b.box(brass,side*2.29,4.7,0,.18,.18,.18);
  }
}

function stall(b,i,rng){
  const tent=i%3===1;
  for(const s of sides){
    b.box(oak,s*1.68,1.42,0,.12,2.84,.14);
    b.box('#8a4a2e',0,.56,s*.41,3.52,1.12,.12);
    b.box(brass,0,1.12,s*.44,3.62,.12,.16);
    b.print(tent?5:12,[-1.9,2.54,s*1.1],[1.9,2.54,s*1.1],[1.9,3.41,0],[-1.9,3.41,0],tent?bone:'#ffecbb');
    for(let j=-4;j<=4;j++){
      let x=j*.42,z=s*1.1;
      b.tri(tent||j%2?bone:'#cf4932',[x-.21,2.55,z],[x+.21,2.55,z],[x,2.27,z]);
    }
  }
  for(let j=-5;j<=5;j++){
    const x=j*.28,y=1.27+rng()*.14;
    b.beam(j>1?'#ad251e':j<-1?'#95a637':brass,[x,1.09,0],[x,y,0],.22,.145,5);
  }
  crate(b,2.33,0,0,.92);crate(b,-2.14,0,.5,.79);
}

function tree(b,rng){
  b.box(stone,0,.22,0,1.72,.44,1.72);
  b.beam('#68372a',[0,.2,0],[.2,5.4,0],.34,.21,6);
  for(let i=0;i<5;i++){
    const x=Math.sin(i*2.4)*1.39,z=Math.cos(i*2.4)*1.37,y=4.37+i*.57;
    b.beam(oak,[.1,2.82,0],[x,y,z],.2,.11,5);
    crown(b,x,y,z,1.7,1.56,i%2?['#b6ad46','#918632','#524f24']:['#d8a240','#99943e','#53522d'],rng,8);
  }
  crown(b,0,7.14,0,1.85,1.35,['#eeb33f','#9b9738','#635c24'],rng,8);
}

function flowerBox(b){
  b.box('#9c542d',0,.35,0,1.92,.7,.72);
  for(const y of [.17,.65])b.box('#d48b54',0,y,0,1.96,.09,.79);
  for(let j=-3;j<=3;j++){
    const x=j*.26,y=1.04+Math.sin(j*13)*.16;
    b.beam('#547435',[x,.62,0],[x,y-.03,0],.19,.13,5);
    for(const s of sides)b.tri('#839535',[x-.14,.7,0],[x+.12,.79,0],[x+.26*s,y,s*.27]);
    b.beam(j%2?bone:'#f39d27',[x,y,-.13],[x+.07,y+.05,.14],.15,.105,5);
  }
}

function ruin(b,rng){
  b.box('#644041',0,.32,0,4,.58,1.83);
  for(let j=0;j<11;j++){
    const x=rng()*4-2,y=rng()*1.15;
    b.beam(j%2?'#976f63':'#665360',[x,0,.24],[x+.38,y+.55,rng()-.5],.7,.48,5);
  }
  for(const s of sides)b.beam(tar,[s*1.4,.54,.35],[s*.4,2.5,.33],.16,.16,4);
}

function chevrons(b,direction){
  b.box('#d4af89',0,.72,0,2.85,1.44,.51);
  b.panel(10,0,.75,.265,direction*2.62,1.18);
}

function rails(b,track,side,s,end,night){
  function p(t,h){
    const a=track.pose(t,side*8.46);
    return [a.x,h,a.z];
  }
  b.at({x:0,z:0,yaw:0});
  const timber=night?tar:'#80462d';
  b.beam(timber,p(s,.08),p(s,1.1),.127,.127,4);
  b.beam(timber,p(s,.98),p(end,.98),.096,.096,4);
  if(night)b.beam(side<0?rose:ice,p(s,1.08),p(end,1.08),.051,.051,4);
  else for(const t of sides)b.beam(timber,p(s,.63+.31*t),p(end,.63-.31*t),.063,.063,4);
}

// Keep a continuous sightline down the carriageway. Avoid the narrow island at the hairpin.
export function lane(parent,materials,track,obstacles,plots){
  const b=new Block(parent,materials),rng=seededRandom(481);
  const groups=[];
  const clear=(p,r)=>!obstacles.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<q.radius+r);
  const gate=(s,r)=>plots.some(([t,v])=>Math.abs(t-s)<v+r);
  for(let k=0;k<16;k++){
    const start=track.length*k/16;
    for(const side of sides){
      const turn=side*Math.PI/2;
      for(let j=0;j<12;j++){
        const step=track.length/192,s=start+j*step,night=s>401&&s<515;
        const inside=side===1&&s>165&&s<216;
        const bend=track.curvature(s);
        const p=track.pose(s,side*8.83);
        if(!inside&&clear(p,1.7)&&j%4!==0&&j%4!==3)rails(b,track,side,s,s+step,night);
        if(inside&&j%4!==0)continue;
        if(j%4===0&&clear(p,.6)&&!gate(s,0)){
          b.at(p,0,.14);lamp(b,side,j===4||night?night?9:k%2?8:7:0,night);
        }else if(Math.abs(bend)>.024&&bend*side<0&&j%3===2&&clear(p,1.6)){
          b.at(track.pose(s,side*9.06),side*.87,.14);chevrons(b,bend>0?-1:1);
        }else if(!inside&&j===8&&clear(p,1.3)&&!gate(s,1)&&s<311){
          b.at(p,turn,.14);flowerBox(b);
        }
        if(inside||j%4!==2||gate(s,3))continue;
        const q=track.pose(s,side*11.48);
        if(!clear(q,1.68))continue;
        b.at(q,turn,.14);
        const i=k*3+j/4-.5+(side===1?1:0);
        if(s>318&&s<392)ruin(b,rng);
        else if(i%3===0&&!night)tree(b,rng);
        else if(i%3===1||s>64&&s<160||night)stall(b,i,rng);
        else{
          crate(b,-1,0,0,1.44);crate(b,-1,1.44,0,1.04);
          crate(b,.33,0,0,1.06);b.box(tar,1.65,1.58,0,.16,3.16,.16);
          b.panel(13,1.62,2.16,.12,1.43,1.59);
          b.at(track.pose(s-2.58,side*10.74),turn,.14);flowerBox(b);
        }
      }
    }
    groups.push({s:start+track.length/32,meshes:b.flush()});
  }
  for(const s of [86,162,236,515]){
    b.at(track.pose(s));
    const at=x=>[x,6.43+.016*x*x,0];
    for(let i=-12;i<12;i++){
      const a=at(i),c=at(i+1);
      b.beam(tar,a,c,.037,.037,4);
      b.tri(i%2?brass:'#941e33',a,c,[i+.52,a[1]-.79,.23]);
    }
    for(const side of sides){
      b.box(oak,side*12,4.38,0,.22,8.76,.21);
      b.panel(8,side*9.57,6.45,.32,2.45,3.13);
    }
  }
  for(const p of obstacles){
    b.at(p,0,.14);
    for(const y of [.1,.81,1.32])b.beam(tar,[0,y-.07,0],[0,y+.07,0],.94,.94,10);
    b.beam('#ab623a',[0,0,0],[0,1.41,0],.93,.88,10);
    b.beam('#ce9258',[0,1.38,0],[0,1.45,0],.9,.9,10);
    b.panel(13,0,.72,.943,.86,.94);
  }
  b.flush();
  return (players,quality)=>{
    const limit=quality==='low'?80:114;
    for(const {s,meshes} of groups){
      const visible=players.some(p=>Math.abs(track.signedDistance(p.loc.s,s))<limit);
      for(const mesh of meshes)mesh.visible=visible;
    }
  };
}
