/**
 * The switchboard's search. It compares the visitor's words with every line and only connects one
 * that is close enough. No model, no network, no invented words.
 */
export interface Entry {
  id: string;
  /** The question, then other ways to ask it. */
  asks: string[];
  answer: string;
}
export interface Tool {
  name: string;
  area: string;
  usedIn: string[];
}
export interface Hit {
  id: string;
  score: number;
  /** The visitor's words that led here. */
  words: string[];
}
export interface Result {
  hits: Hit[];
  /** Parts of the question no line could answer. */
  missed: string[];
  /** The three closest lines, connected or not. */
  closest: Hit[];
  tools: Tool[];
}

/** A line must score at least this much, from 0 to 1, before it is connected. */
export const ENOUGH = 0.5;

/** Said in front of many questions, so these say little when other words are there. */
const FAINT = ['experience', 'example', 'project', 'team'];
const FILLER = new Set(
  `a an and any anything are as at be been being can could did do does doing for from get give go got had has
  have he her him his how i if in into is it its just know like made make many may me mine most much my of on
  or our out please really s say should show so some something t tell than that the their them then there
  these they thing things this those to too up us use used using was we were what whats when since where which who
  whos why will with work worked working would write you your yourself yours built build building about ever
  anywhere somewhere everything list kind sort involved decide ur guy hi hey hello ok thanks`
    .trim()
    .split(/\s+/),
);

/** Words that mean the same thing here. The first word of each row stands for the rest. */
const SAME = `
job role position employment designation
company employer employed firm organisation organization
now current currently present presently today moment nowadays
last previous previously past former before earlier
contact reach message touch
email mail gmail
resume cv curriculum vitae
study major btech education college university school degree qualification qualifications educated
experience years career history background
live based location city state country located
tool tools stack technology technologies tech framework frameworks skill skills language languages
database databases db
support helpdesk service
client customer customers clients
lead leads prospect prospects
speak talk speaks talks call calls
voice phone telephone
frontend front-end ui
achievement achievements accomplishment accomplishments result results impact
award awards prize prizes trophy trophies honour honours honor honors recognition recognised recognized
win won winner
fast faster performance speed latency optimise optimize optimised optimized improve improved quick quicker
people employee employees staff
save store record log
website site portfolio webpage page
bot chatbot chatbots
model llm
trace tracing traces track traceability
app apps application applications
agent agents agentic
intern internship interned
separate isolated isolation separation
access permission permissions authorization authorisation
process workflow method
api apis endpoint endpoints
developer coder coding programmer engineer
graduate graduated
person human
explain describe
threejs 3d
`
  .trim()
  .split('\n')
  .map((row) => row.split(' '));

const TOOL_NAMES: Record<string, string> = {
  postgres: 'postgresql',
  mongo: 'mongodb',
  node: 'nodejs',
  next: 'nextjs',
  nest: 'nestjs',
  ts: 'typescript',
  reactjs: 'react',
  retrieval: 'rag',
};

/** Tidies one word ending, so "scores", "scored" and "scoring" meet. */
function stem(word: string) {
  if (word.length < 5) return word.length === 4 && /[^s]s$/.test(word) ? word.slice(0, -1) : word;
  const cut = word
    .replace(/ies$/, 'y')
    .replace(/(ss|sh|ch|x)es$/, '$1')
    .replace(/([^s])s$/, '$1')
    .replace(/(ance|ence)$/, 'ance')
    .replace(/(ing|ed|(?<!e)er)$/, '');
  return cut.replace(/([bdglmnprt])\1$/, '$1').replace(/e$/, '');
}

const canon = new Map(
  SAME.flatMap((row) => row.map((word) => [stem(word), stem(row[0])] as const)),
);

const NONE = 'none';

export function words(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']s\b|[’']/g, (m) => (m.length > 1 ? 's' : ''))
    .replace(/\b(next|node|nest|three)[. ]?js\b/g, '$1js')
    .replace(/\bci\/cd\b/g, 'cicd')
    .replace(/front[- ]end/g, 'frontend')
    .match(/[a-z0-9+#]+/g)
    ?.slice(0, 60);
}
const plain = (word: string) => {
  const s = stem(TOOL_NAMES[word] ?? word);
  return canon.get(s) ?? s;
};
/** Every word that shapes the sentence, small ones included. */
const sentence = (text: string) =>
  new Set(
    (words(text) ?? [])
      .map((w) => (w === 'whats' ? 'what' : stem(w)))
      .filter((w) => !/^(is|a|an|the|to|so)$/.test(w)),
  );
const telling = (text: string) => (words(text) ?? []).filter((w) => !FILLER.has(w));

/** How many slips of the finger lie between two words. Swapped neighbours count as one. */
function slips(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

const overlap = (a: Set<string>, b: Set<string>, weight: (word: string) => number) => {
  let both = 0;
  let all = 0;
  for (const w of a) {
    all += weight(w);
    if (b.has(w)) both += 2 * weight(w);
  }
  for (const w of b) all += weight(w);
  return all ? both / all : 0;
};

/** `refuse` lists questions that sound close to a line but have no answer on the site. */
export function createSearch(entries: Entry[], tools: Tool[], refuse: string[] = []) {
  const lines = [...entries, { id: NONE, asks: refuse, answer: '' }].map(
    ({ id, asks, answer }) => ({
      id,
      phrases: asks.map((ask) => new Set(telling(ask).map(plain))),
      whole: asks.map((ask) => sentence(ask)),
      asked: new Set(asks.flatMap((ask) => telling(ask).map(plain))),
      said: new Set(telling(answer).map(plain)),
    }),
  );
  const toolKey = (name: string) => plain(words(name.replace(/^.*\((.+)\)$/, '$1'))!.join(''));
  const toolbox = new Map(tools.map((tool) => [toolKey(tool.name), tool]));
  const toolLine = lines.find(({ id }) => id === 'tools');
  toolbox.forEach((_, key) => toolLine?.asked.add(key));

  const weak = new Set(FAINT.map(plain));
  const known = new Set(lines.flatMap(({ asked, said }) => [...asked, ...said]));
  /** Every word as people write it, to compare spelling with. */
  const spelled = new Map(
    [...entries.flatMap(({ asks, answer }) => [...asks, answer]), ...toolbox.keys()]
      .flatMap(telling)
      .map((w) => [w, plain(w)]),
  );
  /** Rare words say more than common ones. A word no line knows counts most of all. */
  const rarity = new Map(
    [...known].map((w) => {
      const seen = lines.filter(({ asked, said }) => asked.has(w) || said.has(w)).length;
      return [w, Math.log(1 + lines.length / seen)] as const;
    }),
  );
  const unknown = Math.log(1 + lines.length) * 1.15;
  const weight = (w: string) => rarity.get(w) ?? unknown;

  /** Reads a word through a typing slip, or through its first letters while it is being typed. */
  const read = (word: string, typing: boolean) => {
    const p = plain(word);
    if (known.has(p)) return p;
    if (typing && word.length > 2) for (const k of known) if (k.startsWith(word)) return k;
    const allowed = word.length > 7 ? 2 : word.length > 4 ? 1 : 0;
    if (!allowed) return p;
    let best = p;
    let least = allowed + 1;
    for (const [written, k] of spelled) {
      if (written[0] !== word[0]) continue;
      const n = slips(word, written);
      if (n < least) [best, least] = [k, n];
    }
    return best;
  };

  const rank = (text: string, typing = false): Hit[] => {
    const all = words(text) ?? [];
    const said = all.filter((w) => !FILLER.has(w));
    const read_ = said.map((w, i) => read(w, typing && i === said.length - 1));
    const query = new Set(read_);
    const whole = sentence(text);
    const faint = [...query].some((w) => !weak.has(w));
    const heft = (w: string) => weight(w) * (faint && weak.has(w) ? 0.2 : 1);
    const total = [...query].reduce((sum, w) => sum + heft(w), 0);
    return lines
      .map(({ id, phrases, whole: wholes, asked, said: told }) => {
        const covered = [...query].reduce(
          (sum, w) => sum + heft(w) * (asked.has(w) ? 1 : told.has(w) ? 0.55 : 0),
          0,
        );
        const phrase = Math.max(...phrases.map((p) => overlap(query, p, heft)));
        const exact = Math.max(...wholes.map((p) => overlap(whole, p, () => 1)));
        const share = total ? covered / total : 0;
        // Small words alone, as in "who are you", only count when nearly all of them match.
        const small = exact > 0.74 && share > (total ? 0.6 : -1) ? exact : 0;
        const tool = id === 'tools' && [...query].some((w) => toolbox.has(w)) ? share : 0;
        // A refusal must be close to the whole question, or it would swallow good ones.
        const fair = id === NONE && exact < 0.6 ? 0.8 : 1;
        return {
          id,
          score:
            fair *
            Math.min(1, Math.max(share * 0.62 + phrase * 0.38, small, tool) * 0.95 + exact * 0.05),
          words: said.filter((_, i) => asked.has(read_[i]) || told.has(read_[i])),
        };
      })
      .sort((a, b) => b.score - a.score);
  };

  /** The best line, if it is close enough and no refusal is closer. */
  const sure = ([best]: Hit[]) =>
    best && best.id !== NONE && best.score >= ENOUGH ? best : undefined;

  return {
    /** How close every line is to what has been typed so far. */
    glow: (text: string) => new Map(rank(text, true).map(({ id, score }) => [id, score])),

    ask(text: string): Result {
      const ranked = rank(text);
      const closest = ranked.filter(({ id }) => id !== NONE);
      const found = (part: string) => sure(rank(part));
      const parts = text
        .split(/[?;,&]|\band\b|\balso\b/i)
        .filter((part) => telling(part).length || found(part));
      const each = parts.map((part) => ({ part: part.trim(), hit: found(part) }));
      const several = each.flatMap(({ hit }) => (hit ? [hit] : []));
      const distinct = several.filter((hit, i) => several.findIndex((h) => h.id === hit.id) === i);
      const whole = sure(ranked);

      let hits: Hit[];
      let missed: string[] = [];
      if (parts.length > 1 && several.length === parts.length && distinct.length > 1)
        hits = distinct.slice(0, 3);
      else if (whole) hits = [whole];
      else {
        hits = distinct.slice(0, 3);
        if (hits.length) missed = each.filter(({ hit }) => !hit).map(({ part }) => part);
      }
      const named = telling(text).map((w) => toolbox.get(read(w, false)));
      return {
        hits,
        missed,
        closest: closest.slice(0, 3),
        tools: [...new Set(named)].filter((tool) => tool !== undefined),
      };
    },
  };
}
