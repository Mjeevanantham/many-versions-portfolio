import { Governor, pickTier, tiers } from '@/gl/quality';

/** A 3D scene that moves when the visitor does something, rather than with the scroll. */
export interface Live {
  resize(width: number, height: number, ratio: number, narrow: boolean): void;
  /** Moves on by `dt` seconds. Returns false once nothing moves any more. */
  step(dt: number, still: boolean): boolean;
  draw(look: [number, number]): void;
  warm(): void;
}

export const params = new URLSearchParams(location.search);
export const wantsWorld = !params.has('nogl');
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let paused = false;
export const still = () => paused || calm.matches;

interface Options<T extends Live> {
  /** The first screen. Pointer moves inside it turn the view a little. */
  desk: HTMLElement;
  /** A font the scene prints with, as CSS writes it. */
  font: string;
  make: (canvas: HTMLCanvasElement, low: boolean) => Promise<T>;
  /** The scene is on screen. `wake` draws again after a change. */
  ready: (scene: T, wake: () => void) => void;
  /** The scene stopped or never started. The page must work without it. */
  lost: () => void;
  /** What sits under a point, given as fractions from the top left. */
  target: (scene: T, x: number, y: number) => (() => void) | undefined;
}

/** Puts a scene on the page's canvas and draws it only while something moves. */
export async function goLive<T extends Live>(options: Options<T>) {
  try {
    await start(options);
  } catch (error) {
    options.lost();
    root.classList.remove('has-world');
    root.classList.add('plain');
    console.info('3D unavailable, showing the plain version.', error);
  }
}

async function start<T extends Live>({ desk, font, make, ready, lost, target }: Options<T>) {
  const canvas = desk.querySelector<HTMLCanvasElement>('.stage canvas')!;
  const stage = canvas.parentElement!;
  const toggle = document.querySelector<HTMLButtonElement>('#motion-toggle')!;
  const tier = pickTier(params.get('tier'));
  let ratio = Math.min(devicePixelRatio, tiers[tier].ratio);
  // Signs in the scene are printed with the page's own typeface.
  await Promise.race([document.fonts.load(font), new Promise((done) => setTimeout(done, 1500))]);
  const scene = await make(canvas, tier === 'low');
  let alive = true;
  const look: [number, number] = [0, 0];
  const aim: [number, number] = [0, 0];
  let running = false;
  let last = 0;

  const size = () => scene.resize(stage.clientWidth, stage.clientHeight, ratio, innerWidth < 900);
  const resize = () => {
    size();
    // A new size empties the canvas, so fill it at once or the scene blinks for a frame.
    if (alive) scene.draw(look);
    wake();
  };
  const governor = new Governor(ratio, (next) => {
    ratio = next;
    resize();
  });
  const frame = (now: number) => {
    // A slow machine moves on by as much time as really passed, in small steps, so a story takes
    // as long there as anywhere. Longer gaps mean that the tab was in the background.
    const dt = Math.min((now - last) / 1000, 1);
    last = now;
    if (!alive) return void (running = false);
    let moving = false;
    const steps = Math.max(1, Math.ceil(dt / 0.1));
    for (let i = 0; i < steps; i++) moving = scene.step(dt / steps, still());
    for (const n of [0, 1]) {
      const goal = still() ? 0 : aim[n];
      if (Math.abs(goal - look[n]) > 0.002) moving = true;
      look[n] += (goal - look[n]) * (1 - Math.exp(-dt * 4));
    }
    scene.draw(look);
    governor.sample(Math.min(dt, 0.1));
    running = moving && !document.hidden;
    if (running) requestAnimationFrame(frame);
  };
  const wake = () => {
    // Nothing is drawn while nothing moves, or while the page has scrolled past the scene.
    if (running || !alive || stage.getBoundingClientRect().bottom < 0) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };
  size();
  scene.warm();
  root.classList.add('has-world');
  ready(scene, wake);
  wake();

  new ResizeObserver(resize).observe(stage);
  addEventListener('scroll', wake, { passive: true });
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', () => {
    alive = false;
    lost();
    root.classList.replace('has-world', 'plain');
  });
  const find = (e: MouseEvent) => {
    const box = canvas.getBoundingClientRect();
    return target(scene, (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
  };
  desk.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    aim[0] = (e.clientX / innerWidth) * 2 - 1;
    aim[1] = (e.clientY / innerHeight) * 2 - 1;
    canvas.style.cursor = e.target === canvas && find(e) ? 'pointer' : '';
    wake();
  });
  canvas.addEventListener('click', (e) => find(e)?.());
  const settle = () => {
    toggle.hidden = calm.matches;
    wake();
  };
  toggle.addEventListener('click', () => {
    paused = !paused;
    toggle.setAttribute('aria-pressed', String(paused));
    wake();
  });
  calm.addEventListener('change', settle);
  settle();
  if (params.has('fps')) (await import('./speed')).showSpeed(canvas);
}
