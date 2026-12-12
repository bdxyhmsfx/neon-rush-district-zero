import * as THREE from 'three';
import { seededRandom } from '../core/math.js';
import { canvasTexture, mesh, ribbon } from './kit.js';
import { RoadsidePlacement } from './RoadsidePlacement.js';
import { Block, printingPress, sides, bone, fire, ice, rose } from './CitadelPrint.js';
import { town } from './CitadelTown.js';
import { lane } from './CitadelLane.js';
import { MIRROR, RoadMirror } from './NightRoad.js';
import { traces, wetStones } from './CitadelWeather.js';
import { horizon } from './CitadelHorizon.js';

function paving(){
  const rng=seededRandom(7012);
  const map=canvasTexture(1024,1024,ctx=>{
    ctx.fillStyle='#584045';ctx.fillRect(0,0,1024,1024);
    for(let j=0;j<16;j++)for(let k=-1;k<12;k++){
      const x=(k+(j%2)*.5)*1024/12,y=j*64;
      ctx.fillStyle=['#655868','#73646b','#69596a','#675c65','#635767'][Math.floor(rng()*5)];
      ctx.fillRect(x,y,84.6,63.2);
      ctx.fillStyle='#ffccaa40';ctx.fillRect(x,y,84,1.2);
    }
    const img=ctx.getImageData(0,0,1024,1024);
    for(let p=0;p<1024*1024;p++){
      const u=p%1024/1024;
      const shade=(rng()-.5)*45-11*Math.cos(4*Math.PI*u)**8-49*(2*u-1)**8;
      for(let j=0;j<3;j++)img.data[p*4+j]+=shade;
    }
    ctx.putImageData(img,0,0);
    for(let j=0;j<3800;j++){
      ctx.fillStyle=j%2?'#fff8ca29':'#18111c48';
      ctx.fillRect(rng()*1024,rng()*1024,1+rng()*4,1+rng()*3);
    }
  });
  map.wrapT=THREE.RepeatWrapping;map.anisotropy=8;
  return map;
}

function street(parent,materials,track){
  const ground=mesh(parent,new THREE.PlaneGeometry(550,550),new THREE.MeshLambertMaterial({color:'#88706a'}),-50,-.12,0);
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;
  const road=new THREE.MeshLambertMaterial({map:paving()});
  parent.add(ribbon(track,0,track.length,-7.95,7.95,0,0,road,.72));
  const walk=new THREE.MeshLambertMaterial({map:road.map,color:'#e5cbbb'});
  for(const side of sides){
    parent.add(ribbon(track,0,track.length,side<0?-12.65:7.95,side<0?-7.95:12.65,.14,.14,walk,.72));
  }
  const b=new Block(parent,materials);
  const n=480;
  const point=(i,u,y)=>{
    const p=track.pose(i*track.length/n,u);return [p.x,y,p.z];
  };
  function strip(i,a,d,h,tint,y=h){
    b.quad(tint,point(i,a,h),point(i,d,y),point(i+1,d,y),point(i+1,a,h));
  }
  for(let j=0;j<n;j++){
    if(j%5<2)strip(j,-.088,.088,.018,bone);
    for(const s of sides){
      const light=j>320&&j<420?(s>0?ice:rose):fire;
      strip(j,s*6.87,s*7.02,.023,bone);
      strip(j,s*7.08,s*7.93,.04,j%2?'#b7332e':'#ebd5c2');
      strip(j,s*7.93,s*7.96,.15,'#987972',-.02);
      strip(j,s*7.69,s*7.82,.063,j%4?light:'#4b3333');
    }
    if(j%48===47)b.flush(false);
  }
  for(let i=0;i<16;i++)for(let j=0;j<2;j++)
    b.box((i+j)%2?'#332431':'#ffe2bf',i*.85-6.37,.028,j*.51,.84,.028,.5);
  b.flush(false);
  return road;
}

export class WallwatchWorld {
  constructor(parent,track,obstacles,placement=new RoadsidePlacement(track)){
    const materials=printingPress();
    const surface=street(parent,materials,track);
    this.mirror=new RoadMirror();
    this.rain=wetStones(surface,this.mirror);
    this.mist=traces(parent,track);
    horizon(parent,materials);
    const plots=town(parent,materials,track,placement);
    this.dress=lane(parent,materials,track,obstacles,plots);
    parent.traverse(obj=>{
      if(obj.material===materials.card||obj.material===materials.ink)obj.layers.enable(MIRROR);
    });
  }
  update(players,quality,time){
    this.dress(players,quality);
    this.mist(time);
    this.rain.value=players.length===1&&quality!=='low'
      ?THREE.MathUtils.smoothstep(players[0].loc.s,291,328)*(1-THREE.MathUtils.smoothstep(players[0].loc.s,489,524)):0;
  }
  reflection(renderer,scene,camera,quality){
    if(camera&&this.rain.value>.01)this.mirror.reflect(renderer,scene,camera,quality);
  }
}
