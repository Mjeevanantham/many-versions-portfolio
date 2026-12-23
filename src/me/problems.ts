import type { Problem } from '@/lib/content';

/**
 * The problems a founder can pick, and the work that answers each one. `work` and `role` are the
 * `order` numbers in src/me/work and src/me/roles. Add a problem only when there is real work
 * behind it. The pop-up book has four scenes, drawn for these four stories in this order.
 */
export const problems: Problem[] = [
  {
    id: 'support',
    problem: 'Customers wait too long for answers.',
    work: 1,
    onAgentPage: true,
  },
  {
    id: 'governance',
    problem: 'We can’t see how our people use AI.',
    work: 2,
    onAgentPage: true,
    onControlPage: true,
  },
  {
    id: 'voice',
    problem: 'Leads go cold before anyone calls.',
    work: 3,
  },
  {
    id: 'production',
    problem: 'Our software isn’t ready for real customers yet.',
    role: 2,
    title: 'A CRM taken to production',
    summary:
      'I built 50+ production APIs for a CRM used by more than 500 people, designed its role-based access, and led its move to Docker and production.',
  },
];
