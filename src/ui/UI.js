import { HALF_WIDTH, LAPS } from '../config.js';
import { clamp } from '../core/math.js';
import { STATE } from '../race/Race.js';
import { boostLevel } from '../vehicles/physics.js';

const byId = (id) => document.getElementById(id);
const pad = (n, size = 2) => String(n).padStart(size, '0');
const slots = ['home', 'hud', 'pause', 'results', 'home-record', 'lap-number', 'race-time', 'lap-time',
  'best-lap', 'rank-number', 'standings-list', 'zone-en', 'zone-cn', 'zone-display', 'speed-number',
  'speed-fill', 'speed-panel', 'drive-label', 'energy-level', 'energy-fill', 'race-message', 'message-main',
  'message-sub', 'finish-actions', 'result-label', 'result-title', 'result-rank', 'result-time', 'result-lap',
  'result-drifts', 'result-drift-time', 'result-boosts', 'result-record', 'results-list'];

export function formatTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const ms = Math.max(0, Math.floor(seconds * 1000 + 1e-6));
  return pad(Math.floor(ms / 60000)) + ':' + pad(Math.floor(ms / 1000) % 60) + '.' + pad(ms % 1000, 3);
}

class MiniMap {
  constructor(canvas, track) {
    this.ctx = canvas.getContext('2d');
    const points = track.points;
    const xs = points.map((p) => p.x);
    const zs = points.map((p) => p.z);
    const w = Math.max(...xs) - Math.min(...xs);
    const h = Math.max(...zs) - Math.min(...zs);
    const scale = Math.min((canvas.width - 30) / w, (canvas.height - 34) / h);
    const x = (canvas.width - w * scale) / 2 - Math.min(...xs) * scale;
    const y = (canvas.height - h * scale) / 2 - Math.min(...zs) * scale;
    this.mapPoint = (p) => [p.x * scale + x, p.z * scale + y];
    this.path = new Path2D();
    for (const [i, p] of points.entries()) {
      const position = this.mapPoint(p);
      if (i === 0) this.path.moveTo(...position);
      else this.path.lineTo(...position);
    }
    this.path.closePath();
    this.finish = this.mapPoint(track.gates[0]);
    this.w = canvas.width;
    this.h = canvas.height;
  }

  draw(karts) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.strokeStyle = '#699db322';
    ctx.lineWidth = 1;
    for (let x = 14; x < this.w; x += 25) {
      ctx.beginPath(); ctx.moveTo(x, 5); ctx.lineTo(x, this.h - 5); ctx.stroke();
    }
    for (let y = 8; y < this.h; y += 25) {
      ctx.beginPath(); ctx.moveTo(6, y); ctx.lineTo(this.w - 6, y); ctx.stroke();
    }
    ctx.lineWidth = 11;
    ctx.strokeStyle = '#07131f';
    ctx.stroke(this.path);
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = '#60bad0';
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#28cfe7';
    ctx.stroke(this.path);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#f5fdff';
    ctx.fillRect(this.finish[0] - 3, this.finish[1] - 8, 6, 16);
    for (const kart of [...karts].reverse()) {
      const [x, y] = this.mapPoint(kart);
      ctx.beginPath();
      ctx.arc(x, y, kart.index === 0 ? 7 : 5.3, 0, Math.PI * 2);
      ctx.fillStyle = kart.driver.color;
      ctx.fill();
      ctx.lineWidth = 1.7;
      ctx.strokeStyle = kart.index === 0 ? '#fff' : '#13192c';
      ctx.stroke();
    }
  }
}

export class UI {
  constructor(track, action, applySettings, settings) {
    this.track = track;
    this.node = Object.fromEntries(slots.map((id) => [id, byId(id)]));
    this.map = new MiniMap(byId('mini-map'), track);
    this.message = null;
    this.clock = 0;
    this.lastRank = '';
    this.lastSector = '';
    this.help = byId('help-dialog');
    this.settingsDialog = byId('settings-dialog');
    this.settings = settings;
    document.addEventListener('click', (event) => {
      const button = event.target.closest('[data-action]');
      if (button) action(button.dataset.action);
    });
    for (const name of ['volume', 'effects', 'quality', 'bloom', 'shake']) {
      const element = byId(name);
      element.addEventListener('input', () => {
        if (element.type === 'range') settings[name] = Number(element.value) / 100;
        else if (element.type === 'checkbox') settings[name] = element.checked;
        else settings[name] = element.value;
        this.updateSettings();
        applySettings(name);
      });
    }
    this.updateSettings();
  }

  updateSettings() {
    for (const name of ['volume', 'effects']) {
      const level = Math.round(this.settings[name] * 100);
      byId(name).value = level;
      byId(name + '-number').value = level + '%';
    }
    byId('quality').value = this.settings.quality;
    byId('bloom').checked = this.settings.bloom;
    byId('bloom').disabled = this.settings.quality === 'low';
    byId('shake').checked = this.settings.shake;
    for (const button of document.querySelectorAll('.mute')) {
      button.textContent = this.settings.muted ? '音效关闭' : '音效开启';
      button.setAttribute('aria-pressed', String(!this.settings.muted));
    }
  }

  showDialog(kind) {
    const dialog = kind === 'settings' ? this.settingsDialog : this.help;
    if (!dialog.open) dialog.showModal();
  }

  closeDialog() {
    for (const dialog of [this.help, this.settingsDialog]) {
      if (dialog.open) {
        dialog.close();
        return true;
      }
    }
    return false;
  }

  state(race, record) {
    const state = race.state;
    document.body.dataset.state = state;
    this.node.home.hidden = state !== STATE.MENU;
    this.node.hud.hidden = state === STATE.MENU || state === STATE.RESULTS;
    this.node.pause.hidden = state !== STATE.PAUSED;
    this.node.results.hidden = state !== STATE.RESULTS;
    this.node['finish-actions'].hidden = state !== STATE.FINISHED;
    const base = this.node['home-record'];
    base.hidden = record.time === null;
    base.textContent = '历史最快 · ' + formatTime(record.time);
    if (state === STATE.RESULTS) this.results(race, record);
    if (state === STATE.MENU || state === STATE.COUNTDOWN) this.message = null;
  }

  announce(main, sub, duration) {
    this.message = { main, sub, until: this.clock + duration };
  }

  update(race) {
    if (race.state === STATE.MENU || race.state === STATE.RESULTS || race.state === STATE.PAUSED) return;
    const node = this.node;
    const kart = race.player;
    const progress = kart.progress;
    const standing = race.standing();
    const lap = Math.min(progress.laps + 1, LAPS);
    node['lap-number'].innerHTML = pad(lap) + ' <small>/ ' + pad(LAPS) + '</small>';
    node['race-time'].textContent = formatTime(progress.finished ?? race.time);
    node['lap-time'].textContent = formatTime(progress.finished !== null ? progress.lapTimes.at(-1)
      : progress.lapStart === null ? 0 : race.time - progress.lapStart);
    node['best-lap'].textContent = formatTime(progress.best);
    const rank = standing.indexOf(kart) + 1;
    node['rank-number'].innerHTML = pad(rank) + ' <small>/ 04</small>';
    const rankKey = standing.map((k) => k.index).join('');
    if (this.lastRank !== rankKey) {
      this.lastRank = rankKey;
      node['standings-list'].innerHTML = standing.map((k, i) =>
        '<li class="' + (k.index === 0 ? 'you' : '') + '"><span>' + pad(i + 1)
        + '</span><i style="--car-color:' + k.driver.color + '"></i><b>' + k.driver.name
        + '</b><small>' + k.driver.id + '</small></li>').join('');
    }
    const sector = !progress.started || kart.loc.s > this.track.length - 22
      ? this.track.districts[0] : this.track.district(kart.loc.s);
    if (this.lastSector !== sector.key) {
      this.lastSector = sector.key;
      node['zone-cn'].textContent = sector.title;
      node['zone-en'].textContent = sector.label;
      node['zone-display'].style.setProperty('--zone-color', sector.color);
    }
    const speed = Math.round(kart.speed * 3.6);
    const activeBoost = kart.boost > 0;
    const level = boostLevel(kart.charge);
    node['speed-number'].textContent = pad(speed, 3);
    node['speed-fill'].style.transform = 'scaleX(' + clamp(speed / 144, 0, 1) + ')';
    node['energy-fill'].style.transform = 'scaleX(' + (activeBoost ? kart.boost / kart.boostLength : kart.charge / 2.2) + ')';
    node['speed-panel'].classList.toggle('boosting', activeBoost);
    node['drive-label'].textContent = activeBoost ? '脉冲加速' : kart.forward < -0.25 ? '倒车' : kart.drift ? '漂移中' : '前进';
    node['energy-level'].textContent = activeBoost ? kart.boost.toFixed(1) + ' s' : level ? 'LEVEL ' + level : '—';
    this.map.draw(race.karts);

    if (race.state === STATE.COUNTDOWN) {
      this.showMessage(String(Math.max(1, Math.ceil(race.countdown - 1e-8))), '准备发车', 'countdown');
    } else if (race.state === STATE.FINISHED) {
      this.showMessage(rank === 1 ? 'CHAMPION' : 'RACE COMPLETE', rank === 1 ? '冠军' : '比赛完成', 'finish');
    } else if (this.message && this.message.until > this.clock) {
      this.showMessage(this.message.main, this.message.sub, 'toast');
    } else if (kart.wrongWay > 0.75) {
      this.showMessage('逆向行驶', '掉头返回赛道或按 R 复位', 'hazard');
    } else if (kart.loc.distance > HALF_WIDTH + 3.5) {
      this.showMessage('驶离赛道', '返回道路或按 R 复位', 'hazard');
    } else {
      node['race-message'].hidden = true;
    }
  }

  showMessage(main, sub, style) {
    this.node['race-message'].hidden = false;
    this.node['race-message'].dataset.style = style;
    this.node['message-main'].textContent = main;
    this.node['message-sub'].textContent = sub;
  }

  results(race, record) {
    const node = this.node;
    const standing = race.standing();
    const kart = race.player;
    const rank = standing.indexOf(kart) + 1;
    node['result-title'].textContent = rank === 1 ? '零号街区冠军' : '比赛完成';
    node['result-label'].textContent = rank === 1 ? 'CHAMPION' : 'RACE COMPLETE';
    node['result-rank'].textContent = pad(rank) + ' / 04';
    node['result-time'].textContent = formatTime(kart.progress.finished);
    node['result-lap'].textContent = formatTime(kart.progress.best);
    node['result-drifts'].textContent = kart.stats.drifts + ' 次';
    node['result-drift-time'].textContent = kart.stats.driftTime.toFixed(1) + ' s';
    node['result-boosts'].textContent = kart.stats.boosts + ' 次';
    node['result-record'].textContent = formatTime(record.time);
    node['results-list'].innerHTML = standing.map((row, i) => {
      const time = row.progress.finished;
      return '<tr class="' + (row.index === 0 ? 'you' : '') + '"><td>' + (time === null ? '—' : pad(i + 1))
        + '</td><td><i style="--car-color:' + row.driver.color + '"></i>' + row.driver.name
        + '</td><td>' + formatTime(time) + '</td><td>' + (time === null ? '未完赛' : '已完赛') + '</td></tr>';
    }).join('');
  }
}
