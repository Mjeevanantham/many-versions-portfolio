import type { PartId } from '@/lib/agent';

/** The journey of one request through an AI agent. */
export const agentSteps = [
  'A request comes in.',
  'The agent plans its steps.',
  'Its tools look things up.',
  'The answer is checked, then sent.',
];

/** What each removable part of the agent is for. */
export const partNotes: Record<PartId, { name: string; text: string }> = {
  limits: {
    name: 'Limits',
    text: 'Rules the agent can’t talk its way round. They look at what it’s about to do, not at how the question is worded.',
  },
  records: {
    name: 'Records',
    text: 'What’s true right now, looked up fresh for every question. Without them, a reply is a guess.',
  },
  check: {
    name: 'Check',
    text: 'Compares what the reply says with the records before the customer sees it, and sends mistakes back.',
  },
};
