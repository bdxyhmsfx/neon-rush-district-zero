import * as THREE from 'three';
import campusData from './data/campus.js';
import { LAPS, QUALITY, STEP } from './core/config.js';
import { Track, RoadMesh } from './world/track.js';
import { buildWorld } from './world/buildings.js';
import { Race } from './game/race.js';
import { RendererView } from './render/renderer.js';
import { Input } from './core/input.js';
import { UI } from './ui/ui.js';
import { GameAudio } from './audio/audio.js';

const QUALITY_ORDER = ['low', 'medium', 'high'];
const SETTINGS_KEY = 'pf-campus.settings.v1';

class Game {
  constructor() {
    this.canvas = document.getElementById('view');
    this.audio = new GameAudio();
    this.settings = this.loadSettings();
    this.qualityName = QUALITY_ORDER.includes(this.settings.quality) ? this.settings.quality : 'medium';

    this.view = new RendererView(this.canvas, this.qualityName);
    this.track = new Track(campusData.track);
    this.road = new RoadMesh(this.track);
    this.view.scene.add(this.road.group);
    this.world = buildWorld(this.view.scene, this.track, campusData, QUALITY[this.qualityName]);

    this.race = new Race(this.view.scene, this.track);
    this.input = new Input();
    this.input.onFirstGesture = () => this.audio.unlock();
    this.input.onPause = () => this.togglePause();

    this.state = 'menu';
    this.orbitTime = 0;
    this.acc = 0;
    this.last = performance.now();
    this.resultsShown = false;
    this.errors = [];

    this.ui = new UI({
      onAction: (name) => this.action(name),
      onQuality: () => this.cycleQuality(),
      onSound: () => this.toggleSound(),
    });
    this.ui.setQualityLabel(this.qualityName);
    this.ui.toggleSoundLabel(this.audio.enabled);
    this.ui.showMenu(campusData.stats);

    const box = new THREE.Box3();
    for (const p of campusData.track) box.expandByPoint(new THREE.Vector3(p.x, 0, p.z));
    this.center = box.getCenter(new THREE.Vector3());
    const start = this.track.samples[0];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of this.track.samples) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    this.menuCenter = new THREE.Vector3((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    this.menuRadius = Math.max(maxX - minX, maxZ - minZ) * 0.30;
    this.menuHeight = this.menuRadius * 0.32;

    this.installTestApi();
    addEventListener('resize', () => this.view.resize());
    addEventListener('error', (e) => this.errors.push(String(e.message || e.error || e)));
    this.view.resize();
    this.view.orbit(0, this.menuCenter, this.menuRadius, this.menuHeight);

    const params = new URLSearchParams(location.search);
    if (params.has('play')) {
      this.startRace();
      this.race.autopilot = params.has('auto');
      if (params.has('skip')) {
        for (let i = 0; i < 60 * 8; i++) {
          this.race.step(STEP, this.control());
          this.handleEvents();
        }
      }
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  loadSettings() {
    try {
      return { quality: 'medium', sound: true, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
    } catch {
      return { quality: 'medium', sound: true };
    }
  }

  saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch { /* private mode */ }
  }

  action(name) {
    if (name === 'quality') return this.cycleQuality();
    if (name === 'sound') return this.toggleSound();
    if (name === 'item') { this.race.useItem(this.race.player); return; }
    if (name === 'start' || name === 'restart') return this.startRace();
    if (name === 'resume') return this.togglePause();
    if (name === 'menu') return this.toMenu();
  }

  startRace() {
    this.audio.unlock();
    this.race.start();
    this.race.autopilot = false;
    this.state = 'race';
    this.resultsShown = false;
    this.acc = 0;
    this.last = performance.now();
    this.ui.startRace();
    this.ui.countdown('3');
  }

  toMenu() {
    this.race.prepare();
    this.state = 'menu';
    this.resultsShown = false;
    this.audio.update(null, false);
    this.ui.showMenu(campusData.stats);
    this.ui.setPaused(false);
    this.ui.countdown(null);
  }

  togglePause() {
    if (this.state === 'race') {
      this.state = 'paused';
      this.ui.setPaused(true);
      this.audio.update(null, false);
    } else if (this.state === 'paused') {
      this.state = 'race';
      this.ui.setPaused(false);
      this.last = performance.now();
      this.acc = 0;
    }
  }

  cycleQuality() {
    const i = QUALITY_ORDER.indexOf(this.qualityName);
    this.qualityName = QUALITY_ORDER[(i + 1) % QUALITY_ORDER.length];
    this.settings.quality = this.qualityName;
    this.saveSettings();
    this.view.setQuality(this.qualityName);
    this.ui.setQualityLabel(this.qualityName);
  }

  toggleSound() {
    this.settings.sound = this.audio.toggle();
    this.saveSettings();
    this.ui.toggleSoundLabel(this.settings.sound);
  }

  control() {
    const c = this.input.read();
    if (this.ui.touchVisible) {
      const t = this.ui.readTouch();
      c.throttle = Math.max(c.throttle, t.throttle);
      c.brake = Math.max(c.brake, t.brake);
      c.steer = Math.max(-1, Math.min(1, c.steer + t.steer));
      c.drift = c.drift || t.drift;
    }
    return c;
  }

  tick(dt) {
    this.acc += dt;
    let steps = 0;
    while (this.acc >= STEP && steps < 12) {
      if (this.input.consumeReset()) {
        this.race.player.respawn(this.track);
        this.ui.message('回到赛道');
      }
      this.race.step(STEP, this.control());
      this.handleEvents();
      this.acc -= STEP;
      steps++;
    }
    if (steps >= 12) this.acc = 0;
  }

  handleEvents() {
    for (const event of this.race.drainEvents()) {
      if (event.type === 'countdown') {
        this.ui.countdown(String(event.value));
        this.audio.countdown(event.value);
      } else if (event.type === 'go') {
        this.ui.countdown('GO!');
        this.audio.go();
      } else if (event.type === 'lap') {
        this.ui.message(event.value >= LAPS ? '最后一圈' : `第 ${event.value + 1} 圈`);
        this.audio.lap();
      } else if (event.type === 'finish') {
        this.ui.message('完赛！等待其他车手');
        this.audio.finish();
      } else if (event.type === 'item') {
        this.ui.message('拿到道具');
        this.audio.item();
      } else if (event.type === 'hit') {
        this.audio.hit();
      } else if (event.type === 'results') {
        this.showResults();
      }
    }
  }

  showResults() {
    if (this.resultsShown) return;
    this.resultsShown = true;
    this.state = 'finished';
    this.ui.showResults(this.race, this.race.player);
  }

  frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.orbitTime += dt;

    if (this.state === 'race') {
      this.tick(dt);
      this.view.follow(this.race.player, dt, false);
      this.race.karts.forEach((k) => k.syncVisual(this.acc / STEP));
      this.ui.update(this.race, this.race.player, 'race', this.race.time);
      this.audio.update(this.race.player, this.race.state === 'racing');
    } else if (this.state === 'menu') {
      this.view.orbit(this.orbitTime, this.menuCenter, this.menuRadius, this.menuHeight);
    } else if (this.state === 'paused') {
      this.view.follow(this.race.player, 0, false);
    } else if (this.state === 'finished') {
      this.view.follow(this.race.player, dt, true);
      this.race.karts.forEach((k) => k.syncVisual(1));
    }

    this.view.render();
    requestAnimationFrame((t) => this.frame(t));
  }

  installTestApi() {
    const game = this;
    window.__campus = {
      data: campusData,
      game,
      state: () => ({ state: game.state, race: game.race.state, lap: game.race.player.lap, progress: game.race.player.progress, place: game.race.player.place, time: game.race.time, quality: game.qualityName, errors: game.errors }),
      start: () => game.startRace(),
      simulate: (seconds = 10) => {
        if (game.state === 'menu') game.startRace();
        game.state = 'race';
        const n = Math.round(seconds / STEP);
        for (let i = 0; i < n && game.state === 'race'; i++) {
          game.race.step(STEP, game.control());
          game.handleEvents();
        }
        return window.__campus.state();
      },
      autopilot: (on = true) => { game.race.autopilot = on; },
      teleport: (s, lane = 0) => {
        const p = game.track.sampleAtS(s);
        const k = game.race.player;
        k.pos.set(p.x + p.rx * lane, 0.08, p.z + p.rz * lane);
        k.heading = Math.atan2(p.tx, p.tz);
        k.speed = 0;
        k.s = s;
        k.prevS = s;
        k.trackInfo = game.track.query(k.pos.x, k.pos.z, p.index);
        k.syncVisual(1);
      },
      giveItem: (item = 'boost') => { game.race.player.item = item; },
      finishNow: () => {
        game.race.player.finished = true;
        game.race.player.finishTime = game.race.time || 1;
        game.race.settleRemaining();
        game.handleEvents();
      },
      perf: () => ({ calls: game.view.renderer.info.render.calls, triangles: game.view.renderer.info.render.triangles, geometries: game.view.renderer.info.memory.geometries, textures: game.view.renderer.info.memory.textures }),
      errors: () => game.errors.slice(),
    };
  }
}

try {
  new Game();
} catch (error) {
  console.error(error);
  const box = document.getElementById('error');
  const text = document.getElementById('error-text');
  if (box) box.hidden = false;
  if (text) text.textContent = String(error && error.message ? error.message : error);
}



