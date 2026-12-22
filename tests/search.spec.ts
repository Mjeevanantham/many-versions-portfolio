import { expect, test } from '@playwright/test';
import { pages } from '../src/me/pages';
import { site } from '../src/me/site';

const paths = Object.keys(pages).map((id) => ({ id, path: id === 'home' ? '/' : `/${id}/` }));
const inside = (html: string, pattern: RegExp) => html.match(pattern)?.[1];

test('every page has its own title, description, address and share picture', async ({
  request,
}) => {
  const seen = new Set<string>();
  for (const { id, path } of paths) {
    const html = await (await request.get(path)).text();
    const title = inside(html, /<title>(.+?)<\/title>/)!;
    const description = inside(html, /name="description" content="(.+?)"/)!;
    expect(title.length, title).toBeLessThanOrEqual(65);
    expect(description.length, description).toBeLessThanOrEqual(160);
    seen.add(title).add(description);
    expect(html).not.toContain('noindex');
    expect(inside(html, /rel="canonical" href="(.+?)"/)).toBe(site.url + path);

    const picture = inside(html, /property="og:image" content="(.+?)"/)!;
    expect(picture).toBe(`${site.url}/share/${id}.jpg`);
    const file = await request.get(new URL(picture).pathname);
    expect(file.headers()['content-type']).toContain('image/jpeg');
    // Some chat apps drop larger pictures.
    expect((await file.body()).length).toBeLessThan(300_000);
  }
  expect(seen.size).toBe(paths.length * 2);
});

test('search engines get a sitemap of every page, and skip the 404 page', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Allow: /');
  expect(robots).toContain(`Sitemap: ${site.url}/sitemap-index.xml`);
  const map = await (await request.get('/sitemap-0.xml')).text();
  const listed = [...map.matchAll(/<loc>(.+?)<\/loc>/g)].map(([, url]) => url).sort();
  expect(listed).toEqual(paths.map(({ path }) => site.url + path).sort());
  expect(await (await request.get('/no-such-page')).text()).toContain('noindex');
});
