import './styles/main.css';
import { STEP } from './config.js';
import { clamp } from './core/math.js';
import { Input } from './core/Input.js';
import { bindKey, resetKeymap } from './core/keymap.js';
import { loadCourse, loadKeymap, loadRecord, loadSettings, saveCourse, saveKeymap, saveRecord, saveSettings } from './core/preferences.js';
import { MODE, Race, STATE } from './race/Race.js';
import { COURSES, Track } from './track/Track.js';
import { Graphics } from './render/Graphics.js';
import { Audio } from './audio/Audio.js';
import { bgmForCourse } from './audio/bgmAssets.js';
import { UI } from './ui/UI.js';
import { COAST, boostLevel, resetMotion } from './vehicles/physics.js';
import { createQuizQuestion } from './modes/quiz/index.js';
import { normalizeMathLevel, normalizeQuizSubject, normalizeWordLevel } from './modes/quiz/options.js';
import { AIController, DEMO_PROFILE } from './vehicles/AIController.js';

class Game {
  constructor() {
    this.settings = loadSettings();
    const linkedMap = new URLSearchParams(location.search).get('map');
    const mapId = [location.hash.slice(1), linkedMap, loadCourse(), 'neon'].find((id) => Object.hasOwn(COURSES, id));
    this.record = loadRecord(mapId);
    this.keymap = loadKeymap();
    this.mode = MODE.SOLO;
    this.race = new Race(new Track(COURSES[mapId]), (event, value) => this.event(event, value), {
      mode: this.mode, itemSettings: this.settings, wordQuiz: this.settings.wordQuiz,
    });
    this.canvas = document.getElementById('view');
    this.audio = new Audio(this.settings, bgmForCourse(mapId));
    this.ui = new UI(this.race.track, (action) => this.action(action), (key) => this.applySetting(key),
      this.settings, { keymap: this.keymap, onBind: (player, action) => this.beginBind(player, action) });
    const assetWarning = document.getElementById('campus-asset-warning');
    this.graphics = new Graphics(this.canvas, this.race, this.settings, (state, kind) => {
      if (kind === 'landscape') this.canvas.dataset.campusLandscape = state;
      else if (kind === 'library') this.canvas.dataset.campusLibrary = state;
      else {
        this.canvas.dataset.campusAsset = state;
        assetWarning.hidden = state !== 'error';
      }
      this.dirty = true;
    });
    this.input = new Input({
      keymap: this.keymap,
      driving: () => [STATE.COUNTDOWN, STATE.RACING].includes(this.race.state),
      onPause: () => this.togglePause(),
      onHide: () => this.race.pause(),
      onMute: () => this.action('mute'),
    });
    this.input.setPlayers(this.race.humanCount);
    this.previous = performance.now();
    this.accumulator = 0;
    this.rendered = 0;
    this.manual = false;
    this.dirty = true;
    this.chargeLevels = [0, 0];
    this.quizQueue = [];
    this.quizSlots = new Set();
    this.activeQuizzes = new Map();
    this.raf = (now) => this.frame(now);
    this.ui.state(this.race, this.record);
    this.ui.setWordMode(this.settings.wordQuiz);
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

  setCourse(mapId) {
    if (this.race.state !== STATE.MENU || this.race.track.course.id === mapId || !Object.hasOwn(COURSES, mapId)) return;
    const race = new Race(new Track(COURSES[mapId]), undefined, {
      mode: this.mode, itemSettings: this.settings, wordQuiz: this.settings.wordQuiz,
    });
    this.graphics.setCourse(race);
    race.emit = (event, value) => this.event(event, value);
    this.race = race;
    this.record = loadRecord(mapId);
    this.ui.setTrack(race.track);
    this.audio.setTrack(bgmForCourse(mapId));
    this.event('state', race.state);
    saveCourse(mapId);
    if (new URLSearchParams(location.search).has('map') || Object.hasOwn(COURSES, location.hash.slice(1))) {
      const url = new URL(location.href);
      url.hash = mapId;
      history.replaceState(null, '', url);
    }
  }

  applySetting(key) {
    saveSettings(this.settings);
    this.ui.updateSettings();
    this.audio.apply();
    if (key === 'items') this.race.setItemSettings(this.settings);
    if (key === 'quality' || key === 'bloom') {
      this.graphics.applySettings(this.settings);
      this.graphics.setMode(this.race);
    }
    this.dirty = true;
  }

  beginBind(player, action) {
    this.input.captureNext((code) => {
      if (code === null) {
        this.ui.cancelBind();
        return;
      }
      const result = bindKey(this.keymap, player, action, code);
      if (result.error) {
        this.ui.setKeymap(this.keymap);
        this.ui.setBindingHint(result.error);
        return;
      }
      this.keymap = result.keymap;
      saveKeymap(this.keymap);
      this.input.setKeymap(this.keymap);
      this.ui.setKeymap(this.keymap);
    });
  }

  setMode(mode) {
    this.mode = mode;
    this.race.mode = mode;
    this.ui.setModeSelection(mode);
    if (this.race.state === STATE.MENU) {
      this.race.prepare();
      // 重排发车格后同步首页文案，避免“本地双人”还显示着单人最快纪录。
      this.ui.state(this.race, this.record);
    }
    // 主菜单暂停刷新，切换模式后必须手动标脏才会重绘左右分屏预览。
    this.dirty = true;
  }

  action(action) {
    this.audio.unlock();
    this.audio.play('click');
    if (action.startsWith('map-')) {
      this.setCourse(action.slice(4));
      return;
    }
    switch (action) {
      case 'start':
      case 'restart':
        this.ui.closeDialog();
        this.cancelQuizzes();
        this.race.start(this.mode);
        this.canvas.focus();
        break;
      case 'resume':
        this.race.resume();
        this.canvas.focus();
        break;
      case 'menu': this.race.menu(); break;
      case 'mode-solo': this.setMode(MODE.SOLO); break;
      case 'mode-duo': this.setMode(MODE.DUO); break;
      case 'toggle-word':
        this.settings.wordQuiz = !this.settings.wordQuiz;
        saveSettings(this.settings);
        this.race.setWordQuiz(this.settings.wordQuiz);
        if (!this.settings.wordQuiz) this.cancelQuizzes();
        this.ui.updateWordMode();
        this.dirty = true;
        break;
      case 'quiz-subject-word':
      case 'quiz-subject-math':
        this.setQuizSetting({ subject: action.slice('quiz-subject-'.length) });
        break;
      case 'quiz-word-level-4':
      case 'quiz-word-level-6':
        this.setQuizSetting({ subject: 'word', wordLevel: Number(action.slice('quiz-word-level-'.length)) });
        break;
      case 'quiz-math-level-primary':
      case 'quiz-math-level-middle':
      case 'quiz-math-level-high':
      case 'quiz-math-level-university':
        this.setQuizSetting({ subject: 'math', mathLevel: action.slice('quiz-math-level-'.length) });
        break;
      case 'reset-keys':
        this.keymap = resetKeymap(this.keymap, 'p1');
        this.keymap = resetKeymap(this.keymap, 'p2');
        saveKeymap(this.keymap);
        this.input.setKeymap(this.keymap);
        this.ui.setKeymap(this.keymap);
        break;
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

  setQuizSetting({ subject = null, wordLevel = null, mathLevel = null }) {
    const nextSubject = normalizeQuizSubject(subject ?? this.settings.quizSubject, this.settings.quizSubject);
    const nextWordLevel = normalizeWordLevel(wordLevel ?? this.settings.wordLevel, this.settings.wordLevel);
    const nextMathLevel = normalizeMathLevel(mathLevel ?? this.settings.mathLevel, this.settings.mathLevel);
    const changed = nextSubject !== this.settings.quizSubject || nextWordLevel !== this.settings.wordLevel
      || nextMathLevel !== this.settings.mathLevel;
    if (!changed) return;
    // 难度/学科与正在进行的题目不一致时，作废旧题，避免用新设置回答旧题。
    this.cancelQuizzes();
    this.settings.quizSubject = nextSubject;
    this.settings.wordLevel = nextWordLevel;
    this.settings.mathLevel = nextMathLevel;
    saveSettings(this.settings);
    this.ui.updateWordMode();
    this.dirty = true;
  }

  togglePause() {
    if (this.input?.capturing) {
      this.input.capture = null;
      this.ui.cancelBind();
      return true;
    }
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

  showNextQuiz(slot = null) {
    if (slot === null) {
      for (let index = 0; index < this.race.humanCount; index++) this.showNextQuiz(index);
      return;
    }
    if (this.activeQuizzes.has(slot)) return;
    while (this.quizQueue.length) {
      const queueIndex = this.quizQueue.findIndex((entry) => this.slotOf(entry.kart) === slot);
      if (queueIndex < 0) return;
      const [entry] = this.quizQueue.splice(queueIndex, 1);
      if (!entry.kart.quiz || slot < 0 || this.race.state !== STATE.RACING) {
        if (entry.kart.quiz) this.race.resolveQuiz(entry.kart, false);
        continue;
      }
      this.activeQuizzes.set(slot, entry);
      this.quizSlots.add(slot);
      const subject = this.settings.quizSubject;
      entry.subject = subject;
      const question = createQuizQuestion(this.race.random, {
        subject,
        wordLevel: this.settings.wordLevel,
        mathLevel: this.settings.mathLevel,
      });
      this.ui.showWordQuiz({
        question,
        slot,
        seconds: 10,
        onAnswer: (correct) => this.answerQuiz(entry, correct),
      });
      return;
    }
  }

  answerQuiz(entry, correct) {
    const slot = this.slotOf(entry.kart);
    if (this.activeQuizzes.get(slot) !== entry) return;
    this.activeQuizzes.delete(slot);
    this.quizSlots.delete(slot);
    const item = this.race.resolveQuiz(entry.kart, correct);
    const prefix = entry.subject === 'math' ? 'MATH' : 'WORD';
    if (correct) {
      // 答对奖励由顶部的半透明拾取提示接管；没有可用道具时才回退到文字提示。
      if (!item) this.ui.announce(prefix + ' CLEAR', '答对 · 没有可用道具', 0.9, slot);
    } else {
      this.ui.announce(prefix + ' MISS', item ? '答错 · 保留原道具' : '答错 · 没有道具', 0.9, slot);
    }
    this.showNextQuiz(slot);
  }

  cancelQuizzes() {
    const active = [...this.activeQuizzes.values()];
    this.activeQuizzes.clear();
    this.quizQueue = [];
    this.quizSlots.clear();
    this.ui?.hideWordQuiz();
    for (const entry of active) if (entry.kart?.quiz) this.race.resolveQuiz(entry.kart, false);
  }

  slotOf(kart) {
    return this.race.players.indexOf(kart);
  }

  panOf(slot) {
    return slot === 1 ? 0.45 : slot === 0 ? -0.45 : 0;
  }

  event(type, value) {
    if (!this.ui) return;
    switch (type) {
      case 'state':
        this.dirty = true;
        this.audio.setPaused(value === STATE.PAUSED);
        if (value !== STATE.RACING) {
          this.input?.clear();
          this.cancelQuizzes();
        }
        this.input?.setPlayers(this.race.humanCount);
        if (value === STATE.COUNTDOWN || value === STATE.MENU) {
          this.graphics.effects.clear();
          this.graphics.itemFx.clear();
          this.chargeLevels = [0, 0];
          document.body.dataset.boost = 'false';
        }
        if (value === STATE.PAUSED || value === STATE.RESULTS) this.audio.update(this.race.players, false);
        this.graphics.setMode(this.race);
        this.ui.state(this.race, this.record);
        if (value === STATE.PAUSED) document.querySelector('[data-action="resume"]').focus();
        if (value === STATE.RESULTS) document.querySelector('#results [data-action="restart"]').focus();
        break;
      case 'count': this.audio.play('count'); break;
      case 'go':
        this.audio.play('go');
        this.ui.announce('GO!', '开始比赛', 0.9);
        break;
      case 'boost': {
        const slot = this.slotOf(value.kart);
        if (slot >= 0) {
          this.audio.play('boost', value.level, this.panOf(slot));
          this.ui.announce('ENERGY BOOST', '脉冲加速 · LEVEL ' + value.level, 1.1, slot);
        }
        break;
      }
      case 'lap':
        if (value.lap === 3) {
          this.ui.announce('FINAL LAP', '最后一圈', 1.45, this.slotOf(value.kart));
        }
        break;
      case 'itemQuiz':
        this.quizQueue.push(value);
        this.showNextQuiz(this.slotOf(value.kart));
        break;
      case 'itemPickup': {
        const slot = this.slotOf(value.kart);
        this.audio.play('pickup', 1, this.panOf(slot));
        if (slot >= 0) {
          this.ui.pickup(value.item, slot, { source: value.source, refreshed: value.refreshed });
        }
        break;
      }
      case 'itemUse': {
        const slot = this.slotOf(value.kart);
        const result = value.result;
        if (result?.blocked) {
          const targetSlot = this.slotOf(result.target);
          this.graphics.itemFx.trigger('block', result.target, result);
          this.audio.play('shield', 1, this.panOf(targetSlot));
          this.graphics.effects.burst(result.target, 'shield');
          if (targetSlot >= 0) {
            this.graphics.jolt(targetSlot, 0.55);
            this.ui.announce('SHIELD BLOCK', '折纸护盾抵消', 0.8, targetSlot);
          }
          break;
        }
        this.graphics.itemFx.trigger(value.item, value.kart, result);
        if (value.item === 'boost') {
          this.audio.play('boost', 2, this.panOf(slot));
          this.graphics.effects.burst(value.kart, 'boost');
          if (slot >= 0) this.ui.announce('ITEM BOOST', '脉冲加速', 0.7, slot);
        } else if (value.item === 'slow') {
          this.audio.play('item', 1, this.panOf(slot));
          const targetSlot = result?.target ? this.slotOf(result.target) : -1;
          if (result?.target) this.graphics.effects.burst(result.target, 'slow');
          if (targetSlot >= 0) {
            this.graphics.jolt(targetSlot, 0.45);
            this.ui.announce('SLOW PULSE', '干扰脉冲 · 减速', 0.8, targetSlot);
          }
        } else if (value.item === 'emp') {
          this.audio.play('emp', 1, this.panOf(slot));
          if (result?.target) {
            const targetSlot = this.slotOf(result.target);
            this.graphics.effects.burst(result.target, 'emp');
            this.graphics.jolt(slot, 0.28);
            if (targetSlot >= 0) {
              this.graphics.jolt(targetSlot, 0.7);
              this.ui.announce('EMP LOCK', '电磁飞镖 · 禁漂', 0.9, targetSlot);
            }
          }
        } else if (value.item === 'mine') {
          this.audio.play('mine', 1, this.panOf(slot));
          if (slot >= 0) this.ui.announce('MINE', '碎纸地雷已布置', 0.7, slot);
        } else if (value.item === 'shield') {
          this.audio.play('shield', 1, this.panOf(slot));
          if (slot >= 0) this.ui.announce('SHIELD', '折纸护盾', 0.7, slot);
        } else if (value.item === 'chassis') {
          this.audio.play('item', 1, this.panOf(slot));
          if (slot >= 0) this.ui.announce('MAG CHASSIS', '磁轨底盘 · 抓地提升', 0.7, slot);
        } else if (value.item === 'hook') {
          this.audio.play('item', 1, this.panOf(slot));
          if (slot >= 0) this.ui.announce('SLIPSTREAM', '尾流钩索', 0.7, slot);
        }
        break;
      }
      case 'mineHit': {
        const slot = this.slotOf(value.kart);
        this.audio.play('mine', 1, this.panOf(slot));
        this.graphics.effects.burst(value.kart, 'mine');
        if (slot >= 0) {
          this.graphics.jolt(slot, 1);
          this.ui.announce('SPIN OUT', '碎纸地雷 · 失控', 0.8, slot);
        }
        break;
      }
      case 'itemBlocked':
        this.audio.play('shield', 1, this.panOf(this.slotOf(value.kart)));
        this.graphics.effects.burst(value.kart, 'shield');
        this.graphics.itemFx.trigger('block', value.kart, null);
        break;
      case 'impact': {
        const slot = this.slotOf(value);
        this.graphics.effects.burst(value, 'impact');
        if (slot >= 0) {
          this.graphics.jolt(slot, 1);
          this.audio.play('impact', 1, this.panOf(slot));
        }
        break;
      }
      case 'reset': {
        const slot = this.slotOf(value);
        this.graphics.effects.burst(value, 'reset');
        if (slot >= 0) {
          this.audio.play('reset', 1, this.panOf(slot));
          this.ui.announce('RESET', '已复位到有效路段', 0.9, slot);
        }
        break;
      }
      case 'finish':
        this.audio.play('finish', 1, this.panOf(value.slot));
        this.graphics.effects.burst(value.kart, 'finish');
        // 双人成绩不写进单人纪录，避免两个人互相“刷”同一条记录。
        if (this.race.mode === MODE.SOLO && value.slot === 0) {
          this.record.time = Math.min(this.record.time ?? Infinity, value.kart.progress.finished);
          this.record.lap = Math.min(this.record.lap ?? Infinity, value.kart.progress.best);
          saveRecord(this.record, this.race.track.course.id);
        }
        break;
    }
  }

  tick() {
    if ([STATE.COUNTDOWN, STATE.RACING, STATE.FINISHED].includes(this.race.state)) this.ui.clock += STEP;
    const inputs = this.input.readAll(this.race.humanCount);
    // 答题只冻结触发者的驾驶输入；对手和比赛时间照常推进。
    for (const slot of this.quizSlots) if (inputs[slot]) inputs[slot] = COAST;
    this.race.step(STEP, inputs);
    if (this.race.state !== STATE.RACING && this.race.state !== STATE.FINISHED) return;
    this.graphics.effects.step(this.race.karts, STEP);
    for (const [slot, kart] of this.race.players.entries()) {
      const level = boostLevel(kart.charge);
      if (level > (this.chargeLevels[slot] ?? 0)) this.audio.play('charge', level, this.panOf(slot));
      this.chargeLevels[slot] = level;
    }
  }

  paint(dt, blend) {
    this.graphics.draw(this.race, dt, blend);
    this.ui.update(this.race);
    const active = this.race.state === STATE.RACING;
    this.audio.update(this.race.players, active);
    document.body.dataset.boost = String(active && this.race.players.some((kart) => kart.boost > 0));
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
    const animatedMenu = this.race.state === STATE.MENU && this.race.track.course.id !== 'pingfeng';
    if (!paused || animatedMenu || this.dirty) {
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
      fixedRandom(value = 0) { game.race.random = () => value; },
      useItem(slot = 0) {
        const result = game.race.useItem(game.race.players[slot]);
        game.paint(0, 1);
        return Boolean(result);
      },
      giveItem(slot = 0, item = 'boost') {
        const kart = game.race.players[slot];
        if (!kart) return false;
        kart.item = item;
        kart.itemAge = 0;
        game.paint(0, 1);
        return true;
      },
      itemFx() { return game.graphics.itemFx.snapshot(); },
      wordQuizAt(row = 0, slot = 0) {
        const { race } = game;
        const kart = race.players[slot];
        const box = race.itemBoxes[row * 5 + 2];
        kart.x = box.x;
        kart.z = box.z;
        kart.loc = race.track.project(kart.x, kart.z);
        race.updateItemBoxes(STEP);
        game.paint(0, 1);
        return { active: game.activeQuizzes.has(slot), quiz: Boolean(kart.quiz), box: box.id };
      },
      answerWordQuiz(index, slot = 0) {
        game.ui.chooseQuiz(slot, index);
      },
      wordQuizState() {
        return {
          enabled: Boolean(game.settings.wordQuiz),
          subject: game.settings.quizSubject,
          wordLevel: game.settings.wordLevel,
          mathLevel: game.settings.mathLevel,
          active: game.activeQuizzes.size > 0,
          slots: [...game.quizSlots],
          items: game.race.players.map((kart) => kart.item),
          questions: game.ui.quizQuestions,
        };
      },
      live() { game.manual = false; },
      artView({ map, mode = MODE.SOLO, quality = 'medium', s = null, second = null,
        aim = null, eye = null, lens = null, lane = null, rollingSpeed = null }) {
        game.manual = true;
        const loadStart = performance.now();
        if (game.race.state !== STATE.MENU) game.race.menu();
        const mapChanged = game.race.track.course.id !== map;
        game.setCourse(map);
        game.setMode(mode);
        game.settings.quality = quality;
        game.applySetting('quality');
        const { race, graphics } = game;
        if (s !== null) {
          race.start(mode);
          race.step(3);
          game.ui.messages = [null, null];
          for (const [index, kart] of race.karts.entries()) {
            const station = index === 1 && second !== null ? second : s + (index > 0 ? 5 * index : 0);
            const pose = race.track.pose(station, index === 0 && lane !== null ? lane : kart.driver.lane);
            resetMotion(kart, pose);
            kart.speed = kart.forward = rollingSpeed ?? 21;
            if (rollingSpeed !== null) {
              kart.vx = pose.fx * kart.speed;
              kart.vz = pose.fz * kart.speed;
            }
            kart.resetFlash = 0;
            kart.loc = race.track.project(kart.x, kart.z, pose.index);
          }
        }
        for (const rig of graphics.rigs) {
          rig.initialized = false;
          rig.shake = 0;
        }
        graphics.environmentTime = 2.5;
        game.paint(0, 1);
        if (aim && !graphics.duo && !graphics.post) {
          const { camera, target } = graphics.rigs[0];
          if (eye) camera.position.fromArray(eye);
          if (lens) {
            camera.fov = lens;
            camera.updateProjectionMatrix();
          }
          target.fromArray(aim);
          camera.lookAt(target);
          graphics.skyDome.position.copy(camera.position);
          graphics.renderer.render(graphics.scene, camera);
        }
        return {
          map, mode, quality, s, second, viewport: [innerWidth, innerHeight],
          placed: graphics.placement.placed.length,
          geometryCount: graphics.renderer.info.memory.geometries,
          textureCount: graphics.renderer.info.memory.textures,
          zone: race.track.district(race.player.loc.s).key,
          cameras: graphics.rigs.slice(0, graphics.duo ? 2 : 1).map(({ camera, target }) => ({
            xyz: camera.position.toArray(), target: target.toArray(),
            fov: camera.fov, near: camera.near, far: camera.far,
          })),
          loadMs: mapChanged ? performance.now() - loadStart : null,
        };
      },
      async campusAsset() {
        const building = game.graphics.campus?.teachingBuilding;
        await building?.ready;
        return building?.info ?? null;
      },
      async campusLandscape() {
        const pilot = game.graphics.campus?.pilot;
        await pilot?.ready;
        return pilot?.info ?? null;
      },
      async campusLibrary() {
        const building = game.graphics.campus?.libraryBuilding;
        await building?.ready;
        if (!building) return null;
        return { ...building.info, modelVisible: Boolean(building.model?.parent),
          fallbackVisible: building.fallback.visible };
      },
      campusFollow() {
        const { graphics } = game;
        return graphics.rigs.slice(0, graphics.duo ? 2 : 1).map(({ camera, target }) => ({
          xyz: camera.position.toArray(), target: target.toArray(), fov: camera.fov,
          clearance: graphics.campus?.libraryBuilding.cameraClearance(camera.position.toArray()) ?? null,
        }));
      },
      async artBenchmark(frames = 48) {
        const { renderer } = game.graphics;
        const { info } = renderer;
        const gl = renderer.getContext();
        const extension = gl.getExtension('WEBGL_debug_renderer_info');
        const frameTimes = [];
        const renderTimes = [];
        const automatic = info.autoReset;
        info.autoReset = false;
        let previous;
        try {
          for (let i = -8; i < frames; i++) {
            const stamp = await new Promise((resolve) => requestAnimationFrame(resolve));
            const start = performance.now();
            info.reset();
            game.paint(0, 1);
            gl.finish();
            if (i >= 0) {
              frameTimes.push(stamp - previous);
              renderTimes.push(performance.now() - start);
            }
            previous = stamp;
          }
          return {
            renderer: gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
            frameTimes, renderTimes, ...info.render, ...info.memory,
          };
        } finally {
          info.autoReset = automatic;
        }
      },
      advance(frames, useBot = false, paint = true) {
        game.manual = true;
        for (let i = 0; i < frames; i++) {
          game.race.player.ai = useBot ? bot(game.race) : null;
          if (game.race.mode === MODE.DUO && useBot && game.race.players[1]) {
            game.race.players[1].ai ??= new AIController(DEMO_PROFILE);
          }
          game.tick();
          if (i % 4 === 3 && [STATE.COUNTDOWN, STATE.RACING, STATE.FINISHED].includes(game.race.state)) {
            game.graphics.follow(game.race, STEP * 4, 1);
          }
        }
        game.race.player.ai = null;
        if (game.race.players[1]) game.race.players[1].ai = null;
        if (paint) game.paint(Math.min(frames * STEP, 0.24), 1);
      },
      musicState() {
        const element = game.audio.music;
        return {
          map: game.race.track.course.id,
          title: game.audio.track?.title ?? null,
          artist: game.audio.track?.artist ?? null,
          unlocked: game.audio.unlocked,
          paused: element?.paused ?? null,
          loop: element?.loop ?? false,
          volume: element ? Math.round(element.volume * 1000) / 1000 : null,
          currentTime: element ? Math.round(element.currentTime * 100) / 100 : null,
          duration: Number.isFinite(element?.duration) ? Math.round(element.duration * 100) / 100 : null,
          state: game.race.state,
          music: game.settings.music !== false,
          muted: game.settings.muted,
          musicVolume: game.settings.musicVolume,
        };
      },
      inspect() {
        const { race, graphics, rendered } = game;
        return {
          state: race.state, countdown: race.countdown, time: race.time, rendered,
          mode: race.mode, map: race.track.course.id, views: graphics.duo ? 2 : 1,
          gates: race.track.gates.length,
          length: race.track.length, quality: game.settings.quality, bloom: graphics.post,
          drawCalls: graphics.renderer.info.render.calls,
          buffer: [graphics.canvas.width, graphics.canvas.height], record: game.record,
          boxes: race.itemBoxes.map(({ s, cooldown }, i) => ({ s, cooldown, visible: graphics.itemBoxes.meshes[i].visible })),
          itemSettings: race.itemSettings,
          mines: race.mines.map(({ x, z, owner, age }) => ({ x, z, owner, age })),
          players: race.players.map((kart) => kart.index),
          karts: race.karts.map((kart) => ({
            id: kart.driver.id, human: kart.human, x: kart.x, z: kart.z, forward: kart.forward,
            speed: kart.speed, slip: kart.slip, steering: kart.steering, drift: kart.drift,
            item: kart.item, slow: kart.slow, boost: kart.boost, s: kart.loc.s, district: race.track.district(kart.loc.s).key,
            shield: kart.shield, emp: kart.emp, handling: kart.handling, spin: kart.spin, hook: kart.hook,
            hookTarget: kart.hookTarget, safe: kart.progress.safe, next: kart.progress.next, laps: kart.progress.laps,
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
