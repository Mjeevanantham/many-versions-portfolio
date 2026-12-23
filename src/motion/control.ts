import { attachSound, click, jingle } from '@/audio/sound';
import { many, requests, roomNames, ruleNotes, tipNames, verdict } from '@/data/control';
import {
  choices,
  noRules,
  readAddress,
  report,
  type RuleId,
  type Rules,
  tip,
  trouble,
  write,
} from '@/lib/day';
import type { Target } from '@/gl/control/Stage';
import { goLive, still, wantsWorld } from './live';

const root = document.documentElement;
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const desk = find('.desk');
const intro = find('.intro');
const form = find<HTMLFormElement>('#rules');
const request = find('#request');
const gates = find('#gates');
const ending = find('#ending');
const tally = find('#tally');
const next = find<HTMLButtonElement>('#next');
const result = find('#result');
const tipButton = find<HTMLButtonElement>('#tip');
const log = find('#log');

/** Set once the 3D office is up. Everything on the page works without it. */
let world: import('@/gl/control/Stage').Stage | undefined;
let wake = () => {};
let rules: Rules = { ...noRules };
/** Which request is on, from 1 to 8. The day is over at `end`. */
let at: number | 'end' | undefined;
/** Set while a saved address is opened, which should start at the top. */
let restoring = false;

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '') => {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
};
const fill = (box: HTMLElement, words: Record<string, string>) => {
  for (const [selector, text] of Object.entries(words))
    box.querySelector(selector)!.textContent = text;
};

/* The words */

/** Keeps the newest line in sight, but never pulls back someone who has read on further down. */
const reveal = (line: HTMLElement) => {
  if (restoring || line.getBoundingClientRect().top < 0) return;
  line.scrollIntoView({ block: 'nearest', behavior: still() ? 'instant' : 'smooth' });
};
/** Adds the stops of a request up to this one. Each is only ever added once. */
function tell(upTo: number) {
  if (typeof at !== 'number') return;
  const day = report(rules, at);
  const { stops } = day.outcomes[at - 1];
  for (let i = gates.childElementCount; i <= Math.min(upTo, stops.length - 2); i++) {
    const line = make('div');
    line.append(make('dt', ruleNotes[stops[i].at as RuleId].short), make('dd', stops[i].text));
    gates.append(line);
    reveal(line);
  }
  if (upTo < stops.length - 1 || ending.textContent) return;
  ending.textContent = stops.at(-1)!.text;
  reveal(ending);
  root.dataset.out = String(day.outcomes[at - 1].out || day.outcomes[at - 1].alone);
  tally.textContent = `${at} of ${requests.length} so far. ${
    day.out ? `${many(day.out, 'private thing')} got out.` : 'Nothing private has got out.'
  }`;
}
function showRequest(atOnce: boolean) {
  const n = at as number;
  const { time, room, title, why } = requests[n - 1];
  fill(request, { '.time': `${time}, ${roomNames[room]}`, h2: title, '.why': why });
  gates.replaceChildren();
  ending.textContent = tally.textContent = '';
  delete root.dataset.out;
  next.textContent = n < requests.length ? 'Next request' : 'See how the day went';
  const { outcomes } = report(rules, n);
  if (world && !atOnce && !still()) world.play(outcomes);
  else {
    tell(Infinity);
    world?.show(outcomes);
  }
}
function showResult(atOnce: boolean) {
  const day = report(rules);
  const { title, text } = verdict(rules, day);
  fill(result, { h2: title, '.why': text });
  for (const cell of result.querySelectorAll<HTMLElement>('[data-count]'))
    cell.textContent = String(day[cell.dataset.count as 'out']);
  const better = tip(rules);
  tipButton.textContent = better ? tipNames[better.id] : 'Now ban AI and see';
  log.querySelector('ol')!.replaceChildren(
    ...day.outcomes.map(({ request: { time, title }, short }, i) => {
      const line = make('li');
      const link = make('a', title);
      link.href = write(rules, i + 1);
      line.append(make('span', time), link, make('p', `${short}.`));
      return line;
    }),
  );
  if (atOnce || still()) world?.show(day.outcomes, 17);
  else {
    world?.close(day.outcomes);
    jingle(trouble(day) === 0);
  }
}

/** Shows whatever `at` and `rules` say. */
function show(atOnce = false) {
  const playing = typeof at === 'number';
  const over = at === 'end';
  root.dataset.sky = String(at ?? 'start');
  root.classList.toggle('on', at !== undefined);
  intro.hidden = at !== undefined;
  request.hidden = !playing;
  result.hidden = log.hidden = find('#again').hidden = !over;
  form.hidden = playing;
  find('#start').textContent = over ? 'Watch this day' : 'Start the day';
  set();
  if (playing) showRequest(atOnce);
  else if (over) showResult(atOnce);
  else world?.show([]);
  wake();
}
/** Puts the dials where they belong, on the page and in the office. */
function set() {
  for (const input of form.querySelectorAll<HTMLInputElement>('input'))
    input.checked =
      input.name === 'record' ? rules.record === 'on' : rules[input.name as RuleId] === input.value;
  world?.rule(rules, still());
}

/* Moving through the day */

function go(to: typeof at, how: 'push' | 'replace' = 'push') {
  at = to;
  history[`${how}State`](null, '', write(rules, at));
  show();
  if (desk.getBoundingClientRect().top < 0)
    scrollTo({ top: 0, behavior: still() ? 'instant' : 'smooth' });
  // The button that was pressed may be gone, so keyboard users continue from the new heading.
  const heading = (at === 'end' ? result : request).querySelector('h2')!;
  if (at !== undefined) heading.focus({ preventScroll: true });
}
/** A dial was turned. At the end of the day, the day is worked out again. */
function turn(change: Partial<Rules>) {
  if (typeof at === 'number') return;
  rules = { ...rules, ...change };
  history.replaceState(null, '', write(rules, at));
  if (at === 'end') show(true);
  else {
    set();
    world?.attend('control');
    wake();
  }
  click(0.5);
}
function restore() {
  const state = readAddress(location.hash);
  if (!state && location.hash) return;
  rules = state?.rules ?? { ...noRules };
  at = state?.at;
  restoring = true;
  show(true);
  restoring = false;
}

root.classList.toggle('plain', !wantsWorld);
form.addEventListener('change', (e) => {
  const { name, value, checked } = e.target as HTMLInputElement;
  turn({ [name]: name === 'record' ? (checked ? 'on' : 'off') : value });
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  go(1);
});
next.addEventListener('click', () => {
  const n = at as number;
  go(n < requests.length ? n + 1 : 'end', 'replace');
});
find('#last').addEventListener('click', () => go('end', 'replace'));
tipButton.addEventListener('click', () => {
  const better = tip(rules);
  turn(better ? { [better.id]: better.to[better.id] } : { tools: 'none' });
});
document.addEventListener('click', (e) => {
  const link = (e.target as Element).closest<HTMLAnchorElement>('#log a, [data-rules]');
  if (!link || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  rules = readAddress(link.hash)!.rules;
  go(readAddress(link.hash)!.at);
});
addEventListener('popstate', restore);
restore();
attachSound({ tune: { root: 196, beat: 0.36, wave: 'triangle', density: 0.35 } });

/** Clicking a dial turns it one step. Clicking a room says hello. */
function press(target: Target) {
  if ('room' in target)
    return () => {
      world?.greet(target.room);
      wake();
    };
  if (typeof at === 'number') return;
  const { rule } = target;
  const all: readonly string[] = choices[rule];
  return () => turn({ [rule]: all[(all.indexOf(rules[rule]) + 1) % all.length] });
}
if (wantsWorld)
  void goLive({
    desk,
    font: "700 100px 'Jost Variable'",
    make: async (canvas, low) => {
      const { Stage } = await import('@/gl/control/Stage');
      return new Stage(canvas, "'Jost Variable', Arial, sans-serif", low);
    },
    ready: (stage, draw) => {
      world = stage;
      wake = draw;
      stage.onTell = tell;
      stage.onKnock = click;
      stage.rule(rules, true);
      if (at === 'end') stage.show(report(rules).outcomes, 17);
      else if (at) stage.show(report(rules, at).outcomes);
    },
    lost: () => {
      world = undefined;
      // A request cut short still gets its ending.
      tell(Infinity);
    },
    target: (stage, x, y) => {
      const target = stage.under(x, y);
      return target && press(target);
    },
  });
