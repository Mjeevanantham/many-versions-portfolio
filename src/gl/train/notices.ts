import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  type Texture,
} from 'three';
import { box, plate, rod } from '../bench/kit';
import { Paint } from '../paint';
import { paper, plinth } from './award';

/*
 * A station notice stand that turns: one certificate on each side, under a small tiled roof.
 * One or two certificates make a flat board, three or more make a stand with that many sides.
 */
const W = 3.4;
const H = W / Math.SQRT2;
const FRAME = 0.17;
/** The bottom of the certificates, above the stone. */
const LOW = 0.62;
const SIDE = W + FRAME * 2;
export const NOTICE = { wide: SIDE, low: LOW - FRAME, top: LOW + H + FRAME };

const GREEN = '#2f6b57';
const DARK = '#24513f';

export function createNotices(pictures: Texture[], env: Texture, low: boolean) {
  const root = new Group();
  const table = new Group();
  root.add(table, ...plinth(low, 1.16));
  const sides = Math.max(2, pictures.length);
  const flat = sides === 2;
  const turn = (Math.PI * 2) / sides;
  /** From the middle to each side. */
  const out = flat ? 0.14 : SIDE / 2 / Math.tan(Math.PI / sides);
  const corner = flat ? SIDE / 2 : SIDE / 2 / Math.sin(Math.PI / sides);
  const p = new Paint();

  const middle = LOW + H / 2;
  for (let i = 0; i < sides; i++) {
    const a = i * turn;
    const place = (x: number, y: number, z: number): [number, number, number] => [
      x * Math.cos(a) + z * Math.sin(a),
      y,
      z * Math.cos(a) - x * Math.sin(a),
    ];
    const r: [number, number, number] = [0, a, 0];
    p.add(box(SIDE, H + FRAME * 2, 0.08), '#e9dfc6', { p: place(0, middle, out - 0.06), r });
    for (const s of [-1, 1]) {
      p.add(box(SIDE + 0.06, FRAME, 0.16, 0.025), GREEN, {
        p: place(0, middle + (s * (H + FRAME)) / 2, out),
        r,
      });
      p.add(box(FRAME, H + FRAME, 0.15, 0.025), GREEN, {
        p: place((s * (W + FRAME)) / 2, middle, out),
        r,
      });
      // Brass screws at the corners.
      for (const up of [-1, 1])
        p.add(box(0.07, 0.07, 0.03, 0.01), '#e0a83e', {
          p: place((s * (W + FRAME)) / 2, middle + (up * (H + FRAME)) / 2, out + 0.085),
          r,
        });
    }
    const picture = pictures[i];
    if (picture) {
      const sheet = new Mesh(new PlaneGeometry(W, H), paper(picture, env));
      sheet.position.set(...place(0, middle, out + 0.02));
      sheet.rotation.y = a;
      sheet.receiveShadow = true;
      table.add(sheet);
    }
    // A post at every corner.
    const b = a + turn / 2;
    p.add(rod(0.11, LOW + H + FRAME * 2 - 0.02, 0.01, 10), DARK, {
      p: [Math.sin(b) * corner, 0.03, Math.cos(b) * corner],
    });
  }

  const eaves = LOW + H + FRAME * 1.5;
  if (flat) {
    const gable = new Shape();
    gable.moveTo(-0.62, 0);
    gable.lineTo(0, 0.5);
    gable.lineTo(0.62, 0);
    gable.closePath();
    p.add(plate(gable, SIDE + 0.7, 0), '#b4532f', { p: [0, eaves, 0], r: [0, Math.PI / 2, 0] });
    p.add(box(SIDE + 0.8, 0.09, 0.16), '#8c3b1f', { p: [0, eaves + 0.5, 0] });
  } else {
    // Rows of tiles, each a little smaller than the one below.
    const rows = 5;
    const wide = corner + 0.42;
    const step = (corner * 0.62) / rows;
    for (let i = 0; i < rows; i++) {
      const at = (n: number) => wide * (1 - n / rows);
      p.add(
        new CylinderGeometry(at(i + 1), at(i) + 0.05, step, sides, 1, false, Math.PI / sides),
        i % 2 ? '#b4532f' : '#a84b2a',
        { p: [0, eaves + step * (i + 0.5), 0] },
      );
    }
    p.add(new CylinderGeometry(0.02, 0.13, 0.34, 8), '#e0a83e', {
      p: [0, eaves + step * rows + 0.1, 0],
    });
  }
  const wood = p.build(
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true }),
  );
  wood.castShadow = wood.receiveShadow = true;
  table.add(wood);
  return { root, table, turn, sides: pictures.length };
}
