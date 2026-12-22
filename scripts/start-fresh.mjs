// Swaps the owner of this site for a made-up person, ready for you to fill in.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { site } from '../src/me/site.ts';

const MINE = [
  'src/me',
  'public/share',
  `public${site.resume}`,
  'tests/me.spec.ts',
  'tests/resume.txt',
];

let changed = '';
try {
  changed = execSync(`git status --porcelain -- ${MINE.join(' ')}`, { encoding: 'utf8' });
} catch {
  console.error('This needs a git repository, so that you can get the old files back.');
  process.exit(1);
}
if (changed) {
  console.error(
    `These have changes that are not committed. Commit or undo them first:\n${changed}`,
  );
  process.exit(1);
}

rmSync('src/me', { recursive: true });
cpSync('starter', 'src/me', { recursive: true });
// These describe the last owner. `pnpm remake` makes yours.
if (existsSync('public/share'))
  for (const file of readdirSync('public/share')) rmSync(`public/share/${file}`);
for (const file of MINE.slice(2)) rmSync(file, { force: true });

console.log(`src/me now holds a made-up person.
1. Run \`pnpm dev\` and fill in the files in src/me.
2. Run \`pnpm remake\` for your résumé and pictures.
3. Run \`pnpm verify\`.`);
