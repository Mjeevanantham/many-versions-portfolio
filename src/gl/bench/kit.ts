import {
  BoxGeometry,
  BufferGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  type Material,
  Matrix4,
  Mesh,
  Path,
  Quaternion,
  Euler,
  Shape,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Repeatable random numbers, so every visit lays the bench out the same way. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tiny parts such as chip legs stay plain, because nobody can see their rounded edges. */
export const box = (w: number, h: number, d: number, r = 0.06, seg = 2) =>
  Math.min(w, h, d) < 0.14
    ? new BoxGeometry(w, h, d)
    : new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

export function rrect(w: number, h: number, r: number, x = 0, y = 0) {
  return trace(new Shape(), w, h, r, x, y);
}
export function rrectHole(w: number, h: number, r: number, x = 0, y = 0) {
  return trace(new Path(), w, h, r, x, y);
}
function trace<T extends Path>(p: T, w: number, h: number, r: number, x: number, y: number) {
  const l = x - w / 2;
  const b = y - h / 2;
  const k = Math.min(r, w / 2, h / 2);
  p.moveTo(l + k, b);
  p.lineTo(l + w - k, b);
  p.absarc(l + w - k, b + k, k, -Math.PI / 2, 0, false);
  p.lineTo(l + w, b + h - k);
  p.absarc(l + w - k, b + h - k, k, 0, Math.PI / 2, false);
  p.lineTo(l + k, b + h);
  p.absarc(l + k, b + h - k, k, Math.PI / 2, Math.PI, false);
  p.lineTo(l, b + k);
  p.absarc(l + k, b + k, k, Math.PI, Math.PI * 1.5, false);
  return p;
}
export function circleHole(r: number, x: number, y: number) {
  const p = new Path();
  p.absarc(x, y, r, 0, Math.PI * 2, true);
  return p;
}

/** A flat part cut from sheet, with softened edges. Its front face is at z = depth / 2. */
export function plate(shape: Shape, depth: number, bevel = 0.04, curve = 8, bevelSegments = 2) {
  const g = new ExtrudeGeometry(shape, {
    depth: depth - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments,
    curveSegments: curve,
  });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
}

/** Turned part. Points are [radius, height] from bottom to top. Sharp corners stay sharp. */
export function turned(points: [number, number][], segments = 32) {
  const sharp: Vector2[] = [];
  points.forEach(([r, y]) => sharp.push(new Vector2(r, y)));
  return new LatheGeometry(sharp, segments);
}

/** Cylinder standing on y = 0 with chamfered rims. */
export function rod(r: number, h: number, chamfer = 0.03, segments = 24) {
  const c = Math.min(chamfer, r * 0.6, h * 0.4);
  return turned(
    [
      [0, 0],
      [r - c, 0],
      [r - c * 0.3, c * 0.3],
      [r, c],
      [r, c * 1.01],
      [r, h - c * 1.01],
      [r, h - c],
      [r - c * 0.3, h - c * 0.3],
      [r - c, h],
      [0, h],
    ],
    segments,
  );
}

export interface Place {
  p?: [number, number, number];
  r?: [number, number, number];
  s?: number | [number, number, number];
}

const matrix = new Matrix4();
const quat = new Quaternion();
const euler = new Euler();

/** Collects shapes by material and merges them, so one part costs only a few draw calls. */
export class Part {
  readonly group = new Group();
  private bins = new Map<Material, BufferGeometry[]>();

  add(geometry: BufferGeometry, material: Material, { p, r, s }: Place = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    }
    g.clearGroups();
    const scale = typeof s === 'number' ? [s, s, s] : (s ?? [1, 1, 1]);
    matrix.compose(
      new Vector3(...(p ?? [0, 0, 0])),
      quat.setFromEuler(euler.set(...(r ?? [0, 0, 0]))),
      new Vector3(...(scale as [number, number, number])),
    );
    g.applyMatrix4(matrix);
    const bin = this.bins.get(material);
    if (bin) bin.push(g);
    else this.bins.set(material, [g]);
    return this;
  }

  get empty() {
    return this.bins.size === 0;
  }

  /** Copies everything collected in another part, moved into place. */
  merge(other: Part, place: Place = {}) {
    for (const [material, list] of other.bins) for (const g of list) this.add(g, material, place);
    return this;
  }

  build({ cast = true, receive = true } = {}) {
    for (const [material, list] of this.bins) {
      const mesh = new Mesh(mergeGeometries(list), material);
      mesh.castShadow = cast && !material.transparent;
      mesh.receiveShadow = receive;
      this.group.add(mesh);
    }
    return this.group;
  }
}
