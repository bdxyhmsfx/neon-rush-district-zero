import * as THREE from 'three';
import { mesh, PLANE, canvasTexture } from './kit.js';
import { Card } from './SpringCard.js';
import { wings, sides } from './CitadelPrint.js';

export function garrisonKart(root,body,id,number){
  const shell=['#16cdc9','#ef3932','#9153cc','#ffbe14'][id];
  const trim=['#84fff5','#ffb283','#dfadff','#ffe88b'][id];
  const edge='#10152a',black='#191722',aluminum='#ac9996',tire='#201e28';
  const brake=new THREE.Color(6,.06,.012),bulb=new THREE.Color(.51,4.1,3.56);
  const mat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const c=new Card();
  c.box(black,0,.32,0,1.62,.35,3.05);
  c.box(shell,0,.56,0,1.66,.28,2.86);
  c.box(edge,0,.68,.51,1.59,.23,1.82);
  c.box(shell,0,.67,-1.04,1.19,.31,1.04);
  c.box(black,0,.27,-1.57,2.07,.15,.46);
  c.box(trim,0,.36,-1.64,2.01,.06,.27);
  c.box(shell,0,.97,.89,1.42,.46,.44);
  c.box(edge,0,1.25,1.13,2.19,.15,.52);
  c.box(shell,0,1.35,1.22,2.19,.07,.44);
  c.box(aluminum,0,.18,1.48,1.71,.1,.17);
  for(const s of sides){
    c.box(edge,.62*s,.96,1.13,.17,.59,.22);
    c.box(trim,1.09*s,1.29,1.15,.09,.32,.58);
    c.box(shell,.86*s,.57,.06,.38,.49,1.28);
    c.box(trim,1.06*s,.59,.06,.035,.12,1.11);
    c.box(edge,.83*s,.73,.23,.35,.16,.7);
    c.box(brake,s*.63,.61,1.455,.39,.111,.09);
    c.box(bulb,s*.5,.64,-1.572,.19,.113,.06);
    const pipe=(t,z,z2,r)=>c.beam(t,[s*.394,.352,z],[s*.394,.352,z2],r,r,10);
    pipe(edge,1.42,1.71,.186);pipe(aluminum,1.69,1.75,.154);pipe(bulb,1.73,1.776,.124);
    c.beam('#494345',[s*.23,.99,.25],[s*.37,.95,-.42],.16,.118);
  }
  c.beam('#353443',[0,.69,.16],[0,1.21,.21],.44,.3,10);
  c.beam('#efbf83',[0,1.13,.16],[0,1.24,.16],.29,.29,10);
  c.mount(body,mat);
  const helmet=mesh(body,new THREE.SphereGeometry(.437,24,14),new THREE.MeshStandardMaterial({color:shell,roughness:.3}),0,1.49,.14);
  helmet.castShadow=true;
  const band=mesh(body,new THREE.TorusGeometry(.413,.029,6,32),new THREE.MeshLambertMaterial({color:edge}),0,1.36,.14);
  band.rotation.x=Math.PI/2;
  const ridge=mesh(body,new THREE.TorusGeometry(.435,.014,6,32),new THREE.MeshLambertMaterial({color:trim}),0,1.49,.14);
  ridge.rotation.y=Math.PI/2;
  const visor=mesh(body,new THREE.SphereGeometry(.45,20,12,0,Math.PI*1.04,1.17,.84),
    new THREE.MeshStandardMaterial({color:'#102038',roughness:.28}),0,1.49,.14);
  visor.rotation.y=Math.PI;
  const plate=canvasTexture(384,164,(ctx)=>{
    ctx.fillStyle='#121321';ctx.fillRect(0,0,384,164);
    ctx.fillStyle=trim;ctx.font='900 italic 78px Arial';ctx.fillText(number,18,95,107);
    ctx.fillStyle='#f7e0c9';ctx.font='bold 17px Georgia';ctx.fillText('GARRISON',18,122);
    wings(ctx,207,86,154);
    for(let i=0;i<4;i++)ctx.fillRect(299,50+15*i,71,5);
  });
  const decal=new THREE.MeshBasicMaterial({map:plate});
  mesh(body,PLANE,decal,0,.789,1.498).scale.set(1.07,.438,1);
  const hood=mesh(body,PLANE,decal,0,.833,-1.02);
  hood.rotation.x=-Math.PI/2;hood.scale.set(.84,.36,1);
  const rubber=new Card();
  rubber.beam(tire,[-.236,0,0],[.236,0,0],.446,.446,20);
  for(const s of sides){
    rubber.beam(edge,[s*.226,0,0],[s*.257,0,0],.36,.35,16);
    rubber.beam(trim,[s*.257,0,0],[s*.263,0,0],.323,.323,16);
    rubber.beam(black,[s*.264,0,0],[s*.27,0,0],.269,.269,16);
    rubber.beam(aluminum,[s*.273,0,0],[s*.305,0,0],.094,.094,8);
  }
  for(let i=0;i<20;i++){
    const a=i*Math.PI*.1;
    const pt=(x,r)=>[x,Math.sin(a)*r,Math.cos(a)*r];
    if(i%4===0)for(const s of sides)rubber.beam(shell,pt(.279*s,.068),pt(.279*s,.285),.041,.029,4);
    rubber.beam('#332f38',pt(-.214,.44),pt(.214,.44),.018,.018,4);
  }
  const geo=rubber.geometry(),wheels=[];
  for(const side of sides)for(const front of [true,false]){
    const pivot=new THREE.Group();
    pivot.position.set(side*1.049,.44,front?-1:1.074);body.add(pivot);
    const wheelSpin=mesh(pivot,geo,mat);
    wheelSpin.castShadow=true;
    wheels.push({pivot,wheelSpin,front});
  }
  return wheels;
}
