import { LAPS } from '../config.js';
import { bgmInfoForCourse } from '../audio/bgm.js';
import { clamp } from '../core/math.js';
import { ACTION_LABELS, keyLabel, PLAYERS, PLAYER_NAMES } from '../core/keymap.js';
import { ITEM_DEFS, ITEM_IDS, ITEM_STRENGTH } from '../items/items.js';
import { normalizeQuizSubject } from '../modes/quiz/options.js';
import { STATE } from '../race/Race.js';
import { COURSES, Track } from '../track/Track.js';
import { boostLevel } from '../vehicles/physics.js';

const byId = (id) => document.getElementById(id);
const pad = (n, size = 2) => String(n).padStart(size, '0');
const PICKUP_DURATION = 1.8;
const globalSlots = ['home', 'hud', 'pause', 'results', 'home-record', 'finish-actions', 'result-label',
  'result-title', 'result-rank', 'result-time', 'result-lap', 'result-drifts', 'result-drift-time',
  'result-boosts', 'result-record', 'results-list', 'duo-summary', 'keymap-hint'];

export function formatTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const ms = Math.max(0, Math.floor(seconds * 1000 + 1e-6));
  return pad(Math.floor(ms / 60000)) + ':' + pad(Math.floor(ms / 1000) % 60) + '.' + pad(ms % 1000, 3);
}

class MiniMap {
  constructor(canvas, track) {
    this.ctx = canvas.getContext('2d');
    this.color = track.course.color;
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

  draw(karts, focusIndex = 0) {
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
    ctx.strokeStyle = this.color;
    ctx.shadowBlur = 10;
    ctx.shadowColor = this.color;
    ctx.stroke(this.path);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#f5fdff';
    ctx.fillRect(this.finish[0] - 3, this.finish[1] - 8, 6, 16);
    for (const kart of [...karts].reverse()) {
      const [x, y] = this.mapPoint(kart);
      ctx.beginPath();
      ctx.arc(x, y, kart.index === focusIndex ? 7 : 5.3, 0, Math.PI * 2);
      ctx.fillStyle = kart.driver.color;
      ctx.fill();
      ctx.lineWidth = 1.7;
      ctx.strokeStyle = kart.index === focusIndex ? '#fff' : '#13192c';
      ctx.stroke();
    }
  }
}

function sideNodes(root, index) {
  const query = (selector) => root.querySelector(selector);
  return {
    root, index,
    lap: query('.lap-number'), time: query('.race-time'), lapTime: query('.lap-time'),
    best: query('.best-lap'), rank: query('.rank-number'), standings: query('.standings-list'),
    zoneEn: query('.zone-en'), zoneCn: query('.zone-cn'), zone: query('.zone-display'),
    speed: query('.speed-number'), speedFill: query('.speed-fill'), panel: query('.speed-panel'),
    drive: query('.drive-label'), energy: query('.energy-level'), energyFill: query('.energy-fill'),
    item: query('.item-slot'), itemIcon: query('.item-icon'), itemName: query('.item-name'), itemKey: query('.item-key'),
    message: query('.race-message'), main: query('.message-main'), sub: query('.message-sub'),
    pickup: query('.pickup-toast'), pickupIcon: query('.pickup-toast-icon'),
    pickupLabel: query('.pickup-toast-label'), pickupName: query('.pickup-toast-name'),
    mapCanvas: query('.mini-map'),
  };
}

export class UI {
  constructor(track, action, applySettings, settings, { keymap = null, onBind = () => {} } = {}) {
    this.node = Object.fromEntries(globalSlots.map((id) => [id, byId(id)]));
    this.sides = [...document.querySelectorAll('.hud-side')].map((root, index) => sideNodes(root, index));
    this.mapButtons = [...document.querySelectorAll('[data-action^="map-"]')];
    for (const button of this.mapButtons) {
      const id = button.dataset.action.slice(4);
      const preview = id === track.course.id ? track : new Track(COURSES[id]);
      new MiniMap(button.querySelector('canvas'), preview).draw([]);
    }
    this.messages = [null, null];
    this.pickups = [null, null];
    this.lastRank = ['', ''];
    this.lastSector = ['', ''];
    this.clock = 0;
    this.keymap = keymap;
    this.onBind = onBind;
    this.pendingBind = null;
    this.help = byId('help-dialog');
    this.settingsDialog = byId('settings-dialog');
    this.settings = settings;
    this.settings.itemsDisabled ??= {};
    this.settings.itemStrength ??= {};
    this.quizPanels = [
      this.createQuizPanel(byId('word-quiz'), 0),
      this.createQuizPanel(byId('word-quiz-p2'), 1),
    ];
    this.quizQuestions = [null, null];
    this.updateWordMode();
    // Dialogs are modal; clicks on the backdrop target the dialog itself. Close
    // only for pointer positions outside the panel so padding clicks cannot dismiss it.
    for (const dialog of [this.help, this.settingsDialog]) {
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const outside = event.clientX < rect.left || event.clientX > rect.right
          || event.clientY < rect.top || event.clientY > rect.bottom;
        if (outside) dialog.close();
      });
    }
    document.addEventListener('click', (event) => {
      const bind = event.target.closest('[data-bind]');
      if (bind) {
        const [player, actionName] = bind.dataset.bind.split(':');
        this.pendingBind = { player, action: actionName, button: bind };
        bind.classList.add('capturing');
        bind.textContent = '按下按键…';
        this.setBindingHint('按下新的按键，Esc 取消。');
        this.onBind(player, actionName, bind);
        return;
      }
      const button = event.target.closest('[data-action]');
      if (button) action(button.dataset.action);
    });
    for (const name of ['volume', 'effects', 'musicVolume', 'quality', 'bloom', 'shake', 'music']) {
      const element = byId(name);
      element.addEventListener('input', () => {
        if (element.type === 'range') settings[name] = Number(element.value) / 100;
        else if (element.type === 'checkbox') settings[name] = element.checked;
        else settings[name] = element.value;
        this.updateSettings();
        applySettings(name);
      });
    }
    const itemHolder = byId('item-settings');
    itemHolder.innerHTML = ITEM_IDS.map((id) => {
      const def = ITEM_DEFS[id];
      return '<div class="item-setting" data-item="' + id + '">'
        + '<label class="item-setting-toggle"><input type="checkbox" data-item-enable="' + id + '">'
        + '<span class="item-setting-icon" style="color:' + def.color + '">' + def.icon + '</span>'
        + '<span>' + def.name + '</span></label>'
        + '<label class="item-strength"><input type="range" min="1" max="5" step="1" data-item-strength="' + id + '">'
        + '<output data-item-output="' + id + '"></output></label></div>';
    }).join('');
    byId('items-enabled').addEventListener('input', (event) => {
      this.settings.itemsEnabled = event.target.checked;
      this.updateSettings();
      applySettings('items');
    });
    itemHolder.addEventListener('input', (event) => {
      const enable = event.target.dataset.itemEnable;
      const strength = event.target.dataset.itemStrength;
      if (enable) this.settings.itemsDisabled[enable] = !event.target.checked;
      if (strength) this.settings.itemStrength[strength] = Number(event.target.value);
      this.updateSettings();
      applySettings('items');
    });
    for (const panel of this.quizPanels) {
      panel.options.addEventListener('click', (event) => {
        const button = event.target.closest('[data-quiz-index]');
        if (!button || !panel.onAnswer) return;
        this.chooseQuiz(panel.slot, Number(button.dataset.quizIndex));
      });
    }
    document.addEventListener('keydown', (event) => {
      const active = this.quizPanels.map((panel) => Boolean(panel.onAnswer));
      if (!active[0] && !active[1]) return;
      let slot = null;
      let index = -1;
      if (/^Numpad[1-4]$/.test(event.code)) {
        slot = 1;
        index = Number(event.code.slice(-1)) - 1;
      } else if (/^Digit[1-4]$/.test(event.code)) {
        index = Number(event.code.slice(-1)) - 1;
        slot = active[0] ? 0 : (active[1] ? 1 : null);
      }
      if (slot === null || index < 0) return;
      event.preventDefault();
      this.chooseQuiz(slot, index);
    });
    this.setTrack(track);
    if (keymap) this.setKeymap(keymap);
  }

  setWordMode(enabled) {
    this.settings.wordQuiz = Boolean(enabled);
    this.updateWordMode();
  }

  updateWordMode() {
    const enabled = Boolean(this.settings.wordQuiz);
    const subject = normalizeQuizSubject(this.settings.quizSubject, 'word');
    const button = document.querySelector('[data-action="toggle-word"]');
    if (!button) return;
    button.setAttribute('aria-pressed', String(enabled));
    const state = button.querySelector('.word-toggle-state');
    if (state) state.textContent = enabled ? '开启' : '关闭';
    for (const item of document.querySelectorAll('[data-quiz-subject]')) {
      item.setAttribute('aria-pressed', String(item.dataset.quizSubject === subject));
    }
    for (const item of document.querySelectorAll('[data-quiz-word-level]')) {
      item.setAttribute('aria-pressed', String(Number(item.dataset.quizWordLevel) === Number(this.settings.wordLevel)));
    }
    for (const item of document.querySelectorAll('[data-quiz-math-level]')) {
      item.setAttribute('aria-pressed', String(item.dataset.quizMathLevel === this.settings.mathLevel));
    }
    for (const group of document.querySelectorAll('[data-quiz-levels]')) {
      group.hidden = group.dataset.quizLevels !== subject;
    }
  }

  createQuizPanel(root, slot) {
    return {
      root,
      slot,
      eyebrow: root.querySelector('.quiz-eyebrow'),
      word: root.querySelector('.quiz-word'),
      phonetic: root.querySelector('.quiz-phonetic'),
      prompt: root.querySelector('.quiz-prompt'),
      options: root.querySelector('.quiz-options'),
      timerFill: root.querySelector('.quiz-timer-fill'),
      note: root.querySelector('.quiz-note'),
      timer: null,
      deadline: 0,
      seconds: 10,
      question: null,
      onAnswer: null,
      token: 0,
    };
  }

  showWordQuiz({ question, slot = 0, onAnswer = () => {}, seconds = 10 }) {
    const panel = this.quizPanels[slot];
    if (!panel?.root || !panel.options) return;
    this.hideWordQuiz(slot);
    panel.question = question;
    panel.seconds = seconds;
    panel.deadline = performance.now() + seconds * 1000;
    panel.onAnswer = onAnswer;
    this.quizQuestions[slot] = question;
    const title = question.title ?? question.word ?? '';
    const kindClass = question.displayKind === 'calc' ? ' is-calc' : question.displayKind === 'text' ? ' is-text' : '';
    const longClass = title.length > 18 ? ' is-long' : '';
    if (panel.eyebrow) panel.eyebrow.textContent = question.eyebrow ?? 'WORD CHALLENGE';
    panel.word.className = 'quiz-word' + kindClass + longClass;
    panel.word.textContent = title;
    const subtitle = question.subtitle ?? [question.phonetic, question.pos].filter(Boolean).join('  ·  ');
    panel.phonetic.textContent = subtitle;
    panel.phonetic.hidden = !subtitle;
    if (panel.prompt) panel.prompt.textContent = question.prompt ?? '选出正确的答案，答对才获得道具。';
    panel.options.replaceChildren();
    question.options.forEach((text, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'quiz-option';
      button.dataset.quizIndex = String(index);
      const mark = document.createElement('b');
      mark.textContent = String(index + 1);
      button.append(mark, document.createTextNode(text));
      panel.options.append(button);
    });
    const duo = document.body.dataset.mode === 'duo';
    const who = duo ? (slot === 0 ? '玩家一' : '玩家二') : '';
    const keys = duo ? (slot === 0 ? '1–4' : '小键盘 1–4') : '1–4';
    panel.note.textContent = `${who}${who ? ' · ' : ''}${keys} 作答 · ${seconds} 秒内答对才有道具`;
    panel.timerFill.style.width = '100%';
    panel.root.hidden = false;
    panel.timer = setInterval(() => this.tickQuizTimer(slot), 100);
  }

  tickQuizTimer(slot) {
    const panel = this.quizPanels[slot];
    if (!panel?.onAnswer) return;
    const ratio = Math.max(0, (panel.deadline - performance.now()) / (panel.seconds * 1000));
    panel.timerFill.style.width = (ratio * 100).toFixed(1) + '%';
    if (ratio <= 0) this.finishQuiz(slot, null);
  }

  chooseQuiz(slot, index) {
    const panel = this.quizPanels[slot];
    if (!panel?.onAnswer) return;
    const correct = index === panel.question?.answer;
    this.finishQuiz(slot, correct ? index : -1);
  }

  finishQuiz(slot, selected) {
    const panel = this.quizPanels[slot];
    if (!panel?.onAnswer) return;
    const callback = panel.onAnswer;
    panel.onAnswer = null;
    clearInterval(panel.timer);
    panel.timer = null;
    const correct = selected !== null && selected >= 0;
    const buttons = [...panel.options.querySelectorAll('.quiz-option')];
    buttons.forEach((button, index) => {
      button.disabled = true;
      if (index === panel.question?.answer) button.classList.add('correct');
      if (index === selected && !correct) button.classList.add('wrong');
    });
    const base = correct ? '回答正确 · 获得道具' : '回答错误 / 超时 · 没有道具';
    const explanation = panel.question?.explanation ?? '';
    panel.note.textContent = explanation ? `${base} · ${explanation}` : base;
    const token = ++panel.token;
    window.setTimeout(() => {
      if (token !== panel.token) return;
      this.hideWordQuiz(slot);
      callback(correct);
    }, 620);
  }

  hideWordQuiz(slot) {
    if (slot === undefined) {
      this.quizPanels.forEach((panel) => this.hideWordQuiz(panel.slot));
      return;
    }
    const panel = this.quizPanels[slot];
    if (!panel?.root) return;
    panel.token++;
    clearInterval(panel.timer);
    panel.timer = null;
    panel.onAnswer = null;
    panel.question = null;
    this.quizQuestions[slot] = null;
    panel.root.hidden = true;
    if (panel.options) panel.options.replaceChildren();
    if (panel.timerFill) panel.timerFill.style.width = '100%';
  }

  setTrack(track) {
    this.track = track;
    const course = track.course;
    this.maps = this.sides.map((side) => new MiniMap(side.mapCanvas, track));
    this.lastRank = ['', ''];
    this.lastSector = ['', ''];
    document.body.dataset.map = course.id;
    document.title = course.name + ' · ' + course.subtitle;
    byId('game').setAttribute('aria-label', document.title);
    byId('map-brand').textContent = course.brand;
    byId('map-event').textContent = course.event;
    byId('map-heading').textContent = course.heading[0];
    byId('map-heading-accent').textContent = course.heading[1];
    byId('map-name').textContent = course.name;
    byId('map-subtitle').textContent = course.subtitle;
    byId('map-length').textContent = (track.length / 1000).toFixed(2) + ' 公里';
    for (const name of document.querySelectorAll('.map-name')) name.textContent = course.title;
    for (const button of this.mapButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.action === 'map-' + course.id));
    }
    this.updateSettings();
  }

  updateSettings() {
    for (const name of ['volume', 'effects', 'musicVolume']) {
      const level = Math.round(this.settings[name] * 100);
      byId(name).value = level;
      byId(name + '-number').value = level + '%';
    }
    byId('music').checked = this.settings.music !== false;
    const bgm = bgmInfoForCourse(this.track.course.id);
    const credit = byId('music-credit');
    if (credit) credit.textContent = bgm ? '当前：' + bgm.artist + ' — ' + bgm.title : '';
    byId('quality').value = this.settings.quality;
    byId('bloom').checked = this.settings.bloom;
    byId('bloom').disabled = this.settings.quality === 'low' || this.track.course.id === 'pingfeng';
    byId('shake').checked = this.settings.shake;
    byId('items-enabled').checked = this.settings.itemsEnabled;
    for (const id of ITEM_IDS) {
      const enabled = !this.settings.itemsDisabled?.[id];
      const toggle = document.querySelector('[data-item-enable="' + id + '"]');
      const slider = document.querySelector('[data-item-strength="' + id + '"]');
      const output = document.querySelector('[data-item-output="' + id + '"]');
      if (!toggle || !slider || !output) continue;
      toggle.checked = enabled;
      slider.value = String(this.settings.itemStrength?.[id] ?? ITEM_STRENGTH[id]);
      output.value = slider.value;
      toggle.closest('.item-setting').classList.toggle('is-off', !enabled || !this.settings.itemsEnabled);
    }
    for (const button of document.querySelectorAll('.mute')) {
      button.textContent = this.settings.muted ? '声音关闭' : '声音开启';
      button.setAttribute('aria-pressed', String(!this.settings.muted));
    }
    this.updateWordMode();
  }

  setKeymap(keymap) {
    this.keymap = keymap;
    this.pendingBind = null;
    const grid = byId('keymap-grid');
    grid.innerHTML = PLAYERS.map((player) => {
      const rows = Object.entries(ACTION_LABELS).map(([action, label]) => {
        const codes = keymap[player]?.[action] ?? [];
        return '<div class="keymap-row"><span>' + label + '</span><button type="button" class="key-chip"'
          + ' data-bind="' + player + ':' + action + '">' + codes.map(keyLabel).join(' / ') + '</button></div>';
      }).join('');
      return '<section class="keymap-player"><h3>' + PLAYER_NAMES[player] + '</h3>' + rows + '</section>';
    }).join('');
    this.setBindingHint('点击按键后，按下新的键位。Esc 取消。');
    // 道具槽上的按键提示跟着键位表走，改键后不用重启。
    this.sides.forEach((side, index) => {
      const codes = keymap[PLAYERS[index]]?.item ?? [];
      side.itemKey.textContent = codes.map(keyLabel).join(' / ') || '—';
    });
    this.updateHelp();
  }

  updateHelp() {
    const list = this.help?.querySelector('.controls-list');
    if (!list || !this.keymap) return;
    // 帮助页跟着键位表走，避免改键之后说明还写着旧键。
    list.innerHTML = PLAYERS.flatMap((player) => Object.entries(ACTION_LABELS).map(([action, label]) => {
      const keys = (this.keymap[player]?.[action] ?? []).map((code) => '<kbd>' + keyLabel(code) + '</kbd>').join(' / ');
      return '<div><dt>' + PLAYER_NAMES[player] + ' · ' + label + '</dt><dd>' + keys + '</dd></div>';
    })).join('');
  }

  setBindingHint(text) {
    const hint = byId('keymap-hint');
    if (hint) hint.textContent = text;
  }

  cancelBind() {
    if (this.pendingBind) {
      this.pendingBind.button.classList.remove('capturing');
      this.setKeymap(this.keymap);
    }
    this.pendingBind = null;
  }

  showDialog(kind) {
    const dialog = kind === 'settings' ? this.settingsDialog : this.help;
    if (!dialog.open) dialog.showModal();
    if (kind === 'settings' && this.keymap) this.setKeymap(this.keymap);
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

  setModeSelection(mode) {
    document.body.dataset.mode = mode;
    for (const button of document.querySelectorAll('[data-action^="mode-"]')) {
      const duo = button.dataset.action === 'mode-duo';
      button.setAttribute('aria-pressed', String(duo === (mode === 'duo')));
    }
    const footer = byId('home-controls');
    if (footer) {
      footer.innerHTML = mode === 'duo'
        ? '<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> P1</span>'
          + '<span><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> P2</span><span><kbd>Esc</kbd> 暂停</span>'
        : '<span><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 驾驶</span>'
          + '<span><kbd>Space</kbd> 漂移</span><span><kbd>Esc</kbd> 暂停</span>';
    }
  }

  state(race, record) {
    const state = race.state;
    document.body.dataset.state = state;
    this.setModeSelection(race.mode);
    this.node.home.hidden = state !== STATE.MENU;
    this.node.hud.hidden = state === STATE.MENU || state === STATE.RESULTS;
    this.node.pause.hidden = state !== STATE.PAUSED;
    this.node.results.hidden = state !== STATE.RESULTS;
    this.node['finish-actions'].hidden = state !== STATE.FINISHED;
    for (const [i, side] of this.sides.entries()) {
      side.root.hidden = i > 0 && (race.players.length < 2 || state === STATE.MENU || state === STATE.RESULTS);
    }
    const base = this.node['home-record'];
    const duo = race.mode === 'duo';
    base.hidden = state !== STATE.MENU ? true : duo ? false : record.time === null;
    base.textContent = duo ? '本地双人 · 成绩不计入单人纪录' : '历史最快 · ' + formatTime(record.time);
    if (state === STATE.RESULTS) this.results(race, record);
    if (state === STATE.MENU || state === STATE.COUNTDOWN) this.messages = [null, null];
    this.clearPickup();
  }

  announce(main, sub, duration, slot = null) {
    const targets = slot === null ? [0, 1] : [slot];
    for (const index of targets) {
      if (this.sides[index]) this.messages[index] = { main, sub, until: this.clock + duration };
    }
  }

  pickup(itemId, slot = null, { source = 'box', refreshed = false } = {}) {
    const item = ITEM_DEFS[itemId];
    if (!item) return;
    const targets = slot === null ? [0, 1] : [slot];
    for (const index of targets) {
      const side = this.sides[index];
      if (!side?.pickup) continue;
      side.pickupIcon.textContent = item.icon;
      side.pickupIcon.style.color = item.color;
      side.pickupLabel.textContent = source === 'quiz' ? '答对获得' : refreshed ? '道具已刷新' : '获得道具';
      side.pickupName.textContent = item.name;
      side.pickup.dataset.source = source;
      side.pickup.hidden = false;
      side.pickup.classList.remove('is-visible');
      void side.pickup.offsetWidth;
      side.pickup.classList.add('is-visible');
      this.pickups[index] = { until: this.clock + PICKUP_DURATION };
    }
  }

  clearPickup() {
    this.pickups = [null, null];
    for (const side of this.sides) {
      if (!side.pickup) continue;
      side.pickup.hidden = true;
      side.pickup.classList.remove('is-visible');
    }
  }

  updatePickup(side, index) {
    const pickup = this.pickups[index];
    if (!pickup || pickup.until <= this.clock) {
      this.pickups[index] = null;
      side.pickup.hidden = true;
      side.pickup.classList.remove('is-visible');
      return;
    }
    side.pickup.hidden = false;
    // 最后 0.3 秒先淡出，计时结束后再隐藏。
    side.pickup.classList.toggle('is-visible', pickup.until - this.clock > 0.3);
  }

  update(race) {
    if (race.state === STATE.MENU || race.state === STATE.RESULTS || race.state === STATE.PAUSED) return;
    const standing = race.standing();
    for (const [i, side] of this.sides.entries()) {
      const kart = race.players[i];
      if (!kart || side.root.hidden) continue;
      this.updatePickup(side, i);
      this.updateSide(race, kart, side, standing);
      const rank = standing.indexOf(kart) + 1;
      if (race.state === STATE.COUNTDOWN) {
        this.showMessage(side, String(Math.max(1, Math.ceil(race.countdown - 1e-8))), '准备发车', 'countdown');
      } else if (kart.progress.finished !== null && race.state !== STATE.FINISHED) {
        this.showMessage(side, '已完赛', '等待对手冲线…', 'finish');
      } else if (race.state === STATE.FINISHED) {
        this.showMessage(side, rank === 1 ? 'CHAMPION' : 'RACE COMPLETE', rank === 1 ? '冠军' : '比赛完成', 'finish');
      } else if (this.messages[i] && this.messages[i].until > this.clock) {
        this.showMessage(side, this.messages[i].main, this.messages[i].sub, 'toast');
      } else if (kart.wrongWay > 0.75) {
        this.showMessage(side, '逆向行驶', '掉头返回赛道或按复位键', 'hazard');
      } else if (kart.loc.distance > race.track.halfWidth(kart.loc.s) + 3.5) {
        this.showMessage(side, '驶离赛道', '返回道路或按复位键', 'hazard');
      } else {
        side.message.hidden = true;
      }
    }
  }

  updateSide(race, kart, side, standing) {
    const progress = kart.progress;
    const lap = Math.min(progress.laps + 1, LAPS);
    side.lap.innerHTML = pad(lap) + ' <small>/ ' + pad(LAPS) + '</small>';
    side.time.textContent = formatTime(progress.finished ?? race.time);
    side.lapTime.textContent = formatTime(progress.finished !== null ? progress.lapTimes.at(-1)
      : progress.lapStart === null ? 0 : race.time - progress.lapStart);
    side.best.textContent = formatTime(progress.best);
    const rank = standing.indexOf(kart) + 1;
    side.rank.innerHTML = pad(rank) + ' <small>/ ' + pad(race.karts.length) + '</small>';
    const rankKey = standing.map((k) => k.index).join('');
    if (this.lastRank[side.index] !== rankKey) {
      this.lastRank[side.index] = rankKey;
      side.standings.innerHTML = standing.map((k, i) =>
        '<li class="' + (k.index === kart.index ? 'you' : '') + '"><span>' + pad(i + 1)
        + '</span><i style="--car-color:' + k.driver.color + '"></i><b>' + k.driver.name
        + '</b><small>' + k.driver.id + '</small></li>').join('');
    }
    const sector = !progress.started || kart.loc.s > this.track.length - 22
      ? this.track.districts[0] : this.track.district(kart.loc.s);
    if (this.lastSector[side.index] !== sector.key) {
      this.lastSector[side.index] = sector.key;
      side.zoneCn.textContent = sector.title;
      side.zoneEn.textContent = sector.label;
      side.zone.style.setProperty('--zone-color', sector.color);
    }
    const speed = Math.round(kart.speed * 3.6);
    const activeBoost = kart.boost > 0;
    const level = boostLevel(kart.charge);
    side.speed.textContent = pad(speed, 3);
    side.speedFill.style.transform = 'scaleX(' + clamp(speed / 144, 0, 1) + ')';
    side.energyFill.style.transform = 'scaleX(' + (activeBoost ? kart.boost / kart.boostLength : kart.charge / 2.2) + ')';
    side.panel.classList.toggle('boosting', activeBoost);
    side.panel.classList.toggle('slowed', kart.slow > 0);
    side.panel.classList.toggle('shielded', kart.shield > 0);
    side.panel.classList.toggle('emp', kart.emp > 0);
    side.panel.classList.toggle('chassis', kart.handling > 0);
    side.panel.classList.toggle('hooked', kart.hook > 0);
    side.panel.classList.toggle('spinning', kart.spin > 0);
    side.item.classList.toggle('has-item', Boolean(kart.item));
    const item = kart.item ? ITEM_DEFS[kart.item] : null;
    const itemsOn = race.itemSettings?.enabled !== false;
    side.item.classList.toggle('is-off', !itemsOn);
    side.itemName.textContent = !itemsOn ? '道具关闭' : (item?.name ?? '暂无道具');
    side.itemIcon.textContent = !itemsOn ? '—' : (item?.icon ?? '?');
    side.itemIcon.style.color = itemsOn ? (item?.color ?? '') : '';
    side.drive.textContent = kart.spin > 0 ? '失控 ' + kart.spin.toFixed(1) + 's'
      : kart.emp > 0 ? '电磁干扰 ' + kart.emp.toFixed(1) + 's'
        : kart.slow > 0 ? '干扰 ' + kart.slow.toFixed(1) + 's'
          : kart.hook > 0 ? '尾流 ' + kart.hook.toFixed(1) + 's'
            : kart.handling > 0 ? '磁轨 ' + kart.handling.toFixed(1) + 's'
              : kart.shield > 0 ? '护盾 ' + kart.shield.toFixed(1) + 's'
                : activeBoost ? '脉冲加速' : kart.forward < -0.25 ? '倒车' : kart.drift ? '漂移中' : '前进';
    side.energy.textContent = activeBoost ? kart.boost.toFixed(1) + ' s' : level ? 'LEVEL ' + level : '—';
    this.maps[side.index].draw(race.karts, kart.index);
  }

  showMessage(side, main, sub, style) {
    side.message.hidden = false;
    side.message.dataset.style = style;
    side.main.textContent = main;
    side.sub.textContent = sub;
  }

  results(race, record) {
    const node = this.node;
    const standing = race.standing();
    const humans = race.players;
    const duo = humans.length > 1;
    const first = humans[0];
    const second = humans[1];
    const rank = standing.indexOf(first) + 1;
    node['result-title'].textContent = duo
      ? (rank < standing.indexOf(second) + 1 ? '玩家一获胜' : '玩家二获胜')
      : rank === 1 ? '零号街区冠军' : '比赛完成';
    node['result-label'].textContent = duo ? 'LOCAL VERSUS' : rank === 1 ? 'CHAMPION' : 'RACE COMPLETE';
    node['result-rank'].textContent = pad(rank) + ' / ' + pad(race.karts.length);
    node['result-time'].textContent = formatTime(first.progress.finished);
    node['result-lap'].textContent = formatTime(first.progress.best);
    node['result-drifts'].textContent = first.stats.drifts + ' 次';
    node['result-drift-time'].textContent = first.stats.driftTime.toFixed(1) + ' s';
    node['result-boosts'].textContent = first.stats.boosts + ' 次';
    node['result-record'].textContent = duo ? '双人不计记录' : formatTime(record.time);
    const summary = node['duo-summary'];
    summary.hidden = !duo;
    if (duo) {
      summary.innerHTML = humans.map((kart) => {
        const place = standing.indexOf(kart) + 1;
        return '<div class="duo-row"><span>P' + (kart.index + 1) + ' · ' + kart.driver.name + '</span>'
          + '<b>' + pad(place) + '</b><small>' + formatTime(kart.progress.finished) + '</small></div>';
      }).join('');
    }
    node['results-list'].innerHTML = standing.map((row, i) => {
      const time = row.progress.finished;
      return '<tr class="' + (row.human ? 'you' : '') + '"><td>' + (time === null ? '—' : pad(i + 1))
        + '</td><td><i style="--car-color:' + row.driver.color + '"></i>' + row.driver.name
        + '</td><td>' + formatTime(time) + '</td><td>' + (time === null ? '未完赛' : '已完赛') + '</td></tr>';
    }).join('');
  }
}
