// Fails if any page of the built site is heavier than agreed.
// Each page counts only the files it can load, because a visitor sees one version at a time.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const files = walk('dist');
const assets = new Map(
  files.filter((f) => /\.(js|css)$/.test(f)).map((f) => [f.split('/').pop(), readFileSync(f)]),
);
const size = (names) =>
  names.reduce((sum, name) => sum + gzipSync(assets.get(name)).length, 0) / 1024;

/** Follows a page to its scripts and styles, then on to whatever those load. */
function reach(text, seen = new Set()) {
  for (const name of assets.keys()) {
    if (seen.has(name) || !text.includes(name)) continue;
    seen.add(name);
    reach(assets.get(name).toString(), seen);
  }
  return [...seen];
}

let over = false;
let threeD = 0;
for (const page of files.filter((f) => f.endsWith('.html'))) {
  const names = reach(readFileSync(page, 'utf8'));
  const js = names.filter((n) => n.endsWith('.js'));
  // Scenes count with the library that draws them.
  const gl = js.filter((n) => /WebGLRenderer|^(Stage|Loom)\./.test(n + assets.get(n)));
  threeD += gl.length;
  const rows = [
    ['3D', size(gl), 220],
    ['other JavaScript', size(js.filter((n) => !gl.includes(n))), 90],
    ['CSS', size(names.filter((n) => n.endsWith('.css'))), 30],
  ];
  const heavy = rows.filter(([, kb, max]) => kb > max);
  over ||= heavy.length > 0;
  const list = rows.map(([label, kb, max]) => `${label} ${kb.toFixed(1)}/${max}`).join(', ');
  console.log(`${heavy.length ? 'OVER' : 'ok  '} ${page.replace('dist/', '')}: ${list} KB gzipped`);
}
if (!threeD) console.error('Could not find any 3D code.');
process.exit(over || !threeD ? 1 : 0);
