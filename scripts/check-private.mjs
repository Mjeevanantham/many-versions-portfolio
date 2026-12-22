// Fails if a private name appears in any tracked or new file.
// Names are stored as SHA-256 hashes so this list gives nothing away.
// Add one:  node scripts/check-private.mjs --hash "Some Name"
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const normal = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const hash = (s) => createHash('sha256').update(normal(s)).digest('hex');

if (process.argv[2] === '--hash') {
  console.log(hash(process.argv.slice(3).join(' ')));
  process.exit();
}

const banned = new Set(JSON.parse(readFileSync('scripts/private-names.json', 'utf8')));
const files = execSync('git ls-files -co --exclude-standard', { encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && !/pnpm-lock|\.(png|jpe?g|avif|webp|mp4|woff2)$/.test(f));

const found = [];
for (const file of files) {
  let text = file + '\n';
  try {
    text += readFileSync(file, 'utf8');
  } catch {
    continue; // Deleted but not yet committed.
  }
  text.split('\n').forEach((line, i) => {
    const words = line.split(/[^A-Za-z0-9]+/).filter(Boolean);
    words.forEach((word, w) => {
      const pair = word + (words[w + 1] ?? '');
      if (banned.has(hash(word)) || banned.has(hash(pair))) found.push(`${file}:${i}`);
    });
  });
}
if (found.length) {
  console.error('Private names found:\n' + [...new Set(found)].join('\n'));
  process.exit(1);
}
console.log(`No private names in ${files.length} files.`);
