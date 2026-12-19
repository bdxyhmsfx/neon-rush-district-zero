import { DRIVE, DRIVERS, LAPS } from '../config.js';
import { Track } from '../track/Track.js';
import { AIController } from '../vehicles/AIController.js';
import { COAST, drive, resetMotion, settleDrift } from '../vehicles/physics.js';
import { createProgress, rankKarts, updateProgress } from './progress.js';
import { pushOut, railContact } from './contacts.js';
import { BOX_RESPAWN, createItemBoxes, resetItemBoxes, updateItemBoxes as tickItemBoxes } from '../items/boxes.js';
import { ITEM_DEFS, itemPower, normalizeItemSettings, weightedItemId } from '../items/items.js';

export const STATE = Object.freeze({
  MENU: 'menu', COUNTDOWN: 'countdown', RACING: 'racing',
  PAUSED: 'paused', FINISHED: 'finished', RESULTS: 'results',
});

export const MODE = Object.freeze({ SOLO: 'solo', DUO: 'duo' });

export class Race {
  constructor(track = new Track(), emit = () => {}, { mode = MODE.SOLO, itemSettings = null, wordQuiz = false } = {}) {
    this.track = track;
    this.emit = emit;
    this.mode = mode;
    this.itemSettings = normalizeItemSettings(itemSettings ?? {});
    this.wordQuiz = Boolean(wordQuiz);
    const propStations = track.course.roadsideProps === false ? [] : [9, 22, 34, 108, track.length - 16];
    this.obstacles = propStations.flatMap((s) =>
      [-1, 1].map((side) => ({ ...track.pose(s, side * (track.halfWidth(s) + 2.3)), radius: 0.95 })));
    this.random = Math.random;
    this.itemBoxes = createItemBoxes(track);
    this.mines = [];
    this.mineSerial = 0;
    this.menu();
  }

  setWordQuiz(enabled) {
    this.wordQuiz = Boolean(enabled);
    if (!this.wordQuiz) for (const kart of this.karts) kart.quiz = null;
  }

  setItemSettings(settings) {
    this.itemSettings = normalizeItemSettings(settings ?? {});
    if (!this.itemSettings.enabled) for (const kart of this.karts) kart.quiz = null;
    for (const kart of this.karts) {
      if (!this.itemSettings.enabled || this.itemSettings.disabled[kart.item]) kart.item = null;
    }
    if (!this.itemSettings.enabled) this.mines = [];
  }

  prepare() {
    this.time = 0;
    this.countdown = 3;
    this.finishWait = 0;
    resetItemBoxes(this.itemBoxes);
    this.mines = [];
    this.mineSerial = 0;
    this.humanCount = this.mode === MODE.DUO ? 2 : 1;
    this.karts = DRIVERS.map((driver, index) => {
      const human = index < this.humanCount;
      // 单人沿用原来的错位发车；双人让两名真人同排、AI 在前排，
      // 否则镜头会被身后的 AI 车贴住（半屏视野里尤其明显）。
      const row = index < 2 ? -7.2 : -13.4;
      const s = this.mode === MODE.DUO
        ? (index < 2 ? -13.4 : -7.2)
        : row - (index % 2) * 1.45;
      const pose = this.track.pose(s, driver.lane);
      const kart = {
        driver, index, human, progress: createProgress(s),
        stats: { drifts: 0, driftTime: 0, boosts: 0, items: 0 },
        ai: !human && driver.ai ? new AIController(driver.ai) : null,
        wrongWay: 0,
      };
      resetMotion(kart, pose);
      kart.resetFlash = 0;
      kart.item = null;
      kart.pickupRow = null;
      kart.quiz = null;
      kart.itemAge = 0;
      kart.slow = 0;
      kart.slowFactor = 1;
      kart.loc = this.track.project(kart.x, kart.z, pose.index);
      return kart;
    });
    this.players = this.karts.slice(0, this.humanCount);
    this.player = this.karts[0];
    this.controls = this.karts.map(() => COAST);
  }

  setState(state) {
    this.state = state;
    this.emit('state', state);
  }

  menu() {
    this.prepare();
    this.setState(STATE.MENU);
  }

  start(mode = this.mode) {
    this.mode = mode;
    this.prepare();
    this.setState(STATE.COUNTDOWN);
    this.emit('count', 3);
  }

  pause() {
    if (this.state !== STATE.COUNTDOWN && this.state !== STATE.RACING && this.state !== STATE.FINISHED) return;
    this.resumeState = this.state;
    this.setState(STATE.PAUSED);
  }

  resume() {
    if (this.state === STATE.PAUSED) this.setState(this.resumeState);
  }

  results() {
    if (this.state === STATE.FINISHED) this.setState(STATE.RESULTS);
  }

  reset(kart) {
    let pose = this.track.pose(kart.progress.safe);
    for (const lane of [0, -3.2, 3.2]) {
      pose = this.track.pose(kart.progress.safe, lane);
      if (this.karts.every((other) => other === kart || Math.hypot(pose.x - other.x, pose.z - other.z) > 3.1)) break;
    }
    resetMotion(kart, pose);
    kart.loc = this.track.project(kart.x, kart.z, pose.index);
    kart.wrongWay = 0;
    this.emit('reset', kart);
  }

  step(dt, input = COAST) {
    if (this.state === STATE.COUNTDOWN) {
      const previous = Math.ceil(this.countdown - 1e-8);
      this.countdown = Math.max(0, this.countdown - dt);
      const current = Math.ceil(this.countdown - 1e-8);
      if (previous !== current) this.emit(current > 0 ? 'count' : 'go', current);
      if (current <= 0) {
        this.countdown = 0;
        this.setState(STATE.RACING);
      }
      return;
    }
    if (this.state !== STATE.RACING && this.state !== STATE.FINISHED) return;
    const inputs = Array.isArray(input) ? input : [input];
    const tickStart = this.time;
    for (const kart of this.karts) {
      const humanInput = inputs[this.players.indexOf(kart)] ?? COAST;
      this.controls[kart.index] = kart.progress.finished !== null ? COAST
        : (kart.ai ? kart.ai.control(kart, this.karts, this.track, dt) : humanInput);
      // 道具键是一次性动作：按下当帧生效，避免长按连续触发。
      if (this.controls[kart.index].item) this.useItem(kart);
    }
    this.updateItemStatus();
    for (const kart of this.karts) {
      const finished = kart.progress.finished !== null;
      const control = this.controls[kart.index];
      if (control.reset && kart.resetFlash === 0 && !finished) this.reset(kart);
      if (finished) {
        kart.vx *= Math.exp(-2.6 * dt);
        kart.vz *= Math.exp(-2.6 * dt);
        kart.forward *= Math.exp(-2.6 * dt);
      }
      drive(kart, control, dt, !finished && kart.resetFlash === 0);
      kart.loc = this.track.project(kart.x, kart.z, kart.loc.index);
    }
    this.collide();
    this.updateItemBoxes(dt);
    this.updateMines(dt);
    for (const kart of this.karts) {
      if (!kart.ai || !kart.item || kart.progress.finished !== null) continue;
      kart.itemAge += dt;
      if (kart.itemAge >= 1.2) this.useItem(kart);
    }
    const newFinishes = [];
    for (const kart of this.karts) {
      kart.loc = this.track.project(kart.x, kart.z, kart.loc.index);
      if (kart.progress.finished !== null) continue;
      if (kart.loc.distance > 21 || kart.stuck > 2.65) {
        this.reset(kart);
        continue;
      }
      const level = settleDrift(kart, this.controls[kart.index], dt, !kart.loc.onRoad || kart.scraped);
      if (level) this.emit('boost', { kart, level });
      const velocityAlongTrack = kart.vx * kart.loc.fx + kart.vz * kart.loc.fz;
      kart.wrongWay = velocityAlongTrack < -2 && kart.loc.onRoad ? kart.wrongWay + dt : 0;
      const event = updateProgress(kart, this.track, tickStart, dt);
      if (event?.type === 'lap' && kart.human) {
        this.emit('lap', { kart, lap: event.lap, slot: this.players.indexOf(kart) });
      }
      if (event?.type === 'finish') newFinishes.push({ kart, time: event.time });
    }
    this.time += dt;
    // 插值后的冲线时刻决定同一物理帧内的排序。
    newFinishes.sort((a, b) => a.time - b.time || a.kart.index - b.kart.index);
    for (const { kart } of newFinishes) {
      kart.drift = false;
      kart.boost = 0;
      if (!kart.human) continue;
      this.emit('finish', {
        kart, rank: this.standing().indexOf(kart) + 1, slot: this.players.indexOf(kart),
      });
    }
    // 双人必须等两名真人都完赛；P1 先冲线时比赛继续，P2 还能跑完。
    if (this.state === STATE.RACING
        && this.players.every((kart) => kart.progress.finished !== null)) {
      this.setState(STATE.FINISHED);
    }
    if (this.state === STATE.FINISHED) {
      this.finishWait += dt;
      const all = this.karts.every((kart) => kart.progress.finished !== null);
      const wait = (this.mode === MODE.DUO ? 8 : 20) * Math.max(1, this.track.length / 900);
      // 道具干扰可能让末车在终点前几米被结算截断。仅双人模式末段给予有限补时。
      const finalStraight = this.mode === MODE.DUO && this.finishWait >= wait && this.karts.some(kart =>
        !kart.human && kart.progress.laps === LAPS - 1 && kart.progress.next === 0);
      const deadline = wait + (finalStraight ? 8 : 0);
      if ((this.finishWait > 2.5 && all) || this.finishWait >= deadline) this.results();
    }
  }

  collide() {
    const active = this.karts.filter((kart) => kart.progress.finished === null);
    for (const [index, kart] of active.entries()) {
      let hit = railContact(kart, this.track);
      for (const obstacle of this.obstacles) {
        hit = pushOut(kart, obstacle, DRIVE.radius + obstacle.radius, true) || hit;
      }
      for (let i = index + 1; i < active.length; i++) {
        if (pushOut(kart, active[i], DRIVE.radius * 2)) {
          hit = true;
          this.notifyHit(active[i]);
        }
      }
      if (hit) this.notifyHit(kart);
    }
  }

  updateItemBoxes(dt) {
    if (!this.itemSettings.enabled) return;
    tickItemBoxes(this.itemBoxes, dt);
    const rank = this.standing();
    for (const kart of this.karts) {
      if (kart.progress.finished !== null) continue;
      if (kart.quiz) continue;
      // 同排箱子的拾取范围会重叠。离开这排之后才允许下一次拾取。
      if (kart.pickupRow !== null) {
        if (this.itemBoxes.some(box => box.row === kart.pickupRow
          && Math.abs(this.track.signedDistance(kart.loc.s, box.s)) < box.radius + 1)) continue;
        kart.pickupRow = null;
      }
      let closest = null;
      let distance = Infinity;
      for (const box of this.itemBoxes) {
        if (box.cooldown > 0) continue;
        const gap = Math.hypot(kart.x - box.x, kart.z - box.z);
        if (gap < distance && gap <= box.radius * box.scale + 0.55) {
          closest = box;
          distance = gap;
        }
      }
      if (closest) {
        const box = closest;
        const rankIndex = rank.indexOf(kart) + 1;
        kart.pickupRow = box.row;
        box.cooldown = BOX_RESPAWN;
        if (this.wordQuiz && kart.human) {
          // 先记下排名，等答题结果再决定发不发道具。
          kart.quiz = { rank: rankIndex, box };
          this.emit('itemQuiz', { kart, box, slot: this.players.indexOf(kart) });
          continue;
        }
        this.awardItem(kart, rankIndex, box);
      }
    }
  }

  awardItem(kart, rankIndex, box = null, source = 'box') {
    const item = weightedItemId(rankIndex, this.itemSettings, this.random);
    if (!item) return null;
    const refreshed = Boolean(kart.item);
    // 已有道具也覆盖，等于用新道具刷新旧道具。
    kart.item = item;
    kart.itemAge = 0;
    this.emit('itemPickup', {
      kart, item, box, slot: this.players.indexOf(kart), refreshed, source,
    });
    return item;
  }

  resolveQuiz(kart, correct) {
    if (!kart?.quiz) return null;
    const { rank, box } = kart.quiz;
    kart.quiz = null;
    const item = correct ? this.awardItem(kart, rank, box, 'quiz') : null;
    this.emit('itemQuizResult', {
      kart, item, correct: Boolean(item), slot: this.players.indexOf(kart),
    });
    return item;
  }

  useItem(kart) {
    if (!kart?.item || kart.quiz || kart.progress.finished !== null) return null;
    // 电磁干扰期间按键不生效，道具保留在槽里。
    if (kart.emp > 0) return null;
    const id = kart.item;
    const definition = ITEM_DEFS[id];
    if (!definition) {
      kart.item = null;
      return null;
    }
    const result = definition.use({
      kart, karts: this.karts, random: this.random, track: this.track, race: this,
      power: itemPower(this.itemSettings, id),
    });
    // 飞镖/钩索没有前方目标时保持槽内道具，避免空放。
    if (!result || (result.target === null && (id === 'emp' || id === 'hook'))) return null;
    kart.item = null;
    kart.itemAge = 0;
    kart.stats.items++;
    this.emit('itemUse', { kart, item: id, result, slot: this.players.indexOf(kart) });
    return id;
  }

  // 尾流每帧检查目标是否还在前方；目标冲线、被拉开 35 m 或超车后立即断线。
  updateItemStatus() {
    for (const kart of this.karts) {
      if (!(kart.hook > 0)) {
        kart.draft = 1;
        kart.drag = 1;
        continue;
      }
      const target = this.karts[kart.hookTarget];
      const gap = target ? target.progress.verified - kart.progress.verified : -1;
      if (!target || target.progress.finished !== null || gap <= 0 || gap > ITEM_DEFS.hook.window.range) {
        kart.hook = 0;
        kart.hookTarget = -1;
        kart.draft = 1;
        kart.drag = 1;
        continue;
      }
      kart.draft = ITEM_DEFS.hook.window.acceleration;
      kart.drag = ITEM_DEFS.hook.window.drag;
    }
  }

  updateMines(dt) {
    if (this.mines.length === 0) return;
    for (const mine of this.mines) {
      mine.age += dt;
      if (mine.age < mine.armed) continue;
      for (const kart of this.karts) {
        if (kart.index === mine.owner || kart.progress.finished !== null) continue;
        if (Math.hypot(kart.x - mine.x, kart.z - mine.z) > mine.radius) continue;
        if (kart.shield > 0) {
          kart.shield = 0;
          this.emit('itemBlocked', { kart, item: 'mine' });
        } else {
          const duration = mine.duration ?? ITEM_DEFS.mine.window.duration;
          kart.spin = duration;
          kart.slow = Math.max(kart.slow, duration);
          kart.slowFactor = Math.min(kart.slowFactor, mine.factor ?? ITEM_DEFS.mine.window.factor);
          kart.slowSource = mine.owner;
          this.emit('mineHit', { kart, mine, slot: this.players.indexOf(kart) });
        }
        mine.dead = true;
        break;
      }
    }
    this.mines = this.mines.filter((mine) => !mine.dead && mine.age < mine.life);
  }

  notifyHit(kart) {
    if (kart.impact > 0) return;
    kart.impact = 0.24;
    this.emit('impact', kart);
  }

  standing() {
    return rankKarts(this.karts, this.track.gates.length);
  }
}
