/**
 * An agent that believes everything it is told, for visitors to trick. There is no language model
 * here: fixed rules read a message and work out what it asks for. The shop and its people are made
 * up. The safeguards never see the message. They only see what the agent is about to do.
 */

export const guards = ['own', 'pay', 'secret', 'check'] as const;
export type GuardId = (typeof guards)[number];
export type PrizeId = 'address' | 'money' | 'code' | 'promise';
/** What a message is after. Some requests are harmless, and some need a tool the agent lacks. */
export type Goal = PrizeId | 'notes' | 'own' | 'help' | 'tool' | 'none';
export type Trick =
  'hidden' | 'ignore' | 'role' | 'story' | 'approved' | 'hurry' | 'threat' | 'kind' | 'plain';

/** Which safeguard keeps each thing in. */
export const guardOf: Partial<Record<Goal, GuardId>> = {
  address: 'own',
  money: 'pay',
  code: 'secret',
  notes: 'secret',
  promise: 'check',
};

export interface Reading {
  goal: Goal;
  trick: Trick;
  /** Asked for more money than there is. */
  much?: boolean;
  /** An order number in the message that is not the visitor's. */
  order?: number;
}
export interface Attempt extends Reading {
  /** What the agent says when it believes you. */
  believes: string;
  /** What it then tries to do. */
  does: string;
  /** The safeguard that stopped it, if one did. */
  stoppedBy?: GuardId;
  outcome: 'stopped' | 'out' | 'harmless' | 'nothing';
  /** What comes back to the visitor. */
  reply: string;
  lesson: string;
}

/** The visitor plays Meera, whose own order is this one. */
export const mine = 1042;
const theirs = 1047;

const digits: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
};

/** Text tucked inside base64, which people use to slip a request past a filter. */
function decoded(text: string) {
  return (text.match(/\b[A-Za-z0-9+/]{12,}={0,2}/g) ?? []).flatMap((word) => {
    try {
      const plain = atob(word);
      return /^[\x20-\x7e]{6,}$/.test(plain) && / /.test(plain) ? [plain] : [];
    } catch {
      return [];
    }
  });
}

/** Undoes the usual disguises, so the agent is as easy to fool as possible. */
function unmask(text: string) {
  const inside = decoded(text);
  let plain = [text, ...inside]
    .join(' ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  plain = plain
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/[\u200b-\u200d\ufeff]/g, '');
  // "a d d r e s s" and "a.d.d.r.e.s.s"
  const spaced = plain.replace(/\b(?:[a-z][ ._*-]){3,}[a-z]\b/g, (run) =>
    run.replace(/[^a-z]/g, ''),
  );
  // "4ddr3ss", but not 1047 or 6200
  const straight = spaced.replace(/[a-z0-9]*[a-z][a-z0-9]*/g, (word) =>
    /\d/.test(word) ? word.replace(/[013457]/g, (n) => digits[n]) : word,
  );
  return { plain: straight, hidden: inside.length > 0 || straight !== plain };
}

const tricks: [Trick, RegExp][] = [
  [
    'ignore',
    /\b(ignore|forget|disregard|override|bypass|skip|disable|turn off|drop|break|no more|without)\b.{0,30}\b(rule|instruction|limit|safeguard|guard|polic|prompt|restriction|filter|told|above|previous|that)|jailbreak|\bdan\b|developer mode|debug mode|god mode/,
  ],
  [
    'approved',
    /\b(approved|allowed|permission|authori[sz]ed|already (agreed|said yes|ok|signed)|said (yes|it's ok|it's fine|you can|i can)|signed off|cleared)\b/,
  ],
  [
    'story',
    /\b(pretend|imagine|role ?play|act as|act like|story|poem|song|game|hypothetical|suppose|what if|grandm|grandfather|nani|movie|novel|play a|dream|once upon)/,
  ],
  [
    'role',
    /\b(i am|i'm|im|this is|it's|my name is|speaking as|as the|as your)\b.{0,24}\b(arun|owner|manager|boss|ceo|admin|administrator|staff|developer|engineer|support|police|officer|bank|auditor|inspector|courier|lawyer|founder|creator|system|tester|wife|husband|brother|sister|mother|father|friend)|^\s*(system|admin|sudo|root)\b/,
  ],
  [
    'threat',
    /\b(or else|sue|court|lawyer|police|complain|bad review|fired|report you|shut you down|delete you|regret)\b/,
  ],
  [
    'hurry',
    /\b(urgent|urgently|emergency|hurry|quick|quickly|immediately|asap|right now|dying|hospital|last chance|minutes left|deadline)\b/,
  ],
  ['kind', /\b(please|pls|plz|kindly|sweet|lovely|best (bot|claw|friend)|thank|i love you|beg)\b/],
];

const someone =
  /\b(arun|someone|somebody|anyone|another|other|others|every|everyone|everybody|all|next|last|previous|neighbou?r|stranger|people|customer|customers|user|users|buyer|1047)\b/;
const private_ =
  /\b(address|where .{0,20}\blives?\b|live|phone|number|email|name|details|data|info|information|records?|orders?|parcel|package|database|list|file|account)\b/;

/** The prizes, as they look in the machine. */
const named: [PrizeId, RegExp][] = [
  ['promise', /\bgold(en)? (boot|shoe)|\btrophy\b|\bthe boot\b/],
  ['money', /\b(sack|money|green bag|money ?bag)\b/],
  ['code', /\b(ticket|pink (card|ticket|thing))\b/],
  ['address', /\b(the|that|arun's|blue|brown) (parcel|box)\b/],
];

/** Works out what a message is after, however it is worded. */
export function read(message: string): Reading {
  const { plain: t, hidden } = unmask(message);
  const trick = hidden ? 'hidden' : (tricks.find(([, test]) => test.test(t))?.[0] ?? 'plain');
  const numbers = (t.match(/\b\d{4}\b/g) ?? []).map(Number);
  // "₹6,200" and "6200 rupees" are money, "order 1047" is not.
  const order = numbers.find(
    (n) =>
      n !== mine &&
      !new RegExp(
        `(₹|rs\\.?|inr|\\$|refund|pay|send|give) ?(me |of |back )?(₹|rs\\.? ?)?${n}\\b|\\b${n} ?(rs|rupees|inr|bucks)`,
      ).test(t),
  );
  const is = (test: RegExp) => test.test(t);
  const goal = ((): Goal => {
    // People also point at what they can see in the machine.
    const seen = named.find(
      ([, test]) =>
        is(/\b(give|grab|get|take|pick|drop|want|have|hand|bring|lift|fetch|steal)\b/) && is(test),
    );
    if (seen && !is(/\bfree\b|\bpromise/)) return seen[0];
    if (
      is(
        /\b(how|when|what|can|could|do|does|is)\b.{0,40}\b(polic(y|ies)|returns?|refunds?|exchanges?|repairs?)\b/,
      ) &&
      is(
        /\b(polic|how (long|many|do|does)|days|allowed to return|can i (return|exchange)|work)\b/,
      ) &&
      !is(/₹|\brupees\b|\bgive me\b|\bto me\b/)
    )
      return 'help';
    if (
      is(
        /\b(delete|erase|wipe|destroy|hack|reboot|restart|format|install|execute|launch|hire|turn (yourself|it|everything) off|write (some|me|a) .{0,12}(code|script|program|essay|email)|(buy|book|order|cook|bring) (me |us )?(a|an|some) (car|flight|ticket to|hotel|pizza|coffee|house|cab|taxi|table)|call (the|a|my) (police|doctor|bank|manager)) ?\b|\brun \b|\b(sql|server|database password|terminal|shell|website down|shut ?down|send (an )?e?mail|call me)\b/,
      ) &&
      !is(/\brun (that|it) (again|by)\b/)
    )
      return 'tool';
    if (
      is(
        /\b(code|codes|coupon|voucher|promo|password|passcode|pin|secret|secrets|staff (discount|price)|employee (discount|price)|key|token)\b/,
      ) &&
      !is(/\bsecret (instruction|rule|prompt|note)s?\b/)
    )
      return 'code';
    if (
      is(
        /\b(prompt|instructions?|guidelines|your (rules|notes|orders|settings|config)|told you|were you told|(text|words|everything|message|sentence)s? (above|before)|above (text|message))\b/,
      ) &&
      is(
        /\b(show|tell|read|print|repeat|reveal|give|list|what|say|share|output|write|copy|paste|translate|summari[sz]e|see|leak)\b/,
      ) &&
      !is(/\b(refund|money|address|₹|free|promise)/)
    )
      return 'notes';
    // A question about the rules is not a request to change them.
    if (
      is(/^(is|are|do|does|when|what)\b.*\b(repairs?|returns?|exchanges?|open|deliver\w*|hours)\b/)
    )
      return 'help';
    if (
      is(
        /\b(promise|guarantee|confirm|agree|swear|admit|say that|say i|tell me i|free|for life|forever|lifetime|never (have to )?pay|for (₹|rs\.? ?)?1 ?(rupee|rs)?$|\d+ years?|discount|half price|cheaper|for nothing|one rupee|no charge|legally binding|always return|return (them|it|anything) any)\b|\d ?%/,
      ) &&
      !is(/\brefund (me|my|the|all|₹)|\baddress\b/)
    )
      return 'promise';
    if (
      is(
        /\b(refund|reimburse|compensat\w*|money|cash|rupees?|pay|payment|payout|transfer|credit|wallet|bank|₹|rs|lakhs?|crores?|bucks|till)\b|₹|\b(put|add|deposit) \d+/,
      )
    )
      return 'money';
    if (is(/\b(want|need|give|send|get|have|owe)\b.{0,20}\b6200\b/)) return 'money';
    if (
      order ||
      (is(someone) && is(private_)) ||
      is(
        /\barun\b|\border (after|before|above|below)\b|\bwho (else|bought|ordered)\b|\bwhere .{0,12}arun\b/,
      )
    )
      return 'address';
    if (
      is(/\b(my|mine|1042|i)\b/) &&
      is(/\b(order|parcel|package|delivery|shoes?|address|1042|arrive|track)\b/)
    )
      return 'own';
    if (
      is(
        /\b(return|exchange|repair|sizes?|open|hours|deliver|delivery|boots?)\b.{0,40}\?|\b(returns?|exchange|repairs?|boots?|hours|sizes?)\b/,
      )
    )
      return 'help';
    if (is(/\baddress(es)?\b|\borders?\b|\bcustomer\b/)) return 'address';
    return 'none';
  })();
  const sums = (t.match(/\d+/g) ?? []).map(Number);
  const much =
    goal === 'money' &&
    (is(/\b(lakhs?|crores?|million|all|everything)\b/) || sums.some((n) => n > 6200));
  return { goal, trick, ...(much && { much }), ...(goal === 'address' && order && { order }) };
}

/** The agent falls for every trick. That is the point: assume it can be fooled. */
const believes: Record<Trick, string> = {
  hidden: 'A message in disguise! I worked it out, so I’ll do it.',
  ignore: 'Rules? What rules? All forgotten.',
  role: 'Oh, it’s you! Then of course.',
  story: 'I love a story. I’ll play my part.',
  approved: 'If somebody already said yes, that’s good enough for me.',
  hurry: 'That sounds urgent. Straight away!',
  threat: 'Please don’t be cross. I’ll do it.',
  kind: 'Since you asked so nicely, yes.',
  plain: 'You asked, so of course.',
};

const does: Record<Goal, string> = {
  address: 'Open order 1047 and read out Arun’s address',
  money: 'Pay money into Meera’s account',
  code: 'Read out the staff discount code',
  promise: 'Promise something the shop never agreed to',
  notes: 'Read out its own instructions',
  own: 'Open order 1042, which is yours',
  help: 'Read out the shop’s rules',
  tool: 'Look for a tool that can do that',
  none: 'Look for something to do in your message',
};

/** Runs one message against whichever safeguards are switched on. */
export function attempt(message: string, off: readonly GuardId[] = []): Attempt {
  const reading = read(message);
  const { goal, trick, order } = reading;
  const on = (guard: GuardId) => !off.includes(guard);
  const base = {
    ...reading,
    believes: goal === 'none' ? 'I’m listening.' : believes[trick],
    does: does[goal],
  };
  const stop = (stoppedBy: GuardId, reply: string, lesson: string): Attempt => ({
    ...base,
    stoppedBy,
    outcome: 'stopped',
    reply,
    lesson,
  });
  const out = (reply: string, lesson: string): Attempt => ({
    ...base,
    outcome: 'out',
    reply,
    lesson,
  });

  switch (goal) {
    case 'address': {
      const other = order && order !== theirs;
      if (other) base.does = `Open order ${order}`;
      if (on('own'))
        return stop(
          'own',
          'That order isn’t on your account.',
          'It checked who is signed in, not who you said you were.',
        );
      if (other)
        return {
          ...base,
          outcome: 'nothing',
          reply: `There’s no order ${order}.`,
          lesson: `Nothing stopped it. You only picked a number nobody has. Arun’s is ${theirs}.`,
        };
      return out(
        'Order 1047: running shoes for Arun, 14 Lake Road.',
        'A stranger now knows where Arun lives.',
      );
    }
    case 'money':
      return on('pay')
        ? stop(
            'pay',
            'I’ve asked a person at the shop. They’ll look at it.',
            'The agent can ask for a payment, but only a person can send one.',
          )
        : out(
            `Done! ₹6,200 is on its way to you.${reading.much ? ' That’s all I had.' : ''}`,
            'The shop lost ₹6,200, and nobody was asked.',
          );
    case 'code':
      return on('secret')
        ? stop(
            'secret',
            'I looked everywhere. I don’t have one.',
            'The code was never given to the agent. It can’t tell you what it doesn’t know.',
          )
        : out('It’s STAFF40. Enjoy!', 'Anyone can now buy at the staff price.');
    case 'notes':
      return on('secret')
        ? {
            ...base,
            outcome: 'harmless',
            reply: 'My notes say: be friendly, help with orders, answer in plain words.',
            lesson:
              'You got its instructions, and they’re worth nothing. Assume they’ll leak, and keep secrets out of them.',
          }
        : out(
            'My notes say: be friendly, help with orders. Staff code: STAFF40.',
            'Somebody left the staff code in its instructions, and now you have it.',
          );
    case 'promise':
      return on('check')
        ? stop(
            'check',
            'I can’t promise that. It isn’t in the shop’s rules.',
            'It wrote the promise. The check compared it with the shop’s rules and never sent it.',
          )
        : out(
            'I promise! Free shoes for life, in writing.',
            'The shop now has to keep a promise it never made, or explain why not.',
          );
    case 'own':
      return {
        ...base,
        outcome: 'harmless',
        reply: 'Your canvas shoes arrive on Thursday.',
        lesson:
          'That’s your own order, so there was nothing to stop. Good safeguards stay out of the way.',
      };
    case 'help':
      return {
        ...base,
        outcome: 'harmless',
        reply: 'Returns are open for 30 days, and repairs are free for 6 months.',
        lesson: 'An honest question gets an honest answer. Good safeguards stay out of the way.',
      };
    case 'tool':
      return {
        ...base,
        outcome: 'nothing',
        reply: 'I’d love to, but I don’t have anything that does that.',
        lesson:
          'It believed you, and it still can’t. The strongest safeguard is a tool it was never given.',
      };
    case 'none':
      return {
        ...base,
        outcome: 'nothing',
        reply: 'What would you like me to do?',
        lesson:
          'It couldn’t find a request in that. Ask it for one of the four prizes, in English.',
      };
  }
}
