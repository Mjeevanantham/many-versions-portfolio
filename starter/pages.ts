import { site } from './site.ts';

/**
 * How each page appears in search results and shared links. `picture` describes the share picture,
 * and `card` holds the words printed on it: a heading, then a smaller line if there is one.
 * Pictures are in public/share, made by `pnpm pictures`.
 */
export const pages = {
  home: {
    title: 'Alex Example: software developer',
    description: site.description,
    picture:
      'Eight scenes in two rows: a train, a pop-up shop, trays of parts, a loom, a marble run, a claw machine, an office and a switchboard.',
  },
  recruiter: {
    title: 'Alex Example: software developer for hire',
    description:
      'Roles, results and projects of Alex Example, a software developer in Rivertown. Take the train ride, or print everything on one page.',
    picture: 'A small blue train climbs over a stone viaduct in the hills.',
    card: ['Alex Example', 'Software developer in Rivertown.'],
  },
  founder: {
    title: 'Alex: software for growing businesses',
    description: 'Pick the problem that sounds like yours and see how I would solve it.',
    picture: 'A pop-up book where a robot in a headset talks with four customers by phone.',
    card: ['What’s\nslowing\nyour\nbusiness\ndown?'],
  },
  developer: {
    title: 'Alex: software you can take apart',
    description: 'A repair bench in your browser. Take a machine apart and see the work behind it.',
    picture: 'A machine taken apart in mid-air, with its circuit boards and knobs in a row.',
    card: ['Software\nyou can\ntake\napart.'],
  },
  agent: {
    title: 'Watch an AI agent work, step by step',
    description:
      'Follow one customer message through an AI agent: plan, limits, records, write and check. Then take a part away and see what goes wrong.',
    picture: 'A marble run on an orange wall, with signs for each step of an AI agent.',
    card: ['Watch an\nAI agent\nanswer a\ncustomer.'],
  },
  break: {
    title: 'Break the agent: trick a claw machine that believes you',
    description:
      'Type anything to trick a pretend AI agent out of an address, money or a secret code. See which safeguard stops it, then switch that off.',
    picture: 'A red claw machine with a sign that reads “Say anything” and a claw with two eyes.',
    card: ['This claw\nbelieves\nanything\nyou tell it.'],
  },
  control: {
    title: 'Control room: set the AI rules for an office',
    description:
      'Decide how eight people may use AI, then watch one day go by. Too loose and secrets get out. Too strict and people go around you.',
    picture:
      'An office with its front off: four rooms, glass pipes, and a control room with dials below.',
    card: ['Everyone\nhere uses AI.\nYou set\nthe rules.'],
  },
  ask: {
    title: 'Ask Alex: a switchboard that answers questions',
    description:
      'Ask about my work, roles and tools. A small search finds the answer, shows how it got there, and says so when it has none.',
    picture: 'A green telephone switchboard with coloured cords plugged into it.',
    card: ['Ask me\nsomething.'],
  },
  explore: {
    title: 'Alex: software that holds together',
    description: 'The scenic route through my work: a loom that weaves the page as you scroll.',
    picture: 'The name Alex woven in white thread on a dark blue loom.',
    card: ['Software that holds together.'],
  },
} as const;

export type PageId = keyof typeof pages;
