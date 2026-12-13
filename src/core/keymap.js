// 键位是纯数据：Input 只负责收集物理按键，这里负责“哪个键属于谁、做什么”。
// 单独成模块是为了让冲突检测、持久化校验和标签生成都能在 Node 里直接测试。
export const ACTIONS = Object.freeze(['throttle', 'brake', 'left', 'right', 'drift', 'reset', 'item']);
export const PLAYERS = Object.freeze(['p1', 'p2']);
export const PLAYER_NAMES = Object.freeze({ p1: 'P1', p2: 'P2' });
export const ACTION_LABELS = Object.freeze({
  throttle: '加速', brake: '刹车 / 倒车', left: '左转', right: '右转', drift: '漂移', reset: '复位',
  item: '使用道具',
});

// 这些键始终归游戏全局使用，不能出现在键位表里。
export const RESERVED = new Set(['Escape', 'KeyM', 'Tab', 'F5', 'F11', 'F12',
  'MetaLeft', 'MetaRight', 'AltLeft', 'AltRight', 'ControlLeft', 'ControlRight']);

export const DEFAULT_KEYMAP = Object.freeze({
  p1: Object.freeze({
    throttle: Object.freeze(['KeyW']),
    brake: Object.freeze(['KeyS']),
    left: Object.freeze(['KeyA']),
    right: Object.freeze(['KeyD']),
    drift: Object.freeze(['Space']),
    reset: Object.freeze(['KeyR']),
    item: Object.freeze(['KeyE']),
  }),
  p2: Object.freeze({
    throttle: Object.freeze(['ArrowUp']),
    brake: Object.freeze(['ArrowDown']),
    left: Object.freeze(['ArrowLeft']),
    right: Object.freeze(['ArrowRight']),
    drift: Object.freeze(['ShiftRight', 'Numpad0']),
    reset: Object.freeze(['Slash', 'Numpad1']),
    item: Object.freeze(['Numpad2', 'KeyO']),
  }),
});

const LABELS = Object.freeze({
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Space: '空格', Enter: '回车', NumpadEnter: '小键盘回车',
  ShiftLeft: '左 Shift', ShiftRight: '右 Shift', ControlLeft: '左 Ctrl', ControlRight: '右 Ctrl',
  AltLeft: '左 Alt', AltRight: '右 Alt', Slash: '/', Backslash: '\\', Semicolon: ';', Quote: "'",
  Comma: ',', Period: '.', BracketLeft: '[', BracketRight: ']', Backquote: '`', Minus: '-', Equal: '=',
  NumpadAdd: '小键盘 +', NumpadSubtract: '小键盘 -', NumpadMultiply: '小键盘 *',
  NumpadDivide: '小键盘 /', NumpadDecimal: '小键盘 .',
});

export const playerKey = (player) => (player === 1 || player === 'p2' ? 'p2' : 'p1');

export function cloneKeymap(keymap = DEFAULT_KEYMAP) {
  return Object.fromEntries(PLAYERS.map((player) => [player,
    Object.fromEntries(ACTIONS.map((action) => [action, [...(keymap[player]?.[action] ?? [])]]))]));
}

export function resetKeymap(keymap, player) {
  const next = cloneKeymap(keymap);
  const key = playerKey(player);
  next[key] = cloneKeymap(DEFAULT_KEYMAP)[key];
  return next;
}

export function actionFor(keymap, player, code) {
  const key = playerKey(player);
  for (const action of ACTIONS) {
    if (keymap[key]?.[action]?.includes(code)) return action;
  }
  return null;
}

// 返回 null 表示不冲突；否则给出占用该键的玩家/动作，UI 直接拼提示。
export function conflictOf(keymap, player, action, code) {
  const owner = playerKey(player);
  for (const other of PLAYERS) {
    for (const otherAction of ACTIONS) {
      if (other === owner && otherAction === action) continue;
      if (keymap[other]?.[otherAction]?.includes(code)) return { player: other, action: otherAction };
    }
  }
  return null;
}

export function bindKey(keymap, player, action, code) {
  const next = cloneKeymap(keymap);
  if (!ACTIONS.includes(action)) return { keymap: next, error: '未知的动作' };
  if (typeof code !== 'string' || code.length < 2 || code.length > 32) {
    return { keymap: next, error: '无法识别该按键' };
  }
  if (RESERVED.has(code)) return { keymap: next, error: '该键为系统保留键' };
  const conflict = conflictOf(next, player, action, code);
  if (conflict) {
    return {
      keymap: next,
      error: '该键已被 ' + PLAYER_NAMES[conflict.player] + ' 的「'
        + ACTION_LABELS[conflict.action] + '」使用',
    };
  }
  // 录制即替换：保留默认别名会让“越绑越多”，用户意图不清晰。
  next[playerKey(player)][action] = [code];
  return { keymap: next, error: null };
}

export function controlFrom(keys, keymap, player, reset = false, item = false) {
  const key = playerKey(player);
  const has = (action) => (keymap[key]?.[action] ?? []).some((code) => keys.has(code));
  return {
    throttle: Number(has('throttle')),
    brake: Number(has('brake')),
    steer: Number(has('right')) - Number(has('left')),
    drift: has('drift'),
    reset: Boolean(reset),
    item: Boolean(item),
  };
}

export function sanitizeKeymap(raw) {
  const out = cloneKeymap(DEFAULT_KEYMAP);
  if (!raw || typeof raw !== 'object') return out;
  for (const player of PLAYERS) {
    for (const action of ACTIONS) {
      const list = raw[player]?.[action];
      if (!Array.isArray(list)) continue;
      const clean = [];
      for (const code of list) {
        if (typeof code !== 'string' || code.length < 2 || code.length > 32) continue;
        if (RESERVED.has(code) || clean.includes(code)) continue;
        if (conflictOf(out, player, action, code)) continue;
        if (clean.length < 2) clean.push(code);
      }
      // 整个数组都非法时保留默认，避免坏存档把某个动作变成“无键可用”。
      if (clean.length > 0) out[player][action] = clean;
    }
  }
  return out;
}

export function keyLabel(code) {
  if (LABELS[code]) return LABELS[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad') && /^Numpad\d$/.test(code)) return '小键盘 ' + code.slice(6);
  if (/^F\d{1,2}$/.test(code)) return code;
  return code;
}

