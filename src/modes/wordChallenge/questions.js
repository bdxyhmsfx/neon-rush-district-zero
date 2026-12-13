import data from './words.cet46.json' with { type: 'json' };

export const WORDS = data.words;
export const WORD_COUNT = WORDS.length;
export const WORD_SOURCE = data.source;

const byLevel = new Map();
for (const entry of WORDS) {
  if (!byLevel.has(entry.level)) byLevel.set(entry.level, []);
  byLevel.get(entry.level).push(entry);
}

function pick(list, random) {
  return list[Math.floor(random() * list.length)] ?? list[0];
}

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Distractors prefer the same level and part of speech, so "n. 法官"
// does not sit next to "v. 取消" when a cleaner option exists.
function poolFor(entry) {
  const sameLevel = byLevel.get(entry.level) ?? WORDS;
  const samePos = sameLevel.filter((item) => item.pos === entry.pos);
  return samePos.length >= 8 ? samePos : sameLevel;
}

export function createQuestion(random = Math.random, { level = null, word = null } = {}) {
  const source = level === null ? WORDS : (byLevel.get(level) ?? WORDS);
  const target = word
    ? (source.find((entry) => entry.word.toLowerCase() === String(word).toLowerCase()) ?? pick(source, random))
    : pick(source, random);
  const options = [target.meaning];
  const seen = new Set(options);
  const near = poolFor(target).filter((entry) => entry.meaning && !seen.has(entry.meaning));
  const far = source.filter((entry) => entry.meaning && !seen.has(entry.meaning) && !near.includes(entry));

  for (const candidate of [...shuffle(near, random), ...shuffle(far, random)]) {
    if (options.length >= 4) break;
    if (seen.has(candidate.meaning)) continue;
    seen.add(candidate.meaning);
    options.push(candidate.meaning);
  }

  // The pool is large, but keep the quiz renderable even if a tiny custom
  // fixture is supplied: pad with a neutral "以上都不是" only as a last resort.
  while (options.length < 4) options.push('以上都不是');

  const shuffled = shuffle(options, random);
  return {
    word: target.word,
    phonetic: target.phonetic ?? '',
    pos: target.pos ?? '',
    level: target.level,
    options: shuffled,
    answer: shuffled.indexOf(target.meaning),
  };
}
