// Makes the pictures shown when a page is shared, from the site's own scenes, and the two home page
// pictures that show your words. `pnpm remake` runs this for you.
// By hand: `pnpm build && pnpm preview`, then `pnpm pictures [doors | shares | one name]`.
/* global document, Image, innerHeight, scrollTo, scrollY -- used inside the page */
import { chromium } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';
import { pages } from '../src/me/pages.ts';

const base = process.env.SITE_BASE ?? 'http://127.0.0.1:4321';
/** `at` picks a stop: "selector", its index (halves lie between two stops) and how far through it. */
const cards = {
  home: {
    url: '/#choose',
    css: `.door-copy, footer, [data-sound] { display: none !important }
      .door { min-height: 0 !important }
      .door-art { flex-basis: 0 !important }
      header { padding: 50px 56px 44px !important }
      h1 { font-size: 92px !important }
      header p { max-width: none !important; margin-top: 14px !important; font-size: 34px !important }`,
  },
  recruiter: {
    url: '/recruiter/?tier=high',
    at: ['[data-stop]', 1.55, 0],
    css: `#card { left: 44px; top: 40px; padding: 26px 32px 24px; background: #ffc917; color: #17130a; border: 6px solid #17130a; outline: 8px solid #ffc917; border-radius: 4px; font-family: 'Overpass Variable' }
      #card b { font-size: 76px; font-weight: 800; letter-spacing: -0.03em }
      #card span { margin-top: 12px; font-size: 38px; font-weight: 640; line-height: 1.2 }`,
  },
  founder: {
    url: '/founder/?tier=high',
    at: ['[data-stop]', 3, 0.95],
    css: `#card { left: 56px; top: 116px; color: #1d2b57; font-family: 'Besley Variable' }
      #card b { font-size: 76px; font-weight: 760; letter-spacing: -0.02em }`,
  },
  developer: {
    url: '/developer/?tier=high',
    at: ['[data-view]', 5, 0.55],
    css: `#card { left: 806px; top: 136px; color: #2e1437; font-family: var(--display) }
      #card b { font-size: 96px; font-weight: 760; letter-spacing: -0.02em }`,
  },
  ask: {
    url: `/ask/?tier=high#q=${encodeURIComponent('customer support and a voice agent')}`,
    css: `.stage { visibility: visible }
      #card { left: 56px; top: 186px; color: #0b2a21; font-family: 'Bricolage Grotesque Variable' }
      #card b { font-size: 92px; font-weight: 760; letter-spacing: -0.035em }`,
  },
  agent: {
    url: '/agent/?tier=high',
    css: `.stage { visibility: visible }
      #card { left: 56px; top: 140px; color: #101a4a; font-family: 'Gabarito Variable' }
      #card b { font-size: 90px; font-weight: 800; letter-spacing: -0.03em }`,
  },
  break: {
    url: '/break/?tier=high',
    css: `.stage { visibility: visible }
      #card { left: 56px; top: 130px; color: #23104a; font-family: 'Baloo 2 Variable' }
      #card b { font-size: 88px; font-weight: 800; letter-spacing: -0.03em }`,
  },
  control: {
    url: '/control/?tier=high',
    css: `.stage { visibility: visible }
      #card { left: 56px; top: 118px; color: #14204f; font-family: 'Jost Variable' }
      #card b { font-size: 84px; font-weight: 700; letter-spacing: -0.035em }`,
  },
  explore: {
    url: '/explore/?tier=high',
    css: `#card { left: 0; right: 0; bottom: 0; padding: 44px 40px 46px 214px; background: #0b0f26; color: #f1eee6; font-family: 'Anybody Variable' }
      #card b { font-size: 45px; font-weight: 640; white-space: nowrap }`,
  },
};

/** Home page pictures. The others show no personal words, so they never need remaking. */
const doors = {
  explore: {
    url: '/explore/?tier=high',
    view: { width: 786, height: 808 },
    clip: { x: 0, y: 0, width: 786, height: 808 },
  },
  ask: {
    url: cards.ask.url,
    view: { width: 1440, height: 900 },
    clip: { x: 700, y: 60, width: 720, height: 720 },
  },
};
const HIDE = 'main, header, nav, .bar { visibility: hidden !important }';

const only = process.argv[2];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const words = (name) =>
  (pages[name].card ?? [])
    .map((text, i) => `<${i ? 'span' : 'b'}>${text.replaceAll('\n', '<br>')}</${i ? 'span' : 'b'}>`)
    .join('');
const shares = Object.entries(cards)
  .filter(([name]) => !only || only === 'shares' || name === only)
  .map(async ([name, { url, at, css }]) => {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.goto(base + url);
    if (name !== 'home')
      await page.waitForSelector('html:is(.has-world, .has-bench, .has-loom)', {
        timeout: 60_000,
        state: 'attached',
      });
    // Lets anything that drops, unrolls or weaves on arrival come to rest.
    await page.waitForTimeout(6000);
    if (at)
      await page.evaluate(([selector, index, through]) => {
        const steps = [...document.querySelectorAll(selector)];
        const range = (n) => {
          const top = steps[n].getBoundingClientRect().top + scrollY;
          return [top, Math.max(top, top + steps[n].offsetHeight - innerHeight)];
        };
        const n = Math.floor(index);
        const [from, to] = range(n);
        const between = index - n;
        const y = between ? to + (range(n + 1)[0] - to) * between : from + (to - from) * through;
        scrollTo({ top: y, behavior: 'instant' });
      }, at);
    const cover = name === 'home' ? '' : HIDE;
    await page.addStyleTag({
      content: `${cover}
          /* Not quite solid: Chromium can skip the wrong half of a canvas behind a solid block. */
          #card { position: fixed; z-index: 99; visibility: visible; opacity: 0.999 }
          #card :is(b, span) { display: block; line-height: 0.98 }
          ${css}`,
    });
    await page.evaluate((html) => {
      const card = document.createElement('div');
      card.id = 'card';
      card.innerHTML = html;
      document.body.append(card);
    }, words(name));
    await page.waitForTimeout(3000);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `public/share/${name}.jpg`, type: 'jpeg', quality: 86 });
    console.log(`public/share/${name}.jpg`);
  });
const pictures = Object.entries(doors)
  .filter(([name]) => !only || only === 'doors' || only === `door-${name}`)
  .map(async ([name, { url, view, clip }]) => {
    const page = await browser.newPage({ viewport: view, deviceScaleFactor: 1.4, bypassCSP: true });
    await page.goto(base + url);
    await page.waitForSelector('html:is(.has-world, .has-loom)', {
      timeout: 60_000,
      state: 'attached',
    });
    await page.waitForTimeout(6000);
    await page.addStyleTag({ content: `${HIDE} canvas { visibility: visible }` });
    await page.waitForTimeout(1500);
    const png = (await page.screenshot({ clip })).toString('base64');
    // The browser is also what turns the picture into a WebP file.
    const webp = await page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d').drawImage(image, 0, 0);
      return canvas.toDataURL('image/webp', 0.86).split(',')[1];
    }, png);
    writeFileSync(`src/assets/door-${name}.webp`, Buffer.from(webp, 'base64'));
    console.log(`src/assets/door-${name}.webp`);
  });
await Promise.all([...shares, ...pictures]);
await browser.close();
