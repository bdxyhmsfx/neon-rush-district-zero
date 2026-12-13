// 道具定义集中在这里。每项都自带一个可展示/可修改的 window 元数据，
// 以及一个只修改 kart / race 状态的 use()；新增道具时不需要改 Race 的分支逻辑。
//
// 设计约定：
// - 负面效果先问护盾，护盾吃掉一次后失效；
// - 飞镖与钩索只找“前方最近”的对手，领先时拿到不产生效果；
// - 地雷是唯一会写进 race.mines 的实体，由 Race.updateMines() 统一判定。
export function aheadTarget(kart, karts, maxGap = 35, track = null) {
  // progress.verified 在正式比赛里可靠；起跑/测试摆位时可能是 0 或旧值，
  // 这时退回 loc.s，并用 signedDistance 处理跨起点线。
  const verifiedBase = kart.progress?.verified ?? 0;
  const base = verifiedBase > 0 ? verifiedBase : (kart.loc?.s ?? 0);
  let best = null;
  let gap = Infinity;
  for (const other of karts) {
    if (other === kart || other.progress?.finished !== null) continue;
    const otherVerified = other.progress?.verified ?? 0;
    const position = otherVerified > 0 ? otherVerified : (other.loc?.s ?? 0);
    const distance = track ? track.signedDistance(base, position) : position - base;
    if (distance > 0 && distance <= maxGap && distance < gap) {
      best = other;
      gap = distance;
    }
  }
  return best;
}

export function absorbShield(kart) {
  if (!(kart.shield > 0)) return false;
  kart.shield = 0;
  return true;
}

export const ITEM_DEFS = Object.freeze({
  boost: Object.freeze({
    id: 'boost',
    name: '脉冲加速',
    short: '加速',
    icon: '»',
    color: '#38e8ff',
    window: Object.freeze({
      duration: 2.4,
      description: '2.4 秒内提高最高速度与加速度',
    }),
    use({ kart, power = 1 }) {
      const duration = this.window.duration * power;
      kart.boostLength = Math.max(kart.boostLength, duration);
      kart.boost = Math.max(kart.boost, duration);
      return { effect: 'boost', duration };
    },
  }),

  slow: Object.freeze({
    id: 'slow',
    name: '干扰脉冲',
    short: '减速',
    icon: '!',
    color: '#ff4d8d',
    window: Object.freeze({
      duration: 2.6,
      factor: 0.46,
      description: '随机让一名对手在 2.6 秒内减速到 46%',
    }),
    use({ kart, karts, random = Math.random, power = 1 }) {
      const targets = karts.filter((other) => other !== kart && other.progress?.finished === null);
      if (targets.length === 0) return { effect: 'slow', target: null };
      const target = targets[Math.min(targets.length - 1, Math.floor(random() * targets.length))];
      if (absorbShield(target)) return { effect: 'slow', target, blocked: true };
      const duration = this.window.duration * power;
      const factor = power === 1 ? this.window.factor
        : Math.max(0.2, 1 - (1 - this.window.factor) * power);
      target.slow = Math.max(target.slow ?? 0, duration);
      target.slowFactor = factor;
      target.slowSource = kart.index;
      return { effect: 'slow', target, duration, factor };
    },
  }),

  emp: Object.freeze({
    id: 'emp',
    name: '电磁飞镖',
    short: '禁漂',
    icon: '↯',
    color: '#7df9ff',
    window: Object.freeze({
      duration: 2.5,
      range: 35,
      description: '锁定前方 35 m 内最近对手，2.5 秒内无法漂移与使用道具',
    }),
    use({ kart, karts, track, power = 1 }) {
      const target = aheadTarget(kart, karts, this.window.range, track);
      if (!target) return { effect: 'emp', target: null };
      if (absorbShield(target)) return { effect: 'emp', target, blocked: true };
      const duration = this.window.duration * power;
      target.emp = Math.max(target.emp ?? 0, duration);
      target.drift = false;
      target.charge = 0;
      return { effect: 'emp', target, duration };
    },
  }),

  mine: Object.freeze({
    id: 'mine',
    name: '碎纸地雷',
    short: '地雷',
    icon: '✹',
    color: '#ffd166',
    window: Object.freeze({
      duration: 1.4,
      arm: 0.6,
      life: 20,
      factor: 0.7,
      radius: 2.4,
      description: '向车后投放地雷，20 秒内首个经过的对手失控 1.4 秒',
    }),
    use({ kart, race, power = 1 }) {
      if (!race?.mines) return { effect: 'mine', target: null };
      // 每人最多一枚，新的会拆掉自己的旧雷，避免终点前堆满整条路。
      race.mines = race.mines.filter((mine) => mine.owner !== kart.index);
      const fx = Math.sin(kart.yaw);
      const fz = -Math.cos(kart.yaw);
      const duration = this.window.duration * power;
      const mine = {
        id: 'mine-' + kart.index + '-' + (race.mineSerial = (race.mineSerial ?? 0) + 1),
        owner: kart.index,
        x: kart.x - fx * 3.1,
        z: kart.z - fz * 3.1,
        s: kart.loc.s - 3.1,
        age: 0,
        armed: this.window.arm,
        life: this.window.life,
        radius: this.window.radius,
        duration,
        factor: power === 1 ? this.window.factor
          : Math.max(0.2, 1 - (1 - this.window.factor) * power),
      };
      race.mines.push(mine);
      return { effect: 'mine', mine, duration };
    },
  }),

  shield: Object.freeze({
    id: 'shield',
    name: '折纸护盾',
    short: '护盾',
    icon: '◇',
    color: '#8bffb0',
    window: Object.freeze({
      duration: 6,
      description: '6 秒内抵挡一次减速、电磁飞镖或地雷',
    }),
    use({ kart, power = 1 }) {
      const duration = this.window.duration * power;
      kart.shield = Math.max(kart.shield ?? 0, duration);
      return { effect: 'shield', duration };
    },
  }),

  chassis: Object.freeze({
    id: 'chassis',
    name: '磁轨底盘',
    short: '抓地',
    icon: '⌁',
    color: '#b58aff',
    window: Object.freeze({
      duration: 4,
      grip: 1.4,
      steering: 1.2,
      charge: 1.5,
      description: '4 秒内抓地 ×1.4、转向 ×1.2、漂移蓄能 ×1.5，极速不变',
    }),
    use({ kart, power = 1 }) {
      const duration = this.window.duration * power;
      kart.handling = Math.max(kart.handling ?? 0, duration);
      return { effect: 'chassis', duration };
    },
  }),

  hook: Object.freeze({
    id: 'hook',
    name: '尾流钩索',
    short: '尾流',
    icon: '≈',
    color: '#ff8ac8',
    window: Object.freeze({
      duration: 3,
      range: 35,
      acceleration: 1.3,
      drag: 0.9,
      description: '锁定前方 35 m 内最近对手，3 秒内加速 +30%、阻力 -10%',
    }),
    use({ kart, karts, track, power = 1 }) {
      const target = aheadTarget(kart, karts, this.window.range, track);
      if (!target) return { effect: 'hook', target: null };
      const duration = this.window.duration * power;
      kart.hook = duration;
      kart.hookTarget = target.index;
      return { effect: 'hook', target, duration };
    },
  }),
});

export const ITEM_STRENGTH = Object.freeze({
  boost: 2,
  slow: 2,
  emp: 4,
  mine: 3,
  shield: 3,
  chassis: 3,
  hook: 4,
});

export const ITEM_IDS = Object.freeze(Object.keys(ITEM_DEFS));
export const DEFAULT_ITEM = 'boost';

// 道具设置独立于效果定义：关闭某个道具、改强度，都不需要改 use()。
export const DEFAULT_ITEM_SETTINGS = Object.freeze({
  enabled: true,
  disabled: Object.freeze({}),
  strength: ITEM_STRENGTH,
});

const clampStrength = (value) => Math.max(1, Math.min(5, Number(value) || 1));

export function normalizeItemSettings(raw = {}) {
  const disabled = {};
  const strength = {};
  const sourceDisabled = raw?.disabled ?? raw?.itemsDisabled ?? {};
  const sourceStrength = raw?.strength ?? raw?.itemStrength ?? {};
  for (const id of ITEM_IDS) {
    disabled[id] = Boolean(sourceDisabled[id]);
    const value = Number(sourceStrength[id]);
    strength[id] = Number.isFinite(value) ? clampStrength(value) : ITEM_STRENGTH[id];
  }
  return {
    enabled: (raw?.enabled ?? raw?.itemsEnabled) !== false,
    disabled,
    strength,
  };
}

export function itemPower(settings, id) {
  const base = ITEM_STRENGTH[id] ?? 1;
  return (settings?.strength?.[id] ?? base) / base;
}

export function itemEnabled(settings, id) {
  return settings?.enabled !== false && !settings?.disabled?.[id];
}

// 排名越靠后，高强度道具的权重按指数放大；第一名只排除“打前面”的两件。
export function weightedItemId(rank, settings = DEFAULT_ITEM_SETTINGS, random = Math.random) {
  const eligible = ITEM_IDS.filter((id) => itemEnabled(settings, id)
    && !(rank === 1 && (id === 'emp' || id === 'hook')));
  if (eligible.length === 0) return null;
  const exponent = 1 + Math.max(0, rank - 1) * 0.35;
  const weights = eligible.map((id) => Math.pow(settings.strength?.[id] ?? ITEM_STRENGTH[id], exponent));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = random() * total;
  for (let i = 0; i < eligible.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return eligible[i];
  }
  return eligible[eligible.length - 1];
}

export function itemFor(id) {
  return ITEM_DEFS[id] ?? null;
}

// 传入可注入的 random，便于单元测试固定随机道具。
export function randomItemId(random = Math.random) {
  return ITEM_IDS[Math.min(ITEM_IDS.length - 1, Math.floor(random() * ITEM_IDS.length))];
}

export function itemLabel(id) {
  return ITEM_DEFS[id]?.name ?? '无道具';
}
