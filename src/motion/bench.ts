import Lenis from 'lenis';
import { attachSound, click } from '@/audio/sound';
import type { Machine, Stage, View } from '@/gl/bench/Stage';
import { Governor, pickTier, tiers } from '@/gl/quality';

const root = document.documentElement;
const params = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#bench')!;
const toggle = document.querySelector<HTMLButtonElement>('#motion-toggle')!;
const menu = document.querySelector<HTMLElement>('#menu')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let paused = false;
const still = () => paused || calm.matches;

const machines = ['router', 'clock', 'torch'];
const isMachine = (view: View): view is Machine => machines.includes(view);
/** The captions that follow a request through the first machine. */
const route = [...document.querySelectorAll<HTMLElement>('[data-route] li')];

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

interface Step {
  el: HTMLElement;
  copy: HTMLElement;
  view: View;
  project: number;
  /** The scroll range in which this step's scene holds still. */
  from: number;
  to: number;
}
const steps: Step[] = [...document.querySelectorAll<HTMLElement>('[data-view]')].map((el) => ({
  el,
  copy: el.querySelector<HTMLElement>('.copy')!,
  view: el.dataset.view as View,
  project: Number(el.dataset.project ?? -1),
  from: 0,
  to: 0,
}));

let stage: Stage | undefined;
let tier = tiers.medium;
let ratio = 1;
let drawn = '';
let time = 0;
let seated = 0;
let current = 0;
let landed = 0;
let running = false;
/** Seconds since the parts began to fall, or -1 when none are falling. */
let falling = -1;
let fallFrames = 0;
let fallSince = 0;
let lenis: Lenis | undefined;

function measure() {
  const screen = innerHeight;
  for (const step of steps) {
    const { offsetHeight: tall } = step.copy;
    step.el.style.setProperty('--copy', `${tall}px`);
    step.el.style.setProperty('--hero', `${tall}px`);
  }
  for (const step of steps) {
    const top = step.el.getBoundingClientRect().top + scrollY;
    const end = Math.max(top, top + step.el.offsetHeight - screen);
    step.from = top - screen * 0.2;
    step.to = end + screen * 0.2;
  }
  steps[0].from = -Infinity;
  steps.at(-1)!.to = Infinity;
}

/** The bench is a pure function of the scroll position, so scrolling back rewinds it exactly. */
function draw(y: number) {
  if (!stage) return;
  let i = steps.findIndex((step) => y <= step.to);
  if (i < 0) i = steps.length - 1;
  const step = steps[i];
  const before = steps[Math.max(0, i - 1)];
  let t = y >= step.from ? 1 : ease(clamp((y - before.to) / (step.from - before.to)));
  if (still()) t = Math.round(t);

  let opening = 0;
  if (isMachine(step.view)) {
    const p = (y - step.from) / (step.to - step.from);
    // Opens over the first part, holds for reading, then closes.
    if (p > 0) opening = still() ? 1 : clamp((p - 0.06) / 0.4) - clamp((p - 0.7) / 0.26);
    stage.open(step.view, opening);
  }
  if (isMachine(before.view) && before !== step) stage.open(before.view, 0);
  // The camera pulls back ahead of the parts, so none of them leaves the picture.
  if (isMachine(step.view) && opening > 0)
    stage.look(step.view, `${step.view}Open`, 1 - (1 - opening) ** 4);
  else stage.look(before.view, step.view, t);

  // Once the first machine is open, a request travels through it.
  const strength = step.view === 'router' ? clamp((opening - 0.8) / 0.2) : 0;
  running = strength > 0 && !still();
  const reached = stage.machines.router.run(strength, running ? time : undefined);
  route.forEach((item, n) => item.classList.toggle('is-on', n === reached));

  if (step.project >= 0 || before.project >= 0) {
    // Between two projects the picture rolls over, and swaps halfway.
    const swapping = step.project >= 0 && before.project >= 0;
    const late = !swapping || t >= 0.5;
    const shown = late && step.project >= 0 ? step.project : before.project;
    stage.monitor.draw(shown, time, swapping ? (late ? t - 1 : t) : 0);
  }
  for (const each of steps) {
    const away = Math.max(each.from - y, y - each.to, 0) / innerHeight;
    each.copy.style.opacity = String(still() ? 1 : 1 - clamp((away - 0.08) / 0.24));
  }
  stage.render();

  const seat = Math.round(opening * 7);
  if (seat !== seated) click(seat === 0 || seat === 7 ? 0.9 : 0.55);
  seated = seat;
  const now = t > 0.5 ? i : Math.max(0, i - 1);
  if (now !== current) click(0.3);
  current = now;
}

/**
 * Drops the parts into the trays. No frame counts for more than a tenth of a second, so a slow
 * start cannot skip it. Four seconds after it gets going it ends anyway. Scrolling is never held.
 */
function settle(now: number, dt: number) {
  // The first frames are slow everywhere while the graphics card warms up.
  if (++fallFrames === 3) fallSince = now;
  const late = fallFrames > 3 && now - fallSince > 4000;
  falling = still() || late ? Infinity : falling + Math.min(dt, 0.1);
  const seconds = falling;
  const down = stage!.mat.fall(seconds);
  if (down !== landed) click(0.35 + Math.random() * 0.3);
  landed = down;
  if (seconds > stage!.load + 0.4) {
    falling = -1;
    drawn = '';
    root.dataset.parts = 'down';
  }
}

/** The drop plays once a session, and only for someone who starts at the top. */
function firstLook() {
  if (still() || scrollY > innerHeight / 2 || location.hash) return false;
  try {
    if (sessionStorage.getItem('bench')) return false;
    sessionStorage.setItem('bench', '1');
  } catch {
    // Storage is blocked, so the drop simply plays again next time.
  }
  return true;
}

function resize() {
  if (!stage) return;
  measure();
  stage.resize(innerWidth, innerHeight, ratio, innerWidth < 800);
  drawn = '';
}

let last = 0;
let busy = false;
let governor: Governor | undefined;
function frame(now: number) {
  requestAnimationFrame(frame);
  lenis?.raf(now);
  const dt = (now - last) / 1000;
  last = now;
  if (!stage || document.hidden) return;
  const live = (steps[current].project >= 0 || running) && !still();
  if (live) time += Math.min(dt, 0.1);
  if (falling >= 0) settle(now, dt);
  // Nothing moved, so nothing is drawn and the battery rests.
  const key = `${scrollY}|${live ? time : ''}|${still()}|${falling}`;
  if (key === drawn) {
    busy = false;
    return;
  }
  if (busy) governor?.sample(dt);
  busy = true;
  drawn = key;
  draw(scrollY);
}

function smooth() {
  lenis?.destroy();
  lenis = still() ? undefined : new Lenis({ anchors: true, lerp: 0.11 });
}

function flat() {
  root.classList.remove('has-bench', 'staged');
  stage = undefined;
  for (const { copy } of steps) copy.style.opacity = '';
}

async function start() {
  attachSound({ tune: { root: 174.6, beat: 0.4, wave: 'triangle', density: 0.42 } });
  menu.addEventListener('click', (e) => {
    if ((e.target as Element).closest('nav a') && menu.matches(':popover-open')) menu.hidePopover();
  });
  if (params.has('nogl')) return;
  root.classList.add('staged');
  measure();
  try {
    const { Stage } = await import('@/gl/bench/Stage');
    const name = pickTier(params.get('tier'));
    tier = tiers[name];
    ratio = Math.min(devicePixelRatio, tier.ratio);
    governor = new Governor(ratio, (next) => {
      ratio = next;
      resize();
    });
    // The clock's numerals are printed with the page's own typeface.
    await Promise.race([
      document.fonts.load("800 100px 'Sofia Sans Condensed Variable'", '50'),
      new Promise((done) => setTimeout(done, 1500)),
    ]);
    stage = new Stage(canvas, {
      shadow: name === 'high' ? 2048 : 1024,
      count: Number(canvas.dataset.count),
    });
    const falls = firstLook();
    if (falls) stage.mat.fall(0);
    resize();
    // Every material is made ready now, so nothing stutters when it first appears.
    stage.renderer.compile(stage.scene, stage.camera);
    draw(scrollY);
    if (falls) falling = 0;
    else root.dataset.parts = 'down';
    root.classList.add('has-bench');
    canvas.addEventListener('webglcontextlost', flat);
    addEventListener('resize', resize);
    toggle.hidden = calm.matches;
    toggle.addEventListener('click', () => {
      paused = !paused;
      toggle.setAttribute('aria-pressed', String(paused));
      smooth();
      drawn = '';
    });
    calm.addEventListener('change', () => {
      toggle.hidden = calm.matches;
      smooth();
      drawn = '';
    });
    smooth();
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
    requestAnimationFrame(frame);
    if (params.has('fps')) (await import('./speed')).showSpeed(canvas);
  } catch (error) {
    flat();
    console.info('3D bench unavailable, showing the plain version.', error);
  }
}
void start();
