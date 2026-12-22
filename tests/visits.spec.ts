import { expect, test } from '@playwright/test';
import { visitAddress } from '../src/lib/visits';

test('a counted visit never carries a question or anything else a visitor typed', () => {
  const site = 'https://example.com';
  expect(visitAddress(`${site}/ask/#q=do%20you%20know%20my%20name`)).toBe(`${site}/ask/`);
  expect(visitAddress(`${site}/break/#say=my%20secret&off=own`)).toBe(`${site}/break/`);
  expect(visitAddress(`${site}/ask/?q=secret&email=a@b.c#q=secret`)).toBe(`${site}/ask/`);
  expect(visitAddress(`${site}/agent/#message=2&off=limits`)).toBe(`${site}/agent/`);
  expect(visitAddress(`${site}/recruiter/?utm_source=resume&tier=low#sheet`)).toBe(
    `${site}/recruiter/?utm_source=resume`,
  );
});
