import {
  Box3,
  CatmullRomCurve3,
  DirectionalLight,
  type Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  NeutralToneMapping,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  Vector3,
  WebGLRenderer,
} from 'three';
import { requests } from '@/data/control';
import { choices, type Outcome, type Room, type RuleId, ruleIds, type Rules } from '@/lib/day';
import { cornersOf, fit, type Framing, lightRoom, type Region } from '../rig';
import { DIAL, dialX, INK, Office, plan, SHOWER } from './Office';

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);
const UP = v(0, 1);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Where the paper planes end up, one for each request that can go out of a window. */
const sky: Record<number, [number, number, number]> = {
  0: [-4.5, 12.1, 0.9],
  1: [5.4, 9.6, 1.1],
  2: [-5.5, 9.7, 0.9],
  5: [5.3, 7.5, 1.2],
  6: [-1.2, 13.1, 0.8],
};
/** What each rule looks like as a turn of its dial. */
const turnOf = (rules: Rules, id: RuleId) =>
  (choices[id] as readonly string[]).indexOf(rules[id]) - 1;

type View = 'wide' | 'control' | Room;
interface Beat {
  for: number;
  begin?: () => void;
  also?: (t: number) => void;
  ease?: (t: number) => number;
}
interface Spring {
  at: number;
  speed: number;
  pull: number;
  drag: number;
}
/** What sits under the pointer. */
export type Target = { rule: RuleId } | { room: Room };

/** The office through one day. The page says what happens, and this acts it out. */
export class Stage {
  /** A request reaches one of its stops. */
  onTell?: (stop: number) => void;
  /** Something knocks. 0 is light, 1 is heavy. */
  onKnock?: (weight: number) => void;

  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(20, 1, 1, 260);
  private office: Office;
  private sun = new DirectionalLight('#fff3df', 2.5);
  private sky = new HemisphereLight('#ffffff', '#a9c8f0', 1.4);
  private size = [1, 1];
  private narrow = false;
  private frames = {} as Record<View, Framing>;
  private view: View = 'wide';
  /** Where the camera is on its way between two views. */
  private eye = { position: v(0, 0), shift: [0, 0] as [number, number], set: false };

  private beats: Beat[] = [];
  private time = 0;
  /** Set while jumping to an ending, so nothing knocks or speaks on the way. */
  private quiet = false;
  private hour = 9;
  private weather = { now: 0, goal: 0 };
  private printed = { now: 0, goal: 0 };
  private dials = [-1, -1, -1];
  private dialGoals = [-1, -1, -1];
  private record = false;
  private hop: Record<Room, Spring>;
  private squash: Spring[];
  private puff: Spring = { at: 0, speed: 0, pull: 130, drag: 7 };
  private flash: Spring = { at: 0, speed: 0, pull: 260, drag: 8 };
  /** Seconds of rain left to see. It rests after a while, so an open page costs nothing. */
  private wet = 0;
  private fall = 0;

  constructor(canvas: HTMLCanvasElement, face: string, low: boolean) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    const { scene, sun } = this;
    scene.environment = lightRoom(this.renderer);
    scene.environmentIntensity = 0.55;
    this.office = new Office(face);
    scene.add(this.office.group);
    const spring = (): Spring => ({ at: 0, speed: 0, pull: 190, drag: 7 });
    this.hop = { support: spring(), sales: spring(), accounts: spring(), hiring: spring() };
    this.squash = this.office.collars.map(spring);
    const ground = new Mesh(
      new PlaneGeometry(90, 60),
      new ShadowMaterial({ color: INK, opacity: 0.24 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground, this.sky);
    sun.target.position.set(0, 5, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.001;
    sun.shadow.normalBias = 0.05;
    Object.assign(sun.shadow.camera, {
      left: -13,
      right: 15,
      top: 13,
      bottom: -13,
      near: 4,
      far: 50,
    });
    scene.add(sun, sun.target);
  }

  resize(width: number, height: number, ratio: number, narrow: boolean) {
    this.size = [width, height];
    this.narrow = narrow;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    const region: Region = narrow
      ? { x: 0.03, y: 0.03, w: 0.94, h: 0.94 }
      : { x: 0.49, y: 0.1, w: 0.48, h: 0.86 };
    const from = v(narrow ? 0 : -0.16, 0.13, 1);
    const frame = (min: Vector3, max: Vector3) =>
      fit(this.camera, cornersOf(new Box3(min, max)), from, region);
    const wide = frame(v(-5.3, 0, -1.4), v(5.85, 13.75, 1.4));
    // On a wide screen the whole office is large enough to follow. A phone moves in closer.
    const near = (min: Vector3, max: Vector3) => (narrow ? frame(min, max) : wide);
    const room = ({ x, y }: { x: number; y: number }) =>
      near(v(x - 3, y - 0.4, 0), v(x + 3, y + 2.9, 0));
    this.frames = {
      wide,
      control: near(v(-4.9, 0.1, 0), v(4.9, 8.4, 0)),
      support: room(plan.support),
      sales: room(plan.sales),
      accounts: room(plan.accounts),
      hiring: room(plan.hiring),
    };
    this.eye.set = false;
  }

  /* What the page asks for */

  /** Turns the dials to the rules. */
  rule(rules: Rules, atOnce: boolean) {
    this.dialGoals = ruleIds.slice(0, 3).map((id) => turnOf(rules, id));
    this.record = rules.record === 'on';
    if (atOnce) this.dials = [...this.dialGoals];
  }
  /** Shows the dials up close, where the screen is small. */
  attend(view: 'wide' | 'control') {
    if (!this.beats.length) this.view = view;
  }

  /** The office after these requests, at rest. With no hour, the clock stays with the last one. */
  show(outcomes: readonly Outcome[], hour = outcomes.at(-1)?.request.hour ?? 9) {
    this.reset(outcomes);
    this.hour = hour;
    this.weather.now = this.weather.goal;
    this.printed.now = this.printed.goal;
    this.view = 'wide';
    this.wet = 5;
  }

  /** Acts out the last of these requests, after the others. */
  play(outcomes: readonly Outcome[]) {
    const before = outcomes.slice(0, -1);
    this.reset(before);
    this.weather.now = this.weather.goal;
    this.printed.now = this.printed.goal;
    this.beats = this.script(outcomes.at(-1)!, outcomes);
    this.begin();
  }

  /** Runs the clock on to five and looks back over the day. */
  close(outcomes: readonly Outcome[]) {
    this.reset(outcomes);
    const from = this.hour;
    this.view = 'wide';
    this.beats = [
      {
        for: 1.1,
        ease: smooth,
        also: (t) => (this.hour = mix(from, 17, t)),
      },
      {
        for: 0.3,
        begin: () => {
          if (this.weather.goal > 0.5) {
            this.flash.speed = 9;
            this.knock(1);
          }
          this.puff.speed = 3;
          this.wet = 9;
        },
      },
    ];
    this.begin();
  }

  /** Jumps to the end of what is playing now. */
  skip() {
    this.finish();
  }
  greet(room: Room) {
    this.hop[room].speed = 3.4;
    this.knock(0.3);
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
    const front = at(1.2);
    const rule = dialX.findIndex(
      (dial) => Math.abs(front.x - dial) < 0.85 && Math.abs(front.y - DIAL + 0.15) < 0.95,
    );
    if (rule >= 0) return { rule: ruleIds[rule] };
    const inside = at(0);
    const room = (Object.keys(plan) as Room[]).find(
      (id) =>
        Math.abs(inside.x - plan[id].x) < 1.8 &&
        inside.y > plan[id].y &&
        inside.y < plan[id].y + 2.3,
    );
    return room && { room };
  }

  /* The show */

  /** Puts out the planes, the piles and the paper that these requests left behind. */
  private reset(outcomes: readonly Outcome[]) {
    const { office } = this;
    this.beats = [];
    for (const one of [...Object.values(office.capsules), ...Object.values(office.piles)])
      one.visible = false;
    office.planes.forEach((plane) => (plane.visible = false));
    outcomes.forEach(({ request, end }, i) => {
      if (end === 'hand') this.stack(request.room, 1);
      if (end === 'window') this.fly(i, 1);
    });
    this.settle(outcomes);
  }
  /** Sets the weather and the length of the record. */
  private settle(outcomes: readonly Outcome[]) {
    const harm = outcomes.reduce((sum, { out, alone }) => sum + Number(out) + Number(alone), 0);
    this.weather.goal = Math.min(1, harm / 4);
    this.printed.goal = this.record ? outcomes.filter(({ end }) => end !== 'window').length : 0;
  }
  private stack(room: Room, t: number) {
    const pile = this.office.piles[room];
    pile.visible = true;
    pile.scale.set(1, Math.max(0.05, t), 1);
  }

  private begin() {
    this.time = 0;
    this.beats[0]?.begin?.();
  }
  private end(beat: Beat) {
    beat.also?.(1);
    this.beats.shift();
    this.begin();
  }
  private finish() {
    // All the knocks at once would be one loud bang.
    this.quiet = true;
    while (this.beats.length) this.end(this.beats[0]);
    this.quiet = false;
  }
  private knock(weight: number) {
    if (!this.quiet) this.onKnock?.(weight);
  }

  /** The moves for one request. */
  private script(outcome: Outcome, all: readonly Outcome[]): Beat[] {
    const { request, stops, end } = outcome;
    const { office } = this;
    const { room } = request;
    const number = all.length - 1;
    const list: Beat[] = [];
    const add = (...beats: Beat[]) => void list.push(...beats);
    const tell = (n: number) => this.onTell?.(n);

    const from = this.hour;
    add({
      for: 0.8,
      ease: smooth,
      begin: () => {
        this.view = room;
      },
      also: (t) => (this.hour = mix(from, request.hour, t)),
    });
    add({ for: 0.35, begin: () => this.greet(room) });

    const last = stops.length - 1;
    const gates = stops.slice(0, last);
    if (gates.length) {
      let tint: 'red' | 'blue' = request.secret ? 'red' : 'blue';
      const place = (way: Room | 'out', t: number, size = 1) => {
        const line = office.ways[way];
        for (const id of ['red', 'blue'] as const) office.capsules[id].visible = id === tint;
        const capsule = office.capsules[tint];
        line.getPointAt(Math.min(1, Math.max(0, t)), capsule.position);
        capsule.quaternion.setFromUnitVectors(UP, line.getTangentAt(Math.min(1, Math.max(0, t))));
        capsule.scale.setScalar(size * (way === 'out' ? 1.65 : 1));
      };
      const hide = () => {
        for (const one of Object.values(office.capsules)) one.visible = false;
      };
      const length = office.ways.out.getLength();
      let at = 0;
      const go = (to: number, more: Partial<Beat> = {}) => {
        const start = at;
        add({
          for: 0.25 + (Math.abs(to - start) * length) / 9,
          ease: smooth,
          ...more,
          also: (t) => {
            place('out', mix(start, to, t));
            more.also?.(t);
          },
        });
        at = to;
      };
      add({
        for: 0.3,
        begin: () => this.knock(0.35),
        also: (t) => place(room, 0, Math.max(0.02, t)),
      });
      add({
        for: 0.5 + office.ways[room].getLength() / 9,
        ease: smooth,
        also: (t) => {
          place(room, t);
          if (t > 0.35) this.view = 'control';
        },
      });
      const atGate = (id: 'tools' | 'details' | 'big') =>
        (dialX[ruleIds.indexOf(id)] + 3.9) / length;
      const print = () => this.settle(all);

      gates.forEach(({ at: gate, refused }, n) => {
        if (gate !== 'tools' && gate !== 'details' && gate !== 'big') return;
        // AI does its part first. Then the answer comes back for the decision.
        if (gate === 'big' && !refused) {
          this.reach(go, () => print());
          go(atGate('big'), { begin: () => (this.view = 'control') });
        } else go(atGate(gate));
        const box = ruleIds.indexOf(gate);
        add({
          for: refused ? 0.7 : outcome.checked && gate === 'big' ? 1.5 : 0.9,
          begin: () => {
            tell(n);
            this.squash[box].speed = refused ? -9 : 6;
            this.knock(refused ? 0.9 : 0.55);
            if (refused) print();
          },
          also: (t) => {
            // The rule does its work inside the box, where nobody sees the colour change.
            if (gate === 'details' && !refused && !outcome.out) tint = 'blue';
            if (refused) {
              const shake = Math.sin(t * 34) * (1 - t) * 0.008;
              place('out', at - 0.035 + shake, 1 - smooth(Math.max(0, t - 0.55) / 0.45));
              if (t === 1) hide();
            } else place('out', at);
          },
        });
      });
      if (end === 'cloud') {
        const decided = gates.some(({ at }) => at === 'big');
        if (!decided) this.reach(go, print);
        const start = at;
        add({
          for: 0.35,
          begin: () => {
            tell(last);
            this.greet(room);
          },
          also: (t) => {
            place('out', start, 1 - t);
            if (t === 1) hide();
          },
        });
        add({ for: 0.9, begin: () => (this.view = 'wide') });
        return list;
      }
    }

    if (end === 'hand') {
      add({
        for: 0.7,
        ease: smooth,
        begin: () => {
          this.view = room;
          tell(last);
          this.knock(0.7);
          this.settle(all);
        },
        also: (t) => this.stack(room, t),
      });
    } else {
      add({
        for: 0.5,
        begin: () => {
          this.view = room;
          tell(last);
          this.greet(room);
        },
      });
      add({
        for: 2,
        ease: (t) => 1 - (1 - t) ** 2,
        begin: () => this.knock(0.25),
        also: (t) => {
          this.fly(number, Math.max(0.001, t));
          if (t > 0.3) {
            this.view = 'wide';
            this.settle(all);
          }
        },
      });
    }
    add({ for: 0.5, begin: () => (this.view = 'wide') });
    return list;
  }

  /** Up the pipe and into the cloud. */
  private reach(go: (to: number, more?: Partial<Beat>) => void, then: () => void) {
    go(1, {
      also: (t) => {
        if (t > 0.45) this.view = 'wide';
        if (t < 1) return;
        this.puff.speed = 3.4;
        this.knock(0.45);
        then();
      },
    });
  }

  /** Moves a request's paper plane from its desk, out of the window and into the sky. */
  private fly(number: number, t: number) {
    const plane = this.office.planes[number];
    const { x, y } = plan[requests[number].room];
    const side = Math.sign(x);
    const end = sky[number] ?? [side * 5.4, 11, 1];
    const line = new CatmullRomCurve3([
      v(x, y + 1.35, 0.5),
      v(side * 4.7, y + 1.5, 0.3),
      v(side * 5.5, y + 2.1, 0.8),
      v(...end).lerp(v(side * 5.6, y + 2.6, 1), 0.5),
      v(...end),
    ]);
    line.getPointAt(t, plane.position);
    // The nose points along the way and the wings stay level, tipped a little towards us.
    const nose = line.getTangentAt(Math.min(t, 0.97));
    const wing = nose
      .clone()
      .cross(v(0, 0.75, 0.66))
      .normalize();
    plane.quaternion.setFromRotationMatrix(
      new Matrix4().makeBasis(nose, wing.clone().cross(nose), wing),
    );
    plane.scale.setScalar(Math.min(1, 0.3 + t * 3));
    plane.visible = true;
  }

  /* Every frame */

  /** Moves everything on by `dt` seconds. Returns false once nothing moves any more. */
  step(dt: number, still: boolean) {
    const { office } = this;
    let moving = false;
    if (still) this.finish();
    const beat = this.beats[0];
    if (beat) {
      moving = true;
      this.time += dt;
      beat.also?.((beat.ease ?? ((t) => t))(Math.min(1, this.time / beat.for)));
      if (this.time >= beat.for) this.end(beat);
    }
    const ease = (from: number, to: number, speed: number) => {
      if (Math.abs(to - from) < 0.002) return to;
      moving = true;
      return from + (to - from) * (still ? 1 : 1 - Math.exp(-dt * speed));
    };
    this.weather.now = ease(this.weather.now, this.weather.goal, 2.4);
    this.printed.now = ease(this.printed.now, this.printed.goal, 7);
    this.dials = this.dials.map((at, i) => ease(at, this.dialGoals[i], 12));

    // The camera moves to where the request is.
    const { eye } = this;
    const frame = this.frames[this.view];
    if (!eye.set || still) {
      eye.position.copy(frame.position);
      eye.shift = [...frame.shift];
      eye.set = true;
    } else {
      const pull = 1 - Math.exp(-dt * 3.4);
      if (eye.position.distanceTo(frame.position) > 0.02) moving = true;
      eye.position.lerp(frame.position, pull);
      for (const i of [0, 1]) eye.shift[i] = mix(eye.shift[i], frame.shift[i], pull);
    }

    const springs = [...Object.values(this.hop), ...this.squash, this.puff, this.flash];
    if (this.bounce(springs, dt, still)) moving = true;
    if (this.weather.now > 0.5 && this.wet > 0 && !still) {
      moving = true;
      this.wet -= dt;
      this.fall = (this.fall + dt * 2.6) % SHOWER;
    }

    office.weather(this.weather.now);
    this.drops(office.rain);
    office.bolt.scale.setScalar(1 + this.flash.at * 0.6);
    office.cloud.scale.set(1 + this.puff.at * 0.25, 1 - this.puff.at * 0.25, 1);
    office.dials.forEach((dial, i) => (dial.rotation.z = -this.dials[i] * 0.95));
    office.collars.forEach((collar, i) => {
      const { at } = this.squash[i];
      collar.scale.set(1 + at * 0.35, 1 - at * 0.35, 1);
    });
    for (const [id, person] of Object.entries(office.people) as [Room, Group][])
      person.position.y = plan[id].y + Math.max(-0.06, this.hop[id].at);
    office.hands[0].rotation.z = -((this.hour % 12) / 12) * Math.PI * 2;
    office.hands[1].rotation.z = -(this.hour % 1) * Math.PI * 2;
    office.roll.visible = this.record || this.printed.now > 0;
    office.roll.scale.y = 0.14 + this.printed.now * 0.055;

    const late = Math.max(0, (this.hour - 14) / 3);
    this.sun.position.set(-6 + (this.hour - 9) * 0.8, 15 - late * 3, 22);
    this.sun.color.set(late > 0.6 ? '#ffd0a0' : '#fff3df');
    this.sky.intensity = 1.4 - late * 0.25;
    return moving;
  }

  /** Every drop falls on its own way down, then starts again under the cloud. */
  private drops({ children }: Object3D) {
    for (const drop of children) {
      const y = drop.userData.y as number;
      drop.position.y = -((-y + this.fall) % SHOWER);
    }
  }

  private bounce(springs: Spring[], dt: number, still: boolean) {
    if (still || dt <= 0) {
      for (const one of springs) one.at = one.speed = 0;
      return false;
    }
    // Small steps, so a slow frame can never make a spring run away.
    const parts = Math.ceil(dt / 0.008);
    const h = dt / parts;
    for (let i = 0; i < parts; i++)
      for (const one of springs) {
        one.speed -= (one.at * one.pull + one.speed * one.drag) * h;
        one.at += one.speed * h;
      }
    const moving = springs.some((one) => Math.abs(one.at) > 0.002 || Math.abs(one.speed) > 0.02);
    if (!moving) for (const one of springs) one.at = one.speed = 0;
    return moving;
  }

  draw(look: [number, number]) {
    const { camera, eye, frames } = this;
    camera.quaternion.copy(frames.wide.turn);
    camera.position.copy(eye.position);
    if (!this.narrow) {
      camera.translateX(look[0] * 1.2);
      camera.translateY(-look[1] * 0.7);
    }
    const [w, h] = this.size;
    camera.setViewOffset(w, h, eye.shift[0] * w, eye.shift[1] * h, w, h);
    camera.updateMatrixWorld();
    this.renderer.render(this.scene, camera);
  }

  warm() {
    this.renderer.compile(this.scene, this.camera);
  }
}
