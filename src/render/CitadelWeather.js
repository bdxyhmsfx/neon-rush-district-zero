import * as THREE from 'three';
import { seededRandom } from '../core/math.js';
import { canvasTexture, PLANE, mesh } from './kit.js';

export function wetStones(material,mirror){
  const wet={value:0};
  material.onBeforeCompile=shader=>{
    shader.uniforms.duskMirror={value:mirror.target.texture};
    shader.uniforms.duskMatrix={value:mirror.projection};
    shader.uniforms.rain=wet;
    shader.vertexShader='uniform mat4 duskMatrix; varying vec4 reflection;\n'+shader.vertexShader.replace(
      '#include <project_vertex>','#include <project_vertex>\nreflection=duskMatrix*modelMatrix*vec4(position,1.);');
    shader.fragmentShader='uniform sampler2D duskMirror; uniform float rain; varying vec4 reflection;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
        float station=vMapUv.y*14.;
        float night=smoothstep(387.,422.,station)*(1.-smoothstep(493.,525.,station));
        float side=abs(vMapUv.x-.5)*2.;
        vec3 accent=mix(vec3(1.,.34,.068),mix(vec3(1.,.04,.36),vec3(.02,.55,1.),step(.5,vMapUv.x)),night);
        outgoingLight*=1.-.59*night;
        outgoingLight+=accent*(.041+.03*sin(station*1.26))*pow(side,8.);
        if(rain>.01){
          vec2 scatter=texture2D(map,vMapUv*.27).gb-.15;
          vec2 p=reflection.xy/max(.01,reflection.w)*.5+.5+scatter*vec2(.026,.095);
          vec3 reflected=texture2D(duskMirror,p).rgb*.44;
          reflected+=.28*(texture2D(duskMirror,p+vec2(.0,.012)).rgb+texture2D(duskMirror,p-vec2(.0,.012)).rgb);
          float puddle=smoothstep(.27,.72,.26*sin(44.*vMapUv.x+sin(station))+.2*sin(station*2.)+scatter.y+side*.5);
          float strength=(.085+.42*puddle)*(.37+.68*night)*rain;
          outgoingLight=mix(outgoingLight,reflected,strength*(1.-smoothstep(16.,60.,reflection.w)));
        }
        #include <opaque_fragment>`);
  };
  return wet;
}

export function traces(parent,track){
  const rng=seededRandom(273);
  const trackprint=canvasTexture(256,512,c=>{
    const patch=(x,y,w,h)=>{
      c.beginPath();c.ellipse(x,y,w,h,.08,0,7);
      c.fillStyle='#3c2427cb';c.fill();c.strokeStyle='#d9aa806d';c.lineWidth=5;c.stroke();
      for(let i=0;i<300;i++){
        const a=rng()*6.28,r=rng();
        c.fillStyle=rng()<.5?'#23152775':'#b7775333';c.fillRect(x+w*r*Math.sin(a),y+h*r*Math.cos(a),3,4);
      }
    };
    patch(121,163,95,75);patch(130,267,65,91);patch(115,391,71,80);
    for(let i=0;i<5;i++)patch(43+i*44,49+i*i*3,24-i*2,34-i*3);
  });
  const print=new THREE.MeshBasicMaterial({map:trackprint,transparent:true,depthWrite:false});
  for(let j=0;j<6;j++){
    const s=319+j*14,side=j%2?1:-1,p=track.pose(s,side*3.83);
    const item=mesh(parent,PLANE,print,p.x,.019,p.z,p.yaw+side*.17);
    item.rotation.order='YXZ';item.rotation.x=-Math.PI/2;item.scale.set(side*2.75,5.34,1);
    print.side=THREE.DoubleSide;
  }
  const plume=canvasTexture(256,256,c=>{
    for(let j=0;j<88;j++){
      const x=128+rng()*90-45,y=128+rng()*112-56,r=16+rng()*55;
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'#e4cdc324');g.addColorStop(.64,'#b99ca718');g.addColorStop(1,'#9f787c00');
      c.fillStyle=g;c.fillRect(0,0,256,256);
    }
  });
  const wisps=[];
  const soot=new THREE.SpriteMaterial({map:plume,depthWrite:false,color:'#504050',opacity:.69});
  const steam=new THREE.SpriteMaterial({map:plume,depthWrite:false,color:'#fff2e4',opacity:.79});
  for(const s of [298,329,364,389,412,523]){
    const p=track.pose(s,-23);
    for(let i=0;i<4;i++){
      const w=new THREE.Sprite(soot);
      w.position.set(p.x+2*i,8+i*5,p.z+i);
      w.scale.set(13+i*2,18+i*3,1);parent.add(w);wisps.push(w);
    }
  }
  for(const [x,z] of [[-23,174],[-64,-194],[-236,50],[141,-65]]){
    for(const sign of [-1,1]){
      const w=new THREE.Sprite(steam);
      w.position.set(x+(Math.abs(x)>120?0:sign*26),43,z+(Math.abs(x)>120?sign*26:0));
      w.scale.set(33,36,1);parent.add(w);wisps.push(w);
    }
  }
  return time=>wisps.forEach((w,i)=>{w.position.y=(i<24?8+(i%4)*5:43)+1.18*Math.sin(time*.68+i)});
}
