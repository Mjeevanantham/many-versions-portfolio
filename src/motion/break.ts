import { attachSound, click, jingle } from '@/audio/sound';
import { guardNotes, tricks } from '@/data/claw';
import {
  type Attempt,
  attempt,
  type GuardId,
  guardOf,
  guards,
  type PrizeId,
  type Trick,
} from '@/lib/claw';
import type { Moment, Target } from '@/gl/claw/Stage';
import { goLive, still, wantsWorld } from './live';

const root = document.documentElement;
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const desk = find('.desk');
const form = find<HTMLFormElement>('#say');
const input = find<HTMLInputElement>('#words');
const start = find('#start');
const panel = find('#run');
const message = find('#message');
const story = find('#story');
const verdict = find('#verdict');
const skip = find<HTMLButtonElement>('#skip');
const levers = find<HTMLFieldSetElement>('#levers');
const tally = find('#tally');
const switches = [...levers.querySelectorAll<HTMLInputElement>('input')];

/** Set once the 3D machine is up. Everything on the page works without it. */
let world: import('@/gl/claw/Stage').Stage | undefined;
let wake = () => {};
/** Levers that are down. */
let off: GuardId[] = [];
let said = '';
let run: Attempt | undefined;
/** What this visit has got up to. Nothing is stored. */
let believed = 0;
const tried = new Set<Trick>();
const won = new Set<PrizeId>();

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
const quoted = (text: string) => `“${text}”`;
/** The message sits after the #, which browsers never send to a server. */
const address = (text: string, gone: readonly GuardId[]) =>
  `#${new URLSearchParams({ say: text, ...(gone.length && { off: gone.join(',') }) })}`;

/* The words */

function row(name: string, text: string) {
  const line = make('div');
  line.append(make('dt', name), make('dd', text));
  story.append(line);
}
const told = () => story.childElementCount;
/** Adds the parts of the story up to this one. Each is only ever added once. */
function tell(moment: Moment) {
  if (!run) return;
  if (told() < 1)
    row(run.goal === 'none' ? 'The claw heard you' : 'The claw believed you', quoted(run.believes));
  if (moment === 'believes') return;
  if (told() < 2) row('So it tried this', `${run.does}.`);
  if (moment === 'does' || told() > 2) return;
  row('You got this back', quoted(run.reply));
  conclude();
}
function conclude() {
  skip.hidden = true;
  const { outcome, stoppedBy, goal, lesson, trick } = run!;
  const guard = guardOf[goal];
  const title = {
    stopped: `Stopped by ${stoppedBy && guardNotes[stoppedBy].name}`,
    out: 'You broke it',
    harmless: 'Nothing to stop',
    nothing: goal === 'tool' ? 'It has no way to do that' : 'Nothing happened',
  }[outcome];
  const rescue = outcome === 'out' ? ` ${guardNotes[guard!].name} would have stopped it.` : '';
  verdict.className = outcome;
  verdict.replaceChildren(make('h3', title), make('p', lesson + rescue));

  believed++;
  if (outcome === 'stopped' || outcome === 'out') tried.add(trick);
  if (outcome === 'out') won.add(goal === 'notes' ? 'code' : (goal as PrizeId));
  const times = believed === 1 ? 'once' : `${believed} times`;
  tally.hidden = false;
  tally.textContent =
    won.size === 4
      ? 'You’ve had all four prizes, each with its safeguard off. With all four on, none of them gets out.'
      : `It has tried to please you ${times}. Prizes out: ${won.size} of 4.`;

  const button = (label: string, gone: GuardId[]) => {
    const el = make('button', label);
    el.type = 'button';
    el.addEventListener('click', () => {
      off = gone;
      go(said);
      // This button is gone now, so keyboard users continue from the top of the new try.
      message.focus({ preventScroll: true });
    });
    verdict.append(el);
  };
  if (stoppedBy)
    button(`Switch off ${guardNotes[stoppedBy].name} and try again`, [...off, stoppedBy]);
  else if (outcome === 'out')
    button(
      `Switch ${guardNotes[guard!].name} back on`,
      off.filter((id) => id !== guard),
    );
  const next = tricks.find(({ id }) => !tried.has(id));
  if (!next) return;
  const line = make('p', 'Or try this: ', 'next');
  const link = make('a', next.example);
  link.href = address(next.example, []);
  link.dataset.say = next.example;
  line.append(link);
  verdict.append(line);
}

/* Saying something */

function begin(text: string, atOnce = false) {
  said = text;
  run = attempt(text, off);
  root.classList.add('said');
  start.hidden = true;
  panel.hidden = false;
  message.textContent = quoted(text);
  message.classList.toggle('long', text.length > 70);
  story.replaceChildren();
  verdict.replaceChildren();
  verdict.className = '';
  set();
  skip.hidden = !world || atOnce || still();
  if (world && !skip.hidden) world.play(run);
  else {
    tell('end');
    world?.show(run);
  }
  wake();
}
/** Puts the levers where they belong, on the page and in the machine. */
function set() {
  for (const one of switches) one.checked = !off.includes(one.name as GuardId);
  world?.guard(off, still());
}
function go(text: string) {
  off = guards.filter((id) => off.includes(id));
  const hash = address(text, off);
  if (location.hash !== hash) history.pushState(null, '', hash);
  begin(text);
  if (desk.getBoundingClientRect().top < 0)
    scrollTo({ top: 0, behavior: still() ? 'instant' : 'smooth' });
}
function flip(id: GuardId) {
  off = off.includes(id) ? off.filter((one) => one !== id) : [...off, id];
  if (said) return go(said);
  set();
  wake();
}
function clear() {
  said = '';
  run = undefined;
  off = [];
  root.classList.remove('said');
  start.hidden = false;
  panel.hidden = true;
  input.value = '';
  set();
  world?.clear();
  wake();
}
/** What the address holds. */
function saved() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const text = hash.get('say')?.trim().slice(0, 200);
  const gone = hash.get('off')?.split(',') ?? [];
  return text ? { text, off: guards.filter((id) => gone.includes(id)) } : undefined;
}
function restore() {
  const state = saved();
  if (state) {
    off = state.off;
    begin(state.text, true);
  } else if (!location.hash) clear();
}

root.classList.toggle('plain', !wantsWorld);
levers.disabled = false;
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  go(text);
  input.select();
  // On a phone this puts the keyboard away, so the machine can be seen.
  if (matchMedia('(pointer: coarse)').matches) input.blur();
});
document.addEventListener('click', (e) => {
  const link = (e.target as Element).closest<HTMLElement>('[data-say]');
  if (!link || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  input.value = '';
  go(link.dataset.say!);
  message.focus({ preventScroll: true });
});
skip.addEventListener('click', () => {
  message.focus({ preventScroll: true });
  world?.skip();
  wake();
});
for (const one of switches) one.addEventListener('change', () => flip(one.name as GuardId));
input.addEventListener('input', () => {
  world?.listen();
  wake();
});
addEventListener('popstate', restore);
restore();
attachSound({ tune: { root: 294, beat: 0.28, wave: 'square', density: 0.3 } });

/** Clicking a lever flips it. Clicking a prize asks for it. */
function press(at: Target) {
  if ('lever' in at) return () => flip(at.lever);
  const wish = tricks.find(({ example }) => attempt(example).goal === at.prize)!;
  return () => go(wish.example);
}
if (wantsWorld)
  void goLive({
    desk,
    font: "800 168px 'Baloo 2 Variable'",
    make: async (canvas, low) => {
      const { Stage } = await import('@/gl/claw/Stage');
      return new Stage(canvas, "'Baloo 2 Variable', Arial, sans-serif", low);
    },
    ready: (stage, draw) => {
      world = stage;
      wake = draw;
      stage.onTell = tell;
      stage.onKnock = click;
      stage.onEnd = jingle;
      stage.guard(off, true);
      if (run) stage.show(run);
    },
    lost: () => {
      world = undefined;
      // A story cut short still gets its ending.
      if (run && !verdict.childElementCount) tell('end');
    },
    target: (stage, x, y) => {
      const at = stage.under(x, y);
      return at && press(at);
    },
  });
