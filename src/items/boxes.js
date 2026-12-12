// 问号箱参数按赛道放在 Track.js 的 itemRows 里：
// { at: 0.16, count: 5 } 表示在赛道 16% 处横排 5 个；也可以写 { s: 230 } 用绝对米数。
// 修改 itemRows 即可调整每条赛道的三个位置，不需要改 Race。
export const BOX_RESPAWN = 4.5;
export const DEFAULT_BOX_COUNT = 5;
export const DEFAULT_ITEM_ROWS = Object.freeze([0.14, 0.45, 0.75]);

function rowSpec(row) {
  if (typeof row === 'number') return { at: row };
  return row ?? {};
}

export function createItemBoxes(track) {
  const rows = track.course.itemRows ?? DEFAULT_ITEM_ROWS;
  const boxes = [];
  rows.forEach((raw, rowIndex) => {
    const row = rowSpec(raw);
    const s = Number.isFinite(row.s) ? row.s : track.length * (row.at ?? 0);
    const count = Math.max(1, row.count ?? DEFAULT_BOX_COUNT);
    const halfWidth = track.halfWidth(s);
    // 默认横排铺满路面中央；窄路段自动收窄，避免箱子落到路肩。
    // 留出整只箱子旋转时的对角线半径，包括底部纸带。
    const spread = Math.min(row.spread ?? 2.4, (halfWidth - .18) * 2 / count);
    const scale = Math.min(1, spread / 2.24);
    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spread;
      const pose = track.pose(s, offset);
      boxes.push({
        id: 'box-' + rowIndex + '-' + i,
        row: rowIndex,
        s,
        offset, scale,
        x: pose.x,
        z: pose.z,
        radius: 1.55,
        cooldown: 0,
      });
    }
  });
  return boxes;
}

export function resetItemBoxes(boxes) {
  for (const box of boxes) box.cooldown = 0;
  return boxes;
}

export function updateItemBoxes(boxes, dt) {
  for (const box of boxes) box.cooldown = Math.max(0, box.cooldown - dt);
}
