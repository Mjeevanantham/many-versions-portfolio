// Lists what is still missing before the site can go public.
import { readFileSync } from 'node:fs';

const site = readFileSync('src/me/site.ts', 'utf8');
const missing = [];
if (/email: ''/.test(site)) missing.push('An email address in src/me/site.ts');
if (/LinkedIn: ''/.test(site)) missing.push('A LinkedIn link in src/me/site.ts');
if (/url: ''/.test(site)) missing.push('The live address in src/me/site.ts');
if (/example\.com|Alex Example/.test(site))
  missing.push('Your own details in src/me/site.ts, in place of the made-up person');
if (missing.length) {
  console.error('Not ready to launch. Still needed:\n- ' + missing.join('\n- '));
  process.exit(1);
}
console.log('Ready to launch.');
