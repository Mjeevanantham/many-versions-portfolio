import {
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { box, plate, turned } from '../bench/kit';
import { printed } from '../bench/materials';
import { Paint } from '../paint';
import { smooth } from './line';

/*
 * A glass award: one slab with half a twist in it, held between two black half-discs on a polished
 * base. Measured from a photograph, where the glass is 4.5 units wide and 14 tall.
 */
const WIDE = 4.53;
const THICK = 0.46;
const TALL = 14;
/** The top is an arc that starts here. */
const SHOULDER = 13.15;
/** The twist: half a turn between these heights. The front of the top is the back of the foot. */
const TWIST = { from: 3.2, to: 8.2 };
/** Where the printed plate sits on the glass, and its size. */
const PRINT = { low: 8.33, wide: 4.28, tall: 5.42, arch: 0.647 };
const BASE = 0.66;
/** From those units to the size of the railway. */
const SCALE = 0.36;
export const AWARD_TALL = (TALL + BASE) * SCALE;

const turnAt = (y: number) => Math.PI * (1 - smooth(TWIST.from, TWIST.to, y));

/** Points on an arc of the given width and rise, from right to left. */
function arc(wide: number, rise: number, y: number, steps: number): [number, number][] {
  const r = (wide * wide) / 8 / rise + rise / 2;
  const half = Math.asin(wide / 2 / r);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = half - (2 * half * i) / steps;
    return [r * Math.sin(a), y + rise - r + r * Math.cos(a)];
  });
}

/** Joins rows of points into a surface, twisting each point by the height it is at. */
function sheet(rows: [number, number, number][][]) {
  const position: number[] = [];
  const index: number[] = [];
  const n = rows[0].length;
  rows.forEach((row, j) =>
    row.forEach(([x, y, z], i) => {
      const a = turnAt(y);
      const c = Math.cos(a);
      const s = Math.sin(a);
      position.push(x * c + z * s, y, z * c - x * s);
      if (i && j) {
        const k = j * n + i;
        index.push(k - n - 1, k - 1, k, k - n - 1, k, k - n);
      }
    }),
  );
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function slab(low: boolean) {
  const up = low ? 44 : 96;
  const across = low ? 8 : 14;
  const cut = 0.05;
  /** The outline, a little smaller for the flat faces so that the rim can be bevelled. */
  const outline = (inset: number) => {
    const w = WIDE - inset * 2;
    const side = Array.from({ length: up }, (_, i) => (SHOULDER * i) / up);
    const top = arc(w, TALL - SHOULDER, SHOULDER - inset, across * 2);
    return [
      ...side.map((y): [number, number] => [w / 2, y]),
      ...top,
      ...side.reverse().map((y): [number, number] => [-w / 2, y]),
    ];
  };
  const lift = (loop: [number, number][], z: number) =>
    loop.map(([x, y]): [number, number, number] => [x, y, z]);
  const face = (z: number) => {
    const top = arc(WIDE - cut * 2, TALL - SHOULDER, SHOULDER - cut, across);
    if (z < 0) top.reverse();
    return sheet(
      Array.from({ length: up + 1 }, (_, j) =>
        top.map(([x, y]): [number, number, number] => [x, (y * (up - j)) / up, z]).reverse(),
      ),
    );
  };
  const z = THICK / 2;
  const inner = outline(cut);
  const outer = outline(0);
  return {
    faces: [face(z), face(-z)],
    rim: [
      sheet([lift(inner, z), lift(outer, z - cut)]),
      sheet([lift(outer, z - cut), lift(outer, cut - z)]),
      sheet([lift(outer, cut - z), lift(inner, -z)]),
    ],
  };
}

/** Printed paper: lit by the sun, but never too dark to read. */
export function paper(picture: Texture, env: Texture) {
  picture.colorSpace = SRGBColorSpace;
  picture.anisotropy = 8;
  return new MeshStandardMaterial({
    map: picture,
    roughness: 0.5,
    envMap: env,
    envMapIntensity: 0.35,
    emissive: '#ffffff',
    emissiveMap: picture,
    emissiveIntensity: 0.22,
  });
}

/** The printed plate, which is a flat picture with the same arched top. */
function print(picture: Texture, env: Texture) {
  const { wide, tall, arch, low } = PRINT;
  const shape = new Shape();
  shape.moveTo(-wide / 2, 0);
  shape.lineTo(wide / 2, 0);
  for (const [x, y] of arc(wide, arch, tall - arch, 28)) shape.lineTo(x, y);
  shape.closePath();
  const g = new ShapeGeometry(shape);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / wide + 0.5, p.getY(i) / tall);
  const front = new Mesh(g, paper(picture, env));
  front.position.set(0, low, THICK / 2 + 0.03);
  front.castShadow = true;
  const back = new Mesh(g, new MeshStandardMaterial({ color: '#dfe6e6', roughness: 0.6 }));
  back.position.set(0, low, THICK / 2 + 0.015);
  back.rotation.y = Math.PI;
  return [front, back];
}

/** The stand it turns on: cut stone like the viaduct, with a brass ring like an engine turntable. */
export function plinth(low: boolean, size = 1) {
  const p = new Paint();
  const wide = 1.98;
  p.add(new CylinderGeometry(wide - 0.05, wide - 0.05, 4, 40), '#8f836c', { p: [0, -2.2, 0] });
  const blocks = 11;
  const step = (Math.PI * 2) / blocks;
  for (let row = 0; row < 5; row++)
    for (let i = 0; i < blocks; i++) {
      const start = (i + (row % 2) / 2) * step + 0.012;
      const tone = ['#cbbfa8', '#c4b8a0', '#d2c7b1'][(i * 5 + row * 2) % 3];
      p.add(
        new CylinderGeometry(wide, wide, 0.66, low ? 3 : 5, 1, false, start, step - 0.024),
        tone,
        { p: [0, -0.62 - row * 0.69, 0] },
      );
    }
  const rim: [number, number][] = [
    [0, -0.28],
    [wide + 0.06, -0.28],
    [wide + 0.14, -0.22],
    [wide + 0.14, -0.05],
    [wide + 0.08, 0],
    [0, 0],
  ];
  p.add(turned(rim, 56), '#d8cdb8');
  const stone = p.build(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  const ring = new Mesh(
    turned(
      [
        [1.84, 0],
        [1.84, 0.05],
        [1.69, 0.05],
        [1.69, 0],
      ],
      64,
    ),
    new MeshStandardMaterial({ color: '#e0a83e', roughness: 0.4, metalness: 0.25 }),
  );
  ring.receiveShadow = true;
  for (const part of [stone, ring]) part.scale.set(size, 1, size);
  return [stone, ring];
}

export interface Award {
  root: Group;
  /** The part that turns. */
  table: Group;
}

export function createAward(picture: Texture, env: Texture, low: boolean): Award {
  const root = new Group();
  const table = new Group();
  const body = new Group();
  body.scale.setScalar(SCALE);
  body.position.y = 0.03;
  table.add(body);
  root.add(table, ...plinth(low));

  // Real refraction draws the scene twice, so simple devices get tinted, see-through glass.
  const glass = (color: string, see: number, solid: number) =>
    new MeshPhysicalMaterial({
      color,
      roughness: 0.03,
      envMap: env,
      side: DoubleSide,
      ...(low
        ? { transparent: true, opacity: solid, depthWrite: false }
        : { transmission: see, thickness: THICK * SCALE, ior: 1.5 }),
    });
  const { faces, rim } = slab(low);
  const clear = glass('#cde8d9', 1, 0.36);
  const edge = glass('#0f7f58', 0.6, 0.85);
  for (const g of faces) body.add(new Mesh(g, clear));
  for (const g of rim) body.add(new Mesh(g, edge));
  body.add(...print(picture, env));

  const black = new MeshPhysicalMaterial({
    color: '#0b0e0f',
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    envMap: env,
    envMapIntensity: 0.4,
  });
  const r = 3.05;
  const half = new Shape();
  half.moveTo(-r, 0);
  half.lineTo(r, 0);
  half.lineTo(r, 0.35);
  half.absarc(0, 0.35, r, 0, Math.PI, false);
  half.closePath();
  // Polished black shows the room in it: a soft light patch with one slanted edge.
  const shine = printed(256, 144, (ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const light = ctx.createLinearGradient(0, h * 0.15, 0, h);
    light.addColorStop(0, '#2b3336');
    light.addColorStop(1, '#12181a');
    ctx.fillStyle = light;
    ctx.filter = 'blur(3px)';
    ctx.beginPath();
    ctx.moveTo(w * 0.05, h * 0.3);
    ctx.quadraticCurveTo(w * 0.35, h * 0.52, w * 0.6, h * 0.28);
    ctx.lineTo(w * 0.74, h * 0.86);
    ctx.lineTo(w * 0.05, h * 0.86);
    ctx.fill();
  });
  shine.repeat.set(1 / (r * 2), 1 / (r + 0.35));
  shine.offset.x = 0.5;
  const polished = black.clone();
  polished.emissive.set('#ffffff');
  polished.emissiveMap = shine;
  const disc = plate(half, 0.5, 0.05, low ? 24 : 48);
  for (const side of [-1, 1]) {
    const mesh = new Mesh(disc, polished);
    mesh.position.z = side * (THICK / 2 + 0.26);
    if (side < 0) mesh.rotation.y = Math.PI;
    mesh.castShadow = true;
    body.add(mesh);
  }
  black.color.set('#10201b');
  black.envMapIntensity = 0.2;
  black.specularIntensity = 0.5;
  const foot = new Mesh(box(7.5, BASE, 3.8, 0.06, 3), black);
  foot.position.y = -BASE / 2;
  foot.castShadow = foot.receiveShadow = true;
  body.add(foot);
  body.position.y += BASE * SCALE;
  return { root, table };
}
