import { attachSound, click } from '@/audio/sound';
import { partNotes } from '@/data/agent';
import { cases, type PartId, parts, type Run, runAgent, type Station } from '@/lib/agent';
import { goLive, still, wantsWorld } from './live';

const root = document.documentElement;
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const desk = find('.desk');
const start = find('#start');
const panel = find('#run');
const message = find('#message');
const list = find('#steps');
const verdict = find('#verdict');
const skip = find('#skip');
const switches = [...panel.querySelectorAll<HTMLInputElement>('fieldset input')];

/** Set once the 3D run is up. Everything on the page works without it. */
let world: import('@/gl/run/Stage').Stage | undefined;
let wake = () => {};
let run: Run | undefined;
/** True while the page may scroll to the newest step. Stops as soon as the visitor scrolls. */
let follow = false;
let current: { id: string; without: PartId[] } | undefined;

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

/* The words */

const buttons = () => [...list.querySelectorAll('button')];
/** Opens one step and closes the others. */
function open(index: number) {
  buttons().forEach((button, i) => {
    button.setAttribute('aria-expanded', String(i === index));
    button.nextElementSibling!.toggleAttribute('hidden', i !== index);
  });
}
function addStep(index: number) {
  if (!run || list.children.length > index) return;
  const { title, text, rows, ok } = run.steps[index];
  const item = make('li', '', ok ? '' : 'trouble');
  const button = make('button', title);
  button.type = 'button';
  button.addEventListener('click', () => {
    const shut = button.getAttribute('aria-expanded') === 'true';
    open(shut ? -1 : index);
    // Looking back at a step takes the marble there, once the run is over.
    if (!shut && run && verdict.childElementCount) world?.show(run.steps, index);
    wake();
  });
  const body = make('div');
  body.append(make('p', text));
  if (rows) {
    const table = make('dl');
    for (const [name, value] of rows) {
      const row = make('div');
      row.append(make('dt', name), make('dd', value));
      table.append(row);
    }
    body.append(table);
  }
  item.append(button, body);
  list.append(item);
  open(index);
  if (index === run.steps.length - 1) conclude();
  if (!follow) return;
  const under = panel.getBoundingClientRect().bottom + 24 - innerHeight;
  if (under > 0) scrollBy({ top: under, behavior: still() ? 'instant' : 'smooth' });
}
/** The button that ends a run early becomes the one that plays it once more. */
function offer(playing: boolean) {
  skip.hidden = !world || still();
  skip.textContent = playing ? 'Skip to the end' : 'Watch it again';
}
function conclude() {
  if (!run || !current) return;
  offer(false);
  const { outcome, lesson, tryWithout } = run;
  const title = {
    right: 'The customer got a good reply',
    person: 'Nothing wrong went out',
    wrong: 'A bad reply went out',
  }[outcome];
  verdict.className = outcome;
  verdict.replaceChildren(make('h2', title), make('p', lesson));
  const { id, without } = current;
  const suggest = (label: string, parts: PartId[]) => {
    const next = make('button', label);
    next.type = 'button';
    next.addEventListener('click', () => {
      go(id, parts);
      // This button is gone now, so keyboard users continue from the top of the new run.
      message.focus({ preventScroll: true });
    });
    verdict.append(next);
  };
  if (tryWithout && !without.includes(tryWithout))
    suggest(`Take away ${partNotes[tryWithout].name} and run it again`, [...without, tryWithout]);
  else if (without.length) suggest('Put every part back and run it again', []);
}

/* Running */

function begin(id: string, without: PartId[], atOnce = false) {
  const job = cases.find((one) => one.id === id)!;
  current = { id, without };
  run = runAgent(job, without);
  start.hidden = true;
  panel.hidden = false;
  root.classList.add('running');
  message.textContent = job.question;
  for (const input of switches) input.checked = !without.includes(input.name as PartId);
  list.replaceChildren();
  verdict.replaceChildren();
  verdict.className = '';
  world?.fitParts(without, still());
  if (world && !atOnce && !still()) {
    offer(true);
    world.play(run.steps);
  } else {
    run.steps.forEach((_, i) => addStep(i));
    world?.show(run.steps, run.steps.length - 1);
  }
  wake();
}
function clear() {
  run = current = undefined;
  start.hidden = false;
  panel.hidden = true;
  root.classList.remove('running');
  world?.clear();
  world?.fitParts([], still());
  wake();
}

/** The address keeps the message and the missing parts, so a run can be shared. */
function saved() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const id = hash.get('run');
  if (!cases.some((job) => job.id === id)) return undefined;
  const gone = hash.get('without')?.split(',') ?? [];
  return { id: id!, without: parts.filter((part) => gone.includes(part)) };
}
function go(id: string, without: PartId[]) {
  const kept = parts.filter((part) => without.includes(part));
  const hash = `#run=${id}${kept.length ? `&without=${kept.join(',')}` : ''}`;
  if (location.hash !== hash) history.pushState(null, '', hash);
  follow = false;
  begin(id, kept);
  follow = !!world && !still();
  if (desk.getBoundingClientRect().top < 0)
    scrollTo({ top: 0, behavior: still() ? 'instant' : 'smooth' });
}
const toggled = (part: PartId) => {
  if (!current) return;
  const { id, without } = current;
  go(id, without.includes(part) ? without.filter((p) => p !== part) : [...without, part]);
};

root.classList.toggle('plain', !wantsWorld);
start.addEventListener('click', (e) => {
  const link = (e.target as Element).closest<HTMLElement>('[data-run]');
  if (!link || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  go(link.dataset.run!, []);
  message.focus({ preventScroll: true });
});
for (const input of switches) input.addEventListener('change', () => toggled(input.name as PartId));
skip.addEventListener('click', () => {
  if (!run || !current) return;
  if (!world?.busy) return go(current.id, current.without);
  run.steps.forEach((_, i) => addStep(i));
  world.show(run.steps, run.steps.length - 1);
  wake();
});
for (const kind of ['wheel', 'touchmove', 'keydown'] as const)
  addEventListener(kind, () => (follow = false), { passive: true });
find('#back').addEventListener('click', () => {
  history.pushState(null, '', location.pathname + location.search);
  clear();
  start.querySelector('a')!.focus({ preventScroll: true });
});
addEventListener('popstate', () => {
  const state = saved();
  if (state) begin(state.id, state.without, true);
  else if (!location.hash) clear();
});
const first = saved();
if (first) begin(first.id, first.without, true);
attachSound({ tune: { root: 262, beat: 0.36, wave: 'triangle', density: 0.5 } });

/** Clicking a removable part takes it out. Clicking anything else opens its step. */
function press(at: Station) {
  if (!current || !run) return undefined;
  if (parts.includes(at as PartId)) return () => toggled(at as PartId);
  const index = run.steps.findLastIndex((step) => step.at === at);
  return buttons()[index] && (() => buttons()[index].click());
}
if (wantsWorld)
  void goLive({
    desk,
    font: "700 84px 'Gabarito Variable'",
    make: async (canvas, low) => {
      const { Stage } = await import('@/gl/run/Stage');
      return new Stage(canvas, "'Gabarito Variable', Arial, sans-serif", low);
    },
    ready: (stage, draw) => {
      world = stage;
      wake = draw;
      stage.onArrive = addStep;
      stage.onKnock = click;
      if (current && run) {
        stage.fitParts(current.without, true);
        stage.show(run.steps, run.steps.length - 1);
        offer(false);
      }
    },
    lost: () => {
      world = undefined;
      skip.hidden = true;
      // A run cut short still gets its ending.
      run?.steps.forEach((_, i) => addStep(i));
    },
    target: (stage, x, y) => {
      const at = stage.under(x, y);
      return at && press(at);
    },
  });
