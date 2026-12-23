import {
  BufferGeometry,
  Color,
  CurvePath,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineCurve3,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  QuadraticBezierCurve3,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { roomNames, ruleNotes } from '@/data/control';
import { type Room, ruleIds } from '@/lib/day';
import { box, plate, rod, seeded, turned } from '../bench/kit';
import { printed } from '../bench/materials';
import { Paint } from '../paint';

export const INK = '#14204f';
const WHITE = '#fbfaff';
const RED = '#e8392f';
const BRICK = '#a81f1c';
const DEEP = '#2a37a8';
const NIGHT = '#1d2780';
const BRASS = '#f2b632';
/** How far the rain falls. */
export const SHOWER = 1.5;
const WOOD = '#c9793d';

/** Floors, from the control room up. Each room is this tall inside. */
const HIGH = 2.4;
const WIDE = 3.62;
export const POST = 0.35;
const LOW = 3.65;
const TOP = 6.3;
const ROOF = 8.95;
const FRONT = 1.3;

/** Where each room is, and the colour of its walls. */
export const plan: Record<Room, { x: number; y: number; wall: string; floor: string }> = {
  support: { x: -2.45, y: TOP, wall: '#ff8f6b', floor: '#e0674a' },
  sales: { x: 2.45, y: TOP, wall: '#ffc93f', floor: '#e2a11c' },
  accounts: { x: -2.45, y: LOW, wall: '#4fc99a', floor: '#2f9f78' },
  hiring: { x: 2.45, y: LOW, wall: '#ff9fc0', floor: '#e4749c' },
};
/** Middle of each control in the control room, and the height of the pipe over them. */
export const dialX = [-3.05, -1.05, 0.95, 2.85];
export const DIAL = POST + 1.18;
const PIPE = POST + 2.37;
/** A thinner pipe along the ceiling brings every request to the first dial. */
const FEED = 3.2;

/** A line through points, with its corners rounded off. */
export function pipe(points: Vector3[], bend = 0.45) {
  const path = new CurvePath<Vector3>();
  let from = points[0];
  for (let i = 1; i < points.length; i++) {
    const corner = points[i];
    const next = points[i + 1];
    if (!next) {
      path.add(new LineCurve3(from, corner));
      break;
    }
    const before = corner.clone().add(points[i - 1].clone().sub(corner).setLength(bend));
    const after = corner.clone().add(next.clone().sub(corner).setLength(bend));
    path.add(new LineCurve3(from, before));
    path.add(new QuadraticBezierCurve3(before, corner, after));
    from = after;
  }
  return path;
}
const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

/** The office with its front taken off, standing still. `Stage` moves the parts. */
export class Office {
  readonly group = new Group();
  readonly dials: Group[] = [];
  readonly cloud = new Group();
  readonly cloudPaint = new MeshStandardMaterial({ roughness: 0.95, color: '#ffffff' });
  private sign!: MeshStandardMaterial;
  readonly bolt = new Group();
  readonly rain = new Group();
  /** Paper planes, one for each request that can leave by a window. */
  readonly planes: Mesh[] = [];
  /** A request on its way. The red one has something private in it. */
  readonly capsules = {} as Record<'red' | 'blue', Group>;
  /** Brass boxes on the pipe, where each rule does its work. */
  readonly collars: Group[] = [];
  /** Paper from the recorder. */
  readonly roll = new Group();
  readonly hands: Group[] = [];
  readonly people = {} as Record<Room, Group>;
  /** Work left on a desk to do by hand. */
  readonly piles = {} as Record<Room, Group>;
  /** The way from each room to the first dial, and from there up to the cloud. */
  readonly ways: Record<Room | 'out', CurvePath<Vector3>>;
  private gloss = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  private metal = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.25,
    metalness: 0.55,
  });

  constructor(face: string) {
    this.addShell();
    for (const [id, room] of Object.entries(plan)) this.addRoom(id as Room, room);
    this.ways = this.addPipes();
    this.addControlRoom();
    this.addClock();
    this.addCloud();
    this.addLoose();
    this.addWords(face);
  }

  private addShell() {
    const p = new Paint();
    p.add(box(10.6, 0.35, 4.2, 0.1, 3), INK, { p: [0, 0.17, 0] });
    // Back wall, floors and roof.
    p.add(box(9.4, 8.95, 0.2, 0.04), WHITE, { p: [0, 4.55, -1.4] });
    for (const [y, h] of [
      [LOW - 0.14, 0.28],
      [TOP - 0.12, 0.24],
      [ROOF, 0.32],
    ])
      p.add(box(9.7, h, 3, 0.08, 3), WHITE, { p: [0, y, 0] });
    p.add(box(9.9, 0.5, 0.24, 0.08, 3), WHITE, { p: [0, ROOF + 0.3, 1.4] });
    // Side walls have an open window in every room, which is how things get out.
    for (const side of [-1, 1]) {
      p.add(box(0.24, 3.3, 2.8, 0.06), WHITE, { p: [side * 4.7, POST + 1.6, 0] });
      for (const y of [LOW, TOP]) {
        p.add(box(0.24, 0.8, 2.8, 0.06), WHITE, { p: [side * 4.7, y + 0.4, 0] });
        p.add(box(0.24, 0.62, 2.8, 0.06), WHITE, { p: [side * 4.7, y + 2.16, 0] });
        p.add(box(0.24, 1.3, 0.5, 0.06), WHITE, { p: [side * 4.7, y + 1.4, -1.15] });
        p.add(box(0.44, 0.12, 2.3, 0.05, 3), RED, { p: [side * 4.78, y + 0.82, 0.2] });
        // A shutter, folded back against the wall.
        p.add(box(0.62, 1.2, 0.08, 0.03), RED, { p: [side * 5.16, y + 1.42, -1.0] });
        for (let i = 0; i < 6; i++)
          p.add(box(0.46, 0.07, 0.05, 0.01), BRICK, {
            p: [side * 5.16, y + 0.98 + i * 0.18, -0.95],
          });
      }
      p.add(box(0.2, 5.3, 2.7, 0.05), WHITE, { p: [side * 0.6, 6.3, -0.05] });
    }
    p.add(box(1, 5.2, 0.1, 0.03), NIGHT, { p: [0, 6.3, -1.24] });
    this.group.add(p.build(this.gloss));
  }

  private addRoom(id: Room, { x, y, wall, floor }: (typeof plan)[Room]) {
    const p = new Paint();
    p.add(box(WIDE + 0.16, HIGH, 0.08, 0.02), wall, { p: [x, y + HIGH / 2, -1.26] });
    p.add(box(WIDE + 0.16, 0.06, 2.6, 0.02), floor, { p: [x, y + 0.02, 0] });
    const desk = (dx: number, tint = WOOD) => {
      p.add(box(1.5, 0.12, 0.86, 0.05, 3), tint, { p: [x + dx, y + 0.86, 0.42] });
      for (const lx of [-0.62, 0.62])
        p.add(box(0.12, 0.8, 0.7, 0.04), tint, { p: [x + dx + lx, y + 0.42, 0.42] });
      // A laptop, seen from behind.
      p.add(box(0.62, 0.42, 0.05, 0.02), INK, {
        p: [x + dx + 0.3, y + 1.12, 0.36],
        r: [0.2, 0, 0],
      });
      p.add(box(0.62, 0.04, 0.4, 0.02), INK, { p: [x + dx + 0.3, y + 0.94, 0.16] });
      p.add(new SphereGeometry(0.05, 12, 8), WHITE, {
        p: [x + dx + 0.3, y + 1.13, 0.4],
        s: [1, 1, 0.4],
      });
    };
    const mug = (dx: number, tint: string) =>
      p.add(rod(0.08, 0.16, 0.02, 16), tint, { p: [x + dx, y + 0.92, 0.6] });
    if (id === 'support') {
      desk(-0.5);
      this.addPerson(id, x - 0.62, y, '#8a5230', '#2a37a8', '#1c1428', 'bun');
      // A wall of parcels waiting to be sent back.
      for (const [bx, by, w] of [
        [1.0, 0.3, 0.86],
        [1.06, 0.84, 0.66],
        [0.92, 1.28, 0.5],
      ]) {
        p.add(box(w, w * 0.6, 0.66, 0.04), '#d99a5b', { p: [x + bx, y + by, -0.6] });
        p.add(box(0.12, w * 0.61, 0.67, 0.02), WHITE, { p: [x + bx, y + by, -0.595] });
      }
      mug(-1.05, WHITE);
    } else if (id === 'sales') {
      desk(0.42);
      this.addPerson(id, x + 0.3, y, '#f0b78d', '#e8392f', '#6b2f14', 'short');
      // A shelf of shoes to sell.
      for (const sy of [0.62, 1.34]) {
        p.add(box(1.25, 0.08, 0.5, 0.03), WHITE, { p: [x - 1.08, y + sy, -0.95] });
        for (const [i, tint] of [RED, DEEP, WHITE].entries()) {
          const at = x - 1.45 + i * 0.38;
          p.add(box(0.28, 0.12, 0.42, 0.05, 3), tint, { p: [at, y + sy + 0.1, -0.86] });
          p.add(box(0.22, 0.24, 0.2, 0.06, 3), tint, { p: [at, y + sy + 0.2, -0.98] });
        }
      }
      mug(-0.1, RED);
    } else if (id === 'accounts') {
      desk(0.5, INK);
      this.addPerson(id, x + 0.38, y, '#5c3420', '#ffc93f', '#120d1c', 'short');
      // A safe, and coins in piles.
      p.add(box(1.15, 1.25, 0.9, 0.08, 4), DEEP, { p: [x - 1.05, y + 0.68, -0.6] });
      p.add(box(0.95, 1.05, 0.08, 0.03), NIGHT, { p: [x - 1.05, y + 0.68, -0.13] });
      p.add(new TorusGeometry(0.2, 0.05, 10, 28), BRASS, { p: [x - 1.05, y + 0.72, -0.03] });
      p.add(rod(0.07, 0.12, 0.02), BRASS, {
        p: [x - 1.05, y + 0.72, -0.08],
        r: [Math.PI / 2, 0, 0],
      });
      for (const [i, n] of [4, 7, 5].entries())
        for (let k = 0; k < n; k++)
          p.add(rod(0.13, 0.05, 0.015, 20), BRASS, {
            p: [x - 1.42 + i * 0.34, y + 1.32 + k * 0.055, -0.5],
          });
    } else {
      desk(-0.45, WHITE);
      this.addPerson(id, x - 0.57, y, '#d79a6c', '#12805a', '#2b1a14', 'bob');
      // Two chairs for people waiting to be seen, and their papers on the wall.
      for (const cx of [0.75, 1.35]) {
        p.add(box(0.46, 0.1, 0.46, 0.04), RED, { p: [x + cx, y + 0.5, -0.5] });
        p.add(box(0.46, 0.6, 0.08, 0.03), RED, { p: [x + cx, y + 0.86, -0.72] });
        for (const lx of [-0.17, 0.17])
          p.add(rod(0.03, 0.46, 0.01, 8), INK, { p: [x + cx + lx, y, -0.34] });
      }
      const random = seeded(9);
      for (let i = 0; i < 6; i++)
        p.add(box(0.26, 0.34, 0.02, 0.01), WHITE, {
          p: [x + 0.62 + (i % 3) * 0.38, y + 1.62 + Math.floor(i / 3) * 0.42, -1.2],
          r: [0, 0, (random() - 0.5) * 0.2],
        });
      mug(-1.0, RED);
    }
    this.group.add(p.build(this.gloss));
  }

  /** Somebody at a desk. */
  private addPerson(
    id: Room,
    x: number,
    y: number,
    skin: string,
    shirt: string,
    hair: string,
    style: 'bun' | 'short' | 'bob',
  ) {
    const z = -0.14;
    const at = [x, y] as const;
    [x, y] = [0, 0];
    const p = new Paint();
    p.add(
      turned(
        [
          [0, 0],
          [0.3, 0],
          [0.36, 0.3],
          [0.3, 0.62],
          [0.12, 0.78],
          [0, 0.8],
        ],
        30,
      ),
      shirt,
      { p: [x, y + 0.56, z], s: [1, 1, 0.8] },
    );
    p.add(new SphereGeometry(0.27, 34, 24), skin, { p: [x, y + 1.58, z] });
    p.add(new SphereGeometry(0.295, 34, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, {
      p: [x, y + 1.62, z - 0.03],
      r: [-0.42, 0, 0],
    });
    if (style === 'bun')
      p.add(new SphereGeometry(0.14, 20, 14), hair, { p: [x, y + 1.96, z - 0.08] });
    if (style === 'bob')
      for (const side of [-1, 1])
        p.add(new SphereGeometry(0.13, 18, 12), hair, {
          p: [x + side * 0.24, y + 1.5, z - 0.06],
          s: [0.7, 1.7, 1],
        });
    for (const side of [-1, 1]) {
      p.add(new SphereGeometry(0.032, 12, 8), INK, { p: [x + side * 0.095, y + 1.57, z + 0.255] });
      p.add(rod(0.075, 0.5, 0.03, 14), shirt, {
        p: [x + side * 0.32, y + 1.16, z + 0.02],
        r: [2.15, 0, side * 0.25],
      });
      p.add(new SphereGeometry(0.085, 16, 10), skin, { p: [x + side * 0.24, y + 0.97, z + 0.42] });
    }
    if (id === 'support') {
      p.add(new TorusGeometry(0.31, 0.035, 8, 26, Math.PI), INK, { p: [0, 1.66, z + 0.02] });
      p.add(new SphereGeometry(0.09, 14, 10), INK, { p: [-0.31, 1.62, z + 0.02] });
    }
    const person = new Group();
    person.add(p.build(this.gloss));
    person.position.set(...at, 0);
    this.people[id] = person;
    this.group.add(person);
  }

  private addPipes() {
    const z = 0.35;
    const mouth = (id: Room) => {
      const { x, y } = plan[id];
      const side = Math.sign(x);
      const lane = side * (y === TOP ? 0.17 : 0.4);
      return [v(x - side * 1.08, y + 1.95, z), v(lane, y + 1.95, z), v(lane, FEED, z)];
    };
    const feed = [v(-4.25, FEED, z), v(-4.25, PIPE, z), v(-3.9, PIPE, z)];
    const room = (id: Room) => pipe([...mouth(id), ...feed], 0.2);
    const out = pipe([v(-3.9, PIPE, z), v(5.55, PIPE, z), v(5.55, 11.25, z)], 0.7);
    const ways = {
      support: room('support'),
      sales: room('sales'),
      accounts: room('accounts'),
      hiring: room('hiring'),
      out,
    };
    // The rooms share the pipe along the ceiling, so it is only drawn once.
    const tubes = [
      ...(Object.keys(plan) as Room[]).map((id) => [pipe(mouth(id), 0.2), 0.16] as const),
      [pipe([v(0.55, FEED, z), ...feed], 0.2), 0.14] as const,
      [out, 0.27] as const,
    ];
    const glass = new MeshPhysicalMaterial({
      color: '#dff1ff',
      transparent: true,
      opacity: 0.34,
      roughness: 0.05,
      side: DoubleSide,
      depthWrite: false,
    });
    const rings = new Paint();
    for (const [way, r] of tubes) {
      this.group.add(new Mesh(new TubeGeometry(way, 160, r, 22), glass));
      const steps = Math.round(way.getLength() / 1.5);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const at = way.getPointAt(t);
        const along = way.getTangentAt(t);
        rings.add(new TorusGeometry(r, 0.05, 10, 26), RED, {
          p: at.toArray(),
          r: [
            Math.abs(along.y) > 0.7 ? Math.PI / 2 : 0,
            Math.abs(along.x) > 0.7 ? Math.PI / 2 : 0,
            0,
          ],
        });
      }
    }
    // The mouth a request is dropped into, in every room.
    for (const { x, y } of Object.values(plan)) {
      const side = Math.sign(x);
      rings.add(
        turned(
          [
            [0.15, 0],
            [0.3, 0.26],
            [0.26, 0.26],
            [0.12, 0],
          ],
          26,
        ),
        RED,
        { p: [x - side * 1.08, y + 1.95, z], r: [0, 0, side * -Math.PI * 0.5] },
      );
    }
    this.group.add(rings.build(this.gloss));
    return ways;
  }

  private addControlRoom() {
    const p = new Paint();
    p.add(box(9.2, 3.05, 0.08, 0.02), DEEP, { p: [0, POST + 1.55, -1.26] });
    p.add(box(9.2, 0.06, 2.6, 0.02), NIGHT, { p: [0, POST + 0.02, 0] });
    // The long desk, with one control for each rule.
    p.add(box(8.3, 1.85, 0.9, 0.14, 4), WHITE, { p: [-0.05, POST + 0.98, 0.72] });
    p.add(box(8.5, 0.2, 1.1, 0.08, 3), RED, { p: [-0.05, POST + 0.12, 0.72] });
    dialX.forEach((x, i) => {
      if (i === 3) return;
      // A collar on the pipe above each dial, where its rule does its work.
      const brass = new Paint();
      brass.add(box(0.7, 0.72, 0.72, 0.12, 4), BRASS);
      const collar = new Group();
      collar.add(brass.build(this.gloss));
      collar.position.set(x, PIPE, 0.35);
      this.collars.push(collar);
      this.group.add(collar);
      p.add(rod(0.09, 0.5, 0.02), BRASS, { p: [x, POST + 1.75, 0.6] });
      p.add(rod(0.63, 0.1, 0.04, 44), INK, { p: [x, DIAL, 1.12], r: [Math.PI / 2, 0, 0] });
      for (const turn of [-1, 0, 1])
        p.add(new SphereGeometry(0.055, 14, 10), WHITE, {
          p: [x + Math.sin(turn * 0.95) * 0.5, DIAL + Math.cos(turn * 0.95) * 0.5, 1.23],
        });
      const hand = new Paint();
      hand.add(rod(0.2, 0.18, 0.05, 30), RED, { r: [Math.PI / 2, 0, 0] });
      hand.add(box(0.13, 0.4, 0.12, 0.05, 3), RED, { p: [0, 0.2, 0.1] });
      const dial = new Group();
      dial.add(hand.build(this.gloss));
      dial.position.set(x, DIAL, 1.2);
      this.dials.push(dial);
      this.group.add(dial);
    });
    // The recorder prints a line for everything that passes.
    const x = dialX[3];
    p.add(box(1.5, 0.74, 0.3, 0.1, 4), INK, { p: [x, POST + 1.42, 1.18] });
    p.add(box(1.16, 0.07, 0.06, 0.02), BRASS, { p: [x, POST + 1.14, 1.35] });
    this.group.add(p.build(this.gloss));

    const paper = new Paint();
    paper.add(box(1, 1, 0.03, 0.01), '#ffe28f', { p: [0, -0.5, 0] });
    this.roll.add(paper.build(this.gloss));
    this.roll.position.set(x, POST + 1.14, 1.4);
    this.group.add(this.roll);
  }

  private addClock() {
    const p = new Paint();
    p.add(rod(0.86, 0.24, 0.08, 52), RED, { p: [0, 0, 0], r: [Math.PI / 2, 0, 0] });
    p.add(rod(0.72, 0.05, 0.02, 52), WHITE, { p: [0, 0, 0.23], r: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      p.add(box(0.05, i % 3 ? 0.1 : 0.17, 0.03, 0.01), INK, {
        p: [Math.sin(a) * 0.58, Math.cos(a) * 0.58, 0.29],
        r: [0, 0, -a],
      });
    }
    p.add(box(0.5, 0.5, 0.2, 0.05), WHITE, { p: [0, -0.85, 0.08] });
    const clock = new Group();
    clock.add(p.build(this.gloss));
    for (const [w, l] of [
      [0.09, 0.34],
      [0.06, 0.52],
    ]) {
      const hand = new Group();
      hand.add(
        new Paint()
          .add(box(w, l, 0.04, 0.01), INK, { p: [0, l / 2 - 0.05, 0.32] })
          .build(this.gloss),
      );
      this.hands.push(hand);
      clock.add(hand);
    }
    clock.position.set(-2.45, ROOF + 1.35, 1.25);
    this.group.add(clock);
  }

  /** Every AI tool lives up here, in somebody else's cloud. */
  private addCloud() {
    const puffs = new Paint();
    for (const [x, y, r] of [
      [0, 0, 1.05],
      [-1.15, -0.18, 0.82],
      [1.2, -0.12, 0.9],
      [-0.55, 0.5, 0.8],
      [0.62, 0.55, 0.86],
      [-2.0, -0.38, 0.55],
      [2.1, -0.36, 0.58],
      [0.1, -0.35, 0.8],
    ])
      puffs.add(new SphereGeometry(r, 40, 28), '#ffffff', { p: [x, y, 0], s: [1, 1, 0.85] });
    const g = puffs.geometry();
    g.deleteAttribute('color');
    const body = new Mesh(g, this.cloudPaint);
    body.castShadow = true;
    this.cloud.add(body);
    this.cloud.position.set(3.1, 12.1, 0.35);

    const bolt = new Shape();
    for (const [i, [x, y]] of [
      [0.12, 0],
      [-0.34, -0.86],
      [-0.04, -0.86],
      [-0.26, -1.6],
      [0.42, -0.6],
      [0.1, -0.6],
      [0.42, 0],
    ].entries())
      if (i) bolt.lineTo(x, y);
      else bolt.moveTo(x, y);
    bolt.closePath();
    this.bolt.add(new Paint().add(plate(bolt, 0.16, 0.03), '#ffd93b').build(this.gloss, false));
    this.bolt.position.set(-1.1, -0.75, 0.55);
    const drop = new Paint()
      .add(rod(0.028, 0.3, 0.01, 8), DEEP, { r: [0, 0, 0.22] })
      .build(this.gloss, false);
    const random = seeded(4);
    for (let i = 0; i < 26; i++) {
      const one = drop.clone();
      const y = -random() * SHOWER;
      one.position.set(-2.2 + random() * 4.2, y, random() * 0.9);
      one.userData.y = y;
      this.rain.add(one);
    }
    this.rain.position.y = -1.1;
    this.cloud.add(this.bolt, this.rain);
    this.group.add(this.cloud);
  }

  /** Paper planes and capsules. */
  private addLoose() {
    const wing = new BufferGeometry();
    // A dart: two wings and the fold between them.
    const nose = [0.62, 0, 0];
    const points = [
      ...nose,
      -0.42,
      0.06,
      0.42,
      -0.42,
      0,
      0.05,
      ...nose,
      -0.42,
      0,
      -0.05,
      -0.42,
      0.06,
      -0.42,
      ...nose,
      -0.42,
      0,
      0.05,
      -0.36,
      -0.24,
      0,
      ...nose,
      -0.36,
      -0.24,
      0,
      -0.42,
      0,
      -0.05,
    ];
    wing.setAttribute('position', new Float32BufferAttribute(points, 3));
    wing.computeVertexNormals();
    const paper = new MeshStandardMaterial({ color: WHITE, side: DoubleSide, roughness: 0.8 });
    for (let i = 0; i < 8; i++) {
      const plane = new Mesh(wing, paper);
      plane.castShadow = true;
      plane.visible = false;
      this.planes.push(plane);
      this.group.add(plane);
    }
    for (const [id, tint] of [
      ['red', RED],
      ['blue', DEEP],
    ] as const) {
      const c = new Paint();
      c.add(rod(0.15, 0.56, 0.06, 26), tint, { p: [0, -0.28, 0] });
      c.add(rod(0.165, 0.09, 0.02, 26), WHITE, { p: [0, -0.2, 0] });
      c.add(rod(0.165, 0.09, 0.02, 26), WHITE, { p: [0, 0.11, 0] });
      const capsule = new Group();
      capsule.add(c.build(this.metal));
      capsule.visible = false;
      this.capsules[id] = capsule;
      this.group.add(capsule);
    }
    const random = seeded(21);
    for (const [id, { x, y }] of Object.entries(plan) as [Room, { x: number; y: number }][]) {
      const p = new Paint();
      for (let i = 0; i < 9; i++)
        p.add(box(0.46, 0.055, 0.36, 0.01), i % 3 ? WHITE : '#ffe28f', {
          p: [(random() - 0.5) * 0.09, 0.03 + i * 0.062, (random() - 0.5) * 0.06],
          r: [0, (random() - 0.5) * 0.5, 0],
        });
      const pile = new Group();
      pile.add(p.build(this.gloss));
      pile.position.set(
        x + { support: -1.0, sales: 0.0, accounts: 0.0, hiring: -0.95 }[id],
        y + 0.92,
        0.6,
      );
      pile.visible = false;
      this.piles[id] = pile;
      this.group.add(pile);
    }
  }

  private addWords(face: string) {
    const sheet = (
      text: string,
      at: [number, number, number],
      width: number,
      size = 92,
      color = INK,
      w = 640,
    ) => {
      const map = printed(w, 130, (ctx) => {
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 ${size}px ${face}`;
        ctx.fillText(text, w / 2, 70, w - 10);
      });
      const mesh = new Mesh(
        new PlaneGeometry(width, (width * 130) / w),
        new MeshStandardMaterial({ map, transparent: true, roughness: 0.8 }),
      );
      mesh.position.set(...at);
      this.group.add(mesh);
      return mesh;
    };
    for (const [id, { x, y }] of Object.entries(plan))
      sheet(roomNames[id as Room], [x, y - 0.13, FRONT + 0.22], 1.5, 100);
    ruleIds.forEach((id, i) => sheet(ruleNotes[id].short, [dialX[i], POST + 0.42, 1.19], 1.72, 92));
    const ai = sheet('AI', [0, 0.12, 1.0], 2.5, 128, '#ffffff', 300);
    this.sign = ai.material as MeshStandardMaterial;
    this.group.remove(ai);
    this.cloud.add(ai);
  }

  /** Clear sky at 0, a storm at 1. */
  weather(storm: number) {
    this.cloudPaint.color.lerpColors(new Color('#ffffff'), new Color('#59608f'), storm);
    this.bolt.visible = this.rain.visible = storm > 0.5;
    this.sign.color.set(storm > 0.5 ? '#ffffff' : INK);
  }
}
