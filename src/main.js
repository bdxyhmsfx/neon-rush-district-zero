import './styles/main.css';
import { STEP } from './config.js';
import { clamp } from './core/math.js';
import { Input } from './core/Input.js';
import { loadRecord, loadSettings, saveRecord, saveSettings } from './core/preferences.js';
import { Race, STATE } from './race/Race.js';
import { Graphics } from './render/Graphics.js';
import { Audio } from './audio/Audio.js';
import { UI } from './ui/UI.js';
import { boostLevel } from './vehicles/physics.js';
import { AIController, DEMO_PROFILE } from './vehicles/AIController.js';

class Game {
  constructor() {
    this.settings = loadSettings();
    this.record = loadRecord();
    this.race = new Race(undefined, (event, value) => this.event(event, value));
    this.canvas = document.getElementById('view');
    this.audio = new Audio(this.settings);
    this.ui = new UI(this.race.track, (action) => this.action(action), (key) => this.applySetting(key), this.settings);
    this.graphics = new Graphics(this.canvas, this.race, this.settings);
    this.input = new Input({
      driving: () => [STATE.COUNTDOWN, STATE.RACING].includes(this.race.state),
      onPause: () => this.togglePause(),
      onHide: () => this.race.pause(),
      onMute: () => this.action('mute'),
    });
    this.previous = performance.now();
    this.accumulator = 0;
    this.rendered = 0;
    this.manual = false;
    this.dirty = true;
    this.chargeLevel = 0;
    this.raf = (now) => this.frame(now);
    this.ui.state(this.race, this.record);
    window.addEventListener('resize', () => {
      this.graphics.resize();
      this.dirty = true;
    });
    this.canvas.addEventListener('webglcontextlost', () => {
      this.race.pause();
      document.getElementById('error-message').textContent = '图形设备连接已中断。请刷新页面后重试。';
      document.getElementById('error-screen').hidden = false;
    });
    requestAnimationFrame(this.raf);
  }

  applySetting(key) {
    saveSettings(this.settings);
    this.ui.updateSettings();
    this.audio.apply();
    if (key === 'quality' || key === 'bloom') this.graphics.applySettings(this.settings);
    this.dirty = true;
  }

  action(action) {
    this.audio.unlock();
    this.audio.play('click');
    switch (action) {
      case 'start':
      case 'restart':
        this.ui.closeDialog();
        this.race.start();
        this.canvas.focus();
        break;
      case 'resume':
        this.race.resume();
        this.canvas.focus();
        break;
      case 'menu': this.race.menu(); break;
      case 'mute':
        this.settings.muted = !this.settings.muted;
        this.applySetting('muted');
        break;
      case 'settings':
      case 'help':
        this.ui.showDialog(action);
        break;
      case 'results': this.race.results(); break;
    }
  }

  togglePause() {
    if (this.ui.closeDialog()) return true;
    if (this.race.state === STATE.PAUSED) {
      this.race.resume();
      this.canvas.focus();
      return true;
    }
    const before = this.race.state;
    this.race.pause();
    return before !== this.race.state;
  }

  event(type, value) {
    if (!this.ui) return;
    switch (type) {
      case 'state':
        this.dirty = true;
        if (value !== STATE.RACING) this.input?.clear();
        if (value === STATE.COUNTDOWN || value === STATE.MENU) {
          this.graphics.effects.clear();
          this.chargeLevel = 0;
          document.body.dataset.boost = 'false';
        }
        if (value === STATE.PAUSED || value === STATE.RESULTS) this.audio.update(this.race.player, false);
        this.ui.state(this.race, this.record);
        if (value === STATE.PAUSED) document.querySelector('[data-action="resume"]').focus();
        if (value === STATE.RESULTS) document.querySelector('#results [data-action="restart"]').focus();
        break;
      case 'count': this.audio.play('count'); break;
      case 'go':
        this.audio.play('go');
        this.ui.announce('GO!', '开始比赛', 0.9);
        break;
      case 'boost':
        if (value.kart === this.race.player) {
          this.audio.play('boost', value.level);
          this.ui.announce('ENERGY BOOST', '脉冲加速 · LEVEL ' + value.level, 1.1);
        }
        break;
      case 'lap':
        if (value === 3) this.ui.announce('FINAL LAP', '最后一圈', 1.45);
        break;
      case 'impact':
        this.graphics.effects.burst(value, 'impact');
        if (value === this.race.player) {
          this.graphics.shake = 1;
          this.audio.play('impact');
        }
        break;
      case 'reset':
        this.graphics.effects.burst(value, 'reset');
        if (value === this.race.player) {
          this.audio.play('reset');
          this.ui.announce('RESET', '已复位到有效路段', 0.9);
        }
        break;
      case 'finish':
        this.audio.play('finish');
        this.graphics.effects.burst(value.kart, 'finish');
        this.record.time = Math.min(this.record.time ?? Infinity, value.kart.progress.finished);
        this.record.lap = Math.min(this.record.lap ?? Infinity, value.kart.progress.best);
        saveRecord(this.record);
        break;
    }
  }

  tick() {
    if ([STATE.COUNTDOWN, STATE.RACING, STATE.FINISHED].includes(this.race.state)) this.ui.clock += STEP;
    this.race.step(STEP, this.input.read());
    if (this.race.state !== STATE.RACING && this.race.state !== STATE.FINISHED) return;
    this.graphics.effects.step(this.race.karts, STEP);
    const level = boostLevel(this.race.player.charge);
    if (level > this.chargeLevel) this.audio.play('charge', level);
    this.chargeLevel = level;
  }

  paint(dt, blend) {
    this.graphics.draw(this.race, dt, blend);
    this.ui.update(this.race);
    const active = this.race.state === STATE.RACING;
    this.audio.update(this.race.player, active);
    document.body.dataset.boost = String(active && this.race.player.boost > 0);
    this.rendered++;
    this.dirty = false;
  }

  frame(now) {
    requestAnimationFrame(this.raf);
    const dt = clamp((now - this.previous) / 1000, 0, 0.25);
    this.previous = now;
    if (this.manual || this.graphics.renderer.getContext().isContextLost()) return;
    const paused = [STATE.PAUSED, STATE.RESULTS, STATE.MENU].includes(this.race.state);
    if (!paused) {
      this.accumulator += dt;
      while (this.accumulator >= STEP) {
        this.tick();
        this.accumulator -= STEP;
      }
    } else {
      this.accumulator = 0;
    }
    if (!paused || this.race.state === STATE.MENU || this.dirty) {
      this.paint(dt, paused ? 1 : this.accumulator / STEP);
    }
  }
}

try {
  const game = new Game();
  if (import.meta.env.MODE === 'e2e') {
    let testDriver = null;
    const bot = (race) => {
      if (!testDriver || testDriver.kart !== race.player) {
        testDriver = { kart: race.player, controller: new AIController(DEMO_PROFILE) };
      }
      return testDriver.controller;
    };
    window.__raceTest = {
      freeze() { game.manual = true; },
      live() { game.manual = false; },
      advance(frames, useBot = false, paint = true) {
        game.manual = true;
        for (let i = 0; i < frames; i++) {
          game.race.player.ai = useBot ? bot(game.race) : null;
          game.tick();
          if (i % 4 === 3 && [STATE.COUNTDOWN, STATE.RACING, STATE.FINISHED].includes(game.race.state)) {
            game.graphics.follow(game.race, STEP * 4, 1);
          }
        }
        game.race.player.ai = null;
        if (paint) game.paint(Math.min(frames * STEP, 0.24), 1);
      },
      inspect() {
        const { race, graphics, rendered } = game;
        return {
          state: race.state, countdown: race.countdown, time: race.time, rendered,
          length: race.track.length, quality: game.settings.quality, bloom: graphics.post,
          drawCalls: graphics.renderer.info.render.calls,
          buffer: [graphics.canvas.width, graphics.canvas.height], record: game.record,
          karts: race.karts.map((kart) => ({
            id: kart.driver.id, x: kart.x, z: kart.z, forward: kart.forward, speed: kart.speed,
            slip: kart.slip, steering: kart.steering, drift: kart.drift, boost: kart.boost,
            s: kart.loc.s, district: race.track.district(kart.loc.s).key,
            safe: kart.progress.safe, next: kart.progress.next, laps: kart.progress.laps,
            finish: kart.progress.finished, stats: kart.stats,
          })),
        };
      },
    };
  }
} catch (error) {
  console.error(error);
  document.getElementById('error-screen').hidden = false;
}
