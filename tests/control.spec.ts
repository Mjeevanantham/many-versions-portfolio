import { expect, test, type Page } from '@playwright/test';
import { requests, ruleNotes, tipNames, verdict } from '../src/data/control';
import {
  choices,
  goodRules,
  noRules,
  readAddress,
  report,
  ruleIds,
  type Rules,
  tip,
  trouble,
  write,
} from '../src/lib/day';

const worldReady = (page: Page) =>
  expect(page.locator('html')).toHaveClass(/has-world/, { timeout: 45_000 });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const pick = (page: Page, name: string) => page.getByRole('radio', { name }).click();
const count = (page: Page, id: string) => page.locator(`[data-count=${id}]`);
const [, listed] = ruleNotes.tools.options;
const banned = { ...goodRules, tools: 'none' } as const;

const everyRules = choices.tools.flatMap((tools) =>
  choices.details.flatMap((details) =>
    choices.big.flatMap((big) =>
      choices.record.map((record): Rules => ({ tools, details, big, record })),
    ),
  ),
);

test('every set of rules gives a day that adds up', () => {
  for (const rules of everyRules) {
    const name = write(rules);
    const day = report(rules);
    expect(day.outcomes, name).toHaveLength(requests.length);
    for (const { request, stops, end, out } of day.outcomes) {
      expect(stops.at(-1)!.at, `${name} ${request.title}`).toBe(end);
      for (const { text } of stops) expect(text, name).toMatch(/^[^]+[.]$/);
      expect(stops.map(({ text }) => text).join(' ')).not.toContain('undefined');
      if (out) expect(request.secret, name).toBeTruthy();
    }
    expect(`${Object.values(verdict(rules, day))}`, name).not.toMatch(/undefined|\bno requests/i);
    expect(readAddress(write(rules, 3))).toEqual({ rules, at: 3 });
  }
});

test('only one set of rules gives a day without trouble, and the tips lead there', () => {
  const calm = everyRules.filter((rules) => trouble(report(rules)) === 0);
  expect(calm).toEqual([{ tools: 'list', details: 'hide', big: 'person', record: 'on' }]);
  for (const start of everyRules) {
    let rules = start;
    for (let next = tip(rules); next; next = tip(rules)) {
      expect(trouble(report(next.to)), `${tipNames[next.id]} from ${write(rules)}`).toBeLessThan(
        trouble(report(rules)),
      );
      rules = next.to;
    }
    expect(rules, `from ${write(start)}`).toEqual(calm[0]);
  }
});

test('saying no to everything is never the best day', () => {
  const strict = report({ tools: 'none', details: 'block', big: 'never', record: 'on' });
  const middle = report({ tools: 'list', details: 'hide', big: 'person', record: 'on' });
  expect(strict.out).toBeGreaterThan(0);
  expect(trouble(strict)).toBeGreaterThan(trouble(middle));
});

test('an address that makes no sense is ignored', () => {
  for (const hash of ['', '#rules', '#rules=a.b.c.d', '#rules=list.hide', '#say=hello'])
    expect(readAddress(hash)).toBeUndefined();
  expect(readAddress('#rules=list.hide.person.on&at=99')!.at).toBeUndefined();
  expect(readAddress('#rules=list.hide.person.on&at=x')!.at).toBeUndefined();
});

test('a whole day can be played, and every request ends as the rules say', async ({ page }) => {
  await page.goto('/control/?nogl');
  await pick(page, listed!);
  await button(page, 'Start the day').click();
  const rules: Rules = { ...noRules, tools: 'list' };
  const { outcomes } = report(rules);
  for (const [i, { request, stops }] of outcomes.entries()) {
    await expect(page.locator('#request h2')).toHaveText(request.title);
    await expect(page.locator('#request h2')).toBeFocused();
    await expect(page.locator('#gates dd')).toHaveText(stops.slice(0, -1).map((s) => s.text));
    await expect(page.locator('#ending')).toHaveText(stops.at(-1)!.text);
    await button(page, i < 7 ? 'Next request' : 'See how the day went').click();
  }
  const day = report(rules);
  await expect(page.locator('#result h2')).toHaveText(verdict(rules, day).title);
  await expect(count(page, 'out')).toHaveText(String(day.out));
});

test('following the tips leads to the calm day, and banning AI spoils it', async ({ page }) => {
  await page.goto('/control/?nogl');
  await button(page, 'Start the day').click();
  await button(page, 'Skip to 5:00').click();
  // One tip for each rule, and none is wasted.
  for (let tips = 0; tips < ruleIds.length; tips++) {
    await expect(page.locator('#tip')).not.toHaveText('Now ban AI and see');
    await page.locator('#tip').click();
  }
  for (const id of ['out', 'alone', 'hand', 'missed'])
    await expect(count(page, id)).toHaveText('0');
  await button(page, 'Now ban AI and see').click();
  const day = report(banned);
  await expect(page.locator('#result h2')).toHaveText(verdict(banned, day).title);
  await expect(count(page, 'out')).toHaveText(String(day.out));
});

test('Back, reload and links from the list keep the day', async ({ page }) => {
  await page.goto('/control/?nogl');
  await pick(page, listed!);
  await button(page, 'Start the day').click();
  await button(page, 'Next request').click();
  await page.reload();
  await expect(page.locator('#request h2')).toHaveText(requests[1]!.title);
  await expect(page.locator('#ending')).not.toBeEmpty();
  await button(page, 'Skip to 5:00').click();
  await page.locator('#log').getByRole('link', { name: requests[4]!.title }).click();
  await expect(page.locator('#request h2')).toHaveText(requests[4]!.title);
  await page.goBack();
  await expect(page.locator('#result')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.intro')).toBeVisible();
  await expect(page.getByRole('radio', { name: listed! })).toBeChecked();
});

test('a written day opens in the office', async ({ page }) => {
  await page.goto('/control/?nogl');
  await page.getByText('With AI banned', { exact: true }).click();
  await page.getByRole('link', { name: 'See this day in the office' }).click();
  await expect(page.locator('#result h2')).toHaveText(verdict(banned, report(banned)).title);
  await expect(page.locator('#result h2')).toBeInViewport();
});

test('the office acts a request out, and a click on a dial turns it', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/control/?tier=low');
  await worldReady(page);
  const box = (await page.locator('.stage canvas').boundingBox())!;
  const narrow = page.viewportSize()!.width < 900;
  // Clicks like a mouse. `canvas.click` first waits for quick frames, which slow machines lack.
  await page.mouse.click(
    box.x + box.width * (narrow ? 0.316 : 0.608),
    box.y + box.height * (narrow ? 0.87 : 0.86),
  );
  await expect(page.getByRole('radio', { name: listed! })).toBeChecked();
  await button(page, 'Start the day').click();
  await expect(page.locator('#ending')).toBeEmpty();
  const [first] = report({ ...noRules, tools: 'list' }).outcomes;
  await expect(page.locator('#gates dd').first()).toHaveText(first!.stops[0]!.text, {
    timeout: 30_000,
  });
  await expect(page.locator('#ending')).toHaveText(first!.stops.at(-1)!.text, { timeout: 30_000 });
  expect(errors).toEqual([]);
});

test('the next request never has to wait for this one', async ({ page }) => {
  await page.goto('/control/?tier=low');
  await worldReady(page);
  await button(page, 'Start the day').click();
  await button(page, 'Next request').click();
  await expect(page.locator('#request h2')).toHaveText(requests[1]!.title, { timeout: 2000 });
  await expect(page.locator('#gates dd')).toHaveCount(0);
  await button(page, 'Skip to 5:00').click();
  await expect(page.locator('#result h2')).toBeVisible({ timeout: 2000 });
});

test('the story never pulls back someone who has scrolled on', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/control/?tier=low');
  await worldReady(page);
  await button(page, 'Start the day').click();
  await page.locator('#closing-title').scrollIntoViewIfNeeded();
  // Losing the graphics tells the rest of the request at once.
  await page.locator('.stage canvas').dispatchEvent('webglcontextlost');
  await expect(page.locator('#ending')).not.toBeEmpty();
  await page.waitForTimeout(700);
  await expect(page.locator('#closing-title')).toBeInViewport();
});

test('a request cut short by lost graphics still gets its ending', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/control/?tier=low');
  await worldReady(page);
  await button(page, 'Start the day').click();
  await page.locator('.stage canvas').dispatchEvent('webglcontextlost');
  await expect(page.locator('html')).toHaveClass(/plain/);
  await expect(page.locator('#ending')).toHaveText(report(noRules).outcomes[0]!.stops.at(-1)!.text);
  await expect(page.locator('.photo')).toBeVisible();
});

test('the text stays put while the office loads', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    document.documentElement.dataset.moved = '0';
    new PerformanceObserver((list) => {
      const moved = document.documentElement.dataset;
      for (const shift of list.getEntries())
        moved.moved = String(Number(moved.moved) + (shift as unknown as { value: number }).value);
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('/control/?tier=low');
  await worldReady(page);
  await page.waitForTimeout(500);
  expect(Number(await page.locator('html').getAttribute('data-moved'))).toBeLessThan(0.05);
});

test('less motion means the ending of a request shows at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/control/?tier=low');
  await button(page, 'Start the day').click();
  await expect(page.locator('#ending')).not.toBeEmpty({ timeout: 2000 });
});

test('three days can be read without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/control/');
  await expect(page.locator('#rules')).toBeHidden();
  await expect(page.locator('details')).toHaveCount(3);
  await page.getByText('With no rules', { exact: true }).click();
  await expect(page.locator('details').first()).toContainText(
    report(noRules).outcomes[0]!.stops.at(-1)!.text,
  );
  await expect(page.locator('details').first().locator('.open')).toBeHidden();
  await context.close();
});
