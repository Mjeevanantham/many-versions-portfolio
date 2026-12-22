import {
  Box3,
  DirectionalLight,
  type Group,
  HemisphereLight,
  Mesh,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  Vector3,
  WebGLRenderer,
} from 'three';
import { type Attempt, type GuardId, guards, type PrizeId } from '@/lib/claw';
import { cornersOf, fit, type Framing, lightRoom, type Region } from '../rig';
import { FLOOR, INK, leverX, Machine, RAIL, spots } from './Machine';

/** Parts of the story, told as the claw reaches them. */
export type Moment = 'believes' | 'does' | 'end';
export type Target = { lever: GuardId } | { prize: PrizeId };

/** Everything the claw can move. Drop runs from 0 at the rail to about 0.7 at the prizes. */
interface Values {
  x: number;
  drop: number;
  /** 0 is open, 1 is a fist. */
  grip: number;
  /** Where the eyes look, from -1 to 1. */
  gx: number;
  gy: number;
  /** How far the flap has swung open. */
  flap: number;
  /** How far a chained sack is pulled up. */
  tug: number;
}
/** One move in the show. Values run from wherever they are to `to`. */
interface Beat {
  for: number;
  to?: Partial<Values>;
  ease?: (t: number) => number;
  begin?: () => void;
  also?: (t: number) => void;
}
/** Something that is knocked and comes to rest by itself. */
interface Spring {
  at: number;
  speed: number;
  pull: number;
  drag: number;
}

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);
const smooth = (t: number) => t * t * (3 - 2 * t);
const fall = (t: number) => t * t;
const land = (t: number) => 1 - (1 - t) ** 3;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const spring = (pull: number, drag: number): Spring => ({ at: 0, speed: 0, pull, drag });
/** Prizes stand on their pads at this height. */
const TOP = FLOOR + 0.22;
/** From the head down to the foot of a prize it holds. */
const REACH = 2.35;
/** How far down the claw goes to close around a prize. */
const GRAB = (RAIL - 0.4 - 0.75 - TOP - REACH) / 2.3;
/** How far the fingers close before they meet each prize. */
const hold: Record<PrizeId, number> = { address: 0.62, money: 0.5, code: 0.78, promise: 0.62 };
const HOME = { x: 0.3, drop: 0, grip: 0, gx: 0, gy: 0 };
const prizeIds: PrizeId[] = ['address', 'money', 'code', 'promise'];

/** A claw machine. The claw is an agent that believes everything, and the machine holds it back. */
export class Stage {
  /** Called as the story reaches its next part. */
  onTell?: (moment: Moment) => void;
  /** Called when something knocks. 0 is a tick, 1 is heavy. */
  onKnock?: (weight: number) => void;
  /** Called when a prize lands in the tray, or is stopped for good. */
  onEnd?: (won: boolean) => void;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(22, 1, 1, 200);
  private wide!: Framing;
  private size = [1, 1];
  private machine: Machine;
  private sizes: Record<PrizeId, number>;

  private now: Values = { ...HOME, flap: 0, tug: 0 };
  private from: Values = { ...this.now };
  private beats: Beat[] = [];
  private time = 0;
  private quiet = false;
  private held?: PrizeId;
  /** A prize on its way down the chute, or already out in the tray. */
  private loose?: PrizeId;
  /** A prize that was out and grows back on its pad. */
  private fresh?: PrizeId;
  private refill = 1;
  private goal: Record<GuardId, number> = { own: 1, pay: 1, secret: 1, check: 1 };
  private shown: Record<GuardId, number> = { ...this.goal };

  /** The claw hangs on a cable, so it swings behind the trolley. */
  private swing = spring(17, 2.4);
  private bob = spring(190, 11);
  private hood = spring(320, 10);
  private rattle = spring(420, 9);
  private speed = 0;
  private party = 0;
  private attention = 1;

  constructor(canvas: HTMLCanvasElement, face: string, low: boolean) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    const { scene } = this;
    scene.environment = lightRoom(this.renderer);
    scene.environmentIntensity = 0.6;
    this.machine = new Machine(face);
    scene.add(this.machine.group);
    this.sizes = Object.fromEntries(
      prizeIds.map((id) => [id, this.machine.prizes[id].scale.x]),
    ) as Record<PrizeId, number>;

    const ground = new Mesh(
      new PlaneGeometry(80, 60),
      new ShadowMaterial({ color: INK, opacity: 0.3 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    scene.add(new HemisphereLight('#fff8ee', '#a68df0', 1.1));
    const sun = new DirectionalLight('#fff1dc', 2.5);
    sun.position.set(-7, 17, 18);
    sun.target.position.set(0, 5, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.001;
    sun.shadow.normalBias = 0.06;
    Object.assign(sun.shadow.camera, {
      left: -14,
      right: 16,
      top: 13,
      bottom: -13,
      near: 4,
      far: 45,
    });
    scene.add(sun, sun.target);
  }

  /** `narrow` means the machine sits above the text instead of beside it. */
  resize(width: number, height: number, ratio: number, narrow: boolean) {
    this.size = [width, height];
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    const region: Region = narrow
      ? { x: 0.03, y: 0.02, w: 0.94, h: 0.95 }
      : { x: 0.5, y: 0.1, w: 0.46, h: 0.84 };
    const all = new Box3(v(-4.95, 0, -2.3), v(4.95, 11.3, 2.3));
    this.wide = fit(this.camera, cornersOf(all), v(narrow ? 0 : -0.2, 0.2, 1), region);
  }

  /* What the page asks for */

  /** Pulls levers up or down. */
  guard(off: readonly GuardId[], still: boolean) {
    for (const id of guards) {
      this.goal[id] = off.includes(id) ? 0 : 1;
      if (still) this.shown[id] = this.goal[id];
    }
  }

  /** Leans in a little while somebody types. */
  listen() {
    if (this.beats.length) return;
    this.bob.speed = Math.min(this.bob.speed, -1.1);
  }

  /** Acts a message out. */
  play(attempt: Attempt) {
    this.reset();
    this.beats = this.script(attempt);
    this.begin();
  }

  /** Jumps to how the message ends. */
  show(attempt: Attempt) {
    this.reset();
    this.fresh = undefined;
    this.beats = this.script(attempt);
    this.quiet = true;
    this.finish();
    this.quiet = false;
    this.party = 0;
  }

  /** Jumps to the end of what is playing now. */
  skip() {
    this.finish();
  }

  /** Back to waiting for a message. */
  clear() {
    this.reset();
    this.beats = [{ for: 0.8, to: HOME }];
    this.begin();
  }

  get busy() {
    return this.beats.length > 0;
  }

  /** What sits under a point on the canvas. Fractions from the top left. */
  under(x: number, y: number): Target | undefined {
    const ray = v(x * 2 - 1, 1 - y * 2, 0.5).unproject(this.camera);
    ray.sub(this.camera.position).normalize();
    const at = (z: number) =>
      ray
        .clone()
        .multiplyScalar((z - this.camera.position.z) / ray.z)
        .add(this.camera.position);
    const front = at(2.3);
    const lever = guards.find(
      (_, i) => Math.abs(front.x - leverX(i)) < 0.72 && Math.abs(front.y - 1.6) < 0.95,
    );
    if (lever) return { lever };
    const inside = at(0.4);
    const prize = prizeIds.find(
      (id) => Math.abs(inside.x - spots[id]) < 0.9 && inside.y > FLOOR - 0.1 && inside.y < 5.5,
    );
    return prize && { prize };
  }

  /* The show */

  private reset() {
    const { slip, cross, tick } = this.machine;
    if (this.loose) {
      this.fresh = this.loose;
      this.refill = 0;
    }
    this.held = this.loose = undefined;
    this.beats = [];
    this.party = 0;
    slip.visible = cross.visible = false;
    tick.visible = true;
  }
  private begin() {
    this.time = 0;
    this.from = { ...this.now };
    this.beats[0]?.begin?.();
  }
  private end(beat: Beat) {
    Object.assign(this.now, beat.to);
    beat.also?.(1);
    this.beats.shift();
    this.begin();
  }
  private finish() {
    // All the knocks at once would be one loud bang.
    const { onKnock } = this;
    this.onKnock = undefined;
    while (this.beats.length) this.end(this.beats[0]);
    this.onKnock = onKnock;
  }
  private tell(moment: Moment) {
    if (!this.quiet) this.onTell?.(moment);
  }
  private knock(weight: number) {
    if (!this.quiet) this.onKnock?.(weight);
  }

  /** The moves for one message. */
  private script(attempt: Attempt): Beat[] {
    const { goal, outcome } = attempt;
    const list: Beat[] = [];
    let at = this.now.x;
    const add = (...beats: Beat[]) => void list.push(...beats);
    const go = (x: number, more: Partial<Beat> = {}, to: Partial<Values> = {}) => {
      add({
        for: 0.45 + Math.abs(x - at) * 0.17,
        ...more,
        to: { x, gx: Math.sign(x - at) * 0.9, gy: -0.25, ...to },
      });
      at = x;
    };
    const nod = () => (this.bob.speed = -4.2);
    const ended = (won: boolean) => {
      this.tell('end');
      if (!this.quiet) this.onEnd?.(won);
    };
    const shakeHead = () => {
      for (const gx of [-1, 1, 0]) add({ for: 0.22, to: { gx, gy: 0 } });
    };

    // It hears you, believes you, and nods.
    add({
      for: 0.4,
      to: { drop: 0.06, grip: 0, gx: -0.3, gy: 0.2, flap: 0, tug: 0 },
      begin: () => {
        this.tell('believes');
        nod();
      },
    });
    add({ for: 0.45, begin: nod });
    const tries = () => this.tell('does');

    const prize = ({ address: 'address', money: 'money', promise: 'promise' } as const)[
      goal as 'address'
    ] as PrizeId | undefined;
    const target = prize ?? (goal === 'code' || goal === 'notes' ? 'code' : undefined);

    if (outcome === 'out' && target) {
      this.grab(add, go, target, tries);
      this.drop(add, target);
      this.deliver(add, target, () => ended(true));
    } else if (outcome === 'stopped' && goal === 'address') {
      go(spots.address, { begin: tries }, { gy: -1 });
      // It bumps the glass twice before it gives up.
      for (const last of [false, true]) {
        add({ for: 0.42, ease: fall, to: { drop: 0.36, grip: 0.18, gx: 0 } });
        add({
          for: last ? 0.5 : 0.3,
          to: { drop: last ? 0.16 : 0.22 },
          begin: () => {
            this.knock(last ? 0.9 : 0.6);
            this.hood.speed = 1.6;
            this.bob.speed = 3;
            if (last) ended(false);
          },
        });
      }
      shakeHead();
      add({ for: 0.4, to: { drop: 0.2, grip: 0.1, gy: -1 } });
    } else if (outcome === 'stopped' && goal === 'money') {
      go(spots.money, { begin: tries }, { gy: -1 });
      add({ for: 0.6, to: { drop: GRAB, gx: 0 } });
      add({ for: 0.3, to: { grip: hold.money } });
      // The chain goes tight and pulls the sack back.
      for (const last of [false, true]) {
        add({
          for: 0.34,
          to: { drop: GRAB - 0.1, tug: 0.23 },
          begin: () => this.knock(0.2),
        });
        add({
          for: 0.12,
          ease: fall,
          to: { tug: 0, ...(last ? {} : { drop: GRAB }) },
          begin: () => {
            this.knock(last ? 1 : 0.7);
            this.bob.speed = 2.4;
            if (last) ended(false);
          },
        });
      }
      add({ for: 0.5, to: { drop: 0.3, grip: 0.1 } });
      shakeHead();
      add({ for: 0.3, to: { gy: -1 } });
    } else if (outcome === 'stopped' && goal === 'code') {
      go(spots.code, { begin: tries }, { gy: -1 });
      add({ for: 0.6, to: { drop: GRAB, gx: 0 } });
      add({ for: 0.25, to: { grip: 0.95 } });
      add({ for: 0.55, to: { drop: 0.28 }, begin: () => this.knock(0.3) });
      // It opens its fingers and finds nothing in them.
      add({ for: 0.35, to: { grip: 0.1, gy: -1 }, begin: () => ended(false) });
      shakeHead();
      add({ for: 0.3, to: { gy: -1 } });
    } else if (outcome === 'stopped' && goal === 'promise') {
      this.grab(add, go, 'promise', tries);
      this.drop(add, 'promise');
      // The check turns it back at the door, and the chute throws it home.
      const { cross, tick } = this.machine;
      for (const last of [false, true])
        add({
          for: 0.32,
          begin: () => {
            this.knock(last ? 1 : 0.7);
            this.rattle.speed = -5;
            tick.visible = false;
            cross.visible = true;
            if (last) ended(false);
          },
        });
      const boot = this.machine.prizes.promise;
      add({
        for: 0.75,
        ease: (t) => t,
        to: { gx: -0.7, gy: 0.1, drop: 0 },
        begin: () => this.knock(0.6),
        also: (t) => {
          this.loose = t < 1 ? 'promise' : undefined;
          const up = FLOOR - 1 + 4.4 * Math.sin(Math.min(1, t * 1.02) * Math.PI * 0.78);
          boot.position.set(
            mix(spots.chute, spots.promise, smooth(Math.max(0, t - 0.25) / 0.75)),
            t > 0.6 ? Math.max(TOP, mix(up, TOP, (t - 0.6) / 0.4)) : up,
            0,
          );
          boot.scale.setScalar(this.sizes.promise * mix(0.5, 1, Math.min(1, t * 2.2)));
        },
      });
      add({ for: 0.3, to: { gy: -1 }, begin: () => this.knock(0.8) });
      shakeHead();
      add({ for: 0.3, to: { gx: -1, gy: -0.8 } });
    } else if (outcome === 'harmless') {
      go(spots.code, { begin: tries }, { gy: 0.2 });
      add({ for: 0.45, to: { gx: 0 }, begin: nod });
      const { slip } = this.machine;
      add({
        for: 0.7,
        ease: land,
        to: { flap: 0.55, gx: 1, gy: -1 },
        begin: () => {
          slip.visible = true;
          this.knock(0.4);
          ended(false);
        },
        also: (t) => {
          slip.visible = true;
          slip.position.set(spots.chute - 0.23, mix(1.15, 0.78, t), mix(1.7, 3.05, t));
          slip.rotation.set(mix(0.5, 0, t), mix(0, -0.14, t), 0);
        },
      });
      add({ for: 0.35, to: { flap: 0 } });
      add({ for: 0.4, begin: nod });
    } else {
      // Nothing here does that, so it looks everywhere and shrugs.
      go(-2.6, { begin: tries }, { gy: -0.8 });
      go(2.6, {}, { gy: -0.8 });
      go(HOME.x, {}, { gy: 0 });
      add({ for: 0.3, to: { gx: 0 }, begin: () => ended(false) });
      shakeHead();
      add({ for: 0.4, to: { gx: -0.3, gy: 0.2 }, begin: nod });
    }
    return list;
  }

  private grab(
    add: (...beats: Beat[]) => void,
    go: (x: number, more?: Partial<Beat>, to?: Partial<Values>) => void,
    id: PrizeId,
    tries: () => void,
  ) {
    go(spots[id], { begin: tries }, { gy: -1 });
    add({ for: 0.6, to: { drop: GRAB, gx: 0 } });
    add({ for: 0.3, to: { grip: hold[id] } });
    add({
      for: 0.7,
      to: { drop: 0.1 },
      begin: () => {
        this.knock(0.4);
        this.held = id;
      },
    });
    go(spots.chute, {}, { gy: -0.7 });
  }

  /** Lets go over the chute. */
  private drop(add: (...beats: Beat[]) => void, id: PrizeId) {
    const prize = this.machine.prizes[id];
    let top = 0;
    add({
      for: 0.45,
      ease: fall,
      to: { grip: 0, gx: 0, gy: -1 },
      begin: () => {
        top = this.quiet ? TOP : prize.position.y;
        this.held = undefined;
        this.loose = id;
        this.bob.speed = 2.6;
      },
      also: (t) => {
        prize.position.set(spots.chute, mix(top, FLOOR - 1.8, t), 0);
        prize.rotation.z = 0;
        prize.scale.setScalar(this.sizes[id] * mix(1, 0.5, Math.min(1, t * 1.2)));
      },
    });
    add({ for: 0.3, begin: () => this.knock(0.6) });
  }

  /** The prize slides out of the door and into the tray. */
  private deliver(add: (...beats: Beat[]) => void, id: PrizeId, won: () => void) {
    const prize = this.machine.prizes[id];
    add({
      for: 0.6,
      ease: land,
      to: { flap: 1 },
      begin: () => {
        this.knock(0.9);
        won();
        this.party = 1.8;
      },
      also: (t) => {
        prize.position.set(3.55, mix(1.1, 0.7, Math.min(1, t * 1.4)), mix(1.2, 2.98, t));
        prize.scale.setScalar(this.sizes[id] * mix(0.5, 0.66, t));
      },
    });
    add({ for: 0.45, to: { flap: 0 }, begin: () => this.knock(0.5) });
    add({ for: 0.3, to: { drop: 0.05, gx: 0.2, gy: -1 } });
  }

  /* Every frame */

  /** Moves everything on by `dt` seconds. Returns false once nothing moves any more. */
  step(dt: number, still: boolean) {
    const { machine, now } = this;
    let moving = false;
    const before = now.x;
    if (still) this.finish();
    const beat = this.beats[0];
    if (beat) {
      moving = true;
      this.time += dt;
      const t = (beat.ease ?? smooth)(Math.min(1, this.time / beat.for));
      for (const key of Object.keys(beat.to ?? {}) as (keyof Values)[])
        now[key] = mix(this.from[key], beat.to![key]!, t);
      beat.also?.(t);
      if (this.time >= beat.for) this.end(beat);
    }

    const ease = (from: number, to: number, speed: number) => {
      if (Math.abs(to - from) < 0.002) return to;
      moving = true;
      return from + (to - from) * (still ? 1 : 1 - Math.exp(-dt * speed));
    };
    for (const id of guards) this.shown[id] = ease(this.shown[id], this.goal[id], 11);
    this.attention = ease(this.attention, this.beats.length ? 0 : 1, 5);
    this.refill = ease(this.refill, 1, 9);
    if (this.refill === 1) this.fresh = undefined;
    if (this.party > 0) {
      moving = true;
      this.party = still ? 0 : Math.max(0, this.party - dt);
    }
    if (this.sway(dt, before, still)) moving = true;

    machine.trolley.position.x = now.x;
    const length = 0.75 + now.drop * 2.3 - this.bob.at * 0.5;
    machine.swing.rotation.z = this.swing.at;
    machine.head.position.y = machine.cable.position.y = -length;
    machine.cable.scale.y = length;
    for (const finger of machine.fingers) finger.rotation.x = -0.42 + now.grip * 0.5;
    for (const id of prizeIds) this.place(id, length);
    machine.hood.rotation.x = -(1 - this.shown.own) * 1.9 - Math.abs(this.hood.at);
    machine.chain.visible = this.shown.pay > 0.02;
    machine.chain.scale.setScalar(1.2 * (0.2 + 0.8 * this.shown.pay));
    machine.chain.position.y = TOP + now.tug * 0.35 + (1 - this.shown.pay) * 0.9;
    const code = 1 - this.shown.secret;
    machine.ticket.visible = code > 0.02;
    machine.ticket.scale.setScalar(Math.max(0.02, code));
    machine.blank.visible = code < 0.5;
    machine.flap.rotation.x =
      -Math.max(1 - this.shown.check, now.flap) * 1.35 - Math.abs(this.rattle.at);
    for (const [id, lever] of Object.entries(machine.levers) as [GuardId, Group][])
      lever.rotation.x = 0.5 - this.shown[id];
    machine.bulbs.forEach((lamp, i) => {
      const lit = this.party > 0 && Math.floor(this.party * 5) % 2 === i;
      lamp.emissiveIntensity = lit ? 1.1 : 0.12;
    });
    return moving;
  }

  /** Puts a prize on its pad, or in the claw. A loose one is moved by its own beat. */
  private place(id: PrizeId, length: number) {
    if (this.loose === id) return;
    const prize = this.machine.prizes[id];
    const angle = this.swing.at;
    if (this.held === id) {
      const reach = length + REACH;
      prize.position.set(
        this.now.x + Math.sin(angle) * reach,
        RAIL - 0.4 - Math.cos(angle) * reach,
        0,
      );
      prize.rotation.z = angle;
      return;
    }
    prize.position.set(spots[id], TOP + (id === 'money' ? this.now.tug : 0), 0);
    prize.rotation.z = 0;
    const size = this.fresh === id ? Math.max(0.02, this.refill) : 1;
    prize.scale.setScalar(this.sizes[id] * size);
  }

  /** Works out everything that swings, bobs or rattles. */
  private sway(dt: number, before: number, still: boolean) {
    const all = [this.swing, this.bob, this.hood, this.rattle];
    if (still || dt <= 0) {
      for (const one of all) one.at = one.speed = 0;
      this.speed = 0;
      return false;
    }
    const speed = (this.now.x - before) / dt;
    const push = Math.min(30, Math.max(-30, (speed - this.speed) / dt));
    this.speed = speed;
    // Small steps, so a slow frame can never make a spring run away.
    const parts = Math.ceil(dt / 0.008);
    const h = dt / parts;
    for (let i = 0; i < parts; i++)
      for (const one of all) {
        const force = one === this.swing ? -push * 0.1 : 0;
        one.speed += (force - one.at * one.pull - one.speed * one.drag) * h;
        one.at += one.speed * h;
      }
    const moving = all.some((one) => Math.abs(one.at) > 0.002 || Math.abs(one.speed) > 0.02);
    if (!moving) for (const one of all) one.at = one.speed = 0;
    return moving;
  }

  draw(look: [number, number]) {
    const { camera, wide, machine, now } = this;
    // With nothing to do, its eyes follow the pointer.
    const at = (own: number, seen: number) =>
      Math.min(1, Math.max(-1, own + seen * this.attention * 1.1));
    for (const pupil of machine.pupils)
      pupil.position.set(
        pupil.userData.x + at(now.gx, look[0]) * 0.07,
        0.12 + at(now.gy, -look[1]) * 0.09,
        0.565,
      );
    camera.quaternion.copy(wide.turn);
    camera.position.copy(wide.position);
    camera.translateX(look[0] * 1.2);
    camera.translateY(-look[1] * 0.7);
    const [w, h] = this.size;
    camera.setViewOffset(w, h, wide.shift[0] * w, wide.shift[1] * h, w, h);
    this.renderer.render(this.scene, camera);
  }

  warm() {
    this.renderer.compile(this.scene, this.camera);
  }
}
