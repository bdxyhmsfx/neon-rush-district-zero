import {
  actionFor, cloneKeymap, controlFrom, DEFAULT_KEYMAP, RESERVED,
} from './keymap.js';

const MAX_PLAYERS = 2;

// Input 只做三件事：收集物理键、按 keymap 分发、把“录制下一个键”暴露给设置界面。
export class Input {
  constructor({ keymap = DEFAULT_KEYMAP, driving, onPause, onHide, onMute, onKeymapChange }) {
    this.keymap = cloneKeymap(keymap);
    this.keys = new Set();
    this.resets = new Array(MAX_PLAYERS).fill(false);
    this.items = new Array(MAX_PLAYERS).fill(false);
    this.humanCount = 1;
    this.capture = null;
    this.onKeymapChange = onKeymapChange;
    window.addEventListener('keydown', (event) => this.down(event, { driving, onPause, onMute }));
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => { this.clear(); onHide(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.clear();
        onHide();
      }
    });
  }

  down(event, { driving, onPause, onMute }) {
    if (this.capture) {
      event.preventDefault();
      const callback = this.capture;
      this.capture = null;
      // 保留键不进入键位表，直接当作取消，避免用户把 Esc/Tab 绑成油门。
      callback(RESERVED.has(event.code) ? null : event.code);
      return;
    }
    if (event.code === 'Escape' && !event.repeat) {
      if (onPause()) event.preventDefault();
      return;
    }
    if (event.code === 'KeyM' && !event.repeat) {
      onMute();
      return;
    }
    if (!driving()) return;
    for (let player = 0; player < this.humanCount; player++) {
      const action = actionFor(this.keymap, player, event.code);
      if (!action) continue;
      event.preventDefault();
      if (action === 'reset') {
        if (!event.repeat) this.resets[player] = true;
      } else if (action === 'item') {
        if (!event.repeat) this.items[player] = true;
      } else {
        this.keys.add(event.code);
      }
    }
  }

  setPlayers(count) {
    this.humanCount = Math.max(1, Math.min(MAX_PLAYERS, count));
  }

  setKeymap(next) {
    this.keymap = cloneKeymap(next);
  }

  captureNext(callback) {
    this.capture = callback;
  }

  get capturing() {
    return this.capture !== null;
  }

  clear() {
    this.keys.clear();
    this.resets.fill(false);
    this.items.fill(false);
    this.capture = null;
  }

  read(player = 0) {
    const reset = this.resets[player];
    const item = this.items[player];
    this.resets[player] = false;
    this.items[player] = false;
    return controlFrom(this.keys, this.keymap, player, reset, item);
  }

  readAll(count = this.humanCount) {
    return Array.from({ length: count }, (_, player) => this.read(player));
  }
}
