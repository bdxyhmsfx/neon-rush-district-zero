import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { QUALITY } from '../config.js';
import { clamp, damp } from '../core/math.js';
import { STATE } from '../race/Race.js';
import { CameraRig } from './CameraRig.js';
import { buildRoad } from './Road.js';
import { MIRROR } from './NightRoad.js';
import { buildNightCity } from './NightCity.js';
import { City } from './City.js';
import { Districts } from './Districts.js';
import { KartModel } from './KartModel.js';
import { Effects } from './Effects.js';
import { mesh, metal } from './kit.js';
import { PaperCampus } from './PaperCampus.js';
import { PaperKart } from './PaperKart.js';
import { WallwatchWorld } from './WallwatchWorld.js';
import { ItemBoxView } from './ItemBoxes.js';
import { ItemFx } from './ItemFx.js';
import { RoadsidePlacement } from './RoadsidePlacement.js';

const LIGHTING = {
  neon: {
    ground: '#192239', fog: '#11182e', density: 0.00395,
    sky: 0, air: '#cfdbff', bounce: '#b975b7', ambient: 3.1,
    fill: '#ff6dc9', fillPower: 1.68, sun: '#c6daff', sunlight: 2.65,
    pit: '#6aaeff', pitPower: 110,
  },
  wallwatch: {
    ground: '#797757', fog: '#ecb5a3', density: 0.00185,
    sky: 1, air: '#fff1ff', bounce: '#dabdd4', ambient: 1.57,
    fill: '#f9cdbc', fillPower: 0.49, sun: '#ffdaab', sunlight: 3.58,
    pit: '#ffe0a0', pitPower: 19,
  },
  pingfeng: {
    ground: '#a3ad97', fog: '#c1e0fd', density: 0.00258,
    sky: 2, air: '#fffaff', bounce: '#ccc0df', ambient: 1.90,
    fill: '#ffd4c2', fillPower: 0.48, sun: '#fff0dc', sunlight: 2.74,
    pit: '#fff6cd', pitPower: 0,
  },
};

export class Graphics {
  constructor(canvas, race, settings, onCampusAsset = () => {}) {
    this.canvas = canvas;
    this.settings = settings;
    this.onCampusAsset = onCampusAsset;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.19;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // 两台相机常驻，单人时只用 0 号；切双人只是换渲染路径，不重建场景。
    this.rigs = [new CameraRig(), new CameraRig()];
    this.duo = false;
    this.fogColor = new THREE.Color();
    this.setCourse(race);
  }

  setCourse(race) {
    if (this.scene) this.disposeCourse();
    this.track = race.track;
    const mapId = this.track.course.id;
    this.theme = LIGHTING[mapId];
    this.renderer.toneMappingExposure = mapId === 'neon' ? 1.045 : 1.19;
    this.renderer.toneMapping = mapId === 'pingfeng' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.placement = new RoadsidePlacement(this.track);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.theme.fog, this.theme.density);
    this.viewFog = [new THREE.Color(this.theme.fog), new THREE.Color(this.theme.fog)];
    this.environmentTime = 0;
    this.animations = [];
    this.updateNight = null;
    this.citadel = null;
    this.wetRoad = null;
    this.city = null;
    this.districts = null;
    this.campus = null;
    for (const rig of this.rigs) rig.initialized = false;
    this.lighting();
    this.sky();
    const ground = mesh(this.scene, new THREE.PlaneGeometry(1650, 1650),
      metal(this.theme.ground, 0.89, 0.16), 0, -8.45, 0);
    ground.rotation.x = -Math.PI / 2;
    const world = new THREE.Group();
    this.scene.add(world);
    if (mapId === 'neon') {
      this.wetRoad = buildRoad(this.track, world);
      this.city = new City(world, this.track, this.animations, this.placement);
      this.districts = new Districts(world, this.track, race.obstacles, this.animations, this.placement);
      this.updateNight = buildNightCity(world, this.track);
      world.traverse(obj=>{
        if (obj.material?.isMeshBasicMaterial && obj.material.map && !obj.material.transparent &&
          obj.isInstancedMesh && obj.geometry.type === 'PlaneGeometry') obj.layers.enable(MIRROR);
      });
    } else if (mapId === 'wallwatch') {
      this.citadel = new WallwatchWorld(world, this.track, race.obstacles, this.placement);
    } else {
      this.campus = new PaperCampus(world, this.track, this.placement);
    }
    this.environmentMaterials = [];
    const lightMaterials = new Map();
    world.traverse((object) => {
      const material = object.material;
      if (!material?.isMeshStandardMaterial) return;
      if (!lightMaterials.has(material)) {
        lightMaterials.set(material, new THREE.MeshLambertMaterial({
          color: material.color, map: material.map, side: material.side,
          emissive: material.emissive, emissiveMap: material.emissiveMap, emissiveIntensity: material.emissiveIntensity,
          transparent: material.transparent, opacity: material.opacity, depthWrite: material.depthWrite,
          alphaTest: material.alphaTest,
        }));
      }
      this.environmentMaterials.push({ object, material, simple: lightMaterials.get(material) });
    });
    const Model = mapId === 'neon' ? KartModel : PaperKart;
    this.karts = race.karts.map((kart) => new Model(this.scene, kart.driver, kart.index, mapId));
    this.itemBoxes = new ItemBoxView(this.scene, race.itemBoxes);
    this.itemFx = new ItemFx(this.scene, race.karts, mapId);
    this.effects = new Effects(this.scene, mapId);
    // Scope the shadow pass to this course. A shared depth shader can otherwise
    // upload the previous map's last texture again after that map was disposed.
    const depth = this.courseDepth = new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking});
    const bindDepth = object => {
      if (object.isMesh && object.castShadow) object.customDepthMaterial ??= depth;
    };
    this.scene.traverse(bindDepth);
    this.applySettings(this.settings);
    this.setMode(race);
    const teachingBuilding = this.campus?.teachingBuilding;
    if (teachingBuilding) {
      this.onCampusAsset('loading');
      teachingBuilding.ready = teachingBuilding.load(this.onCampusAsset);
      const libraryBuilding = this.campus.libraryBuilding;
      this.onCampusAsset('loading', 'library');
      libraryBuilding.load((state) => this.onCampusAsset(state, 'library'));
      this.onCampusAsset('loading', 'landscape');
      const pilot = this.campus.pilot;
      const campus = this.campus;
      pilot.ready = pilot.load(teachingBuilding, libraryBuilding, (state) => {
        if (this.campus === campus) campus.root.traverse(bindDepth);
        this.onCampusAsset(state, 'landscape');
      });
    } else {
      this.onCampusAsset('none');
      this.onCampusAsset('none', 'landscape');
      this.onCampusAsset('none', 'library');
    }
  }

  disposeCourse() {
    this.citadel?.mirror.dispose();
    this.campus?.pilot.dispose();
    this.campus?.teachingBuilding?.dispose();
    this.campus?.libraryBuilding.dispose();
    const geometries = new Set();
    const materials = new Set();
    this.scene.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) {
        for (const material of [object.material].flat()) materials.add(material);
      }
      if (object.isInstancedMesh) object.dispose();
    });
    for (const { material, simple } of this.environmentMaterials) {
      materials.add(material);
      materials.add(simple);
    }
    const textures = new Set();
    for (const material of materials) {
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      material.dispose();
    }
    for (const texture of textures) texture.dispose();
    for (const geometry of geometries) geometry.dispose();
    this.wetRoad?.dispose();
    this.courseDepth.dispose();
    this.sun.shadow.dispose();
    if (this.composer) {
      for (const pass of this.composer.passes) pass.dispose();
      this.composer.dispose();
      this.composer = null;
    }
    this.renderer.renderLists.dispose();
  }

  lighting() {
    const { air, bounce, ambient, fill: tint, fillPower, sun, sunlight, pit, pitPower } = this.theme;
    this.scene.add(new THREE.HemisphereLight(air, bounce, ambient));
    const fill = new THREE.DirectionalLight(tint, fillPower);
    fill.position.set(14, 13, -24);
    this.scene.add(fill);
    this.sun = new THREE.DirectionalLight(sun, sunlight);
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -20;
    this.sun.shadow.camera.right = this.sun.shadow.camera.top = 20;
    this.sun.shadow.camera.near = 3;
    this.sun.shadow.camera.far = 62;
    this.sun.shadow.normalBias = this.track.course.id === 'pingfeng' ? 0.018 : 0.025;
    this.sun.shadow.bias = -0.001;
    this.scene.add(this.sun, this.sun.target);
    if (pitPower === 0) return;
    const pitLight = new THREE.PointLight(pit, pitPower, 22, 1.65);
    const p = this.track.pose(-11, 2);
    pitLight.position.set(p.x, 4.5, p.z);
    this.scene.add(pitLight);
  }

  sky() {
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { sky: { value: this.theme.sky } },
      vertexShader: [
        'varying vec3 world;',
        'void main() { world = position;',
        'gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        'gl_Position.z = gl_Position.w; }',
      ].join('\n'),
      fragmentShader: [
        'uniform float sky;',
        `float hash(vec2 p){ vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z); }
         float cloud(vec2 p){
           vec2 v=floor(p),f=fract(p);f=f*f*(3.-2.*f);
           return mix(mix(hash(v),hash(v+vec2(1,0)),f.x),mix(hash(v+vec2(0,1)),hash(v+1.),f.x),f.y);
         }`,
        'varying vec3 world; void main() { vec3 ray = normalize(world);',
        'float height = clamp(ray.y * 1.8,0.0,1.0);',
        'vec3 color = mix(vec3(.041,.047,.098),vec3(.006,.008,.029),sqrt(height));',
        'float halo = pow(max(0., dot(ray, normalize(vec3(-.32,.15,-.95)))), 9.);',
        'color += vec3(.085,.027,.107) * halo * (1.-height*.8);',
        `if (sky == 1.) {
          vec2 st=ray.xz/(.14+max(ray.y,0.))*4.;
          float n=.53*cloud(st)+.27*cloud(st*2.3)+.135*cloud(st*5.)+.065*cloud(st*12.);
          float light=pow(max(0.,dot(ray,normalize(vec3(-.48,.28,.85)))),15.);
          color=mix(vec3(1.65,.64,.35),vec3(.068,.156,.395),smoothstep(.09,.5,ray.y)) + vec3(1.7,.92,.45)*light;
          vec3 rim=mix(vec3(2.,1.24,.86),vec3(.4,.28,.41),smoothstep(.46,.73,n));
          color=mix(color,rim+light*.26,smoothstep(.441,.518,n)*.91);
          color=mix(color,color*vec3(.18,.28,.66)+vec3(.018,.024,.09),smoothstep(.6,1.,ray.x));
        }`,
        'if (sky == 2.) color = mix(vec3(.62,.86,1.),vec3(.064,.36,.98),sqrt(height));',
        'gl_FragColor = vec4(color,1.);',
        '#include <tonemapping_fragment>',
        '#include <colorspace_fragment>',
        '}',
      ].join('\n'),
    });
    this.skyDome = mesh(this.scene, new THREE.SphereGeometry(670, 24, 14), material, 0, 0, 0);
    this.skyDome.frustumCulled = false;
    // 先画不透明场景，天空使用远平面深度填充剩余像素。
    this.skyDome.renderOrder = 50;
  }

  applySettings(settings) {
    this.settings = settings;
    const quality = QUALITY[settings.quality] ?? QUALITY.medium;
    this.quality = quality;
    this.effects.count = quality.particles;
    this.renderer.shadowMap.enabled = quality.shadow > 0;
    this.sun.castShadow = quality.shadow > 0;
    if (quality.shadow > 0 && this.sun.shadow.mapSize.x !== quality.shadow) {
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.sun.shadow.mapSize.set(quality.shadow, quality.shadow);
    }
    this.bloomWanted = settings.bloom && !this.campus && quality.shadow > 0
      && this.renderer.extensions.has('EXT_color_buffer_float');
    if (this.bloomWanted && !this.composer) {
      this.composer = new EffectComposer(this.renderer);
      const strength = this.track.course.id === 'neon' ? .15 : .17;
      this.bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), strength, this.wetRoad ? .04 : .58, this.wetRoad ? 1.16 : .98);
      this.composer.addPass(new RenderPass(this.scene, this.rigs[0].camera));
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    // EffectComposer 是整屏全屏四边形，没法裁成左右两半；双人时必须绕过它直接 render。
    this.post = this.bloomWanted && !this.duo;
    if (this.city) this.city.far.visible = quality.distance > 350;
    if (this.districts) this.districts.details.visible = quality.shadow > 0;
    if (this.campus) {
      this.campus.detail.visible = quality.shadow > 0;
      this.campus.libraryBuilding.fallbackWindows.visible = quality.shadow > 0;
    }
    for (const { object, material, simple } of this.environmentMaterials) {
      object.material = quality.shadow === 0 ? simple : material;
    }
    this.resize();
  }

  setMode(race) {
    const duo = race.players.length > 1 && race.state !== STATE.MENU;
    if (duo === this.duo) return;
    this.duo = duo;
    for (const rig of this.rigs) rig.setSplit(duo);
    this.post = this.bloomWanted && !duo;
    this.resize();
  }

  resize() {
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    const pixelRatio = Math.min(this.quality.cap, window.devicePixelRatio * this.quality.ratio);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    if (this.composer && this.post) {
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(width, height);
      this.bloom.setSize(
        Math.round(width * pixelRatio * this.quality.bloomScale),
        Math.round(height * pixelRatio * this.quality.bloomScale),
      );
    }
    const aspect = width / (height * (this.duo ? 2 : 1));
    for (const rig of this.rigs) rig.resize(aspect);
  }

  jolt(slot = 0, amount = 1) {
    this.rigs[slot]?.jolt(amount);
  }

  follow(race, dt, blend) {
    this.rigs[0].update(this.track, race.player, dt, blend, {
      menu: race.state === STATE.MENU,
      environmentTime: this.environmentTime,
      shakeEnabled: this.settings.shake,
    });
  }

  draw(race, dt, blend) {
    const frozen = race.state === STATE.PAUSED || race.state === STATE.RESULTS;
    this.environmentTime += frozen ? 0 : dt;
    if (frozen) dt = 0;
    // 先切模式再更新相机：否则切到双人的第一帧仍在用单人相机更新两台 rig。
    this.setMode(race);
    const players = race.players;
    const menu = race.state === STATE.MENU;
    for (const [i, model] of this.karts.entries()) {
      const kart = race.karts[i];
      const near = players.some((player) => Math.hypot(kart.x - player.x, kart.z - player.z) < 120);
      model.root.visible = kart.human || (!menu && near);
      model.update(kart, dt, blend);
    }
    const views = this.duo ? players.slice(0, 2) : [race.player];
    if (this.campus) {
      this.campus.backdrop.visible=menu;
      this.campus.vista.visible=!menu;
    }
    this.citadel?.update(views,this.settings.quality,this.environmentTime);
    this.updateNight?.(views,this.settings.quality);
    this.campus?.pilot.spring?.update(views,menu,this.settings.quality);
    this.campus?.scenery.update(views, menu, this.settings.quality === 'low' ? 140 : 206);
    for (const [i, kart] of views.entries()) {
      this.rigs[i].update(this.track, kart, dt, blend, {
        menu, environmentTime: this.environmentTime, shakeEnabled: this.settings.shake,
      });
    }
    const focusX = views.reduce((sum, kart) => sum + kart.x, 0) / views.length;
    const focusZ = views.reduce((sum, kart) => sum + kart.z, 0) / views.length;
    if (this.track.course.id === 'wallwatch') this.sun.position.set(focusX - 21, 21, focusZ + 14);
    else if (this.campus) this.sun.position.set(focusX + 19, 26, focusZ + 21);
    else this.sun.position.set(focusX + 16, 25, focusZ + 16);
    this.sun.target.position.set(focusX, 0, focusZ);
    for (const [slot, kart] of views.entries()) {
      this.fogColor.set(this.track.course.id !== 'neon' ? this.theme.fog : this.track.district(kart.loc.s).fog);
      this.viewFog[slot].lerp(this.fogColor, clamp(dt * 1.8, 0, 1));
    }
    this.scene.fog.color.copy(this.viewFog[0]);
    const fogDensity = this.theme.density * (this.settings.quality === 'low' ? 1.6 : 1);
    this.scene.fog.density = this.campus ? (menu ? 0.00058 : fogDensity)
      : damp(this.scene.fog.density, fogDensity, 2, dt);
    for (const animate of this.animations) animate(this.environmentTime);
    this.itemBoxes.group.visible = !menu && race.itemSettings?.enabled !== false;
    if (!menu) this.itemBoxes.update(race.itemBoxes, this.environmentTime);
    this.itemFx.group.visible = !menu && race.itemSettings?.enabled !== false;
    if (!menu) this.itemFx.update(race, this.environmentTime);
    this.districts?.update(race, this.environmentTime);
    this.effects.sync();
    this.skyDome.position.copy(this.rigs[0].camera.position);
    this.citadel?.reflection(this.renderer,this.scene,this.duo?null:this.rigs[0].camera,this.settings.quality);
    if (!this.duo) this.wetRoad?.reflect(this.renderer,this.scene,this.rigs[0].camera,this.settings.quality);
    if (this.post) {
      this.composer.render(Math.max(dt, 0.001));
      return;
    }
    if (!this.duo) {
      this.renderer.setViewport(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
      this.renderer.setScissorTest(false);
      this.renderer.render(this.scene, this.rigs[0].camera);
      return;
    }
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const half = Math.floor(width / 2);
    const shadows = this.renderer.shadowMap;
    const updateShadows = shadows.autoUpdate;
    this.renderer.setScissorTest(true);
    try {
      for (let i = 0; i < 2; i++) {
        const x = i === 0 ? 0 : half;
        const viewWidth = i === 0 ? half : width - half;
        this.renderer.setViewport(x, 0, viewWidth, height);
        this.renderer.setScissor(x, 0, viewWidth, height);
        this.scene.fog.color.copy(this.viewFog[i]);
        this.skyDome.position.copy(this.rigs[i].camera.position);
        this.wetRoad?.reflect(this.renderer,this.scene,this.rigs[i].camera,'low');
        this.renderer.render(this.scene, this.rigs[i].camera);
        // 当前帧的光源和物体在两个视口中共用同一张阴影贴图。
        shadows.autoUpdate = false;
      }
    } finally {
      shadows.autoUpdate = updateShadows;
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, width, height);
    }
  }
}
