import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { QUALITY, HALF_WIDTH } from '../config.js';
import { angleDelta, clamp, damp } from '../core/math.js';
import { STATE } from '../race/Race.js';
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
    this.camera = new THREE.PerspectiveCamera(63, 1, 0.13, 920);
    this.target = new THREE.Vector3();
    this.idealTarget = new THREE.Vector3();
    this.idealPosition = new THREE.Vector3();
    this.cameraYaw = race.player.yaw;
    this.shake = 0;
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
    this.initializedCamera = false;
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
    if (settings.bloom && quality.shadow > 0 && this.renderer.extensions.has('EXT_color_buffer_float')) {
      if (!this.composer) {
        this.composer = new EffectComposer(this.renderer);
        this.bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.48, 0.58, 0.98);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.composer.addPass(this.bloom);
        this.composer.addPass(new OutputPass());
      }
      this.post = true;
    } else {
      this.post = false;
    }
    this.city.far.visible = quality.distance > 350;
    for (const { object, material, simple } of this.environmentMaterials) {
      object.material = quality.shadow === 0 ? simple : material;
    }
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
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  follow(race, dt, blend) {
    const kart = race.player;
    const x = kart.prevX + (kart.x - kart.prevX) * blend;
    const z = kart.prevZ + (kart.z - kart.prevZ) * blend;
    const menu = race.state === STATE.MENU;
    const speed = kart.speed;
    const finishing = race.player.progress.finished !== null;
    let heading = kart.yaw;
    if (kart.drift && speed > 4) heading += angleDelta(Math.atan2(kart.vx, -kart.vz), heading) * 0.59;
    const snap = !this.initializedCamera || kart.resetFlash > 0.48
      || Math.hypot(this.camera.position.x - x, this.camera.position.z - z) > 19;
    if (snap) this.cameraYaw = heading;
    this.cameraYaw += angleDelta(heading, this.cameraYaw) * (1 - Math.exp(-dt * 5));
    const fx = Math.sin(this.cameraYaw);
    const fz = -Math.cos(this.cameraYaw);
    if (menu) {
      const orbit = 0.45 * Math.sin(this.environmentTime * 0.21);
      this.idealPosition.set(x + fx * (4.1 + orbit) - fz * 5.9, 2.33, z + fz * (4.1 + orbit) + fx * 5.9);
      this.idealTarget.set(x - fx * 2.65 - fz * 1.32, 1.25, z - fz * 2.65 + fx * 1.32);
    } else {
      const distance = 7.25 + speed * 0.048;
      const offset = finishing ? 2.55 : 0;
      this.idealPosition.set(x - fx * distance - fz * offset, 3.65 + speed * 0.019, z - fz * distance + fx * offset);
      this.idealTarget.set(x + fx * 4.3, 1.3, z + fz * 4.3);
    }
    const rate = snap ? 1 : 1 - Math.exp(-dt * 12);
    this.camera.position.lerp(this.idealPosition, rate);
    this.target.lerp(this.idealTarget, rate);
    if (!menu) {
      // 限制插值后的实际镜头位置，避免急弯时穿过隧道内墙。
      const projection = this.track.project(this.camera.position.x, this.camera.position.z, kart.loc.index);
      const maxLateral = this.track.railing(projection.s, Math.sign(projection.lateral)) ? HALF_WIDTH - 0.75 : HALF_WIDTH + 1.8;
      const shift = projection.lateral - clamp(projection.lateral, -maxLateral, maxLateral);
      this.camera.position.x -= projection.rx * shift;
      this.camera.position.z -= projection.rz * shift;
    }
    if (!menu && this.settings.shake && this.shake > 0.005) {
      this.camera.position.y += Math.sin(this.environmentTime * 93) * this.shake * 0.085;
    }
    this.camera.lookAt(this.target);
    const goalFov = menu ? 48 : 64 + speed * 0.075 + (kart.boost > 0 ? 8.3 : 0);
    const fov = this.initializedCamera ? damp(this.camera.fov, goalFov, 4.5, dt) : goalFov;
    if (Math.abs(fov - this.camera.fov) > 0.015) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.initializedCamera = true;
    this.shake = Math.max(0, this.shake - dt * 4.2);
  }

  draw(race, dt, blend) {
    const frozen = race.state === STATE.PAUSED || race.state === STATE.RESULTS;
    this.environmentTime += frozen ? 0 : dt;
    if (frozen) dt = 0;
    for (const [i, model] of this.karts.entries()) {
      const kart = race.karts[i];
      model.root.visible = i === 0 || (race.state !== STATE.MENU &&
        Math.hypot(kart.x - race.player.x, kart.z - race.player.z) < 120);
      model.update(kart, dt, blend);
    }
    this.follow(race, dt, blend);
    this.skyDome.position.copy(this.camera.position);
    const { x, z, loc } = race.player;
    this.sun.position.set(x + 16, 25, z + 16);
    this.sun.target.position.set(x, 0, z);
    const zone = this.track.district(loc.s);
    this.fogColor.set(zone.fog);
    this.scene.fog.color.lerp(this.fogColor, clamp(dt * 1.8, 0, 1));
    this.scene.fog.density = damp(this.scene.fog.density, this.settings.quality === 'low' ? 0.011 : 0.0061, 2, dt);
    for (const animate of this.animations) animate(this.environmentTime);
    this.districts.update(race, this.environmentTime);
    this.effects.sync();
    if (this.post) this.composer.render(Math.max(dt, 0.001));
    else this.renderer.render(this.scene, this.camera);
  }
}
