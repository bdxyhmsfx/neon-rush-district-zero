const MOTION_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyR']);

export class Input {
  constructor({ driving, onPause, onHide, onMute }) {
    this.keys = new Set();
    this.reset = false;
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape' && !event.repeat) {
        if (onPause()) event.preventDefault();
        return;
      }
      if (event.code === 'KeyM' && !event.repeat) {
        onMute();
        return;
      }
      if (!driving() || !MOTION_KEYS.has(event.code)) return;
      event.preventDefault();
      if (event.code === 'KeyR') {
        if (!event.repeat) this.reset = true;
        return;
      }
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => { this.clear(); onHide(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.clear();
        onHide();
      }
    });
  }

  clear() {
    this.keys.clear();
    this.reset = false;
  }

  read() {
    const keys = this.keys;
    const reset = this.reset;
    this.reset = false;
    return {
      throttle: Number(keys.has('KeyW') || keys.has('ArrowUp')),
      brake: Number(keys.has('KeyS') || keys.has('ArrowDown')),
      steer: Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')),
      drift: keys.has('Space'),
      reset,
    };
  }
}
