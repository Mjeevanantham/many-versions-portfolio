import { expect, test } from '@playwright/test';

/** The first owner’s own facts. `pnpm start-fresh` removes this file. */
test('shows only confirmed role facts, degree line, and active contact treadles', async ({
  page,
}) => {
  await page.goto('/explore/?nogl');

  // Every role carries a story.
  await expect(page.locator('.role')).toHaveCount(2);
  await expect(page.locator('.tapestry')).toHaveCount(2);
  await expect(page.locator('.role-story')).toHaveCount(2);
  await expect(page.locator('.role-story').first()).toContainText('AI assistants and agents');
  await expect(page.locator('.role-story').nth(1)).toContainText('50+ production APIs for a CRM');
  await expect(page.locator('.role').nth(1)).toContainText('October 2023 to March 2026');
  await expect(page.locator('.role').nth(1)).toContainText('I joined as an intern');

  // Degree appears as a single text line below Roles with no tapestry.
  await expect(page.locator('.roles-degree')).toHaveText(
    'B.Tech, Computer Science and Business Systems, Bannari Amman Institute of Technology, 2020 to 2024.',
  );

  // A fact that is not given is left out.
  const voice = page.locator('.project', { hasText: 'A voice agent for sales' });
  await expect(voice).toHaveCount(1);
  await expect(voice.locator('dt', { hasText: 'My part' })).toHaveCount(0);

  const treadles = page.locator('#contact .treadles a');
  await expect(treadles).toHaveCount(3);
  await expect(treadles.nth(0)).toHaveAttribute('href', 'mailto:mjeevanantham04@gmail.com');
  await expect(treadles.nth(1)).toHaveAttribute(
    'href',
    'https://www.linkedin.com/in/jeevanantham-dev',
  );
  await expect(treadles.nth(2)).toHaveAttribute('href', 'https://github.com/Mjeevanantham');
});
