// 道具定义集中在这里。每项都自带一个可展示/可修改的 window 元数据，
// 以及一个只修改 kart 状态的 use()；新增道具时不需要改 Race 的分支。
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
    use({ kart }) {
      kart.boostLength = Math.max(kart.boostLength, this.window.duration);
      kart.boost = Math.max(kart.boost, this.window.duration);
      return { effect: 'boost', duration: this.window.duration };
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
    use({ kart, karts, random = Math.random }) {
      const targets = karts.filter((other) => other !== kart && other.progress?.finished === null);
      if (targets.length === 0) return { effect: 'slow', target: null };
      const target = targets[Math.min(targets.length - 1, Math.floor(random() * targets.length))];
      target.slow = Math.max(target.slow ?? 0, this.window.duration);
      target.slowFactor = this.window.factor;
      target.slowSource = kart.index;
      return { effect: 'slow', target, duration: this.window.duration };
    },
  }),
});

export const ITEM_IDS = Object.freeze(Object.keys(ITEM_DEFS));
export const DEFAULT_ITEM = 'boost';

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
