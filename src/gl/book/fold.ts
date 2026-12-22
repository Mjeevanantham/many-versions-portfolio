import { Group, type Material, type Mesh, Shape, type Vector2, Vector3 } from 'three';
import { plate, rrect } from '../bench/kit';
import type { Place } from '../bench/kit';
import { Paint } from '../paint';

export type Point = [number, number];

/** The part of an outline on one side of the fold. */
function half(points: Point[], sign: 1 | -1): Point[] {
  const out: Point[] = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    const inside = a[0] * sign >= 0;
    if (inside) out.push(a);
    if (inside !== b[0] * sign >= 0) {
      const t = a[0] / (a[0] - b[0]);
      out.push([0, a[1] + (b[1] - a[1]) * t]);
    }
  });
  return out;
}
const flat = (list: Vector2[]): Point[] => list.map(({ x, y }) => [x, y]);
export const round = (w: number, h: number, r: number, x = 0, y = 0) =>
  flat(rrect(w, h, r, x, y).getPoints(5)).slice(0, -1);
export const disc = (r: number, x = 0, y = 0, n = 28): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });

const CARD = 0.07;
/** Angle between a standing card and the spine. Less than a right angle, so the card can fold. */
const ALPHA = (72 * Math.PI) / 180;

const u = new Vector3();
const c = new Vector3();
const n = new Vector3();
const axis = new Vector3(0, 0, 1);

/**
 * Paper that crosses the spine, made of a left and a right half, drawn as it looks with the book
 * lying open. `fold` works out where both halves go for any angle between the two pages:
 *
 * - `stand` is a V-fold. Each half is a stiff card glued to its page at a slant, joined at a
 *   crease over the spine. As the pages close, the crease leans over and the card lies flat.
 * - `box` is a box fold. Walls stay in line with the middle of the opening, tops with the pages.
 */
export class Sheet {
  readonly root = new Group();
  readonly left = new Group();
  readonly right = new Group();
  private paint = { left: new Paint(), right: new Paint() };

  constructor(
    private kind: 'stand' | 'box',
    /** Where the fold meets the spine, and which way it leans as it closes: 1 is to the reader. */
    private z = 0,
    private lean: 1 | -1 = 1,
  ) {
    for (const side of [this.left, this.right]) {
      side.matrixAutoUpdate = false;
      this.root.add(side);
    }
  }

  /** Cuts a shape from card. Shapes across the spine are split there. */
  cut(points: Point[], color: string, z = 0, thick = CARD) {
    for (const [side, sign] of [
      ['left', -1],
      ['right', 1],
    ] as const) {
      const part = half(points, sign);
      if (part.length < 3) continue;
      const shape = new Shape();
      part.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
      shape.closePath();
      this.paint[side].add(plate(shape, thick, 0), color, { p: [0, 0, z] });
    }
    return this;
  }

  /** Adds a solid shape to the half it stands on. */
  put(geometry: Parameters<Paint['add']>[0], color: string, place: Place = {}) {
    this.paint[(place.p?.[0] ?? 0) < 0 ? 'left' : 'right'].add(geometry, color, place);
    return this;
  }

  build(material: Material) {
    for (const side of ['left', 'right'] as const) {
      try {
        this[side].add(this.paint[side].build(material));
      } catch {
        // Nothing was cut for this half.
      }
    }
    return this;
  }

  /** Angles of the two pages, measured from flat on the right. */
  fold(rightPage: number, leftPage: number) {
    const open = leftPage - rightPage;
    const middle = (leftPage + rightPage) / 2;
    const up = new Vector3(Math.cos(middle), Math.sin(middle), 0);
    for (const [side, page, sign] of [
      [this.right, rightPage, 1],
      [this.left, leftPage, -1],
    ] as const) {
      u.set(Math.cos(page), Math.sin(page), 0).multiplyScalar(sign);
      if (this.kind === 'box') {
        side.matrix.makeBasis(u, up, axis);
      } else {
        // The glued edge runs away from the reader when the card leans towards them.
        u.multiplyScalar(Math.sin(ALPHA)).addScaledVector(
          axis,
          -sign * this.lean * Math.cos(ALPHA),
        );
        const tilt = Math.atan2(1, this.lean * Math.tan(ALPHA) * Math.cos(open / 2));
        c.copy(axis).multiplyScalar(Math.cos(tilt)).addScaledVector(up, Math.sin(tilt));
        n.crossVectors(u, c);
        side.matrix.makeBasis(u, c, n);
      }
      side.matrix.setPosition(0, 0, this.z);
    }
  }
}

/** A moving piece on top of a sheet. */
export function piece(material: Material, draw: (paint: Paint) => void): Mesh {
  const paint = new Paint();
  draw(paint);
  return paint.build(material);
}
export const card = (points: Point[], thick = CARD) => {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  return plate(shape, thick, 0);
};
