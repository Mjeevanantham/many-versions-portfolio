import { expect, test, type Page } from '@playwright/test';
import { samples } from '../src/data/ask-samples';
import { createSearch } from '../src/lib/ask';
import { degree, site, skills } from '../src/me/site';
import { work } from './me';

/** A one-word tool from the skills list. */
const tool = skills.flatMap(({ tools }) => tools).find((name) => /^\w+$/.test(name))!;

const ask = async (page: Page, question: string) => {
  await page.getByLabel('Your question about my work').fill(question);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
};
const worldReady = (page: Page) =>
  expect(page.locator('html')).toHaveClass(/has-world/, { timeout: 45_000 });

test('the switchboard answers or refuses every sample question correctly', async ({ request }) => {
  const html = await (await request.get('/ask/')).text();
  const data = JSON.parse(/id="lines">(.+?)<\/script>/s.exec(html)![1]!);
  const search = createSearch(data.lines, data.tools, data.refuse);
  const wrong = samples.flatMap(([question, wanted]) => {
    const [first] = search.ask(question).hits;
    const right = wanted === null ? !first : !!first && [wanted].flat().includes(first.id);
    return right ? [] : [`${question} -> ${first?.id ?? 'refused'}`];
  });
  expect(wrong).toEqual([]);
  expect(html).toContain(`with ${samples.length} sample questions`);
});

test('every line names a next question that exists, and links to a real page', async ({
  page,
  request,
}) => {
  await page.goto('/ask/?nogl');
  const data = JSON.parse((await page.locator('#lines').textContent())!);
  const ids = data.lines.map(({ id }: { id: string }) => id);
  for (const { next } of data.lines) for (const id of next) expect(ids).toContain(id);
  const links = await page
    .locator('.from a')
    .evaluateAll((all) => all.map((a) => a.getAttribute('href')!));
  for (const link of new Set(links)) {
    const [path, hash] = link.split('#');
    const response = await request.get(path!);
    expect(response.ok(), link).toBe(true);
    if (hash) expect(await response.text(), link).toContain(`id="${hash}"`);
  }
});

test('answers show their source, own up to gaps, and work without 3D', async ({ page }) => {
  await page.goto('/ask/?nogl');
  const reply = page.locator('#reply');
  await ask(page, `Do you know ${tool} and Fortran?`);
  await expect(reply).toContainText('I have no line for “Fortran”, so I won’t guess.');
  await expect(reply).toContainText(`Yes, I work with ${tool}.`);
  await expect(reply.getByRole('link', { name: 'the recruiter page' })).toBeVisible();

  await ask(page, 'What is your salary?');
  await expect(reply.getByRole('heading', { name: 'I have no line for that' })).toBeVisible();
  await expect(reply.getByRole('link', { name: 'Email me this question' })).toHaveAttribute(
    'href',
    /subject=What%20is%20your%20salary%3F$/,
  );
  await reply.getByText('How I looked this up').click();
  await expect(reply.locator('.working li')).toHaveCount(3);

  await page.goBack();
  await expect(reply).toContainText(`Yes, I work with ${tool}.`);
  await page.reload();
  await expect(reply).toContainText(`Yes, I work with ${tool}.`);
  await page.goBack();
  await expect(page.getByRole('link', { name: 'What’s your current job?' })).toBeVisible();
});

test('a question is never sent anywhere', async ({ page }) => {
  await page.goto('/ask/?nogl');
  await page.waitForLoadState('networkidle');
  const sent: string[] = [];
  // Some browsers fetch the icon again when the address changes. That is fine.
  page.on('request', (r) => r.url().endsWith('/favicon.svg') || sent.push(r.url()));
  await ask(page, 'Where did you study?');
  await expect(page.locator('#reply')).toContainText(degree.place);
  await page.waitForTimeout(500);
  expect(sent).toEqual([]);
});

test('typed text is shown as text, never run as code', async ({ page }) => {
  await page.goto('/ask/?nogl');
  await ask(page, 'typescript and <img src=x onerror=alert(1)>');
  await expect(page.locator('#reply')).toContainText('<img src=x');
  await expect(page.locator('#reply img')).toHaveCount(0);
});

test('the board loads cleanly, and a click on a jack asks its question', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/ask/?tier=low');
  await worldReady(page);
  const canvas = page.locator('.stage canvas');
  const box = (await canvas.boundingBox())!;
  // On a phone the board fills the canvas. On a wide screen it fills the right half.
  for (const x of page.viewportSize()!.width < 900 ? [0.3, 0.36, 0.42] : [0.66, 0.7, 0.74]) {
    // Clicks like a mouse. `canvas.click` first waits for quick frames, which slow machines lack.
    await page.mouse.click(box.x + box.width * x, box.y + box.height * 0.42);
    if (await page.locator('.answer').count()) break;
  }
  await expect(page.locator('.answer h2').first()).toBeVisible();
  await ask(page, 'support and voice');
  await expect(page.locator('.answer')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('the text stays put while the board loads', async ({ page }) => {
  await page.addInitScript(() => {
    document.documentElement.dataset.moved = '0';
    new PerformanceObserver((list) => {
      const moved = document.documentElement.dataset;
      for (const shift of list.getEntries())
        moved.moved = String(Number(moved.moved) + (shift as unknown as { value: number }).value);
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('/ask/?tier=low');
  await worldReady(page);
  await page.waitForTimeout(500);
  expect(Number(await page.locator('html').getAttribute('data-moved'))).toBeLessThan(0.05);
});

test('the page still answers if the graphics stop working', async ({ page }) => {
  await page.goto('/ask/?tier=low');
  await worldReady(page);
  await page.locator('.stage canvas').dispatchEvent('webglcontextlost');
  await expect(page.locator('html')).toHaveClass('plain');
  await ask(page, 'Where are you based?');
  await expect(page.locator('#reply')).toContainText(`${site.city}, ${site.region}.`);
});

test('every answer can be read without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/ask/');
  const all = page.locator('.directory article');
  expect(await all.count()).toBeGreaterThan(12);
  await expect(page.locator('.directory article:visible')).toHaveCount(await all.count());
  await expect(page.locator('#ask')).toBeHidden();
  await page.getByRole('link', { name: work[0]!.title }).first().click();
  await expect(page.locator('#line-support')).toBeInViewport();
  await context.close();
});
