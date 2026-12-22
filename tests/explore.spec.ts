import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { composeTapestry, PALETTE, TAPESTRY_HEIGHT, TAPESTRY_WIDTH } from '../src/lib/jacquard';
import { decode, encode } from '../src/lib/punchcard';
import { Strings } from '../src/gl/strings';
import { degree, site } from '../src/me/site';
import { words } from '../src/me/words';
import { roles, work } from './me';

test('loads without errors and starts the loom', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/explore/?tier=low');
  await expect(page.locator('html')).toHaveClass(/has-loom/, { timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('warp loader counts threads, skips repeat visits, and never traps past 4s', async ({
  page,
}) => {
  await page.goto('/explore/?tier=low');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-loader', 'settled', { timeout: 6_000 });

  // Repeat visit in the same session skips the stringing intro immediately.
  await page.addInitScript(() => {
    const states: (string | undefined)[] = [];
    Object.assign(window, { loaderStates: states });
    new MutationObserver(() => states.push(document.documentElement.dataset.loader)).observe(
      document,
      { subtree: true, attributeFilter: ['data-loader'] },
    );
  });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-loader', 'settled');
  const states = await page.evaluate(
    () => (window as unknown as { loaderStates: string[] }).loaderStates,
  );
  expect(new Set(states)).toEqual(new Set(['settled']));

  // Even if 3D asset loading stalls past 4 seconds, the 4s safety cutoff releases the loader.
  await page.goto('/explore/?tier=low&loader=1&loaderDelay=5200');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-loader', 'settled', { timeout: 4_800 });

  // Even if WebGL context creation fails outright, the loader settles cleanly and never traps.
  const brokenContext = await page.context().browser()!.newContext();
  const brokenPage = await brokenContext.newPage();
  await brokenPage.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error simulating WebGL failure
    HTMLCanvasElement.prototype.getContext = function (type: string, ...rest: unknown[]) {
      if (type === 'webgl' || type === 'webgl2') return null;
      return orig.call(this, type, ...rest);
    };
  });
  const pageErrors: string[] = [];
  brokenPage.on('pageerror', (e) => pageErrors.push(e.message));
  await brokenPage.goto('/explore/?loader=1');
  await expect(brokenPage.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(brokenPage.locator('html')).toHaveAttribute('data-loader', 'settled', {
    timeout: 5_000,
  });
  await expect(brokenPage.locator('html')).not.toHaveClass(/has-loom/);
  await expect(brokenPage.locator('img.tapestry-still').first()).toBeVisible();
  expect(pageErrors).toEqual([]);
  await brokenContext.close();
});

test('never scrolls sideways', async ({ page }) => {
  for (const width of [320, 360, 390, 768, 800, 801, 820, 1024, 1280, 1440, 1512, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/explore/?nogl');
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extra, `at ${width}px`).toBeLessThanOrEqual(0);
  }
});

test('has no accessibility violations', async ({ page }) => {
  for (const path of ['/explore/?nogl', '/404.html']) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  }

  // Also verify active SplitText + 3D Loom + Jacquard tapestries with full motion enabled.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/explore/?tier=low');
  await expect(page.locator('html')).toHaveClass(/has-loom/, { timeout: 15_000 });
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
});

test('reads completely without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/explore/');
  await expect(page.getByRole('heading', { name: 'Work' })).toBeVisible();
  await expect(page.locator('.project')).not.toHaveCount(0);
  await expect(page.locator('img.tapestry-still')).toHaveCount(2);
  await context.close();
});

test('chapter links reach their chapter and About link reveals all paragraphs', async ({
  page,
}) => {
  await page.goto('/explore/?nogl');
  await page.getByRole('link', { name: 'About', exact: true }).click();
  await expect(page.locator('#about h2')).toBeInViewport({ timeout: 10_000 });
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('#about .about-line')].every(
            (el) => Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42) < 0.5,
          ),
        ),
      { timeout: 6_000 },
    )
    .toBe(true);

  await page.getByRole('link', { name: 'Work', exact: true }).click();
  await expect(page.locator('#work h2')).toBeInViewport({ timeout: 10_000 });
});

test('pause motion unlocks masked About lines immediately', async ({ page }) => {
  await page.goto('/explore/?nogl');
  await page.locator('#motion-toggle').click();
  await expect(page.locator('#motion-toggle')).toHaveAttribute('aria-pressed', 'true');
  const allUnlocked = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('#about .about-line')].every(
      (el) => Math.abs(new DOMMatrixReadOnly(getComputedStyle(el).transform).m42) < 0.5,
    ),
  );
  expect(allUnlocked).toBe(true);
});

test('about shuttle passes reveal lines progressively while keeping sentences intact', async ({
  page,
}) => {
  await page.goto('/explore/?tier=low');
  await expect(page.locator('html')).toHaveClass(/has-loom/, { timeout: 15_000 });
  await expect(page.locator('html')).toHaveAttribute('data-loader', 'settled', { timeout: 6_000 });

  const srSentences = await page.locator('#about [data-about-prose] .sr-only').allTextContents();
  expect(srSentences).toHaveLength(4);
  expect(srSentences[0]).toContain(words.explore.about[0]);

  const countTransforms = () =>
    page.evaluate(() => {
      const lines = [...document.querySelectorAll<HTMLElement>('#about .about-line')];
      let locked = 0;
      let hidden = 0;
      for (const el of lines) {
        const y = new DOMMatrixReadOnly(getComputedStyle(el).transform).m42;
        if (Math.abs(y) < 0.5) locked++;
        else if (y > 4) hidden++;
      }
      return { total: lines.length, locked, hidden };
    });

  const atHero = await countTransforms();
  expect(atHero.total).toBeGreaterThanOrEqual(4);
  expect(atHero.locked).toBe(0);
  expect(atHero.hidden).toBe(atHero.total);

  // Mid-About pin: earlier lines are locked still while later lines remain behind the weft.
  await page.evaluate(() => {
    const about = document.querySelector('#about')!;
    const top = window.scrollY + about.getBoundingClientRect().top;
    window.scrollTo(0, top + window.innerHeight * 0.42);
  });
  await page.waitForTimeout(300);
  const midAbout = await countTransforms();
  expect(midAbout.locked).toBeGreaterThan(0);
  expect(midAbout.hidden).toBeGreaterThan(0);

  // End of About pin (reading dwell): all lines are locked at y = 0.
  await page.evaluate(() => {
    const roles = document.querySelector('#roles')!;
    const top = window.scrollY + roles.getBoundingClientRect().top;
    window.scrollTo(0, top - window.innerHeight * 0.25);
  });
  await page.waitForTimeout(300);
  const endAbout = await countTransforms();
  expect(endAbout.locked).toBe(endAbout.total);
});

test('about pin fits laptop, tablet, and phone viewports and aligns shuttle Y with the active line', async ({
  page,
}) => {
  const viewports = [
    { width: 1512, height: 982, expectStageRight: true },
    { width: 1024, height: 768, expectStageRight: true },
    { width: 768, height: 1024, expectStageRight: true },
    { width: 390, height: 844, expectStageRight: false },
  ];

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/explore/?nogl');

    const { aboutTop, count } = await page.evaluate(() => {
      const about = document.querySelector('#about')!;
      return {
        aboutTop: window.scrollY + about.getBoundingClientRect().top,
        count: document.querySelectorAll('#about .about-line').length,
      };
    });
    const pinLen = vp.width > 800 ? vp.height * 1.55 : vp.height * 1.05;

    for (const targetCursor of [2.27, 3.49]) {
      const expectedPass = Math.floor(targetCursor);
      const targetY = aboutTop + pinLen * ((targetCursor / count) * 0.78);
      await page.evaluate((y) => window.scrollTo(0, y), targetY);
      // Measure again until it settles: a slow machine takes a while to draw a large page.
      await expect(async () => {
        const check = await page.evaluate((passIdx) => {
          const frame = document.querySelector<HTMLElement>('[data-about-frame]')!;
          const fr = frame.getBoundingClientRect();
          const lines = [...document.querySelectorAll<HTMLElement>('#about .about-line')];
          const ys = lines.map((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42);

          let seenUnfinished = false;
          let monotonic = true;
          for (const y of ys) {
            if (y > 0.5) {
              seenUnfinished = true;
            } else if (seenUnfinished) {
              monotonic = false;
            }
          }

          const shuttleOn = frame.style.getPropertyValue('--shuttle-on');
          const shuttleY = parseFloat(frame.style.getPropertyValue('--shuttle-y') || '0');
          const mask = lines[passIdx]!.parentElement!;
          const mr = mask.getBoundingClientRect();
          const expectedBaselineY = mr.top - fr.top + mr.height * 0.84;

          return {
            frameTop: fr.top,
            frameBottom: fr.bottom,
            rightRoomRatio: (window.innerWidth - fr.right) / window.innerWidth,
            monotonic,
            shuttleOn,
            shuttleDeltaPx: Math.abs(shuttleY - expectedBaselineY),
          };
        }, expectedPass);

        expect(check.frameTop, `top at ${vp.width}x${vp.height}`).toBeGreaterThanOrEqual(0);
        expect(check.frameBottom, `bottom at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(
          vp.height + 2,
        );
        expect(check.monotonic, `top-to-bottom order at ${vp.width}x${vp.height}`).toBe(true);
        expect(check.shuttleOn, `shuttle active in frame at ${vp.width}x${vp.height}`).toBe('1');
        expect(check.shuttleDeltaPx, `shuttle Y sync at ${vp.width}x${vp.height}`).toBeLessThan(
          1.5,
        );
        if (vp.expectStageRight) {
          expect(
            check.rightRoomRatio,
            `open loom stage at ${vp.width}x${vp.height}`,
          ).toBeGreaterThan(0.2);
        }
      }).toPass({ timeout: 5_000 });
    }
  }
});

test('two original 160x200 jacquard tapestries render cleanly and alternate sides on desktop', async () => {
  const room = composeTapestry('machine-room');
  const desk = composeTapestry('long-desk');
  expect(room.length).toBe(TAPESTRY_WIDTH * TAPESTRY_HEIGHT);
  expect(desk.length).toBe(TAPESTRY_WIDTH * TAPESTRY_HEIGHT);
  expect(room.every((idx) => idx >= 0 && idx < PALETTE.length)).toBe(true);
  expect(desk.every((idx) => idx >= 0 && idx < PALETTE.length)).toBe(true);
  expect(Buffer.from(room).equals(Buffer.from(desk))).toBe(false);
});

test('roles load 160x200 tapestry images with alt text', async ({ page, viewport }) => {
  await page.goto('/explore/?tier=low');
  await expect(page.locator('html')).toHaveClass(/has-loom/, { timeout: 15_000 });

  const dimensions = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLImageElement>('img.tapestry-still')].map((img) => ({
      w: img.naturalWidth,
      h: img.naturalHeight,
      alt: img.alt,
    })),
  );
  expect(dimensions).toHaveLength(2);
  for (const d of dimensions) {
    expect(d.w).toBe(160);
    expect(d.h).toBe(200);
    expect(d.alt.length).toBeGreaterThan(25);
  }

  if ((viewport?.width ?? 0) > 800) {
    const sides = await page.evaluate(() => {
      const rows = [...document.querySelectorAll<HTMLElement>('.role')].slice(0, 2);
      return rows.map((row) => {
        const art = row.querySelector<HTMLElement>('.tapestry')!.getBoundingClientRect();
        const copy = row.querySelector<HTMLElement>('.role-copy')!.getBoundingClientRect();
        return { artX: art.left, copyX: copy.left, baseDelta: Math.abs(art.bottom - copy.bottom) };
      });
    });
    expect(sides[0]!.artX).toBeLessThan(sides[0]!.copyX);
    expect(sides[1]!.artX).toBeGreaterThan(sides[1]!.copyX);
    expect(sides[0]!.baseDelta).toBeLessThan(4);
    expect(sides[1]!.baseDelta).toBeLessThan(4);
  }
});

test('shows every role, the degree line and the contact treadles', async ({ page }) => {
  await page.goto('/explore/?nogl');
  await expect(page.locator('.role')).toHaveCount(2);
  await expect(page.locator('.tapestry')).toHaveCount(2);
  for (const [i, { title, period, story }] of roles.entries()) {
    const role = page.locator('.role').nth(i);
    for (const text of [title, period!, story[0]!]) await expect(role).toContainText(text);
  }
  // The degree is a single line below the roles, with no tapestry.
  await expect(page.locator('.roles-degree')).toHaveText(
    `${degree.title}, ${degree.place}, ${degree.period}.`,
  );
  // A fact that is not given is left out, label and all.
  for (const { title, role } of work)
    await expect(
      page.locator('.project', { hasText: title }).locator('dt', { hasText: 'My part' }),
    ).toHaveCount(role ? 1 : 0);
  const treadles = page.locator('#contact .treadles a');
  const links = [`mailto:${site.email}`, ...Object.values(site.links)];
  await expect(treadles).toHaveCount(links.length);
  for (const [i, href] of links.entries())
    await expect(treadles.nth(i)).toHaveAttribute('href', href);
});

test('punched cards hold the title they show', () => {
  expect(decode(encode('Roles'))).toBe('ROLES');
});

test('a plucked thread moves, then settles', () => {
  const strings = new Strings(3, 32);
  strings.pluck(1, 0.5, 0.1);
  let steps = 0;
  while (strings.step() && steps < 5000) steps++;
  expect(steps).toBeGreaterThan(20);
  expect(steps).toBeLessThan(5000);
  expect(Math.max(...strings.now)).toBe(0);
});

test('the loom weaves as the visitor scrolls', async ({ page }) => {
  await page.goto('/explore/?tier=low');
  await expect(page.locator('html')).toHaveClass(/has-loom/, { timeout: 15_000 });
  const redness = async () => {
    const png = await page.screenshot();
    return page.evaluate(
      async (data) => {
        const image = await createImageBitmap(await (await fetch(data)).blob());
        const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        const { data: px } = ctx.getImageData(0, 0, image.width, image.height);
        let red = 0;
        for (let i = 0; i < px.length; i += 4) if (px[i]! > 90 && px[i]! > px[i + 2]! * 1.3) red++;
        return red;
      },
      `data:image/png;base64,${png.toString('base64')}`,
    );
  };
  const before = await redness();
  await page.mouse.move(200, 200);
  await page.evaluate(() => scrollTo(0, innerHeight * 0.9));
  await page.waitForTimeout(800);
  expect(await redness()).toBeGreaterThan(before + 2000);
});
