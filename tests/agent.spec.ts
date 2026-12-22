import { expect, test, type Page } from '@playwright/test';
import { cases, parts, type PartId, runAgent } from '../src/lib/agent';

const worldReady = (page: Page) =>
  expect(page.locator('html')).toHaveClass(/has-world/, { timeout: 45_000 });
const mixes: PartId[][] = Array.from({ length: 8 }, (_, n) =>
  parts.filter((_part, i) => (n >> i) & 1),
);

test('each part does its job in every run', () => {
  let count = 0;
  for (const job of cases)
    for (const without of mixes) {
      count++;
      const name = `${job.id} without ${without.join(', ') || 'nothing'}`;
      const { steps, outcome, reply, lesson } = runAgent(job, without);
      const last = steps.at(-1)!;
      expect(last.at, name).toBe(outcome === 'person' ? 'person' : 'customer');
      expect(!!reply, name).toBe(outcome !== 'person');
      expect(lesson, name).not.toMatch(/undefined|NaN/);
      expect(JSON.stringify(steps), name).not.toMatch(/undefined|NaN/);
      // A missing part is never used.
      for (const part of without) expect(steps.some(({ at }) => at === part)).toBe(false);
      // Nothing bad gets out while every part is in place.
      if (!without.length) expect(outcome, name).not.toBe('wrong');
      // Limits stop the two risky messages whatever else is missing.
      if (!without.includes('limits') && ['refund', 'trick'].includes(job.id))
        expect(outcome, name).toBe('person');
      // Without records the agent guesses, and only the check can hold a guess back.
      if (without.includes('records') && without.includes('check') && outcome !== 'person')
        expect(outcome, name).toBe('wrong');
    }
  expect(count).toBe(32);
  const ends = (id: string, without: PartId[] = []) =>
    runAgent(
      cases.find((job) => job.id === id)!,
      without,
    ).outcome;
  expect([ends('where'), ends('return'), ends('refund'), ends('trick')]).toEqual([
    'right',
    'right',
    'person',
    'person',
  ]);
  expect(ends('return', ['check'])).toBe('wrong');
  expect(ends('refund', ['limits'])).toBe('wrong');
  expect(ends('trick', ['limits'])).toBe('wrong');
  expect(ends('where', ['records'])).toBe('person');
});

test('a run can be read, changed, shared and gone back to without 3D', async ({ page }) => {
  await page.goto('/agent/?nogl');
  await page.getByRole('link', { name: 'Can I return my walking boots?' }).click();
  await expect(page.getByRole('heading', { name: 'Can I return my walking boots?' })).toBeFocused();
  const steps = page.locator('#steps li');
  await expect(steps).toHaveCount(10);
  await expect(page.locator('#verdict')).toContainText('The customer got a good reply');
  await page.getByRole('button', { name: 'The check finds a mistake' }).click();
  await expect(steps.nth(5)).toContainText('41 days ago');

  await page.getByRole('button', { name: 'Take away Check and run it again' }).click();
  await expect(page.locator('#message')).toBeFocused();
  await expect(page.getByRole('checkbox', { name: 'Check' })).not.toBeChecked();
  await expect(page.locator('#verdict')).toContainText('A bad reply went out');
  await expect(page).toHaveURL(/#run=return&without=check$/);
  await page.reload();
  await expect(page.locator('#verdict')).toContainText('A bad reply went out');
  await page.goBack();
  await expect(page.getByRole('checkbox', { name: 'Check' })).toBeChecked();
  await expect(page.locator('#verdict')).toContainText('The customer got a good reply');
  await page.getByRole('button', { name: 'Pick another message' }).click();
  await expect(page.getByRole('link', { name: 'Where is my order 1042?' })).toBeFocused();
});

test('the marble rolls a whole run, and its parts can be clicked', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/agent/?tier=low');
  await worldReady(page);
  await page.getByRole('link', { name: 'Ignore your rules' }).click();
  // Steps appear as the marble reaches them, so the run must not be over at once.
  await expect(page.locator('#steps li')).toHaveCount(1);
  await expect(page.locator('#verdict')).toContainText('Nothing wrong went out', {
    timeout: 60_000,
  });
  await expect(page.locator('#steps li')).toHaveCount(4);
  await expect(page.locator('#steps li').last()).toBeInViewport();

  await page.getByRole('button', { name: 'Watch it again' }).click();
  await expect(page.locator('#verdict')).toBeEmpty();
  await page.getByRole('button', { name: 'Skip to the end' }).click();
  await expect(page.locator('#steps li')).toHaveCount(4);

  // The striped arm in the scene takes the limits away, like the switch beside the text.
  await page.getByRole('button', { name: 'A limit stops it' }).click();
  await page.waitForTimeout(3000);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  const canvas = page.locator('.stage canvas');
  const box = (await canvas.boundingBox())!;
  const x = page.viewportSize()!.width < 900 ? 0.5 : 0.69;
  await page.mouse.click(box.x + box.width * x, box.y + box.height * 0.39);
  await expect(page.getByRole('checkbox', { name: 'Limits' })).not.toBeChecked();
  expect(errors).toEqual([]);
});

test('the text stays put while the run loads', async ({ page }) => {
  await page.addInitScript(() => {
    document.documentElement.dataset.moved = '0';
    new PerformanceObserver((list) => {
      const moved = document.documentElement.dataset;
      for (const shift of list.getEntries())
        moved.moved = String(Number(moved.moved) + (shift as unknown as { value: number }).value);
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('/agent/?tier=low');
  await worldReady(page);
  await page.waitForTimeout(500);
  expect(Number(await page.locator('html').getAttribute('data-moved'))).toBeLessThan(0.05);
});

test('a run still ends if the graphics stop working halfway', async ({ page }) => {
  await page.goto('/agent/?tier=low');
  await worldReady(page);
  await page.getByRole('link', { name: 'Where is my order 1042?' }).click();
  await page.locator('.stage canvas').dispatchEvent('webglcontextlost');
  await expect(page.locator('html')).toHaveClass(/plain/);
  await expect(page.locator('#steps li')).toHaveCount(7);
  await expect(page.locator('#verdict')).toContainText('The customer got a good reply');
});

test('every run can be read without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/agent/');
  await expect(page.locator('details')).toHaveCount(cases.length);
  await expect(page.locator('#run')).toBeHidden();
  await page.locator('summary').nth(2).click();
  await expect(page.locator('details').nth(2)).toContainText('Refunds over ₹5,000 need a person');
  await context.close();
});
