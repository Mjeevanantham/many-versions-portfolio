import Lenis from 'lenis';
import { attachSound, click, type Tune } from '@/audio/sound';
import { Governor, pickTier, type Tier, tiers } from '@/gl/quality';

/** What a scene needs to draw one frame. */
export interface Moment {
  /** Which stop the page is at. 1.5 is halfway from stop 1 to stop 2. */
  stop: number;
  /** Progress through the current stop while its text holds still, from 0 to 1. */
  hold: number;
  /** Seconds of idle movement so far. Stands still when motion is paused. */
  time: number;
  /** Where the pointer rests, from -1 to 1. Always 0 on touch screens. */
  look: [number, number];
}
export interface World {
  /** On narrow screens the text sits below the scene. `free` is the share above it, per stop. */
  resize(width: number, height: number, ratio: number, narrow: boolean, free: number[]): void;
  draw(moment: Moment): void;
}

interface Options {
  tune: Tune;
  load: (canvas: HTMLCanvasElement, tier: Tier) => Promise<World>;
}

/** The scene keeps moving for this long after the last scroll or pointer move, then rests. */
const AWAKE = 12_000;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * Drives a 3D world from the scroll position. Each `[data-stop]` element is one stop.
 * The world is a pure function of the scroll, so scrolling back rewinds it exactly.
 * If anything fails, the page stays as plain text.
 */
export async function ride({ tune, load }: Options) {
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas')!;
  const toggle = document.querySelector<HTMLButtonElement>('#motion-toggle');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  const still = () => paused || calm.matches;

  attachSound({ tune });
  if (params.has('nogl')) return;
  root.classList.add('staged');

  const stops = [...document.querySelectorAll<HTMLElement>('[data-stop]')].map((el) => ({
    el,
    copy: el.querySelector<HTMLElement>('.copy')!,
    from: 0,
    to: 0,
    /** Scroll distance over which this stop's own scene plays. */
    play: 1,
  }));
  let world: World | undefined;
  let lenis: Lenis | undefined;
  let ratio = 1;
  let time = 0;
  let last = 0;
  let awake = performance.now();
  let drawn = '';
  let busy = false;
  let current = 0;
  const look: [number, number] = [0, 0];
  const aim: [number, number] = [0, 0];

  const measure = () => {
    const screen = innerHeight;
    for (const { el, copy } of stops) el.style.setProperty('--copy', `${copy.offsetHeight}px`);
    for (const stop of stops) {
      const top = stop.el.getBoundingClientRect().top + scrollY;
      stop.from = top - screen * 0.2;
      stop.to = Math.max(top, top + stop.el.offsetHeight - screen) + screen * 0.2;
    }
    for (const stop of stops) stop.play = Math.max(1, stop.to - stop.from - screen * 0.15);
    stops[0].from = -Infinity;
    stops.at(-1)!.to = Infinity;
  };
  const resize = () => {
    if (!world) return;
    measure();
    const free = stops.map(({ copy }) => 1 - copy.offsetHeight / innerHeight);
    world.resize(innerWidth, innerHeight, ratio, innerWidth < 800, free);
    drawn = '';
  };
  const draw = (y: number) => {
    let i = stops.findIndex((stop) => y <= stop.to);
    if (i < 0) i = stops.length - 1;
    const { from } = stops[i];
    const before = stops[Math.max(0, i - 1)];
    let t = y >= from ? 1 : ease(clamp((y - before.to) / (from - before.to)));
    if (still()) t = Math.round(t);
    const hold = still() ? 1 : clamp((y - Math.max(0, from)) / stops[i].play);
    for (const stop of stops) {
      const away = Math.max(stop.from - y, y - stop.to, 0) / innerHeight;
      const shown = still() ? 1 : 1 - clamp((away - 0.04) / 0.2);
      stop.copy.style.opacity = String(shown);
      stop.copy.style.pointerEvents = shown < 0.05 ? 'none' : '';
    }
    world!.draw({ stop: i === 0 ? 0 : i - 1 + t, hold: y >= from ? hold : 0, time, look });
    const now = t > 0.5 ? i : Math.max(0, i - 1);
    if (now !== current) click(0.4);
    current = now;
  };
  const flat = () => {
    root.classList.remove('has-world', 'staged');
    world = undefined;
    for (const { copy } of stops) {
      copy.style.opacity = '';
      copy.style.pointerEvents = '';
    }
  };
  const smooth = () => {
    lenis?.destroy();
    lenis = still() ? undefined : new Lenis({ anchors: true, lerp: 0.11 });
    drawn = '';
  };

  try {
    const tier = pickTier(params.get('tier'));
    ratio = Math.min(devicePixelRatio, tiers[tier].ratio);
    const governor = new Governor(ratio, (next) => {
      ratio = next;
      resize();
    });
    measure();
    world = await load(canvas, tier);
    resize();
    draw(scrollY);
    root.classList.add('has-world');
    canvas.addEventListener('webglcontextlost', flat);
    addEventListener('resize', resize);
    addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType !== 'mouse') return;
        aim[0] = (e.clientX / innerWidth) * 2 - 1;
        aim[1] = (e.clientY / innerHeight) * 2 - 1;
        awake = performance.now();
      },
      { passive: true },
    );
    const settle = () => {
      if (toggle) toggle.hidden = calm.matches;
      smooth();
    };
    toggle?.addEventListener('click', () => {
      paused = !paused;
      toggle.setAttribute('aria-pressed', String(paused));
      smooth();
    });
    calm.addEventListener('change', settle);
    settle();
    // The layout grew when the 3D started, so go to the linked place again.
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();

    let lastY = scrollY;
    const frame = (now: number) => {
      requestAnimationFrame(frame);
      lenis?.raf(now);
      const dt = (now - last) / 1000;
      last = now;
      if (!world || document.hidden) return;
      if (scrollY !== lastY) awake = now;
      lastY = scrollY;
      // A page that covers the scene completely needs no scene behind it.
      const cover = document.querySelector('[data-cover]');
      if (cover && cover.getBoundingClientRect().top <= 0) return;
      const live = !still() && now - awake < AWAKE;
      if (live) {
        time += Math.min(dt, 0.1);
        const follow = 1 - Math.exp(-dt * 4);
        look[0] += (aim[0] - look[0]) * follow;
        look[1] += (aim[1] - look[1]) * follow;
      }
      const key = `${scrollY}|${time}|${still()}`;
      if (key === drawn) {
        busy = false;
        return;
      }
      if (busy) governor.sample(dt);
      busy = true;
      drawn = key;
      draw(scrollY);
    };
    requestAnimationFrame(frame);
    if (params.has('fps')) (await import('./speed')).showSpeed(canvas);
  } catch (error) {
    flat();
    console.info('3D unavailable, showing the plain version.', error);
  }
}
