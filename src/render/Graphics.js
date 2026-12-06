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
import { City } from './City.js';
import { Districts } from './Districts.js';
import { KartModel } from './KartModel.js';
import { Effects } from './Effects.js';
import { mesh, metal } from './kit.js';

export class Graphics {
  constructor(canvas, race, settings) {
    this.canvas = canvas;
    this.track = race.track;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.19;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#13192e', 0.00625);
    // 两台相机常驻，单人时只用 0 号；切双人只是换渲染路径，不重建场景。
    this.rigs = [new CameraRig(), new CameraRig()];
    this.camera = this.rigs[0].camera;
    this.duo = false;
    this.environmentTime = 0;
    this.animations = [];
    this.fogColor = new THREE.Color();
    this.lighting();
    this.sky();
    const ground = mesh(this.scene, new THREE.PlaneGeometry(1650, 1650), metal('#17233b', 0.89, 0.16), 0, -8.45, 0);
    ground.rotation.x = -Math.PI / 2;
    const world = new THREE.Group();
    this.scene.add(world);
    buildRoad(this.track, world);
    this.city = new City(world, this.track, this.animations);
    this.districts = new Districts(world, this.track, race.obstacles, this.animations);
    this.environmentMaterials = [];
    const lightMaterials = new Map();
    world.traverse((object) => {
      const material = object.material;
      if (!material?.isMeshStandardMaterial) return;
      if (!lightMaterials.has(material)) {
        lightMaterials.set(material, new THREE.MeshLambertMaterial({
          color: material.color, map: material.map, side: material.side,
        }));
      }
      this.environmentMaterials.push({ object, material, simple: lightMaterials.get(material) });
    });
    this.karts = race.karts.map((kart) => new KartModel(this.scene, kart.driver, kart.index));
    this.effects = new Effects(this.scene);
    this.applySettings(settings);
  }

  lighting() {
    this.scene.add(new THREE.HemisphereLight('#9abfff', '#523d79', 2.35));
    const fill = new THREE.DirectionalLight('#ef83ca', 0.88);
    fill.position.set(14, 13, -24);
    this.scene.add(fill);
    this.sun = new THREE.DirectionalLight('#bedcff', 2.55);
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -20;
    this.sun.shadow.camera.right = this.sun.shadow.camera.top = 20;
    this.sun.shadow.camera.near = 3;
    this.sun.shadow.camera.far = 62;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.bias = -0.001;
    this.scene.add(this.sun, this.sun.target);
    const pitLight = new THREE.PointLight('#6aaeff', 110, 22, 1.65);
    const p = this.track.pose(-11, 2);
    pitLight.position.set(p.x, 4.5, p.z);
    this.scene.add(pitLight);
  }

  sky() {
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 world; void main() { world = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'varying vec3 world; void main() { vec3 ray = normalize(world);',
        'float height = clamp(ray.y * 1.8,0.0,1.0);',
        'vec3 color = mix(vec3(.041,.047,.098),vec3(.006,.008,.029),sqrt(height));',
        'float halo = pow(max(0., dot(ray, normalize(vec3(-.32,.15,-.95)))), 9.);',
        'color += vec3(.085,.027,.107) * halo * (1.-height*.8);',
        'gl_FragColor = vec4(color,1.);',
        '#include <tonemapping_fragment>',
        '#include <colorspace_fragment>',
        '}',
      ].join('\n'),
    });
    this.skyDome = mesh(this.scene, new THREE.SphereGeometry(670, 24, 14), material, 0, 0, 0);
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -50;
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
    this.bloomWanted = settings.bloom && quality.shadow > 0 && this.renderer.extensions.has('EXT_color_buffer_float');
    if (this.bloomWanted && !this.composer) {
      this.composer = new EffectComposer(this.renderer);
      this.bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.48, 0.58, 0.98);
      this.composer.addPass(new RenderPass(this.scene, this.rigs[0].camera));
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    // EffectComposer 是整屏全屏四边形，没法裁成左右两半；双人时必须绕过它直接 render。
    this.post = this.bloomWanted && !this.duo;
    this.city.far.visible = quality.distance > 350;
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
    for (const [i, kart] of views.entries()) {
      this.rigs[i].update(this.track, kart, dt, blend, {
        menu, environmentTime: this.environmentTime, shakeEnabled: this.settings.shake,
      });
    }
    const focusX = views.reduce((sum, kart) => sum + kart.x, 0) / views.length;
    const focusZ = views.reduce((sum, kart) => sum + kart.z, 0) / views.length;
    this.sun.position.set(focusX + 16, 25, focusZ + 16);
    this.sun.target.position.set(focusX, 0, focusZ);
    const zone = this.track.district(race.player.loc.s);
    this.fogColor.set(zone.fog);
    this.scene.fog.color.lerp(this.fogColor, clamp(dt * 1.8, 0, 1));
    this.scene.fog.density = damp(this.scene.fog.density, this.settings.quality === 'low' ? 0.011 : 0.0061, 2, dt);
    for (const animate of this.animations) animate(this.environmentTime);
    this.districts.update(race, this.environmentTime);
    this.effects.sync();
    if (this.post) {
      this.composer.render(Math.max(dt, 0.001));
      return;
    }
    if (!this.duo) {
      this.skyDome.position.copy(this.rigs[0].camera.position);
      this.renderer.setViewport(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
      this.renderer.setScissorTest(false);
      this.renderer.render(this.scene, this.rigs[0].camera);
      return;
    }
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    const half = Math.floor(width / 2);
    this.renderer.setScissorTest(true);
    for (let i = 0; i < 2; i++) {
      const x = i === 0 ? 0 : half;
      const viewWidth = i === 0 ? half : width - half;
      this.renderer.setViewport(x, 0, viewWidth, height);
      this.renderer.setScissor(x, 0, viewWidth, height);
      this.skyDome.position.copy(this.rigs[i].camera.position);
      this.renderer.render(this.scene, this.rigs[i].camera);
    }
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, width, height);
  }
}
