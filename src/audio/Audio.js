import { seededRandom } from '../core/math.js';

export class Audio {
  constructor(settings) {
    this.settings = settings;
    this.context = null;
  }

  unlock() {
    try {
      if (!this.context) this.create();
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    } catch {
      // 在禁用音频的设备上保留完整的驾驶和比赛流程。
    }
  }

  create() {
    const ctx = new AudioContext();
    this.context = ctx;
    this.master = ctx.createGain();
    this.effects = ctx.createGain();
    this.master.connect(ctx.destination);
    this.effects.connect(this.master);
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineGain.connect(this.effects);
    this.engine = ctx.createOscillator();
    this.engine.type = 'triangle';
    this.engine.frequency.value = 39;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 490;
    this.engine.connect(filter).connect(this.engineGain);
    this.engine.start();
    this.whine = ctx.createOscillator();
    this.whine.type = 'sine';
    const harmonic = ctx.createGain();
    harmonic.gain.value = 0.24;
    this.whine.connect(harmonic).connect(this.engineGain);
    this.whine.start();
    this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const random = seededRandom(175153);
    const samples = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
    const scrub = ctx.createBufferSource();
    scrub.buffer = this.noiseBuffer;
    scrub.loop = true;
    const scrubFilter = ctx.createBiquadFilter();
    scrubFilter.type = 'bandpass';
    scrubFilter.frequency.value = 760;
    scrubFilter.Q.value = 1.8;
    this.scrubGain = ctx.createGain();
    this.scrubGain.gain.value = 0;
    scrub.connect(scrubFilter).connect(this.scrubGain).connect(this.effects);
    scrub.start();
    this.apply();
  }

  apply() {
    if (!this.context) return;
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.volume, now, 0.035);
    this.effects.gain.setTargetAtTime(this.settings.effects, now, 0.035);
  }

  update(kart, active) {
    if (!this.context || !this.engineGain) return;
    const now = this.context.currentTime;
    this.engineGain.gain.setTargetAtTime(active ? 0.037 + kart.speed * 0.0017 : 0, now, 0.048);
    this.engine.frequency.setTargetAtTime(43 + kart.speed * 6.1 + (kart.boost > 0 ? 48 : 0), now, 0.05);
    this.whine.frequency.setTargetAtTime(78 + kart.speed * 15.9, now, 0.07);
    this.scrubGain.gain.setTargetAtTime(active && kart.drift ? 0.038 + Math.min(0.075, Math.abs(kart.slip) * 0.17) : 0, now, 0.055);
  }

  tone(from, to, length, volume, delay = 0, type = 'triangle') {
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
    oscillator.connect(envelope).connect(this.effects);
    oscillator.start(t);
    oscillator.stop(t + length + 0.015);
  }

  noise(frequency, length, volume) {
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
    noise.connect(filter).connect(gain).connect(this.effects);
    noise.start(t);
    noise.stop(t + length);
  }

  play(effect, value = 1) {
    if (!this.context || this.context.state !== 'running' || this.settings.muted) return;
    switch (effect) {
      case 'click': this.tone(350, 780, 0.085, 0.072); break;
      case 'count': this.tone(420, 355, 0.18, 0.135); break;
      case 'go':
        this.tone(584, 880, 0.28, 0.16);
        this.tone(932, 1180, 0.24, 0.095, 0.085);
        break;
      case 'charge': this.tone(330 + value * 120, 610 + value * 100, 0.14, 0.064); break;
      case 'boost':
        this.tone(134, 745 + value * 100, 0.44, 0.16, 0, 'sawtooth');
        this.noise(1460, 0.32, 0.12);
        break;
      case 'impact':
        this.noise(970, 0.18, 0.19);
        this.tone(161, 51, 0.22, 0.085);
        break;
      case 'reset': this.tone(640, 210, 0.31, 0.095); break;
      case 'finish':
        for (const [i, note] of [261.63, 329.63, 392, 523.25, 659.25].entries()) {
          this.tone(note, note * 1.028, 0.56, i === 4 ? 0.115 : 0.088, i * 0.117);
        }
        break;
    }
  }
}
