import * as THREE from 'three';
import { Card } from './SpringCard.js';
import { canvasTexture } from './kit.js';
import { seededRandom } from '../core/math.js';

export const oak='#5e322b', tar='#321f28', brass='#e8af5c', bone='#ffe0b2', stone='#c39f8c';
export const fire=new THREE.Color(7,2.65,.54), ice=new THREE.Color(.12,3.2,5), rose=new THREE.Color(5,.12,1.24);
export const sides=[-1,1];

// A block shares one coordinate system and a sheet of printed cut-outs.
// Merge ink and card separately, so only the latter needs to cast shadows.
export class Block extends Card {
  constructor(parent,materials){
    super();
    this.parent=parent;
    this.materials=materials;
    this.ink=new Card();
    this.uv=[];
    this.at({x:0,z:0,yaw:0});
  }
  at(p,turn=0,y=0){
    this.x=p.x;this.z=p.z;this.y=y;
    this.c=Math.cos(p.yaw+turn);this.s=Math.sin(p.yaw+turn);
    return this;
  }
  pt([x,y,z]){
    return [this.x+x*this.c-z*this.s,this.y+y,this.z+x*this.s+z*this.c];
  }
  tri(color,a,b,c,gain=1){
    super.tri(color,this.pt(a),this.pt(b),this.pt(c),gain);
  }
  print(index,a,b,c,d,tint='#ffffff'){
    const u=index%4*.25+.001,v=1-Math.floor(index/4)*.25-.249,r=u+.248,t=v+.248;
    this.uv.push(u,v,r,v,r,t,u,v,r,t,u,t);
    this.ink.quad(tint,this.pt(a),this.pt(b),this.pt(c),this.pt(d));
  }
  panel(i,x,y,z,w,h,tint){
    this.print(i,[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z],tint);
  }
  flush(shadow=true){
    const result=[];
    if(this.positions.length){
      result.push(this.mount(this.parent,this.materials.card,0,0,0,0,shadow));
      this.positions=[];this.colors=[];
    }
    if(this.uv.length){
      const item=this.ink.mount(this.parent,this.materials.ink,0,0,0,0,false);
      item.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
      result.push(item);
      this.ink=new Card();this.uv=[];
    }
    return result;
  }
}

export function wings(ctx,x,y,size){
  ctx.save();ctx.translate(x,y);ctx.scale(size/200,size/200);
  ctx.lineWidth=3;ctx.strokeStyle='#291d30';
  for(const s of sides){
    ctx.save();ctx.scale(s,1);
    for(let i=0;i<8;i++){
      const px=94-2*i,py=-98+19*i;
      ctx.fillStyle=s<0?'#516a8b':'#fff1ce';
      ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px-8,py+22);
      ctx.lineTo(-25,py+84-i*3);ctx.lineTo(9,py+50-i*2);
      ctx.closePath();ctx.stroke();ctx.fill();
      ctx.fillStyle=s<0?'#b7c4d2':'#d9b895';
      ctx.beginPath();ctx.moveTo(px-6,py+6);ctx.lineTo(0,py+63-i*3);ctx.lineTo(10,py+49-i*2);ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function printingPress(){
  const rnd=seededRandom(103);
  const atlas=canvasTexture(1536,1536,ctx=>{
    const rect=(color,...p)=>{ctx.fillStyle=color;ctx.fillRect(...p)};
    const line=(color,width,...points)=>{
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
      for(let i=0;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
      ctx.stroke();
    };
    for(let i=0;i<16;i++){
      ctx.save();ctx.translate(i%4*384,Math.floor(i/4)*384);ctx.scale(1.5,1.5);
      ctx.beginPath();ctx.rect(0,0,256,256);ctx.clip();
      if(i<4){
        // Half timber bays, leaded windows, projecting shutters and warm shop interiors.
        rect(['#f6d2a7','#dea077','#ffdfb0','#958699'][i],0,0,256,256);
        for(let y=0;y<256;y+=16)for(let x=-16;x<256;x+=32)
          rect(rnd()>.5?'#72342b12':'#ffe9d619',x+(y%32?16:0),y,31,15);
        for(const x of [0,85,170,255])rect(oak,x-3,0,6,256);
        for(const y of [0,85,170]){
          rect('#32192455',0,y,256,14);rect(oak,0,y,256,6);
          for(let j=0;j<3;j++){
            const x=85*j+42;
            if(i<3)for(const s of sides)line(oak,5,x+s*42,y+40,x+s*18,y+3);
            const door=y===170&&j===1;
            const w=y===170?27:17;
            rect(tar,x-w-4,y+17,2*w+8,door?70:51);
            rect('#ba8054',x-w,y+20,2*w,44);
            for(let f=-1;f<=0;f++)for(let r=0;r<3;r++)
              rect(rnd()>.48||y===170?['#ffb35d','#ffe2a2','#ffcb79','#65ecff'][i]:'#4e4251',x+f*w+1,y+21+r*14,w-2,12);
            rect('#fff0cf55',x-w,y+20,2*w,9);
            if(door){
              rect('#411e24',x-18,y+24,36,62);
              rect('#91513a',x-15,y+26,30,60);
              for(const dx of [-13,1])rect('#ffb85e',x+dx,y+30,12,22);
              for(const dx of [-13,-6,1,8])rect('#67322d',x+dx,y+56,6,28);
              rect('#f8c880',x+8,y+51,4,4);
            }
            rect(oak,x-w-6,y+67,2*w+12,5);
            rect('#f4dcba',x-w-6,y+67,2*w+12,2);
            if(!door&&i===1)for(const s of sides)rect('#76453a',x+s*29-6,y+17,12,48);
          }
        }
        const g=ctx.createLinearGradient(0,0,0,256);g.addColorStop(0,'#23163198');g.addColorStop(.2,'#59292800');g.addColorStop(.85,'#59292814');g.addColorStop(1,'#170f2bc0');rect(g,0,0,256,256);
      }else if(i<=6){
        const roof=i===4;
        rect(roof?'#612026':'#685156',0,0,256,256);
        const h=roof?16:32,w=roof?16:64;
        for(let y=0;y<256;y+=h)for(let x=-w/2;x<256;x+=w){
          const a=x+(y%(h*2)?w/2:0);
          rect(roof?['#b3432e','#c75734','#a8392d'][Math.floor(rnd()*3)]:['#dfbda4','#c1a699','#cfb3a5'][Math.floor(rnd()*3)],a,y,w-1,h-1);
          rect('#ffedd459',a,y+h-3,w-1,2);
          rect('#311b3230',a,y,w-1,3);
        }
        if(i===6)for(let m=0;m<7;m++){
          let x=rnd()*256,y=rnd()*217;
          for(let l=0;l<8;l++){
            const a=x+rnd()*15-7,b=y+rnd()*12;
            line('#41323b',2-l*.21,x,y,a,b);x=a;y=b;
          }
        }
      }else if(i<=9){
        ctx.beginPath();ctx.moveTo(22,0);ctx.lineTo(234,0);ctx.lineTo(234,256);
        ctx.lineTo(128,211);ctx.lineTo(22,256);ctx.closePath();ctx.clip();
        rect(['#a82736','#164646','#24316b'][i-7],0,0,256,256);
        for(const x of [28,221])rect(brass,x,0,6,256);
        line(brass,8,22,248,128,204,234,248);
        line(bone,2,22,237,128,193,234,237);
        ctx.strokeStyle='#fff1cf94';ctx.lineWidth=3;ctx.strokeRect(65,54,126,110);
        wings(ctx,128,110,172);
        for(let x=0;x<256;x++)rect('rgba(18,8,28,'+(.15+.13*Math.sin(x*.097))+')',x,0,1,256);
      }else if(i===10){
        rect('#a92a26',0,0,256,256);
        for(const y of [4,244])rect(brass,0,y,256,7);
        for(let x=24;x<248;x+=80)line('#fff5df',34,x+52,28,x,128,x+52,228);
      }else if(i===11){
        rect('#a5673c',0,0,256,256);
        for(let j=0;j<8;j++)rect('#40202a',0,j*32,256,4);
        for(const x of [16,240])line('#ce9157',26,x,0,x,256);
        line('#70412b',31,0,0,256,256);line('#dfab73',20,0,0,256,256);
        line('#70412b',31,256,0,0,256);line('#dfab73',20,256,0,0,256);
      }else if(i===12){
        rect('#feead4',0,0,256,256);
        for(let x=0;x<256;x+=64)rect('#a0272b',x,0,32,256);
      }else if(i===13){
        rect('#241d30',0,0,256,256);
        ctx.strokeStyle=brass;ctx.lineWidth=8;ctx.strokeRect(5,5,246,246);
        wings(ctx,128,109,165);ctx.textAlign='center';ctx.font='bold 28px Georgia';ctx.fillStyle=bone;ctx.fillText('WALLWATCH',128,230);
      }else if(i===14){
        rect('#fff0d9',0,0,256,256);ctx.strokeStyle='#321929';ctx.lineWidth=18;
        ctx.beginPath();ctx.arc(128,128,117,0,7);ctx.stroke();
        for(let j=0;j<12;j++){const a=j*Math.PI/6;line(tar,9,...[88,107].flatMap(r=>[128+Math.cos(a)*r,128+Math.sin(a)*r]))}
        line(oak,11,65,84,128,128,178,109);
      }else {
        rect('#152038',0,0,256,256);wings(ctx,128,128,223);
      }
      if(i<13)for(let n=0;n<4300;n++)rect(n%2?'#27122229':'#ffdbb333',rnd()*256,rnd()*256,rnd()*3,1.3);
      ctx.restore();
    }
  });
  const card=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const ink=new THREE.MeshLambertMaterial({map:atlas,vertexColors:true,side:THREE.DoubleSide,alphaTest:.45});
  ink.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      if(vMapUv.y>.75){
        vec3 pigment=texture2D(map,vMapUv).rgb;
        float gold=smoothstep(.9,1.,pigment.r)*(1.-smoothstep(.21,.33,pigment.b));
        float blue=smoothstep(.82,.95,pigment.b)*(1.-smoothstep(.12,.35,pigment.r));
        totalEmissiveRadiance+=gold*vec3(.67,.21,.041)+blue*vec3(.04,.42,.78);
      }`);
  };
  return {card,ink};
}
