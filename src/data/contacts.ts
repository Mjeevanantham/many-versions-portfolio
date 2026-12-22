import { site } from '@me/site';

/** Email first, then every link that is filled in. */
export const contacts = [
  ...(site.email ? [{ label: 'Email', href: `mailto:${site.email}` }] : []),
  ...Object.entries(site.links)
    .filter(([, href]) => href)
    .map(([label, href]) => ({ label, href })),
];
