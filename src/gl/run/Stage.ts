import {
  Box3,
  Color,
  DirectionalLight,
  FrontSide,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PartId, Source, Station } from '@/lib/agent';
import { box, rod, turned } from '../bench/kit';
import { printed } from '../bench/materials';
import { Paint } from '../paint';
import { cornersOf, fit, type Framing, lightRoom, type Region } from '../rig';
import { BALL, gutter, type Leg, OUT, pegs, pieces, route, stops, traps, type Way } from './track';

const BLUE = '#1c3fd6';
const DEEP = '#13268a';
const SUN = '#ffd02e';
const CHALK = '#fff8ee';
const RED = '#e0142d';

/** The marble shows what the reply rests on: nothing yet, records, or a guess. */
const looks = { plain: new Color('#ffffff'), sure: new Color(BLUE), guess: new Color(RED) };

export interface Stop {
  at: Station;
  ok: boolean;
  opened?: Source[];
}

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Seconds the marble rests at each station, so its step can be read. */
const REST: Record<Station, number> = {
  question: 0.7,
  plan: 1.5,
  limits: 1.4,
  records: 1.7,
  write: 1.5,
  check: 1.7,
  customer: 0,
  person: 0,
};
const drawers: Source[] = ['Orders', 'Courier', 'Shop rules'];
const signs: { text: string; at: [number, number, number]; w: number }[] = [
  { text: 'Question', at: [-3.05, 10.55, 0.12], w: 1.9 },
  { text: 'Plan', at: [2.9, 9.95, 0.12], w: 1.2 },
  { text: 'Limits', at: [0.72, 7.9, 0.12], w: 1.4 },
  { text: 'Records', at: [-3.4, 8.42, 1.29], w: 1.8 },
  { text: 'Write', at: [-0.86, 5.72, 0.12], w: 1.3 },
  { text: 'Check', at: [3.6, 5.85, 0.12], w: 1.4 },
  { text: 'Customer', at: [4.25, 0.76, 1.58], w: 1.9 },
  { text: 'A person', at: [-3.1, 0.76, 1.58], w: 1.9 },
];
/** Rectangles that react to a click, as [station, x, y, half width, half height]. */
const hot: [Station, number, number, number, number][] = [
  ['question', -4.4, 10.7, 1.6, 0.9],
  ['plan', 1.7, 9.9, 1.8, 0.9],
  ['limits', 0.9, 7.6, 1.9, 0.75],
  ['records', -3.4, 7.7, 1.5, 1.15],
  ['write', -1.9, 5.7, 1.9, 0.8],
  ['check', 2.7, 5.6, 1.7, 1.1],
  ['customer', 4.25, 1, 1.3, 0.9],
  ['person', -3.1, 1, 1.3, 0.9],
];

const spare = v(0, 0);
const spin = new Quaternion();
const AXIS = v(0, 0, 1);

/** A marble run on a wall. The marble is one customer's question. */
export class Stage {
  /** Called as the marble comes to a stop, with the number of that stop. */
  onArrive?: (index: number) => void;
  /** Called when something knocks: a gate, a drawer, a landing. */
  onKnock?: (weight: number) => void;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(24, 1, 1, 200);
  private wide!: Framing;
  private centre = v(0, 0);
  private focus = v(0, 0);
  private close = 0;
  private narrow = false;
  private size = [1, 1];

  private marble: Mesh;
  private skin: MeshStandardMaterial;
  private wheel = new Group();
  private arm = new Group();
  private trays: { group: Group; open: number; source: Source }[] = [];
  private rollers: Group[] = [];
  private badge = new Group();
  private cup = new Group();
  private doors: { group: Group; leg: Leg; way: number; open: number }[] = [];
  private parts: Record<PartId, { group: Group; shown: number; goal: number }>;

  private list: Stop[] = [];
  /** The stop the marble rests at, or rolls towards. */
  private index = -1;
  private path: Way[] = [];
  private leg = 0;
  private gone = 0;
  private rest = 0;
  private rolling = false;
  private playing = false;
  private tone: keyof typeof looks = 'plain';

  constructor(canvas: HTMLCanvasElement, face: string, low: boolean) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    const { scene } = this;
    scene.environment = lightRoom(this.renderer);
    scene.environmentIntensity = 0.55;

    const gloss = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.32,
      // Thin track lit from its open side: the back faces would leave a dashed line on the lip.
      shadowSide: FrontSide,
    });
    const fixed = new Paint();
    for (const [points, flip] of pieces) fixed.add(gutter(points, flip), CHALK);
    for (const [x, y] of pegs) {
      fixed.add(rod(0.13, OUT - 0.36, 0.02, 14), BLUE, { p: [x, y, 0], r: [Math.PI / 2, 0, 0] });
      fixed.add(rod(0.27, 0.1, 0.04, 20), BLUE, { p: [x, y, 0], r: [Math.PI / 2, 0, 0] });
    }
    // The funnel a question drops into.
    const [fx, fy] = stops.question;
    fixed.add(
      turned(
        [
          [0.4, 0],
          [0.4, 0.42],
          [0.98, 1],
          [1.04, 1],
          [1.04, 0.93],
          [0.48, 0.38],
          [0.48, 0],
          [0.4, 0],
        ],
        40,
      ),
      BLUE,
      { p: [fx, fy - 1.16, OUT + 0.02] },
    );
    // Two trays: one for the customer, one for a person at the shop.
    for (const [x, color] of [
      [stops.customer[0], BLUE],
      [stops.person[0], SUN],
    ] as const) {
      fixed.add(box(2.3, 0.14, 1.5, 0.06), color, { p: [x, 0.36, 0.75] });
      fixed.add(box(2.3, 0.85, 0.14, 0.06), color, { p: [x, 0.75, 1.42] });
      for (const side of [-1.08, 1.08])
        fixed.add(box(0.14, 0.85, 1.5, 0.06), color, { p: [x + side, 0.75, 0.75] });
      fixed.add(box(1.9, 0.55, 1.2, 0.2, 3), CHALK, { p: [x, 0.7, 0.72] });
    }
    // Posts for the lift.
    for (const x of [5.42, 6.18]) fixed.add(rod(0.07, 5.6, 0.03, 12), DEEP, { p: [x, 3.75, 0.3] });
    fixed.add(box(1, 0.16, 0.5, 0.06), DEEP, { p: [5.8, 9.38, 0.28] });
    fixed.add(box(1, 0.16, 0.5, 0.06), DEEP, { p: [5.8, 3.72, 0.28] });
    // The clear tube down from the limits is suggested by its rings.
    for (const y of [5.75, 4.85, 3.95])
      fixed.add(new TorusGeometry(0.45, 0.055, 10, 28), BLUE, {
        p: [0.2, y, 1.45],
        r: [Math.PI / 2, 0, 0],
      });
    for (const x of [-0.28, 0.68])
      fixed.add(rod(0.045, 2.1, 0.02, 10), BLUE, { p: [x, 3.8, 1.45] });
    // The writing machine's frame, open at the front.
    const [wx, wy] = stops.write;
    fixed.add(box(1.7, 1.8, 0.12, 0.06), SUN, { p: [wx, wy + 0.55, 0.1] });
    for (const side of [-0.76, 0.76])
      fixed.add(box(0.18, 1.8, 0.2, 0.06), SUN, { p: [wx + side, wy + 0.55, 1.34] });
    fixed.add(box(1.7, 0.22, 1.4, 0.08), SUN, { p: [wx, wy + 1.5, 0.72] });
    // Peg people: the customer, and somebody from the shop.
    for (const [x, coat] of [
      [stops.customer[0] - 1.75, RED],
      [stops.person[0] + 1.75, DEEP],
    ] as const) {
      fixed.add(box(1, 0.14, 1.5, 0.06), coat === RED ? BLUE : SUN, { p: [x, 0.36, 0.75] });
      fixed.add(
        turned(
          [
            [0, 0],
            [0.36, 0],
            [0.4, 0.06],
            [0.37, 0.4],
            [0.24, 0.82],
            [0.15, 0.94],
            [0, 0.96],
          ],
          36,
        ),
        coat,
        { p: [x, 0.43, 0.8] },
      );
      fixed.add(new SphereGeometry(0.29, 28, 20), '#e9b27c', { p: [x, 1.6, 0.8] });
    }
    scene.add(fixed.build(gloss));

    this.addWheel(gloss);
    this.addRollers(gloss);
    this.addLift(gloss);
    this.addTraps(gloss);
    this.parts = {
      limits: { group: this.addGate(gloss), shown: 1, goal: 1 },
      records: { group: this.addCabinet(gloss), shown: 1, goal: 1 },
      check: { group: this.addLens(gloss), shown: 1, goal: 1 },
    };
    this.addSigns(face);

    const swirl = printed(256, 128, (ctx, w, h) => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#8f8f9c';
      ctx.lineWidth = 15;
      for (let i = -1; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 64, h);
        ctx.bezierCurveTo(i * 64 + 50, h * 0.6, i * 64 + 10, h * 0.4, i * 64 + 64, 0);
        ctx.stroke();
      }
    });
    this.skin = new MeshStandardMaterial({ map: swirl, roughness: 0.12 });
    this.marble = new Mesh(new SphereGeometry(BALL, 32, 20), this.skin);
    this.marble.castShadow = true;
    this.marble.position.set(...(stops.question as [number, number]), OUT);
    scene.add(this.marble);

    const wall = new Mesh(
      new PlaneGeometry(90, 60),
      new ShadowMaterial({ color: '#8a1f00', opacity: 0.42 }),
    );
    wall.receiveShadow = true;
    scene.add(wall);
    scene.add(new HemisphereLight('#fff6ea', '#e8681c', 1));
    const sun = new DirectionalLight('#fff3df', 2.6);
    sun.position.set(-8, 18, 21);
    sun.target.position.set(0.3, 5.6, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.001;
    sun.shadow.normalBias = 0.09;
    Object.assign(sun.shadow.camera, {
      left: -9,
      right: 9,
      top: 9,
      bottom: -9,
      near: 6,
      far: 45,
    });
    scene.add(sun, sun.target);
  }

  /** A paddle wheel that turns once for every step in the plan. */
  private addWheel(gloss: Material) {
    const p = new Paint();
    const front: [number, number, number] = [Math.PI / 2, 0, 0];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      p.add(box(0.13, 0.74, 0.7, 0.05), i % 2 ? SUN : CHALK, {
        p: [Math.sin(a) * 0.42, Math.cos(a) * 0.42, OUT],
        r: [0, 0, -a],
      });
    }
    p.add(rod(0.62, 0.12, 0.04, 36), BLUE, { p: [0, 0, 0.14], r: front });
    p.add(rod(0.17, 1.2, 0.05, 20), BLUE, { p: [0, 0, 0.02], r: front });
    this.wheel.add(p.build(gloss));
    this.wheel.position.set(stops.plan[0], stops.plan[1] + BALL + 0.84, 0);
    this.scene.add(this.wheel);
  }

  /** A striped arm that only lifts when every rule is met. */
  private addGate(gloss: Material) {
    const group = new Group();
    const post = new Paint();
    post.add(rod(0.2, OUT + 0.34, 0.05, 18), DEEP, { r: [Math.PI / 2, 0, 0] });
    post.add(box(0.55, 0.55, 0.3, 0.1), BLUE, { p: [0, 0, 0.16] });
    const arm = new Paint();
    for (let i = 0; i < 4; i++)
      arm.add(box(0.24, 0.27, 0.16, 0.02), i % 2 ? CHALK : RED, { p: [0, -0.14 - i * 0.26, OUT] });
    this.arm.add(arm.build(gloss));
    group.add(post.build(gloss), this.arm);
    group.position.set(-0.68, 7.85, 0);
    this.scene.add(group);
    return group;
  }

  /** A cabinet with one drawer for each kind of record. */
  private addCabinet(gloss: Material) {
    const group = new Group();
    const shell = new Paint();
    shell.add(box(2.5, 1.68, 0.14, 0.05), BLUE, { p: [0, 0, 0.1] });
    for (const x of [-1.2, 1.2]) shell.add(box(0.12, 1.68, 1.2, 0.05), BLUE, { p: [x, 0, 0.62] });
    for (const y of [-0.8, 0.36, 0.8])
      shell.add(box(2.5, 0.1, 1.2, 0.04), BLUE, { p: [0, y, 0.62] });
    shell.add(box(2.3, 0.4, 1.1, 0.04), BLUE, { p: [0, 0.58, 0.64] });
    group.add(shell.build(gloss));
    drawers.forEach((source, i) => {
      const p = new Paint();
      const y = 0.13 - i * 0.37;
      p.add(box(2.22, 0.31, 0.1, 0.05), CHALK, { p: [0, y, 1.2] });
      p.add(box(2.1, 0.05, 1, 0.02), SUN, { p: [0, y - 0.12, 0.7] });
      for (const x of [-1.03, 1.03]) p.add(box(0.05, 0.24, 1, 0.02), SUN, { p: [x, y, 0.7] });
      for (let n = 0; n < 7; n++)
        p.add(box(1.86, 0.22, 0.03, 0.01), n % 3 ? CHALK : SUN, { p: [0, y, 0.3 + n * 0.12] });
      p.add(box(0.5, 0.09, 0.1, 0.04), DEEP, { p: [0, y, 1.29] });
      const drawer = new Group();
      drawer.add(p.build(gloss));
      group.add(drawer);
      this.trays.push({ group: drawer, open: 0, source });
    });
    group.position.set(-3.4, 7.86, 0);
    this.scene.add(group);
    return group;
  }

  /** Two rollers that colour the marble, as a press inks a page. */
  private addRollers(gloss: Material) {
    const [x, y] = stops.write;
    for (const [r, dy, color] of [
      [0.34, BALL + 0.36, CHALK],
      [0.19, BALL + 0.89, BLUE],
    ] as const) {
      const p = new Paint();
      p.add(rod(r, 1.02, 0.05, 28), color, { p: [0, 0, -0.51], r: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        p.add(box(0.1, 0.1, 1.03, 0.03), DEEP, {
          p: [Math.cos(a) * r * 0.99, Math.sin(a) * r * 0.99, 0],
          r: [0, 0, a],
        });
      }
      const roller = new Group();
      roller.add(p.build(gloss));
      roller.position.set(x, y + dy, OUT);
      this.rollers.push(roller);
      this.scene.add(roller);
    }
  }

  /** A lens the marble rolls through, with a badge that turns to a tick or a cross. */
  private addLens(gloss: Material) {
    const group = new Group();
    const p = new Paint();
    p.add(new TorusGeometry(0.66, 0.1, 14, 44), DEEP, { r: [0, Math.PI / 2, 0], p: [0, 0, OUT] });
    p.add(rod(0.09, 0.5, 0.03, 14), DEEP, { p: [0, 0.68, OUT] });
    group.add(p.build(gloss));
    const b = new Paint();
    const front: [number, number, number] = [Math.PI / 2, 0, 0];
    const back: [number, number, number] = [-Math.PI / 2, 0, 0];
    b.add(rod(0.52, 0.13, 0.04, 40), BLUE, { r: front });
    b.add(rod(0.52, 0.13, 0.04, 40), RED, { r: back });
    // A tick on one side, a cross on the other.
    b.add(box(0.13, 0.32, 0.06, 0.02), CHALK, { p: [-0.18, -0.09, 0.15], r: [0, 0, 0.75] });
    b.add(box(0.13, 0.6, 0.06, 0.02), CHALK, { p: [0.09, 0.02, 0.15], r: [0, 0, -0.62] });
    for (const turn of [-1, 1])
      b.add(box(0.13, 0.62, 0.06, 0.02), CHALK, {
        p: [0, 0, -0.15],
        r: [0, 0, (turn * Math.PI) / 4],
      });
    this.badge.add(b.build(gloss));
    this.badge.position.set(0, 1.62, OUT);
    group.add(this.badge);
    group.position.set(stops.check[0], stops.check[1] + 0.02, 0);
    this.scene.add(group);
    return group;
  }

  private addLift(gloss: Material) {
    const p = new Paint();
    p.add(box(0.86, 0.12, 0.9, 0.05), SUN, { p: [0, -0.42, 0] });
    p.add(box(0.86, 0.34, 0.1, 0.04), SUN, { p: [0, -0.26, 0.42] });
    p.add(box(0.1, 0.34, 0.9, 0.04), SUN, { p: [0.4, -0.26, 0] });
    this.cup.add(p.build(gloss));
    this.scene.add(this.cup);
  }

  private addTraps(gloss: Material) {
    for (const [leg, { from, to, flip }] of Object.entries(traps)) {
      const p = new Paint();
      p.add(
        gutter(
          [
            [0, 0, 0],
            [to[0] - from[0], to[1] - from[1], 0],
          ],
          flip,
        ),
        SUN,
      );
      const group = new Group();
      group.add(p.build(gloss));
      group.position.set(from[0], from[1], OUT);
      this.scene.add(group);
      this.doors.push({ group, leg: leg as Leg, way: to[0] > from[0] ? -1 : 1, open: 0 });
    }
  }

  /** Every sign shares one picture, so they cost one draw call. */
  private addSigns(face: string) {
    const w = 400;
    const h = 120;
    const map = printed(w * 2, h * 4, (ctx) => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w * 2, h * 4);
      ctx.fillStyle = '#101a4a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 84px ${face}`;
      signs.forEach(({ text }, i) =>
        ctx.fillText(text, ((i % 2) + 0.5) * w, (Math.floor(i / 2) + 0.5) * h + 5, w - 16),
      );
    });
    const tall = 0.56;
    const faces = signs.map(({ at, w: width }, i) => {
      const g = new PlaneGeometry(width, tall);
      const uv = g.attributes.uv;
      // Shows only the middle of its cell, so narrow signs do not squash the letters.
      const part = Math.min(1, (width / tall) * (h / w));
      for (let n = 0; n < 4; n++)
        uv.setXY(
          n,
          ((i % 2) + 0.5 + (uv.getX(n) - 0.5) * part) / 2,
          (3 - Math.floor(i / 2) + uv.getY(n)) / 4,
        );
      return g.translate(...at);
    });
    const backs = new Paint();
    for (const { at, w: width } of signs.filter(({ text }) => text !== 'Records'))
      backs.add(box(width + 0.12, tall + 0.12, 0.13, 0.05), CHALK, {
        p: [at[0], at[1], at[2] - 0.075],
      });
    const paper = new MeshStandardMaterial({ map, roughness: 0.8 });
    const flat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    // The cabinet's sign leaves with the cabinet, so it is kept apart.
    const records = faces.splice(3, 1)[0];
    const label = new Mesh(records.translate(3.4, -7.86, 0), paper);
    this.parts.records.group.add(label);
    const mesh = new Mesh(mergeGeometries(faces), paper);
    mesh.receiveShadow = true;
    this.scene.add(mesh, backs.build(flat));
  }

  /** `narrow` means the run sits above the text instead of beside it. */
  resize(width: number, height: number, ratio: number, narrow: boolean) {
    this.size = [width, height];
    this.narrow = narrow;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    const region: Region = narrow
      ? { x: 0.02, y: 0.02, w: 0.96, h: 0.96 }
      : { x: 0.44, y: 0.08, w: 0.54, h: 0.89 };
    const all = new Box3(v(-6.2, 0.25, 0), v(6.35, 11.3, 1.4));
    all.getCenter(this.centre);
    this.wide = fit(this.camera, cornersOf(all), v(narrow ? -0.05 : -0.16, 0.24, 1), region);
  }

  /** Puts parts in or takes them away. */
  fitParts(without: readonly PartId[], still: boolean) {
    for (const [id, part] of Object.entries(this.parts)) {
      part.goal = without.includes(id as PartId) ? 0 : 1;
      if (still) part.shown = part.goal;
    }
  }

  /** Sends the marble through these stops from the start. */
  play(list: Stop[]) {
    this.list = list;
    this.playing = true;
    this.settle(0);
  }

  /** Whether a run is under way. */
  get busy() {
    return this.playing;
  }

  /** Shows one stop of the run and stays there. */
  show(list: Stop[], index: number) {
    this.list = list;
    this.playing = false;
    this.settle(index);
    this.path = [];
  }

  /** Back to the marble waiting in the funnel. */
  clear() {
    this.list = [];
    this.playing = this.rolling = false;
    this.index = -1;
    this.tone = 'plain';
    this.marble.position.set(...(stops.question as [number, number]), OUT);
  }

  private settle(index: number) {
    this.index = index;
    this.rolling = false;
    this.rest = 0;
    this.leg = this.gone = 0;
    const stop = this.list[index];
    const [x, y] = stops[stop.at];
    this.marble.position.set(x, y, OUT);
    this.tone = this.toneAt(index);
    if (this.playing) this.onArrive?.(index);
  }

  private toneAt(index: number) {
    const past = this.list.slice(0, index + 1);
    const wrote = past.findLastIndex(({ at }) => at === 'write');
    if (wrote < 0) return 'plain';
    // The colour given at the press lasts until the check says otherwise.
    const judged = past.slice(wrote).every(({ ok, at }) => ok || at === 'customer');
    return judged ? 'sure' : 'guess';
  }

  /** Which station sits under a point on the canvas. Fractions from the top left. */
  under(x: number, y: number): Station | undefined {
    const ray = v(x * 2 - 1, 1 - y * 2, 0.5).unproject(this.camera);
    ray.sub(this.camera.position).normalize();
    const hit = ray
      .multiplyScalar((0.9 - this.camera.position.z) / ray.z)
      .add(this.camera.position);
    return hot.find(
      ([, cx, cy, w, h]) => Math.abs(hit.x - cx) < w && Math.abs(hit.y - cy) < h,
    )?.[0];
  }

  /** Moves everything on by `dt` seconds. Returns false once nothing moves any more. */
  step(dt: number, still: boolean) {
    let moving = false;
    const stop = this.list[this.index] as Stop | undefined;
    const active = this.rolling ? undefined : stop;

    if (this.playing && stop) {
      moving = true;
      if (still) {
        for (let i = this.index + 1; i < this.list.length; i++) this.settle(i);
        this.playing = false;
      } else if (this.rolling) this.roll(dt);
      else {
        this.rest += dt;
        if (this.index === this.list.length - 1) this.playing = false;
        else if (this.rest > REST[stop.at]) {
          this.path = route(stop.at, this.list[this.index + 1].at);
          this.leg = this.gone = 0;
          this.rolling = true;
        }
      }
    }

    const ease = (from: number, to: number, speed: number) => {
      if (Math.abs(to - from) < 0.002) return to;
      moving = true;
      return from + (to - from) * (still ? 1 : 1 - Math.exp(-dt * speed));
    };
    this.skin.color.lerp(looks[this.tone], still ? 1 : 1 - Math.exp(-dt * 5));
    const { color } = this.skin;
    const wanted = looks[this.tone];
    if (Math.abs(color.r - wanted.r) + Math.abs(color.b - wanted.b) > 0.01) moving = true;

    const leg = this.rolling ? this.path[this.leg]?.name : undefined;
    const busy = active && this.playing ? smooth(clamp(this.rest / 1.1)) : 0;
    if (active?.at === 'plan') this.wheel.rotation.z = -busy * Math.PI;
    if (active?.at === 'write')
      this.rollers.forEach(
        (r, i) => (r.rotation.z = (i ? -1 : 1) * busy * Math.PI * (i ? 1.6 : 1)),
      );

    // The arm lifts for a plan that keeps the rules, and drops again behind the marble.
    const passed =
      (active?.at === 'limits' && active.ok && (this.rest > 0.5 || !this.playing)) ||
      leg === 'limits-records';
    this.arm.rotation.z = ease(this.arm.rotation.z, passed ? -1.75 : 0, 9);
    for (const tray of this.trays) {
      const open = active?.at === 'records' && active.opened?.includes(tray.source);
      const late = this.playing ? drawers.indexOf(tray.source) * 0.22 : 0;
      tray.open = ease(tray.open, open && (this.rest >= late || !this.playing) ? 1 : 0, 9);
      tray.group.position.z = tray.open * (0.85 - drawers.indexOf(tray.source) * 0.2);
    }
    const judged = active?.at === 'check' || (leg?.startsWith('check-') ?? false);
    const checked = judged ? this.list[active ? this.index : this.index - 1] : undefined;
    this.badge.rotation.y = ease(
      this.badge.rotation.y,
      checked && checked.at === 'check' ? (checked.ok ? 0 : Math.PI) : Math.PI / 2,
      10,
    );
    for (const door of this.doors) {
      const shut = door.open;
      door.open = ease(door.open, leg === door.leg ? 1 : 0, leg === door.leg ? 16 : 7);
      if (shut < 0.5 && door.open >= 0.5) this.onKnock?.(0.5);
      door.group.rotation.z = door.way * door.open * 1.25;
    }
    const { position } = this.marble;
    const lifted = position.x > 5.5 && leg === 'check-limits';
    this.cup.position.set(
      5.8,
      lifted ? position.y : ease(this.cup.position.y || 4.12, 4.12, 3),
      OUT,
    );
    for (const part of Object.values(this.parts)) {
      part.shown = ease(part.shown, part.goal, 8);
      part.group.visible = part.shown > 0.01;
      part.group.scale.setScalar(Math.max(0.001, part.shown));
    }

    const close = this.narrow && this.index >= 0 ? 1 : 0;
    this.close = ease(this.close, close, 3);
    spare.copy(position).setZ(0);
    if (close) spare.y += 0.45;
    if (this.focus.distanceTo(spare) > 0.01) {
      if (this.close > 0.01) moving = true;
      this.focus.lerp(spare, still ? 1 : 1 - Math.exp(-dt * 3.5));
    }
    return moving;
  }

  private roll(dt: number) {
    const way = this.path[this.leg];
    if (!way) return void (this.rolling = false);
    // It gathers speed on the way down and never quite stops between stations.
    const last = this.leg === this.path.length - 1;
    const t = this.gone / way.length;
    const start = this.leg === 0 ? clamp(0.18 + t * 5) : 1;
    const end = last && way.to !== 'customer' && way.to !== 'person' ? clamp(0.2 + (1 - t) * 4) : 1;
    this.gone += dt * 6.4 * Math.min(start, end);
    const done = this.gone >= way.length;
    const { position, quaternion } = this.marble;
    spare.copy(position);
    way.line.getPointAt(clamp(this.gone / way.length), position);
    quaternion.premultiply(spin.setFromAxisAngle(AXIS, -(position.x - spare.x) / BALL));
    if (!done) return;
    this.leg++;
    this.gone = 0;
    if (this.leg < this.path.length) return;
    this.settle(this.index + 1);
    this.onKnock?.(this.index === this.list.length - 1 ? 1 : 0.35);
  }

  draw(look: [number, number]) {
    const { camera, wide } = this;
    camera.quaternion.copy(wide.turn);
    camera.position.copy(wide.position);
    if (this.close > 0.001) {
      // On a phone the camera walks along with the marble, so signs stay readable.
      const near = smooth(this.close);
      const ahead = v(0, 0, -1).applyQuaternion(wide.turn);
      camera.position.addScaledVector(ahead, wide.distance * 0.4 * near);
      const reach = v(
        Math.min(2.6, Math.max(-2.6, this.focus.x)),
        Math.min(8.6, Math.max(3, this.focus.y)) - this.centre.y,
        0,
      );
      camera.position.addScaledVector(reach, near);
    }
    camera.translateX(look[0] * 1.2);
    camera.translateY(-look[1] * 0.7);
    camera.rotateY(look[0] * 0.025);
    camera.rotateX(look[1] * 0.014);
    const [w, h] = this.size;
    camera.setViewOffset(w, h, wide.shift[0] * w, wide.shift[1] * h, w, h);
    this.renderer.render(this.scene, camera);
  }

  warm() {
    this.renderer.compile(this.scene, this.camera);
  }
}
