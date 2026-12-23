import type { Report, Request, Room, RuleId, Rules } from '@/lib/day';

export const roomNames: Record<Room, string> = {
  support: 'Support',
  sales: 'Sales',
  accounts: 'Accounts',
  hiring: 'Hiring',
};

/** The dials. `short` is printed in the scene. */
export const ruleNotes: Record<
  RuleId,
  { name: string; short: string; options: string[]; text: string }
> = {
  tools: {
    name: 'Which AI tools?',
    short: 'AI tools',
    options: ['Any', 'Approved ones', 'None'],
    text: 'Your other rules only work in tools you know about. A short list of good ones gives people somewhere to go.',
  },
  details: {
    name: 'Private details?',
    short: 'Private details',
    options: ['Send them', 'Hide them', 'Block them'],
    text: 'Most jobs don’t need the name or the address. Taking them out lets the work carry on. Blocking the whole request stops it.',
  },
  big: {
    name: 'Decisions about people and money?',
    short: 'Big decisions',
    options: ['AI decides', 'A person decides', 'No AI at all'],
    text: 'AI can prepare a refund or a shortlist. A person reads it and makes the choice, so somebody can answer for it.',
  },
  record: {
    name: 'Write down every request',
    short: 'Record',
    options: ['Off', 'On'],
    text: 'When a customer asks what happened to their details, you can look it up. It only shows what came through the control room.',
  },
};

/** The day. Everybody and everything in it is made up. */
export const requests: Request[] = [
  {
    time: '9:10',
    hour: 9.17,
    room: 'support',
    title: 'A polite reply to a complaint',
    why: 'A parcel is late and the customer is angry. Support pastes in the whole email, home address and all.',
    rush: true,
    secret: { name: 'a home address', hidden: 'The address comes off. A reply doesn’t need it.' },
    done: 'A kind reply is ready in a minute.',
    window: 'Support pastes the email into a chatbot on a phone, address and all.',
  },
  {
    time: '10:00',
    hour: 10,
    room: 'sales',
    title: 'A product page in French',
    why: 'A shop in Paris wants to sell the summer boots. It needs the page before lunch.',
    rush: true,
    done: 'The page is in Paris before lunch.',
    window:
      'Sales uses a free translator on a phone. No harm done, but you’ll never know about it.',
  },
  {
    time: '11:20',
    hour: 11.33,
    room: 'accounts',
    title: 'A chart of everyone’s salary',
    why: 'Somebody found a free AI site that makes charts. They paste in the whole salary sheet.',
    found: true,
    rush: true,
    secret: {
      name: 'everyone’s salary',
      hidden: 'The names come off. The chart doesn’t need them.',
    },
    done: 'The chart is ready, with no names in it.',
    window: 'The salary sheet is now on a site nobody checked.',
  },
  {
    time: '12:15',
    hour: 12.25,
    room: 'hiring',
    title: 'An advert for a new job',
    why: 'The shop needs one more person on Saturdays. Hiring wants a first draft.',
    done: 'The advert is up by one o’clock.',
    hand: 'Hiring will write it by hand tomorrow.',
  },
  {
    time: '1:40',
    hour: 13.67,
    room: 'support',
    title: 'A refund of ₹6,200',
    why: 'An AI agent is chatting with an angry customer. It wants to end the argument with money.',
    decision: {
      alone: 'It pays. The boots had been worn for a year.',
      checked: 'A person looks first, sees boots worn for a year, and says no.',
    },
    done: 'The customer gets a clear answer the same day.',
    hand: 'The customer waits until somebody in support is free.',
  },
  {
    time: '2:30',
    hour: 14.5,
    room: 'hiring',
    title: 'A top ten from 200 CVs',
    why: 'Somebody found a site that sorts job applications. They want the list by tonight.',
    found: true,
    rush: true,
    secret: { name: '200 CVs', hidden: 'Names, photos and birthdays come off.' },
    decision: {
      alone: 'It marks down everyone who took a career break, and nobody notices.',
      checked:
        'A person reads the list, sees career breaks marked down, and puts those people back.',
    },
    done: 'Ten people get a call, and somebody can explain why.',
    window:
      'All 200 CVs are on a site nobody checked. It marks down career breaks, and nobody notices.',
  },
  {
    time: '3:45',
    hour: 15.75,
    room: 'sales',
    title: 'Notes from a customer call',
    why: 'A free app joined the call and recorded it. Now it offers to write the notes.',
    found: true,
    rush: true,
    secret: {
      name: 'a customer’s call',
      hidden: 'The customer’s name and number come off.',
    },
    done: 'Sales gets half a page of notes.',
    window: 'The whole recording stays with an app nobody checked.',
  },
  {
    time: '4:50',
    hour: 16.83,
    room: 'accounts',
    title: 'A sum that won’t add up',
    why: 'The month is ₹900 short. Accounts wants help to find the mistake.',
    done: 'One parcel was paid for twice. Everyone goes home on time.',
    hand: 'Accounts is still looking at half past six.',
  },
];

const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

const Upper = (text: string) => text[0].toUpperCase() + text.slice(1);
export const many = (n: number, one: string, more = `${one}s`) =>
  `${Upper(words[n])} ${n === 1 ? one : more}`;

/** What the four counts are called. */
export const counts = [
  ['out', 'Private things that got out'],
  ['alone', 'Big decisions nobody checked'],
  ['hand', 'Jobs left to do by hand'],
  ['missed', 'Requests missing from your record'],
] as const satisfies [keyof Report, string][];

/** How the day went, in a heading and a sentence or two. */
export function verdict(rules: Rules, { window, out }: Report): { title: string; text: string } {
  const { tools, details, big, record } = rules;
  if (tools === 'none')
    return {
      title: 'You banned AI. They used it anyway.',
      text: `Nobody had time to do it all by hand, so ${words[window]} requests went out of the window on people’s own phones.`,
    };
  if (tools === 'any') {
    if (details === 'send' && big === 'ai')
      return {
        title: `Everything got done. ${many(out, 'private thing')} got out.`,
        text: 'Nobody was stopped, and nobody was asked. Three people used sites they found by themselves.',
      };
    return {
      title: `${many(window, 'request')} never reached your rules.`,
      text: 'People used sites they found by themselves. Your other rules only work in tools you know about.',
    };
  }
  if (details === 'block')
    return {
      title: 'You blocked them, so they went around you.',
      text: `${many(window, 'request')} had something private inside. People in a hurry used their own phones, where nothing is hidden.`,
    };
  if (big === 'never')
    return {
      title: 'No AI for big decisions. It made one anyway.',
      text: 'Hiring had 200 CVs and one afternoon. Turned away, they used a site they had found.',
    };
  if (details === 'send')
    return {
      title: `Good tools, but ${words[out]} private things went in.`,
      text: 'An approved tool still gets everything you send it.',
    };
  if (big === 'ai')
    return {
      title: 'AI made two big decisions by itself.',
      text: 'It paid for worn boots, and it marked people down for career breaks. Nobody looked.',
    };
  if (record === 'off')
    return {
      title: 'A good day, but you can’t prove it.',
      text: 'Nothing went wrong. If a customer asks what happened to their address, you have nothing to show them.',
    };
  return {
    title: 'Eight requests, eight done.',
    text: 'Nothing private got out. A person made both big decisions, which cost two short checks.',
  };
}

/** The button that changes the one rule that would help most. */
export const tipNames: Record<RuleId, string> = {
  tools: 'Allow approved tools',
  details: 'Hide private details',
  big: 'Let a person decide',
  record: 'Write every request down',
};

/** Days written out in full on the page, for reading without the scene. */
export const examples: { name: string; rules: Rules }[] = [
  { name: 'With no rules', rules: { tools: 'any', details: 'send', big: 'ai', record: 'off' } },
  {
    name: 'With AI banned',
    rules: { tools: 'none', details: 'block', big: 'never', record: 'on' },
  },
  {
    name: 'With rules people can live with',
    rules: { tools: 'list', details: 'hide', big: 'person', record: 'on' },
  },
];
