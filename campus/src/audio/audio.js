export class GameAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
    this.engine = null;
    this.initialized = false;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.buildEngine();
    this.initialized = true;
  }

  buildEngine() {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 60;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter).connect(gain).connect(this.master);
    osc.start();
    this.engine = { osc, gain, filter };
  }

  update(kart, active) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const speed = Math.min(1, Math.abs(kart?.speed || 0) / 32);
    const playing = active && this.enabled;
    this.engine.gain.gain.setTargetAtTime(playing ? 0.07 + speed * 0.12 : 0, t, 0.08);
    this.engine.osc.frequency.setTargetAtTime(55 + speed * 95, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(340 + speed * 900, t, 0.1);
  }

  beep(freq = 660, dur = 0.08, type = 'sine', vol = 0.18, when = 0) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur = 0.2, vol = 0.15, freq = 800) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
  }

  countdown(n) {
    this.beep(n > 1 ? 440 : 880, 0.12, 'square', 0.16);
  }

  go() {
    this.beep(880, 0.1, 'square', 0.2);
    this.beep(1320, 0.2, 'sine', 0.16, 0.09);
  }

  lap() {
    this.beep(660, 0.1, 'triangle', 0.16);
    this.beep(990, 0.16, 'triangle', 0.12, 0.1);
  }

  boost() {
    this.noise(0.35, 0.12, 1200);
    this.beep(180, 0.3, 'sawtooth', 0.08);
  }

  hit() {
    this.noise(0.25, 0.2, 240);
  }

  item() {
    this.beep(520, 0.08, 'square', 0.1);
  }

  finish() {
    [523, 659, 784, 1047].forEach((f, i) => this.beep(f, 0.22, 'triangle', 0.14, i * 0.12));
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) this.update(null, false);
    return this.enabled;
  }
}
