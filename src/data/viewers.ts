/**
 * One entry per version of the site. The home page lists them in this order.
 * To add one: add an entry here, a page at src/pages/<id>.astro, and a door style in chooser.css.
 */
export const viewers = [
  {
    id: 'recruiter',
    title: 'I’m hiring',
    line: 'My roles, results and projects, told as a train ride.',
  },
  {
    id: 'founder',
    title: 'I run a business',
    line: 'Pick a problem and watch a paper world solve it.',
  },
  {
    id: 'developer',
    title: 'I build software',
    line: 'See how an AI agent works, one part at a time.',
  },
  {
    id: 'explore',
    title: 'I’m just looking',
    line: 'Take the scenic route, woven on a loom.',
  },
  {
    id: 'agent',
    title: 'I’m curious about AI',
    line: 'Follow a marble through an AI agent, and take parts away.',
  },
  {
    id: 'break',
    title: 'I like breaking things',
    line: 'Trick a claw machine into dropping what it should keep.',
  },
  {
    id: 'control',
    title: 'I worry about AI',
    line: 'Set the rules for an office, then watch one day go by.',
  },
  {
    id: 'ask',
    title: 'I have a question',
    line: 'Type it and watch a switchboard find the answer.',
  },
] as const;

export type ViewerId = (typeof viewers)[number]['id'];
