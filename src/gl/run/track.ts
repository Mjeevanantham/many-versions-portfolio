import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Vector3 } from 'three';
import type { Station } from '@/lib/agent';

/** Distance from the wall to the middle of the track. */
export const OUT = 0.72;
export const BALL = 0.32;
const INNER = 0.37;
const OUTER = 0.46;

type Point = [number, number, number?];
const curve = (points: Point[]) =>
  new CatmullRomCurve3(
    points.map(([x, y, z = OUT]) => new Vector3(x, y, z)),
    false,
    'centripetal',
  );

/** Where the marble stops at each station. */
export const stops: Record<Station, Point> = {
  question: [-5.1, 11.02],
  plan: [1.2, 8.82],
  limits: [0.2, 6.9],
  records: [-3.8, 6.53],
  write: [-2.4, 4.86],
  check: [2, 4.46],
  customer: [4.25, 1.3],
  person: [-3.1, 1.3],
};

const down: Point[] = [[-2.3, 2.5], [-2.85, 2.35], [-3.1, 1.9], stops.person];
/** The way from one station to the next. The marble follows exactly these lines. */
const legs: [Station, Station, Point[]][] = [
  [
    'question',
    'plan',
    [stops.question, [-5.1, 10.1], [-4.7, 9.45], [-3.6, 9.28], [-1, 9.02], stops.plan],
  ],
  [
    'plan',
    'limits',
    [stops.plan, [4.1, 8.55], [4.7, 8.3], [4.85, 7.85], [4.55, 7.38], [3.8, 7.2], stops.limits],
  ],
  ['limits', 'records', [stops.limits, stops.records]],
  [
    'records',
    'write',
    [
      stops.records,
      [-4.4, 6.47],
      [-5, 6.25],
      [-5.15, 5.75],
      [-4.9, 5.25],
      [-4.2, 5.02],
      stops.write,
    ],
  ],
  ['write', 'check', [stops.write, stops.check]],
  ['check', 'customer', [stops.check, [3.9, 4.29], [4.2, 4.05], [4.25, 3.4], stops.customer]],
  [
    'check',
    'person',
    [stops.check, [2.65, 4.4], [2.95, 4.15], [3, 3.6], [2.65, 3.08], [1.8, 2.9], ...down],
  ],
  [
    'limits',
    'person',
    [
      stops.limits,
      [0.2, 6.5, 0.95],
      [0.2, 5.9, 1.45],
      [0.2, 3.7, 1.45],
      [0.05, 3, 0.95],
      [-0.6, 2.67],
      ...down,
    ],
  ],
  [
    'check',
    'limits',
    [
      stops.check,
      [5.3, 4.16],
      [5.78, 4.12],
      [5.8, 5],
      [5.8, 8.6],
      [5.65, 9.05],
      [5.1, 8.8],
      [4.85, 7.9],
      [4.55, 7.38],
      [3.8, 7.2],
      stops.limits,
    ],
  ],
];
export type Leg = `${Station}-${Station}`;
const ways = legs.map(([from, to, points]) => {
  const line = curve(points);
  line.arcLengthDivisions = 400;
  return { from, to, name: `${from}-${to}` as Leg, line, length: line.getLength() };
});
export type Way = (typeof ways)[number];

/** The shortest chain of legs between two stations, so a missing part is simply rolled through. */
export function route(from: Station, to: Station): Way[] {
  const queue: Way[][] = ways.filter((way) => way.from === from).map((way) => [way]);
  for (const chain of queue) {
    const last = chain[chain.length - 1];
    if (last.to === to) return chain;
    if (chain.length < 5)
      queue.push(...ways.filter((way) => way.from === last.to).map((way) => [...chain, way]));
  }
  return [];
}

/** A half pipe along a line. It opens to the left of travel, or to the right when `flip` is set. */
export function gutter(points: Point[], flip = false, across = 10) {
  const line = points.length > 2 ? curve(points) : undefined;
  const steps = line ? Math.max(12, Math.round(line.getLength() * 7)) : 1;
  const ends = points.map(([x, y, z = OUT]) => new Vector3(x, y, z));
  const position: number[] = [];
  const index: number[] = [];
  const ring: [number, number][] = [];
  // The side towards the viewer is cut low, so the marble can be seen.
  const back = (Math.PI / 180) * -100;
  const sweep = (Math.PI / 180) * 128;
  for (let i = 0; i <= across; i++) ring.push([OUTER, back + (sweep * i) / across]);
  for (let i = across; i >= 0; i--) ring.push([INNER, back + (sweep * i) / across]);
  const size = ring.length;
  const open = new Vector3();
  for (let s = 0; s <= steps; s++) {
    const at = line ? line.getPointAt(s / steps) : ends[s];
    const along = line ? line.getTangentAt(s / steps) : ends[1].clone().sub(ends[0]).normalize();
    open.set(-along.y, along.x, 0).normalize();
    if (flip) open.negate();
    for (const [r, angle] of ring) {
      // Angle 0 is straight below the opening.
      const lift = -Math.cos(angle) * r;
      position.push(at.x + open.x * lift, at.y + open.y * lift, at.z + Math.sin(angle) * r);
    }
    if (s < steps)
      for (let i = 0; i < size; i++) {
        const a = s * size + i;
        const b = s * size + ((i + 1) % size);
        const quad = [a, b, a + size, b, b + size, a + size];
        index.push(...(flip ? quad.reverse() : quad));
      }
  }
  // Closes the cut ends.
  for (const [s, turn] of [
    [0, false],
    [steps, true],
  ] as const)
    for (let i = 0; i < across; i++) {
      const o = s * size + i;
      const n = s * size + size - 1 - i;
      const quad = [o, n, o + 1, o + 1, n, n - 1];
      index.push(...(turn !== flip ? quad.reverse() : quad));
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  // Smooth along the pipe, crisp at its rims.
  g.computeVertexNormals();
  const smooth = g.toNonIndexed();
  flat.computeVertexNormals();
  const a = flat.attributes.normal;
  const b = smooth.attributes.normal;
  for (let i = 0; i < a.count; i++)
    if (a.getX(i) * b.getX(i) + a.getY(i) * b.getY(i) + a.getZ(i) * b.getZ(i) > 0.86)
      a.setXYZ(i, b.getX(i), b.getY(i), b.getZ(i));
  return flat;
}

/** The fixed pieces of track. */
export const pieces: [Point[], boolean][] = [
  [
    [
      [-5.3, 9.75],
      [-5.05, 9.6],
      [-4.6, 9.42],
      [-3.6, 9.28],
      [-1, 9.02],
      [4.1, 8.55],
    ],
    false,
  ],
  [
    [
      [5, 8.6],
      [4.95, 7.95],
      [4.55, 7.38],
      [3.8, 7.2],
      [2.4, 7.09],
      [0.75, 6.955],
    ],
    true,
  ],
  [
    [
      [-0.35, 6.85],
      [-4.4, 6.47],
    ],
    true,
  ],
  [
    [
      [-5.3, 6.45],
      [-5.22, 5.75],
      [-4.9, 5.25],
      [-4.2, 5.02],
      [-2.4, 4.86],
      [2.45, 4.42],
    ],
    false,
  ],
  [
    [
      [3.35, 4.34],
      [3.7, 4.31],
    ],
    false,
  ],
  [
    [
      [4.75, 4.21],
      [5.35, 4.16],
    ],
    false,
  ],
  [
    [
      [3.4, 4],
      [3.25, 3.45],
      [2.65, 3.08],
      [1.8, 2.9],
      [0, 2.725],
      [-2.3, 2.5],
    ],
    true,
  ],
];
/** Short pieces that swing down to let the marble fall. Listed from hinge to free end. */
export const traps = {
  'limits-person': { from: [0.75, 6.955] as Point, to: [-0.35, 6.85] as Point, flip: true },
  'check-person': { from: [2.45, 4.42] as Point, to: [3.35, 4.34] as Point, flip: false },
  'check-customer': { from: [3.7, 4.31] as Point, to: [4.75, 4.21] as Point, flip: false },
};
/** Where pegs hold the track to the wall. */
export const pegs: [number, number][] = [
  [-4.3, 9.36],
  [-1.6, 9.08],
  [2.7, 8.68],
  [4.55, 7.38],
  [2, 7.06],
  [-1.3, 6.76],
  [-4.1, 6.5],
  [-4.9, 5.25],
  [-0.4, 4.68],
  [3.52, 4.33],
  [5.05, 4.18],
  [2.65, 3.08],
  [-0.2, 2.71],
  [-2, 2.53],
];
