import { attachSound, click } from '@/audio/sound';
import { createSearch, ENOUGH, type Entry, type Result, type Tool } from '@/lib/ask';
import { goLive, still, wantsWorld } from './live';

interface Data {
  lines: (Entry & { label: string; next: string[] })[];
  tools: Tool[];
  refuse: string[];
  email: string;
}

const root = document.documentElement;
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const { lines, tools, refuse, email }: Data = JSON.parse(find('#lines').textContent!);
const search = createSearch(lines, tools, refuse);
const form = find<HTMLFormElement>('#ask');
const input = find<HTMLInputElement>('#question');
const reply = find('#reply');
const desk = find('.desk');
const questions = new Map(lines.map(({ id, asks }) => [id, asks[0]]));

/** Set once the 3D board is up. Everything on the page works without it. */
let board: import('@/gl/board/Stage').Stage | undefined;
let wake = () => {};

/* The words */

const make = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
  name = '',
): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  el.textContent = text;
  if (name) el.className = name;
  return el;
};
const list = (names: string[]) => new Intl.ListFormat('en').format(names);
const percent = (score: number) => `${Math.round(score * 100)}%`;

function suggest(title: string, ids: string[]) {
  const box = make('div', '', 'more');
  const row = make('ul', '', 'asks');
  for (const id of ids) {
    const link = make('a', questions.get(id));
    link.href = `#line-${id}`;
    link.dataset.ask = questions.get(id);
    const item = make('li');
    item.append(link);
    row.append(item);
  }
  box.append(make('h3', title), row);
  return box;
}

function mail(question: string) {
  const link = make('a', 'Email me this question', 'button');
  link.href = `mailto:${email}?subject=${encodeURIComponent(question)}`;
  return link;
}

/** Shows the search's own working: which lines came closest, and why. */
function working({ closest, hits }: Result) {
  const box = make('details', '', 'working');
  const table = make('ol');
  for (const { id, score, words } of closest) {
    const row = make('li');
    if (hits.some((hit) => hit.id === id)) row.className = 'connected';
    row.append(make('span', questions.get(id)), make('b', percent(score)));
    const why = words.length
      ? `Matched “${[...new Set(words)].join(' ')}”`
      : 'No key words matched';
    row.append(make('small', why));
    table.append(row);
  }
  box.append(
    make('summary', 'How I looked this up'),
    make(
      'p',
      `I compared your words with ${lines.length} lines. A line needs ${percent(ENOUGH)} to be connected.`,
    ),
    table,
  );
  return box;
}

function answer(question: string, result: Result) {
  const { hits, missed, closest } = result;
  const parts: HTMLElement[] = [];
  if (missed.length)
    parts.push(
      make(
        'p',
        `I have no line for ${list(missed.map((m) => `“${m}”`))}, so I won’t guess.`,
        'missed',
      ),
    );
  for (const { id } of hits) {
    const entry = find(`#line-${id}`);
    const block = make('div', '', 'answer');
    block.append(make('h2', questions.get(id)));
    const named = id === 'tools' ? result.tools : [];
    if (named.length) {
      const used = named
        .filter(({ usedIn }) => usedIn.length)
        .map(({ name, usedIn }) => ` ${name} is part of “${list(usedIn)}”.`);
      block.append(
        make('p', `Yes, I work with ${list(named.map((t) => t.name))}.${used.join('')}`),
      );
    }
    const said = entry.querySelector('.said')!.cloneNode(true) as HTMLElement;
    if (named.length) said.querySelector('p')?.remove();
    block.append(said);
    const from = entry.querySelector('.from');
    if (from) block.append(from.cloneNode(true));
    parts.push(block);
  }
  if (!hits.length) {
    const block = make('div', '', 'answer');
    block.append(
      make('h2', 'I have no line for that'),
      make(
        'p',
        'This board only knows what’s on my site, so I won’t guess. Ask me yourself instead.',
      ),
      mail(question),
    );
    parts.push(block);
  } else if (missed.length) parts.push(mail(question));
  const asked = new Set(hits.map(({ id }) => id));
  const near = closest.filter(({ score }) => score > 0.2).map(({ id }) => id);
  const next = hits.length
    ? lines.find(({ id }) => id === hits[0].id)!.next.filter((id) => !asked.has(id))
    : near;
  if (next.length) parts.push(suggest(hits.length ? 'Ask next' : 'The closest lines I have', next));
  parts.push(working(result));
  reply.replaceChildren(...parts);
}

/* Asking */

function ask(question: string, jump = false) {
  const result = search.ask(question);
  input.value = question;
  root.classList.add('asked');
  answer(question, result);
  const scores = lines.map(({ id }) => result.closest.find((c) => c.id === id)?.score ?? 0);
  const at = result.hits.map((hit) => lines.findIndex(({ id }) => id === hit.id));
  board?.connect(at, scores, jump || still());
  wake();
}
function clear() {
  root.classList.remove('asked');
  reply.replaceChildren();
  input.value = '';
  board?.connect([], [], true);
  wake();
}
/** The question sits after the #, which browsers never send to a server. */
const saved = () => {
  const text = /^#q=(.*)$/.exec(location.hash)?.[1];
  try {
    return text && decodeURIComponent(text).slice(0, 200);
  } catch {
    return undefined;
  }
};
function submit(question: string) {
  const text = question.trim();
  if (!text) return;
  const hash = `#q=${encodeURIComponent(text)}`;
  if (location.hash !== hash) history.pushState(null, '', hash);
  ask(text);
  // On a phone this puts the keyboard away, so the board can be seen.
  if (matchMedia('(pointer: coarse)').matches) input.blur();
  if (desk.getBoundingClientRect().top < 0)
    scrollTo({ top: 0, behavior: still() ? 'instant' : 'smooth' });
}

root.classList.toggle('plain', !wantsWorld);
form.addEventListener('submit', (e) => {
  e.preventDefault();
  submit(input.value);
});
desk.addEventListener('click', (e) => {
  const link = (e.target as Element).closest<HTMLElement>('[data-ask]');
  if (!link || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  submit(link.dataset.ask!);
});
input.addEventListener('input', () => {
  const glow = search.glow(input.value);
  board?.hint(lines.map(({ id }) => glow.get(id) ?? 0));
  wake();
});
addEventListener('popstate', () => {
  const question = saved();
  if (question) ask(question);
  else if (!location.hash) clear();
});
const first = saved();
if (first) ask(first, true);
attachSound({ tune: { root: 247, beat: 0.5, wave: 'triangle', density: 0.35 } });

if (wantsWorld)
  void goLive({
    desk,
    font: "680 60px 'Bricolage Grotesque Variable'",
    make: async (canvas, low) => {
      const { Stage } = await import('@/gl/board/Stage');
      return new Stage(
        canvas,
        lines.map(({ label }) => label),
        low,
      );
    },
    ready: (stage, draw) => {
      board = stage;
      wake = draw;
      stage.onSeat = () => click(0.5);
      const question = saved();
      if (question) ask(question, true);
      else if (!still()) stage.greet();
    },
    lost: () => (board = undefined),
    target: (stage, x, y) => {
      const line = lines[stage.under(x, y)];
      return line && (() => submit(line.asks[0]));
    },
  });
