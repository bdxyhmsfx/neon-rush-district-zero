import { Block,oak,tar,bone,stone,brass,fire,sides,ice,rose } from './CitadelPrint.js';

function roof(b,w,d,y,r,tint='#ffffff'){
  for(const s of sides){
    const e=s*(w/2+.43),top=y+r,l=d/2+.43;
    b.print(4,[e,y,-l],[e,y,l],[0,top,l],[0,top,-l],tint);
    b.box(oak,e,y-.08,0,.19,.24,l*2);
    for(const z of [-l,l]){
      b.tri(bone,[0,top,z],[0,y,z],[e,y,z]);
      b.beam(oak,[e,y,z],[0,top,z],.2,.2,4);
      b.beam(oak,[0,top,z],[0,y,z],.16,.16,4);
    }
  }
  b.box('#8f322a',0,y+r,0,.37,.28,d+1.05);
}

function house(b,i,w,d,h,night,ruin,far){
  const z=d*.5,x=w*.5;
  const color=night?'#574b6b':ruin?'#a58b81':'#e7bf9d';
  b.box(color,0,h/2,0,w,h,d);
  b.box('#655155',0,.39,0,w+.27,.78,d+.27);
  const tint=ruin?'#9f8181':night?'#65567c':'#fff4eb';
  for(const s of sides){
    const u=(x+.033)*s;
    b.print(i%3,[u,0,z],[u,0,-z],[u,h,-z],[u,h,z],tint);
    b.panel(night?3:i%3,0,h/2,(z+.04)*s,w,h,tint);
  }
  roof(b,w,d,h,ruin?1.4:2.6+(i%3)*.72,night?'#585f8c':ruin?'#856e74':'#ffede6');
  if(far)return;
  b.box(stone,-x*.59,h+1.4,-z*.66,.87,4.5,.85);
  b.box(oak,-x*.59,h+3.54,-z*.66,1.1,.37,1.08);
  for(let j=1;j<=3;j++){
    b.box(oak,0,h*j/3,0,w+.28,.24,d+.35);
    b.box(j===3?tar:stone,0,h*j/3-.2,z+.2,w+.48,.15,.38);
  }
  for(let j=0;j<=3;j++){
    const a=-x+j*w/3;
    b.box(oak,a,h*.5,z+.09,.21,h,.32);
    b.box(stone,a,h/6,z+.28,.48,h/3,.49);
    b.box(bone,a,h/3-.23,z+.28,.71,.31,.67);
    if(j<3)for(const k of [1,2]){
      const u=a+w/6,y=h*(k+.21)/3;
      b.box(oak,u,y,z+.25,w*.2,.25,.48);
      if((i+j+k)%3===0)b.box('#78903a',u,y+.19,z+.28,w*.18,.27,.42);
    }
  }
  if(!ruin&&i%4!==1){
    b.panel(i%2?13:14,0,h+.85,z+.46,1.33,1.33);
  }
  if(ruin){
    b.panel(6,0,h*.81,z+.37,w*.93,h*.45,'#907b76');
    for(let j=0;j<6;j++){
      const a=-x+.7+j*w/7;
      b.beam(tar,[a,0,z+.5],[a+.65,2+j%3,z+.7],.15,.17,4);
      b.box(j%2?stone:'#7e6060',a,.54,z+.55,1.1,1+j%2,.67,j);
      b.beam(tar,[a,h*.81,z+.61],[a-1.13,h+.45+j%3,z+.82],.13,.06,4);
    }
  }else if(i%3!==0&&!night){
    b.print(12,[-x,2.8,z+1.2],[x,2.8,z+1.2],[x,3.55,z+.14],[-x,3.55,z+.14],night?'#70afff':'#fff0cb');
    b.panel(12,0,2.66,z+1.2,w,.33);
  }
  if(night){
    for(const s of sides)b.box(s===1?ice:rose,x*s,5.6,z+.29,.13,10,.18);
    b.box(rose,0,h-.68,z+.28,w,.12,.2);
    if(i%3===0)b.panel(15,0,h*.63,z+.51,w*.67,h*.55);
  }else if(i%2)b.panel(i%4===1?8:7,x*.7,h*.72,z+.48,2.05,h*.53);
}

function post(b,x,y,z,h,r=.18){ b.box(oak,x,y+h*.5,z,r*2,h,r*2) }

function lookout(b,x,flag,night=false,clock=false){
  const h=clock?17:11;
  if(clock){
    b.box(stone,x,h/2,0,4.7,h,4.7);
    for(const s of sides){
      b.panel(5,x,h*.5,2.37*s,4.7,h);
      b.panel(14,x,h-2.4,2.4*s,4,4);
      b.print(14,[x+2.4*s,h-4.4,-2],[x+2.4*s,h-4.4,2],[x+2.4*s,h-.4,2],[x+2.4*s,h-.4,-2]);
    }
  }
  for(const s of sides)for(const t of sides){
    const u=x+1.95*s,z=1.95*t;
    post(b,u,0,z,h+3.6,.2);
    b.box(stone,u,.71,z,.93,1.42,.93);
    if(!clock)for(let j=0;j<3;j++){
      const y=j*h/3;
      b.beam(oak,[u,y,z],[x-s*1.95,y+h/3,z],.18,.18,4);
      b.beam(oak,[u,y,z],[u,y+h/3,-z],.18,.18,4);
    }
    b.beam(oak,[u,h,z],[x,h+3.48,z],.16,.16,4);
  }
  for(const y of [h,h+3.45]){
    b.box(tar,x,y,0,5.52,.5,5.52);
    b.box(night?ice:brass,x,y+.16,0,5.61,.1,5.61);
  }
  for(const s of sides){
    b.box(oak,x,h+1.27,2.5*s,5.3,.2,.2);
    b.box(oak,x+2.5*s,h+1.27,0,.2,.2,5.3);
    for(let i=-2;i<=2;i++){
      post(b,x+i,h,2.5*s,1.25,.075);post(b,x+2.5*s,h,i,1.25,.075);
    }
    const r=s*3.14,tip=[x,h+(clock?10:5.82),0];
    b.tri('#ac392d',[x-r,h+3.64,r],[x+r,h+3.64,r],tip);
    b.tri('#dc5b35',[x+r,h+3.64,r],[x+r,h+3.64,-r],tip);
  }
  b.box(fire,x,h+2,0,.81,1,.81);
  if(!clock)b.panel(flag,x,h-3.2,2.85,3.9,6.6);
  b.box(oak,x,h+6.62,0,.13,3.32,.13);
  b.tri('#ba2933',[x,h+8.24,0],[x,h+6.8,0],[x+2.95,h+7.14,.66]);
}

function arch(b){
  const span=10.2,base=7,top=17;
  for(const s of sides){
    const x=s*14.15;
    b.box(stone,x,8.5,0,7.9,17,6);
    for(const z of [-3.03,3.03])b.panel(5,x,8.5,z,7.9,17);
    for(const dx of [-3.65,3.65]){
      b.box(stone,x+dx,9.43,0,1.42,18.86,7.72);
      b.box(bone,x+dx,18.52,0,1.84,.68,8.14);
      b.box('#97746d',x+dx,1.48,0,1.93,2.96,8.04);
    }
    b.panel(7,x,10.28,3.32,5.8,11.9);
    for(let j=0;j<18;j++){
      const t=j/18,u=(j+1)/18;
      b.beam(tar,[s*(10+3*t),13-11*t,3.93+10*t],[s*(10+3*u),13-11*u,3.93+10*u],j%2?.16:.23,.15,5);
    }
  }
  const arc=(i,r,z)=>[Math.cos(Math.PI*i/27)*(span+r),base+Math.sin(Math.PI*i/27)*(7+r),z];
  for(let j=0;j<27;j++){
    for(const z of [-3,3]){
      const a=arc(j,0,z),c=arc(j+1,0,z),f=z*1.12;
      b.quad(stone,a,c,[c[0],top,z],[a[0],top,z]);
      b.quad(j%2?'#e8c6a4':'#d3ac92',arc(j,0,f),arc(j+1,0,f),arc(j+1,1.35,f),arc(j,1.35,f));
      b.quad('#806361',arc(j,0,f),arc(j+1,0,f),c,a);
    }
    b.quad('#986f61',arc(j,0,3),arc(j+1,0,3),arc(j+1,0,-3),arc(j,0,-3));
  }
  b.box('#987068',0,16.89,0,36,.6,6.6);
  for(let j=-8;j<=8;j++)b.box(stone,j*2,17.8,0,1.25,1.35,6.2);
  for(let j=-8;j<=8;j++){
    b.box(tar,j,12.69,0,.21,5.64,.29);
    b.beam(tar,[j,10,0],[j,9.2,0],.22,.01,4);
  }
  for(const y of [10.6,12,13.4])b.box(oak,0,y,0,18,.28,.42);
}

function bridge(b,night){
  for(const s of sides)lookout(b,s*13.36,night?9:8,night);
  b.box(tar,0,8.24,0,24,.75,3.64);
  for(const s of sides){
    const z=1.7*s;
    b.box(night?ice:oak,0,9.99,z,25,.16,.17);
    b.box(night?rose:brass,0,8.31,z*1.11,25,.15,.15);
    for(let i=-6;i<=6;i++){
      post(b,i*2,8.55,z,1.51,.1);
      b.beam(oak,[i*2,8.55,z],[i*2+1.9,10,z],.084,.084,4);
    }
    b.beam(oak,[s*11.65,5.24,z],[s*6.5,8.24,z],.32,.32,4);
    b.panel(night?9:7,0,8.31,2.12*s,3.87,4.55);
  }
}

export function town(parent,materials,track,layout){
  const b=new Block(parent,materials);
  const plots=[];
  for(const [s,d] of [[55,8],[138,6],[314,6],[473,6]]){
    const p=track.pose(s);
    b.at(p);
    for(const side of sides)layout.reserve({...track.pose(s,side*14),width:10,depth:d});
    if(s===55){
      arch(b);
      for(const item of b.flush())item.scale.y=.81;
    }else bridge(b,s===473);
    b.flush();
    plots.push([s,d/2+1]);
  }
  for(const s of [28,192,257,381,541,581]){
    for(const side of sides){
      if(s===192&&side>0)continue;
      const p=layout.alongside(s,side*16.3,6.5,6.5);
      if(!p)continue;
      b.at(p);lookout(b,0,s===28?7:8,false,s===192);b.flush();
    }
  }
  for(const far of [false,true]){
    let i=0;
    for(let s=0;s<track.length;s+=far?10:5.1){
      for(const side of sides){
        const w=far?10:8.53,d=far?9:7.65;
        const p=layout.alongside(s,side*(far?30:18.1),w+1,d+3,
          {turn:side*Math.PI/2,offsets:far?[0,9,20,31]:[.18,2.68,6]});
        if(!p)continue;
        b.at(p);
        const ruin=s>305&&s<398,night=s>400&&s<521;
        house(b,++i,w,d,(far?11:ruin?7:9.4)+(i*17%11)*.43,night,ruin,far);
      }
      if(i&&b.positions.length>19000)b.flush(!far);
    }
    b.flush(!far);
  }
  return plots;
}
