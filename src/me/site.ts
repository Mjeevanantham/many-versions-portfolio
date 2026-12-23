/** Who the site is about. Empty links are not shown. */
export const site = {
  /** The live address, for search engines and shared links. PUBLIC_SITE_URL overrides it. */
  url: 'https://v-jeeva.vercel.app',
  name: 'Jeevanantham M',
  /** Used in headings, and woven into the loom. */
  shortName: 'Jeeva',
  // Off for now: nameTamil: 'ஜீவா',
  /** Read as “… in Coimbatore”, and by search engines. */
  job: 'Full stack developer',
  city: 'Coimbatore',
  region: 'Tamil Nadu, India',
  /** Two-letter country code, for search engines. */
  country: 'IN',
  /** The line under the heading on the home page. */
  tagline: 'I build AI agents for support and sales, and the tools to govern them.',
  description:
    'Jeeva is a full stack developer in Coimbatore, India. AI agents for customer support and sales, and the tools to govern them.',
  pitch:
    'I build AI agents for support and sales, and the tools to govern them. Since 2023 I’ve worked across backend, web and mobile.',
  email: 'mjeevanantham04@gmail.com',
  /** Made from the recruiter page by `pnpm resume`. */
  resume: '/Jeevanantham-M-resume.pdf',
  /** Counts page visits with Vercel Web Analytics. Turn it on in Vercel first, or its script is missing. */
  analytics: true,
  links: {
    LinkedIn: 'https://www.linkedin.com/in/jeevanantham-dev',
    GitHub: 'https://github.com/Mjeevanantham',
  } as Record<string, string>,
};

export const degree = {
  title: 'B.Tech, Computer Science and Business Systems',
  place: 'Bannari Amman Institute of Technology',
  /** What the railway station board has room for. */
  sign: 'Bannari Amman',
  period: '2020 to 2024',
};

/**
 * An award from your current job. It stands at that job's station on the recruiter page.
 * `award.webp`, beside this file, is the front of it. Use undefined if you have none.
 */
export const award: { title: string; kind: string; from: string } | undefined = undefined;

/**
 * Certificates from your current job. They stand beside the award, on a stand that turns.
 * Their pictures are `certificate-1.webp`, `certificate-2.webp` and so on, beside this file and in
 * this order. Use an empty list if you have none.
 */
export const certificates: { title: string; note?: string }[] = [];

/** A small line under their names. Use '' for none. */
export const certificatesNote = '';

/** What working together is like. */
export const way =
  'I design the system, write the code, and join the meeting about what it should cost. You talk to the person who builds it.';

/** Tools used in the work described on this site. */
export const skills = [
  { area: 'AI', tools: ['Agents and tool calling', 'Retrieval (RAG)', 'LangChain'] },
  { area: 'Web and mobile', tools: ['Next.js', 'React', 'TypeScript', 'Flutter'] },
  { area: 'Backend', tools: ['Node.js', 'NestJS', 'GraphQL', 'Python', 'FastAPI'] },
  { area: 'Data', tools: ['PostgreSQL', 'MongoDB', 'Neo4j', 'Qdrant'] },
  { area: 'Shipping', tools: ['Docker', 'CI/CD', 'Linux'] },
];

/** Numbers you can stand behind. The first one is also what the flip clock counts to, up to 99. */
export const results = [
  { value: '50+', what: 'production APIs built for a CRM' },
  { value: '500+', what: 'people using that CRM' },
  { value: '~30%', what: 'faster responses from its busiest APIs' },
  { value: '10+', what: 'ERP screens delivered as frontend lead' },
];
