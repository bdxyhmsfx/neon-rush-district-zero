const ITEM_NAMES = {
  boost: '纸火箭',
  shield: '牛皮纸盾',
  ink: '墨水瓶',
  homing: '回形针',
  mine: '图钉',
  plane: '纸飞机',
};

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export class UI {
  constructor({ onAction, onQuality, onSound } = {}) {
    this.onAction = onAction || (() => {});
    this.onQuality = onQuality || (() => {});
    this.onSound = onSound || (() => {});
    this.$ = (id) => document.getElementById(id);
    this.menu = this.$('menu');
    this.hud = this.$('hud');
    this.pause = this.$('pause');
    this.results = this.$('results');
    this.touch = this.$('touch');
    this.error = this.$('error');
    this.messageEl = this.$('message');
    this.countdownEl = this.$('countdown');
    this.touchState = { throttle: false, brake: false, left: false, right: false, drift: false };
    this.touchVisible = false;
    this._countdownValue = null;
    this._messageTimer = 0;
    this._mapCache = null;
    this._bind();
  }

  _bind() {
    document.querySelectorAll('[data-action]').forEach((el) => {
      el.addEventListener('click', () => this.onAction(el.dataset.action));
    });
    document.querySelectorAll('[data-touch]').forEach((el) => {
      const key = el.dataset.touch;
      const set = (v) => (e) => {
        e.preventDefault();
        if (key in this.touchState) this.touchState[key] = v;
        if (key === 'item' && v) this.onAction('item');
      };
      el.addEventListener('pointerdown', set(true));
      el.addEventListener('pointerup', set(false));
      el.addEventListener('pointercancel', set(false));
      el.addEventListener('pointerleave', set(false));
    });
  }

  isTouch() {
    return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  }

  showMenu(stats) {
    this.menu.hidden = false;
    this.hud.hidden = true;
    this.pause.hidden = true;
    this.results.hidden = true;
    this.touch.hidden = true;
    this.touchVisible = false;
    if (stats) {
      const b = this.$('menu-buildings');
      const t = this.$('menu-track');
      if (b) b.textContent = `${stats.buildings} 栋纸艺建筑`;
      if (t) t.textContent = `${(stats.trackMeters / 1000).toFixed(1)} km 环线`;
    }
  }

  startRace() {
    this.menu.hidden = true;
    this.hud.hidden = false;
    this.pause.hidden = true;
    this.results.hidden = true;
    this.touchVisible = this.isTouch();
    this.touch.hidden = !this.touchVisible;
  }

  setPaused(on) {
    this.pause.hidden = !on;
    if (!on) this.pause.hidden = true;
  }

  toggleSoundLabel(on) {
    const el = document.querySelector('[data-action="sound"]');
    if (el) el.textContent = `声音：${on ? '开' : '关'}`;
  }

  setQualityLabel(name) {
    const el = document.querySelector('[data-action="quality"]');
    if (el) el.textContent = `画质：${{ low: '低', medium: '中', high: '高' }[name] || name}`;
  }

  message(text, seconds = 1.4) {
    this.messageEl.textContent = text;
    this.messageEl.classList.add('show');
    this._messageTimer = seconds;
  }

  countdown(text) {
    if (text === null) {
      this.countdownEl.hidden = true;
      this._countdownValue = null;
      return;
    }
    if (this._countdownValue === text) return;
    this._countdownValue = text;
    this.countdownEl.hidden = false;
    this.countdownEl.innerHTML = `<span>${text}</span>`;
    if (text === 'GO!') setTimeout(() => { this.countdownEl.hidden = true; }, 700);
  }

  update(race, player, state, time) {
    if (!player) return;
    if (this._messageTimer > 0) {
      this._messageTimer -= 1 / 60;
      if (this._messageTimer <= 0) this.messageEl.classList.remove('show');
    }
    this.$('lap').textContent = Math.min(race.laps, Math.max(1, player.lap + 1));
    this.$('place').textContent = race.standings().indexOf(player) + 1;
    this.$('race-time').textContent = formatTime(player.finished ? player.finishTime : (state === 'race' ? time : 0));
    const best = player.lapTimes.length ? Math.min(...player.lapTimes) : 0;
    this.$('best-lap').textContent = formatTime(best);
    this.$('speed').textContent = Math.round(Math.abs(player.speed) * 3.6);
    const drift = Math.min(1, (player.driftCharge || 0) / 1.6);
    this.$('drift-fill').style.width = `${drift * 100}%`;
    const item = player.item ? (ITEM_NAMES[player.item] || player.item) : null;
    const slot = this.$('item-slot');
    slot.classList.toggle('filled', !!item);
    this.$('item-name').textContent = item || '—';
    this.drawMinimap(race, player);
  }

  drawMinimap(race, player) {
    const canvas = this.$('minimap');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    if (!this._mapCache) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of race.track.samples) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
      }
      const pad = 18;
      const scale = Math.min((w - pad * 2) / Math.max(1, maxX - minX), (h - pad * 2) / Math.max(1, maxZ - minZ));
      const ox = (w - (maxX - minX) * scale) / 2;
      const oz = (h - (maxZ - minZ) * scale) / 2;
      this._mapCache = { minX, minZ, scale, ox, oz };
      this._mapBg = document.createElement('canvas');
      this._mapBg.width = w; this._mapBg.height = h;
      const bg = this._mapBg.getContext('2d');
      bg.clearRect(0, 0, w, h);
      const path = () => {
        bg.beginPath();
        race.track.points.forEach((p, i) => {
          const x = ox + (p.x - minX) * scale;
          const y = oz + (p.y - minZ) * scale;
          if (i === 0) bg.moveTo(x, y); else bg.lineTo(x, y);
        });
        bg.closePath();
      };
      bg.lineJoin = 'round';
      bg.strokeStyle = '#2b2a26';
      bg.lineWidth = 10;
      path(); bg.stroke();
      bg.strokeStyle = '#f4ead2';
      bg.lineWidth = 6;
      path(); bg.stroke();
      bg.strokeStyle = '#7a6f5f';
      bg.lineWidth = 2;
      path(); bg.stroke();
    }
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this._mapBg, 0, 0);
    const { minX, minZ, scale, ox, oz } = this._mapCache;
    const pos = (p) => ({ x: ox + (p.x - minX) * scale, y: oz + (p.z - minZ) * scale });
    for (let i = race.karts.length - 1; i >= 0; i--) {
      const k = race.karts[i];
      if (k === player) continue;
      const q = pos(k.pos);
      ctx.fillStyle = k.driver.color;
      ctx.strokeStyle = '#2b2a26';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 4, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    const q = pos(player.pos);
    ctx.fillStyle = '#b8433a';
    ctx.strokeStyle = '#f8f0dd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(q.x, q.y, 6.5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.translate(q.x, q.y);
    ctx.rotate(-player.heading);
    ctx.fillStyle = '#2b2a26';
    ctx.beginPath();
    ctx.moveTo(0, -12); ctx.lineTo(4, -7); ctx.lineTo(4, -2); ctx.lineTo(-4, -2); ctx.lineTo(-4, -7);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  showResults(race, player) {
    this.hud.hidden = true;
    this.results.hidden = false;
    const order = race.finishOrder.length ? race.finishOrder : race.standings();
    const rank = order.indexOf(player) + 1;
    this.$('results-title').textContent = rank === 1 ? '第 1 名' : `第 ${rank} 名`;
    this.$('results-sub').textContent = `屏峰环线 · 3 圈 · ${formatTime(player.finished ? player.finishTime : 0)}`;
    const body = this.$('results-body');
    body.innerHTML = '';
    order.slice(0, 8).forEach((k, i) => {
      const tr = document.createElement('tr');
      if (k === player) tr.className = 'me';
      tr.innerHTML = `<td>${i + 1}</td><td>${k.driver.name}</td><td>${k.finished ? formatTime(k.finishTime) : '未完赛'}</td><td>${formatTime(k.lapTimes.length ? Math.min(...k.lapTimes) : 0)}</td>`;
      body.appendChild(tr);
    });
  }

  showError(msg) {
    this.error.hidden = false;
    const el = this.$('error-text');
    if (el) el.textContent = msg;
  }

  readTouch() {
    return {
      throttle: this.touchState.throttle ? 1 : 0,
      brake: this.touchState.brake ? 1 : 0,
      steer: (this.touchState.right ? 1 : 0) - (this.touchState.left ? 1 : 0),
      drift: this.touchState.drift,
    };
  }
}
