import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const directory = process.argv[2] ?? 'dist';
const html = await readFile(join(directory, 'index.html'), 'utf8');
let portable = html;
const script = /<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/;
const stylesheet = /<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/;
for (const [pattern, tag] of [[script, 'script'], [stylesheet, 'style']]) {
  const match = portable.match(pattern);
  if (!match) throw new Error('Build output is missing its ' + tag);
  const source = await readFile(join(directory, match[1]), 'utf8');
  const content = source.replace(new RegExp('</' + tag, 'gi'), '<\\/' + tag);
  const attributes = tag === 'script' ? ' type="module"' : '';
  portable = portable.replace(pattern, () => '<' + tag + attributes + '>\n' + content + '\n</' + tag + '>');
}
const license = await readFile(new URL('../vendor/three/LICENSE', import.meta.url), 'utf8');
portable = portable.replace('</head>', () => '\n<!-- Three.js third-party license\n' + license + '\n-->\n</head>');
await writeFile(join(directory, 'THREE-LICENSE.txt'), license);
await writeFile(join(directory, 'play.html'), portable);
console.log('Offline game: ' + join(directory, 'play.html'));
