/** Who the site is about. Empty links are not shown. */
export const site = {
  /** The live address, for search engines and shared links. PUBLIC_SITE_URL overrides it. */
  url: 'https://example.com',
  name: 'Alex Example',
  /** Used in headings, and woven into the loom. */
  shortName: 'Alex',
  /** Read as “… in Rivertown”, and by search engines. */
  job: 'Software developer',
  city: 'Rivertown',
  region: 'Westshire, United Kingdom',
  /** Two-letter country code, for search engines. */
  country: 'GB',
  /** The line under the heading on the home page. */
  tagline: 'I build software that answers customers, and I look after it once it’s live.',
  description:
    'Alex is a software developer in Rivertown. This is a made-up person: replace every word in src/me with your own.',
  pitch:
    'I build software that answers customers, and I look after it once it’s live. This is a made-up person, so change me.',
  email: 'alex@example.com',
  /** Made from the recruiter page by `pnpm remake`. */
  resume: '/Alex-Example-resume.pdf',
  /** Counts page visits with Vercel Web Analytics. Turn it on in Vercel first, or its script is missing. */
  analytics: false,
  links: {
    LinkedIn: 'https://www.linkedin.com/in/example',
    GitHub: 'https://github.com/example',
  } as Record<string, string>,
};

export const degree = {
  title: 'BSc, Computer Science',
  place: 'Rivertown University',
  /** What the railway station board has room for. */
  sign: 'Rivertown Uni',
  period: '2018 to 2021',
};

/**
 * An award from your current job. It stands at that job's station on the recruiter page.
 * `award.webp`, beside this file, is the front of it. Use undefined if you have none.
 */
export const award: { title: string; kind: string; from: string } | undefined = {
  title: 'Best Invented Example',
  kind: 'Made-up Award',
  from: 'Northwind Workshop',
};

/**
 * Certificates from your current job. They stand beside the award, on a stand that turns.
 * Their pictures are `certificate-1.webp`, `certificate-2.webp` and so on, beside this file and in
 * this order. Use an empty list if you have none.
 */
export const certificates: { title: string; note?: string }[] = [
  { title: 'Tidy Example Data' },
  { title: 'Helping New Colleagues', note: '2025' },
];

/** A small line under their names. Use '' for none. */
export const certificatesNote = 'Made-up examples, to replace with your own.';

/** What working together is like. */
export const way =
  'I like small steps and plain words. You see something working every week, and you can always ask me why it works that way.';

/** Tools used in the work described on this site. */
export const skills = [
  { area: 'Web', tools: ['TypeScript', 'React', 'Astro'] },
  { area: 'Backend', tools: ['Python', 'Node.js'] },
  { area: 'Data', tools: ['PostgreSQL'] },
  { area: 'Shipping', tools: ['Docker', 'Linux'] },
];

/** Numbers you can stand behind. The first one is also what the flip clock counts to, up to 99. */
export const results = [
  { value: '12', what: 'made-up services built' },
  { value: '3', what: 'made-up teams helped' },
];
