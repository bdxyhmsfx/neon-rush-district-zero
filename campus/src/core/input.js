export class Input {
  constructor() {
    this.keys = new Set();
    this.touch = { throttle: 0, brake: 0, steer: 0, drift: false, item: false };
    this.itemPressed = false;
    this.resetPressed = false;
    this.pausePressed = false;
    this.onPause = null;
    this.onFirstGesture = null;
    this.gestureSeen = false;

    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
      if (!this.gestureSeen) { this.gestureSeen = true; this.onFirstGesture?.(); }
      if (code === 'Escape' || code === 'KeyP') { this.pausePressed = true; this.onPause?.(); return; }
      this.keys.add(code);
      if (code === 'KeyE') this.itemPressed = true;
      if (code === 'KeyR') this.resetPressed = true;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('pointerdown', () => {
      if (!this.gestureSeen) { this.gestureSeen = true; this.onFirstGesture?.(); }
    }, { passive: true });
    addEventListener('touchstart', () => {
      if (!this.gestureSeen) { this.gestureSeen = true; this.onFirstGesture?.(); }
    }, { passive: true });
  }

  setTouch(name, value) {
    if (name === 'item') this.itemPressed = value;
    else this.touch[name] = value;
  }

  read() {
    const k = this.keys;
    const gp = navigator.getGamepads?.()[0];
    let gpSteer = 0, gpThrottle = 0, gpBrake = 0, gpDrift = false;
    if (gp) {
      gpSteer = Math.abs(gp.axes[0]) > 0.12 ? gp.axes[0] : 0;
      gpThrottle = gp.buttons[7]?.value || gp.buttons[0]?.value || 0;
      gpBrake = gp.buttons[6]?.value || gp.buttons[1]?.value || 0;
      gpDrift = !!gp.buttons[5]?.pressed || !!gp.buttons[2]?.pressed;
      if (gp.buttons[3]?.pressed && !this.gpItemLatch) { this.itemPressed = true; this.gpItemLatch = true; }
      if (!gp.buttons[3]?.pressed) this.gpItemLatch = false;
    }
    const left = k.has('KeyA') || k.has('ArrowLeft');
    const right = k.has('KeyD') || k.has('ArrowRight');
    const up = k.has('KeyW') || k.has('ArrowUp');
    const down = k.has('KeyS') || k.has('ArrowDown');
    const steer = Math.max(-1, Math.min(1, (right ? 1 : 0) - (left ? 1 : 0) + gpSteer + this.touch.steer));
    const control = {
      throttle: Math.min(1, (up ? 1 : 0) + gpThrottle + this.touch.throttle),
      brake: Math.min(1, (down ? 1 : 0) + gpBrake + this.touch.brake),
      steer,
      drift: k.has('Space') || gpDrift || this.touch.drift,
      item: this.itemPressed,
    };
    this.itemPressed = false;
    return control;
  }

  consumeReset() {
    if (!this.resetPressed) return false;
    this.resetPressed = false;
    return true;
  }
}
