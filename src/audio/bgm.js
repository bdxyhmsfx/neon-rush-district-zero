// 三张地图各自的背景音乐元数据。这里只放可在 Node 单测中安全导入的纯数据；
// 真正的音频 URL 由 bgmAssets.js 通过 Vite 的 ?inline 引入并随 play.html 一起打包。
export const BGM_INFO = Object.freeze({
  wallwatch: Object.freeze({
    id: 'wallwatch',
    title: 'Call of Silence (Clear Sky Remix)',
    artist: '葡萄不甜',
    note: '原曲：泽野弘之《Call of Silence》',
  }),
  neon: Object.freeze({
    id: 'neon',
    title: 'I Really Want to Stay at Your House',
    artist: 'Rosa Walton & Hallie Coggins',
    note: '《赛博朋克：边缘行者》原声',
  }),
  pingfeng: Object.freeze({
    id: 'pingfeng',
    title: 'City of Tears',
    artist: 'Christopher Larkin',
    note: '《空洞骑士》原声',
  }),
});

export const DEFAULT_MUSIC_VOLUME = 0.55;

export function bgmInfoForCourse(courseId) {
  return BGM_INFO[courseId] ?? null;
}

// 总音量作用于全部声音；音乐音量与音效音量分别独立。静音优先于一切。
export function musicLevel(settings = {}) {
  if (settings.muted) return 0;
  const master = Number.isFinite(settings.volume) ? settings.volume : 1;
  const music = Number.isFinite(settings.musicVolume) ? settings.musicVolume : DEFAULT_MUSIC_VOLUME;
  return Math.max(0, Math.min(1, master * music));
}

export function shouldPlayMusic({ unlocked = false, hidden = false, paused = false, music = true } = {}) {
  return Boolean(unlocked && music && !hidden && !paused);
}
