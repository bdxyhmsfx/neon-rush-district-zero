#!/usr/bin/env node
// Build a compact CET-4/CET-6 quiz pool from two NDJSON exports.
// Usage:
//   node scripts/build-cet46.mjs <CET4_1.json> <CET6_3.json> <out.json>
//
// The source exports are not committed; only the filtered, attributed
// words.cet46.json is shipped with the game.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [cet4Path, cet6Path, outPath] = process.argv.slice(2);
if (!cet4Path || !cet6Path || !outPath) {
  console.error('usage: node scripts/build-cet46.mjs <cet4.json> <cet6.json> <out.json>');
  process.exit(1);
}

const CJK = /[\u3400-\u9fff]/;
const WORD = /^[a-z][a-z'’-]*$/i;

function cleanMeaning(value) {
  let text = String(value ?? '').replace(/\s+/g, ' ').trim();
  text = text.replace(/^[：:；;，,\s]+/, '').replace(/[；;，,。.\s]+$/, '');
  if (text.length > 56) {
    const cut = text.search(/[；;]/);
    text = cut > 6 ? text.slice(0, cut) : text.slice(0, 54) + '…';
  }
  return text;
}

function readWords(path, level) {
  const out = [];
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    let row;
    try { row = JSON.parse(line); } catch { continue; }
    const head = row.headWord ?? row.content?.word?.wordHead;
    const content = row.content?.word?.content;
    if (!head || !content) continue;
    const word = String(head).trim();
    if (!WORD.test(word) || word.length < 3) continue;
    const trans = Array.isArray(content.trans) ? content.trans : [];
    const first = trans.find((entry) => entry?.tranCn && CJK.test(entry.tranCn));
    if (!first) continue;
    const meaning = cleanMeaning(first.tranCn);
    if (!meaning) continue;
    out.push({
      word,
      phonetic: String(content.usphone ?? content.ukphone ?? content.phone ?? '').trim(),
      pos: String(first.pos ?? '').trim(),
      meaning,
      level,
    });
  }
  return out;
}

const words = new Map();
for (const [path, level] of [[cet4Path, 4], [cet6Path, 6]]) {
  for (const entry of readWords(path, level)) {
    const key = entry.word.toLowerCase();
    // CET4 wins ties; CET6-only words still join the same pool.
    if (!words.has(key) || words.get(key).level > entry.level) words.set(key, entry);
  }
}

const list = [...words.values()].sort((a, b) => a.word.localeCompare(b.word, 'en'));
const data = {
  source: 'kajweb/dict · CET4_1 + CET6_3',
  note: 'Course demo only; verify the upstream license before redistributing the source exports.',
  count: list.length,
  words: list,
};
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(data));
console.log(`wrote ${outPath}: ${list.length} words`);
