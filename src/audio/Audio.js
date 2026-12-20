import { seededRandom } from '../core/math.js';
import { musicLevel, shouldPlayMusic } from './bgm.js';

const MAX_ENGINES = 2;

export class Audio {
  constructor(settings, track = null) {
    this.settings = settings;
    this.context = null;
    this.engines = [];
    this.music = typeof document !== 'undefined' ? document.createElement('audio') : null;
    this.track = null;
    this.unlocked = false;
    this.paused = false;
    this.hidden = false;
    if (this.music) {
      this.music.loop = true;
      this.music.preload = 'auto';
      // 背景音乐是发给玩家的提示音之一，不应在标签页被切走时继续播放。
      document.addEventListener('visibilitychange', () => {
        this.hidden = document.hidden;
        this.syncMusic();
      });
    }
    this.setTrack(track);
  }

  unlock() {
    this.unlocked = true;
    try {
      if (!this.context) this.create();
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    } catch {
      // 在禁用音频的设备上保留完整的驾驶和比赛流程。
    }
    this.syncMusic();
  }

  setTrack(track) {
    if (!this.music) {
      this.track = track;
      return;
    }
    if (this.track?.id === track?.id) return;
    this.track = track;
    if (!track) {
      this.music.pause();
      this.music.removeAttribute('src');
      return;
    }
    this.music.src = track.url;
    this.music.currentTime = 0;
    this.syncMusic();
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    this.syncMusic();
  }

  // 统一决定音乐现在该不该响：未解锁、关掉音乐、页面隐藏或比赛暂停时都不播放。
  syncMusic() {
    if (!this.music) return;
    this.music.volume = musicLevel(this.settings);
    const play = Boolean(this.track) && shouldPlayMusic({
      unlocked: this.unlocked,
      hidden: this.hidden,
      paused: this.paused,
      music: this.settings.music !== false,
    });
    if (!play) {
      if (!this.music.paused) this.music.pause();
      return;
    }
    if (this.music.paused) {
      const attempt = this.music.play();
      if (attempt?.catch) attempt.catch(() => {});
    }
  }

  createEngine(index) {
    const ctx = this.context;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      // 双人时两辆车各偏一侧，玩家听声就能分辨谁在加速。
      pan.pan.value = index === 0 ? -0.45 : 0.45;
      pan.connect(this.effects);
    }
    const output = pan ?? this.effects;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(output);
    const engine = ctx.createOscillator();
    engine.type = 'triangle';
    engine.frequency.value = 39;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 490;
    engine.connect(filter).connect(gain);
    engine.start();
    const whine = ctx.createOscillator();
    whine.type = 'sine';
    const harmonic = ctx.createGain();
    harmonic.gain.value = 0.24;
    whine.connect(harmonic).connect(gain);
    whine.start();
    const scrub = ctx.createBufferSource();
    scrub.buffer = this.noiseBuffer;
    scrub.loop = true;
    const scrubFilter = ctx.createBiquadFilter();
    scrubFilter.type = 'bandpass';
    scrubFilter.frequency.value = 760;
    scrubFilter.Q.value = 1.8;
    const scrubGain = ctx.createGain();
    scrubGain.gain.value = 0;
    scrub.connect(scrubFilter).connect(scrubGain).connect(output);
    scrub.start();
    this.engines[index] = { gain, engine, whine, scrubGain };
  }

  create() {
    const ctx = new AudioContext();
    this.context = ctx;
    this.master = ctx.createGain();
    this.effects = ctx.createGain();
    this.master.connect(ctx.destination);
    this.effects.connect(this.master);
    this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const random = seededRandom(175153);
    const samples = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
    for (let i = 0; i < MAX_ENGINES; i++) this.createEngine(i);
    this.apply();
  }

  apply() {
    // 即使 Web Audio 不可用，也仍然更新音乐音量/播放状态。
    this.syncMusic();
    if (!this.context) return;
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.volume, now, 0.035);
    this.effects.gain.setTargetAtTime(this.settings.effects, now, 0.035);
  }

  update(karts, active) {
    if (!this.context || this.engines.length === 0) return;
    const now = this.context.currentTime;
    const list = Array.isArray(karts) ? karts : [karts];
    const level = list.length > 1 ? 0.72 : 1;
    for (let i = 0; i < MAX_ENGINES; i++) {
      const kart = list[i];
      const set = this.engines[i];
      if (!set) continue;
      if (!kart) {
        // 双人切回单人时，第二台引擎不能停在上一帧的转速上继续响。
        set.gain.gain.setTargetAtTime(0, now, 0.048);
        set.scrubGain.gain.setTargetAtTime(0, now, 0.055);
        continue;
      }
      const on = active && kart.progress.finished === null;
      set.gain.gain.setTargetAtTime(on ? (0.037 + kart.speed * 0.0017) * level : 0, now, 0.048);
      set.engine.frequency.setTargetAtTime(43 + kart.speed * 6.1 + (kart.boost > 0 ? 48 : 0), now, 0.05);
      set.whine.frequency.setTargetAtTime(78 + kart.speed * 15.9, now, 0.07);
      set.scrubGain.gain.setTargetAtTime(on && kart.drift
        ? (0.038 + Math.min(0.075, Math.abs(kart.slip) * 0.17)) * level : 0, now, 0.055);
    }
  }

  tone(from, to, length, volume, delay = 0, type = 'triangle', pan = 0) {
    const ctx = this.context;
    const t = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, t);
    oscillator.frequency.exponentialRampToValueAtTime(to, t + length);
    envelope.gain.setValueAtTime(0.0001, t);
    envelope.gain.exponentialRampToValueAtTime(volume, t + 0.018);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + length);
    let output = this.effects;
    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      panner.connect(this.effects);
      output = panner;
    }
    oscillator.connect(envelope).connect(output);
    oscillator.start(t);
    oscillator.stop(t + length + 0.015);
  }

  noise(frequency, length, volume, pan = 0) {
    const ctx = this.context;
    const t = ctx.currentTime;
    const noise = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 1.21;
    noise.buffer = this.noiseBuffer;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    let output = this.effects;
    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      panner.connect(this.effects);
      output = panner;
    }
    noise.connect(filter).connect(gain).connect(output);
    noise.start(t);
    noise.stop(t + length);
  }

  play(effect, value = 1, pan = 0) {
    if (!this.context || this.context.state !== 'running' || this.settings.muted) return;
    switch (effect) {
      case 'click': this.tone(350, 780, 0.085, 0.072); break;
      case 'count': this.tone(420, 355, 0.18, 0.135); break;
      case 'go':
        this.tone(584, 880, 0.28, 0.16);
        this.tone(932, 1180, 0.24, 0.095, 0.085);
        break;
      case 'charge': this.tone(330 + value * 120, 610 + value * 100, 0.14, 0.064, 0, 'triangle', pan); break;
      case 'boost':
        this.tone(134, 745 + value * 100, 0.44, 0.16, 0, 'sawtooth', pan);
        this.noise(1460, 0.32, 0.12, pan);
        break;
      case 'impact':
        this.noise(970, 0.18, 0.19, pan);
        this.tone(161, 51, 0.22, 0.085, 0, 'triangle', pan);
        break;
      case 'pickup': this.tone(620, 940, 0.09, 0.055, 0, 'triangle', pan); break;
      case 'emp':
        this.tone(1180, 190, 0.3, 0.1, 0, 'sawtooth', pan);
        this.noise(2300, 0.16, 0.085, pan);
        break;
      case 'mine':
        this.noise(520, 0.22, 0.11, pan);
        this.tone(190, 62, 0.28, 0.08, 0, 'square', pan);
        break;
      case 'shield': this.tone(440, 880, 0.18, 0.07, 0, 'sine', pan); break;
      case 'item': this.tone(520, 760, 0.12, 0.055, 0, 'triangle', pan); break;
      case 'reset': this.tone(640, 210, 0.31, 0.095, 0, 'triangle', pan); break;
      case 'finish':
        for (const [i, note] of [261.63, 329.63, 392, 523.25, 659.25].entries()) {
          this.tone(note, note * 1.028, 0.56, i === 4 ? 0.115 : 0.088, i * 0.117, 'triangle', pan);
        }
        break;
    }
  }
}
