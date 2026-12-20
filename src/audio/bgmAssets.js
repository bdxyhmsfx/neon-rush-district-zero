import wallwatchUrl from './tracks/wallwatch-call-of-silence.mp3?inline';
import neonUrl from './tracks/neon-stay-at-your-house.mp3?inline';
import pingfengUrl from './tracks/pingfeng-city-of-tears.mp3?inline';
import { BGM_INFO } from './bgm.js';

// 音频已经过 96 kbps MP3 重编码与响度对齐，并内联进 play.html，离线单文件也能播放。
export const BGM_TRACKS = Object.freeze({
  wallwatch: Object.freeze({ ...BGM_INFO.wallwatch, url: wallwatchUrl }),
  neon: Object.freeze({ ...BGM_INFO.neon, url: neonUrl }),
  pingfeng: Object.freeze({ ...BGM_INFO.pingfeng, url: pingfengUrl }),
});

export function bgmForCourse(courseId) {
  return BGM_TRACKS[courseId] ?? null;
}
