// Saves the recruiter page, as printed, as the résumé people download.
// `pnpm remake` runs this for you. By hand: `pnpm build` and `pnpm preview`, then `pnpm resume`.
/* global document -- used inside the page */
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { site } from '../src/me/site.ts';
import { resumeText } from './resume-text.mjs';

const base = process.env.SITE_BASE ?? 'http://127.0.0.1:4321';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ bypassCSP: true });
await page.goto(`${base}/recruiter/?nogl`);

// Chromium draws variable fonts as shapes in a PDF, which some hiring systems cannot read.
const face = (weight) => {
  const file = `node_modules/@fontsource/overpass/files/overpass-latin-${weight}-normal.woff2`;
  const data = readFileSync(file).toString('base64');
  return `@font-face { font-family: Paper; font-weight: ${weight}; src: url(data:font/woff2;base64,${data}) }`;
};
await page.addStyleTag({
  content: `${[400, 500, 600, 700, 800].map(face).join('\n')} body { font-family: Paper }`,
});
await page.evaluate((title) => (document.title = title), `${site.name}, résumé`);
await page.emulateMedia({ media: 'print' });
await page.evaluate(() => document.fonts.ready.then(() => true));
const pdf = await page.pdf({
  preferCSSPageSize: true,
  printBackground: true,
  tagged: true,
});
const sheets = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g).length;
if (sheets > 1) throw new Error(`The résumé runs to ${sheets} pages. Shorten it to one.`);
writeFileSync(`public${site.resume}`, pdf);
// The tests compare this with the page, so an outdated résumé is noticed.
writeFileSync('tests/resume.txt', `${await page.evaluate(resumeText)}\n`);
await browser.close();
console.log(`public${site.resume}`);
