/**
 * Every sound is made in the browser, so there are no audio files to load or license.
 * Off until the visitor turns it on. The choice is remembered.
 */
const KEY = 'sound';
/** Mohanam, a five-note raga. Any two of its notes sit well together. */
const SCALE = [0, 2, 4, 7, 9];

export interface Tune {
  /** Lowest note, in hertz. */
  root: number;
  /** Seconds between possible notes. */
  beat: number;
  wave: OscillatorType;
  /** Share of beats that carry a note, from 0 to 1. */
  density: number;
}

let ctx: AudioContext | undefined;
let out: GainNode;
let echo: DelayNode;
let noise: AudioBuffer;
let on = false;
let tune: Tune | undefined;
let timer = 0;
let next = 0;
let step = 0;
let degree = 5;

const load = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};
const save = (value: boolean) => {
  try {
    localStorage.setItem(KEY, value ? '1' : '0');
  } catch {
    // Storage is blocked: the choice lasts for this page.
  }
};

function build() {
  ctx = new AudioContext();
  out = ctx.createGain();
  out.gain.value = 0;
  const limit = ctx.createDynamicsCompressor();
  out.connect(limit).connect(ctx.destination);
  echo = ctx.createDelay(1);
  echo.delayTime.value = 0.38;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.32;
  const soft = ctx.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 1500;
  echo.connect(soft).connect(feedback).connect(echo);
  soft.connect(out);
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

const pitch = (d: number) =>
  tune!.root * 2 ** (Math.floor(d / SCALE.length) + SCALE[d % SCALE.length] / 12);

function note(frequency: number, at: number, length: number, level: number, wave: OscillatorType) {
  const osc = ctx!.createOscillator();
  const gain = ctx!.createGain();
  osc.type = wave;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + Math.min(0.9, length * 0.02 + 0.006));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain);
  gain.connect(out);
  gain.connect(echo);
  osc.start(at);
  osc.stop(at + length);
}

/** Plans a little ahead, so a busy page never makes the music stumble. */
function plan() {
  if (!ctx || !tune) return;
  // After a pause, carry on from now instead of catching up.
  next = Math.max(next, ctx.currentTime + 0.05);
  while (next < ctx.currentTime + 0.6) {
    if (step % 16 === 0) {
      note(tune.root / 2, next, tune.beat * 17, 0.09, 'sine');
      note((tune.root / 2) * (step % 32 ? 4 / 3 : 3 / 2), next, tune.beat * 17, 0.05, 'sine');
    }
    if (step % 8 === 0 || Math.random() < tune.density) {
      // Mostly steps, sometimes a small leap, always inside two octaves.
      degree += Math.round((Math.random() - 0.5) * 4);
      degree = Math.min(12, Math.max(2, degree));
      note(pitch(degree), next, 1.6, step % 4 ? 0.045 : 0.07, tune.wave);
    }
    next += tune.beat;
    step++;
  }
}

function play() {
  if (!ctx) build();
  void ctx!.resume();
  out.gain.cancelScheduledValues(ctx!.currentTime);
  out.gain.setTargetAtTime(0.8, ctx!.currentTime, 0.25);
  clearInterval(timer);
  if (tune) {
    plan();
    timer = window.setInterval(plan, 200);
  }
}

function hush() {
  clearInterval(timer);
  if (!ctx) return;
  out.gain.cancelScheduledValues(ctx.currentTime);
  out.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
}

let last = 0;
/** One short mechanical click. Weight 0 is a light tick, 1 is a heavy part seating. */
export function click(weight = 0.3) {
  if (!on || ctx?.state !== 'running') return;
  const at = ctx.currentTime;
  if (at - last < 0.045) return;
  last = at;
  const hit = ctx.createBufferSource();
  const band = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  hit.buffer = noise;
  band.type = 'bandpass';
  band.frequency.value = 3400 - weight * 2300 + Math.random() * 300;
  band.Q.value = 2.5;
  gain.gain.setValueAtTime(0.1 + weight * 0.4, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.03 + weight * 0.07);
  hit.connect(band).connect(gain).connect(out);
  hit.start(at);
  hit.stop(at + 0.2);
  if (weight > 0.4) note(150 - weight * 50, at, 0.12, weight * 0.2, 'sine');
}

/** A short arcade tune: up when a prize comes out, two low notes when it doesn't. */
export function jingle(won: boolean) {
  if (!on || ctx?.state !== 'running') return;
  const from = ctx.currentTime + 0.05;
  if (won) [523, 659, 784, 1047].forEach((hz, i) => note(hz, from + i * 0.09, 0.5, 0.07, 'square'));
  else [220, 165].forEach((hz, i) => note(hz, from + i * 0.16, 0.4, 0.1, 'triangle'));
}

/** Connects the sound switch, taps on links and buttons, and optional ticks while scrolling. */
export function attachSound(options: { tune: Tune; ticks?: number }) {
  tune = options.tune;
  const button = document.querySelector<HTMLButtonElement>('[data-sound]');
  if (!button || !('AudioContext' in window)) return;
  button.hidden = false;
  on = load();
  button.setAttribute('aria-pressed', String(on));

  // Browsers only allow sound after a tap or a key press, so a saved "on" waits for one.
  const wake = (event: Event) => {
    if (button.contains(event.target as Node)) return;
    if (on && ctx?.state !== 'running') play();
  };
  addEventListener('pointerup', wake);
  addEventListener('keydown', wake);

  button.addEventListener('click', () => {
    on = !on;
    save(on);
    button.setAttribute('aria-pressed', String(on));
    if (on) play();
    else hush();
  });
  addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest?.('a, button')) click(0.6);
  });
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !on) return;
    if (document.hidden) {
      clearInterval(timer);
      void ctx.suspend();
    } else play();
  });
  if (options.ticks) {
    let mark = scrollY;
    addEventListener(
      'scroll',
      () => {
        if (Math.abs(scrollY - mark) < options.ticks!) return;
        mark = scrollY;
        click(0.12);
      },
      { passive: true },
    );
  }
}
