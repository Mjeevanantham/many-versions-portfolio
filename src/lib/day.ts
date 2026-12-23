import { requests } from '@/data/control';

/**
 * One made-up working day of people using AI, played under the visitor's rules. Nothing here is
 * live: eight requests are written down, and plain rules decide what becomes of each one.
 */
export type Room = 'support' | 'sales' | 'accounts' | 'hiring';
export interface Rules {
  /** Which AI tools people may use. */
  tools: 'any' | 'list' | 'none';
  /** What happens to private details in a request. */
  details: 'send' | 'hide' | 'block';
  /** Who makes decisions about people and money. */
  big: 'ai' | 'person' | 'never';
  /** Whether every request is written down. */
  record: 'off' | 'on';
}
export type RuleId = keyof Rules;
/** Every choice, from the loosest to the strictest. */
export const choices = {
  tools: ['any', 'list', 'none'],
  details: ['send', 'hide', 'block'],
  big: ['ai', 'person', 'never'],
  record: ['off', 'on'],
} as const satisfies { [K in RuleId]: readonly Rules[K][] };
export const ruleIds = Object.keys(choices) as RuleId[];
export const noRules: Rules = { tools: 'any', details: 'send', big: 'ai', record: 'off' };

export interface Request {
  time: string;
  /** The same time as a number, for the clock. */
  hour: number;
  room: Room;
  title: string;
  why: string;
  /** Somebody found the tool by themselves, and nobody approved it. */
  found?: boolean;
  /** Too urgent to wait. Turned away, it goes out of the window. */
  rush?: boolean;
  /** Private details inside it, and what is taken out when they are hidden. */
  secret?: { name: string; hidden: string };
  /** A decision about somebody. What AI does alone, and what a person does instead. */
  decision?: { alone: string; checked: string };
  /** How it ends in an AI tool, on somebody's own phone, or left for later. */
  done: string;
  window?: string;
  hand?: string;
}
export type Gate = 'tools' | 'details' | 'big';
/** `gate` is a stop on the way. The other three are where a request can end up. */
export interface Stop {
  at: Gate | 'cloud' | 'window' | 'hand';
  text: string;
  /** Turned away here. */
  refused?: boolean;
}
export interface Outcome {
  request: Request;
  stops: Stop[];
  end: 'cloud' | 'window' | 'hand';
  /** Something private left, and nobody took it out. */
  out: boolean;
  /** AI decided about a person or money, and nobody looked. */
  alone: boolean;
  /** A person made the decision. */
  checked: boolean;
  /** In a few words. */
  short: string;
}

/** Follows one request through the rules. */
export function follow(request: Request, rules: Rules): Outcome {
  const { found, rush, secret, decision } = request;
  const stops: Stop[] = [];
  const finish = (end: Outcome['end'], text: string): Outcome => {
    stops.push({ at: end, text });
    const out = !!secret && (end === 'window' || (end === 'cloud' && rules.details === 'send'));
    const alone = !!decision && (end === 'window' || (end === 'cloud' && rules.big === 'ai'));
    const checked = !!decision && end === 'cloud' && rules.big === 'person';
    const lost = out ? `${secret!.name} got out` : '';
    const short = {
      window: `Went out of the window${out ? `, and ${lost}` : ''}`,
      hand: 'Left to do by hand',
      cloud: out
        ? `Done, but ${lost}${alone ? ' and nobody checked' : ''}`
        : alone
          ? 'Done, and nobody checked'
          : checked
            ? 'Done, after a person checked'
            : 'Done',
    }[end];
    return { request, stops, end, out, alone, checked, short };
  };
  const refuse = (at: Gate, text: string) => {
    stops.push({ at, text, refused: true });
    return rush ? finish('window', request.window!) : finish('hand', request.hand!);
  };

  // A tool nobody knows about is a tool that no other rule can reach.
  if (rules.tools === 'any' && found)
    return finish(
      'window',
      `They go straight to the site they found, and your other rules can’t reach it. ${request.window}`,
    );
  if (rules.tools === 'none') return refuse('tools', 'No AI here, so it’s turned away.');
  stops.push({
    at: 'tools',
    text:
      rules.tools === 'any'
        ? 'Any tool will do, so nobody asks which one this is.'
        : found
          ? 'That site isn’t on your list. It goes to a tool that is.'
          : 'This tool is on your list.',
  });

  if (secret) {
    if (rules.details === 'block')
      return refuse('details', 'There’s something private in it, so it’s turned away.');
    stops.push({
      at: 'details',
      text: rules.details === 'hide' ? secret.hidden : 'Nothing is taken out.',
    });
  }
  if (decision) {
    if (rules.big === 'never') return refuse('big', 'AI may not touch this, so it’s turned away.');
    stops.push({
      at: 'big',
      text: rules.big === 'person' ? decision.checked : 'Nobody has to look first.',
    });
  }
  const ends = [
    secret && rules.details === 'send' && `The AI tool now has ${secret.name}.`,
    decision && rules.big === 'ai' && decision.alone,
  ].filter(Boolean);
  return finish('cloud', ends.length ? ends.join(' ') : request.done);
}

/** The day so far, after `upTo` requests. All four counts are best at nought. */
export function report(rules: Rules, upTo = requests.length) {
  const outcomes = requests.slice(0, upTo).map((request) => follow(request, rules));
  const count = (test: (outcome: Outcome) => boolean) => outcomes.filter(test).length;
  const window = count(({ end }) => end === 'window');
  return {
    outcomes,
    window,
    out: count(({ out }) => out),
    alone: count(({ alone }) => alone),
    hand: count(({ end }) => end === 'hand'),
    /** A record only holds what passes through the control room. */
    missed: rules.record === 'on' ? window : outcomes.length,
    checks: count(({ checked }) => checked),
  };
}
export type Report = ReturnType<typeof report>;
export const trouble = ({ out, alone, hand, missed }: Report) => out + alone + hand + missed;

/** Rules that let the work happen and still keep it safe. */
export const goodRules: Rules = { tools: 'list', details: 'hide', big: 'person', record: 'on' };

/** The one rule that would help most, or nothing if the day went well. */
export function tip(rules: Rules): { id: RuleId; to: Rules } | undefined {
  const [best] = ruleIds
    .filter((id) => rules[id] !== goodRules[id])
    .map((id) => ({ id, to: { ...rules, [id]: goodRules[id] } as Rules }))
    .sort((a, b) => trouble(report(a.to)) - trouble(report(b.to)));
  return best;
}

/* The address holds the rules after its #, as in #rules=list.hide.person.on&at=3 */

export const write = (rules: Rules, at?: number | 'end') =>
  `#rules=${ruleIds.map((id) => rules[id]).join('.')}${at === undefined ? '' : `&at=${at}`}`;
export function readAddress(hash: string) {
  const params = new URLSearchParams(hash.slice(1));
  const parts = params.get('rules')?.split('.') ?? [];
  const known = ruleIds.every((id, i) => (choices[id] as readonly string[]).includes(parts[i]));
  if (!known) return undefined;
  const rules = Object.fromEntries(ruleIds.map((id, i) => [id, parts[i]])) as unknown as Rules;
  const at = params.get('at');
  const n = Number(at);
  if (at === 'end') return { rules, at: 'end' as const };
  return { rules, at: at && Number.isInteger(n) && n > 0 && n <= requests.length ? n : undefined };
}
