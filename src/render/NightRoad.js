import * as THREE from 'three';
import { seededRandom } from '../core/math.js';
import { canvasTexture } from './kit.js';

// A small reflection buffer for luminous architecture. Reflection coordinates
// are calculated in world space so split views, DPR and drifting work alike.
export const MIRROR = 1;
export class RoadMirror {
  constructor(){
    this.target = new THREE.WebGLRenderTarget(448,252);
    this.camera = new THREE.PerspectiveCamera();
    this.camera.layers.set(MIRROR);
    this.look = new THREE.Vector3();
    this.projection = new THREE.Matrix4();
  }
  reflect(renderer, scene, eye, quality) {
    const {target,camera,look}=this;
    const w=quality==='high'?704:quality==='medium'?448:256;
    target.setSize(w,Math.max(1,Math.min(768,Math.round(w/eye.aspect))));
    eye.getWorldDirection(look);
    camera.position.copy(eye.position);
    camera.position.y*=-1;
    look.y*=-1;
    camera.lookAt(look.add(camera.position));
    camera.projectionMatrix.copy(eye.projectionMatrix);
    camera.updateMatrixWorld();
    this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const saved=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate;
    try {
      renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
    } finally {
      renderer.setRenderTarget(saved);
      renderer.shadowMap.autoUpdate=auto;
    }
  }
  dispose(){this.target.dispose();}
}

export class NightRoad extends RoadMirror {
  constructor() {
    super();
    const random = seededRandom(497);
    const map = canvasTexture(512,512,(ctx,w,h)=>{
      const a=ctx.createImageData(w,h);
      for(let i=0;i<a.data.length;i+=4){
        const v=random();
        a.data.set([v*255,random()*255,random()*255,255],i);
      }
      ctx.putImageData(a,0,0);
    });
    map.colorSpace=THREE.NoColorSpace;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    this.material = new THREE.MeshBasicMaterial({ side:THREE.DoubleSide,map });
    this.material.onBeforeCompile = shader => {
      shader.uniforms.glass={value:this.target.texture};
      shader.uniforms.mirrorMatrix={value:this.projection};
      shader.vertexShader = 'uniform mat4 mirrorMatrix; varying vec4 reflection;\n'+shader.vertexShader.replace(
        '#include <project_vertex>', '#include <project_vertex>\nreflection=mirrorMatrix*modelMatrix*vec4(position,1.);');
      shader.fragmentShader = 'uniform sampler2D glass; varying vec4 reflection;\n'+shader.fragmentShader.replace(
        '#include <map_fragment>',`
          vec2 coord=vMapUv;
          vec3 grit=texture2D(map,coord*vec2(1.,1.7)).rgb-.5;
          vec3 wave=texture2D(map,coord*vec2(.13,.67)).rgb-.5;
          vec2 uv=reflection.xy/reflection.w*.5+.5;
          float coast=abs(coord.x-.5)*2.;
          float wet=mix(.16,.51,smoothstep(.05,.89,coast))*(1.+wave.b*.23+grit.b*.43);
          wet*=1.-.42*smoothstep(15.,69.,reflection.w);
          vec2 ripple=(wave.xy*.46+grit.xy*.64)*vec2(.006,.028);
          uv+=ripple;
          vec2 d=vec2(.0014,.012)*(1.+wave.g);
          vec3 reflected=texture2D(glass,uv).rgb*.34;
          reflected+=.21*(texture2D(glass,uv+d).rgb+texture2D(glass,uv-d).rgb);
          reflected+=.12*(texture2D(glass,uv+d*2.3).rgb+texture2D(glass,uv-d*2.3).rgb);
          float laneSeam=abs(fract(coord.y*2.)-.5);
          float tile=1.-.29*(1.-smoothstep(.001,.007,laneSeam));
          vec3 ink=vec3(.030,.033,.073)*(1.07+grit.r*.45+wave.g*.12);
          ink+=vec3(.0,.112,.218)*pow(coast,9.);
          ink+=vec3(.012,.01,.016)*smoothstep(.35,.47,fract(coord.y*2.));
          diffuseColor.rgb=(ink+reflected*wet*vec3(.76,.68,.81))*tile;`);
    };
  }

}
