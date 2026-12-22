import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
} from 'three';
import { createDevice, type Device } from './device';
import { box, circleHole, Part, plate, rod, rrect, rrectHole, turned } from './kit';
import { palette, printed, type Materials } from './materials';
import { gear, knob, screw } from './parts';

const PI = Math.PI;
const W = 11.4;
const H = 6;
const OUT: [number, number, number] = [PI / 2, 0, 0];
const FLAP_W = 3.5;
const FLAP_H = 1.72;
const GAP = 0.035;

/** The second device: a flip clock that counts to 50 as it opens. The front faces +z. */
export function createClock(m: Materials) {
  const { root, layers, layer, move } = createDevice();

  // Case.
  const shell = rrect(W, H, 1.7);
  shell.holes.push(rrectHole(W - 0.5, H - 0.5, 1.45));
  const back = rrect(W - 0.1, H - 0.1, 1.65);
  for (let i = 0; i < 7; i++) back.holes.push(circleHole(0.16, -1.5 + i * 0.5, 1.7));
  const body = new Part()
    .add(plate(shell, 4.2, 0.12, 16, 4), m.sleeve)
    .add(plate(back, 0.24, 0.05, 16), m.sleeve, { p: [0, 0, -1.96] });
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      body.add(rod(0.42, 0.24, 0.07), m.rubber, { p: [x * 3.2, -H / 2 - 0.22, z * 1.2] });
  body.merge(knob(m, 0.62, 0.6, 'ivory'), { r: [0, 0, -PI / 2], p: [W / 2 + 0.02, 0.1, 0.2] });
  layer(body, 0, -8.4, 0.46, 0.94);

  // Motor on its bracket.
  const bracket = rrect(W - 3.4, 2.1, 0.3);
  for (const x of [-1, 1]) bracket.holes.push(circleHole(0.16, x * 3.4, 0));
  const motor = new Part().add(plate(bracket, 0.14, 0.03), m.steel);
  motor.add(rod(1.35, 1.15, 0.1, 40), m.core, { r: OUT, p: [-1.7, 0, -1.25] });
  motor.add(
    turned(
      Array.from({ length: 30 }, (_, i) => [1.2 + (i % 2) * 0.05, i * 0.024] as [number, number]),
      40,
    ),
    m.copper,
    { r: OUT, p: [-1.7, 0, 0.07] },
  );
  motor.add(rod(0.16, 0.9, 0.03, 16), m.chrome, { r: OUT, p: [-1.7, 0, 0.6] });
  motor.add(box(1.5, 1, 0.5, 0.06), m.black, { p: [1.9, 0, -0.3] });
  for (let i = 0; i < 3; i++)
    motor.add(rod(0.13, 0.12, 0.02, 14), m.brass, { r: OUT, p: [1.45 + i * 0.45, 0, -0.05] });
  layer(motor, -0.6, -5.2, 0.36, 0.8);

  // Gear train, one wheel at a time.
  const wheel = (part: Part, x: number, y: number) =>
    new Part().merge(part, { r: OUT, p: [x, y, 0] });
  layer(wheel(gear(m, 34, 1.5, 0.22), -1.7, 0.2), -0.25, -3.1, 0.28, 0.68);
  layer(wheel(gear(m, 20, 0.92, 0.22, 'steel'), 0.65, -0.35), -0.1, -1.7, 0.22, 0.6);
  layer(wheel(gear(m, 28, 1.25, 0.22), 2.7, 0.35), 0.05, -0.4, 0.16, 0.52);

  // Frame that carries the two sets of flaps.
  const frame = new Part();
  for (const x of [-3.95, 0, 3.95])
    frame.add(box(0.16, 4.1, 1.1, 0.05), m.steel, { p: [x, 0, -0.2] });
  for (const y of [-1.95, 1.95]) frame.add(box(8, 0.16, 0.9, 0.05), m.steel, { p: [0, y, -0.25] });
  for (const x of [-1.97, 1.97]) {
    frame.add(rod(0.62, 3.3, 0.05, 28), m.black, { r: [0, 0, PI / 2], p: [x + 1.65, 0, -0.45] });
    for (const side of [-1, 1])
      frame.add(rod(0.16, 0.2, 0.03, 16), m.brass, {
        r: [0, 0, PI / 2],
        p: [x + side * 1.75 + 0.1, 0, 0.1],
      });
  }
  const carrier = layer(frame, 1.1, 2.4, 0.1, 0.44);
  const art = new MeshStandardMaterial({ map: numerals(), roughness: 0.46 });
  const digits = [-1.97, 1.97].map((x) => {
    const digit = createDigit(art);
    digit.root.position.set(x, 0, 0.28);
    carrier.add(digit.root);
    return digit;
  });

  // Window.
  const bezel = rrect(W, H, 1.7);
  bezel.holes.push(rrectHole(8.3, 4.1, 0.6));
  const cover = new Part().add(plate(bezel, 0.5, 0.14, 24, 4), m.ivory);
  cover.add(plate(rrect(8.6, 4.4, 0.65), 0.08, 0.02, 14), m.glass, { p: [0, 0, -0.16] });
  layer(cover, 2.32, 6.4, 0.04, 0.38).children.forEach((c) => (c.receiveShadow = true));

  const screws = new Part();
  for (const x of [-1, 1])
    screws.merge(screw(m, 0.27, 1.5), { r: [PI / 2, x, 0], p: [x * (W / 2 - 0.72), 0, 0] });
  layer(screws, 2.56, 9.2, 0, 0.28);

  return {
    root,
    layers: layers.map((l) => l.group),
    setOpen: move,
    /** Turns the flaps. Between whole numbers a flap is part of the way down. */
    count(value: number) {
      const ones = value % 10;
      digits[1].set(ones);
      digits[0].set(Math.floor(value / 10) + Math.max(0, ones - 9));
    },
  } satisfies Device & { count(value: number): void };
}

/** Ten printed numerals in a row. */
function numerals() {
  const w = 320;
  const h = 316;
  return printed(w * 10, h, (ctx) => {
    ctx.fillStyle = palette.ink;
    ctx.fillRect(0, 0, w * 10, h);
    ctx.fillStyle = '#f1efe8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 330px 'Sofia Sans Condensed Variable', 'Arial Narrow', sans-serif`;
    const { actualBoundingBoxAscent: up } = ctx.measureText('0');
    for (let i = 0; i < 10; i++) ctx.fillText(String(i), (i + 0.5) * w, (h + up) / 2);
  });
}

/** One numeral: two fixed halves and the flap that falls between them. */
function createDigit(material: MeshStandardMaterial) {
  const root = new Group();
  const half = (top: boolean) => {
    const g = new PlaneGeometry(FLAP_W, FLAP_H);
    g.translate(0, (top ? 1 : -1) * (FLAP_H / 2 + GAP), 0);
    return g;
  };
  const show = (g: BufferGeometry, digit: number, top: boolean, flipped = false) => {
    const uv = g.attributes.uv as BufferAttribute;
    for (let i = 0; i < 4; i++) {
      const u = (digit + (i % 2 ? 0.98 : 0.02)) / 10;
      const upper = i < 2 !== flipped;
      uv.setXY(i, u, (top ? 0.5 : 0) + (upper ? 0.5 : 0));
    }
    uv.needsUpdate = true;
  };
  const add = (g: BufferGeometry, z: number, to: Group) => {
    const mesh = new Mesh(g, material);
    mesh.position.z = z;
    mesh.castShadow = mesh.receiveShadow = true;
    to.add(mesh);
    return g;
  };
  const upper = add(half(true), 0, root);
  const lower = add(half(false), 0, root);
  const flap = new Group();
  flap.position.z = 0.05;
  root.add(flap);
  const front = add(half(true), 0.012, flap);
  // The reverse of the flap carries the lower half of the next numeral.
  const reverse = half(true);
  reverse.setIndex([0, 1, 2, 2, 1, 3]);
  const normal = reverse.attributes.normal as BufferAttribute;
  for (let i = 0; i < 4; i++) normal.setXYZ(i, 0, 0, -1);
  add(reverse, -0.012, flap);

  return {
    root,
    set(value: number) {
      const now = Math.floor(value) % 10;
      const next = (now + 1) % 10;
      const fall = value - Math.floor(value);
      show(upper, next, true);
      show(lower, now, false);
      show(front, now, true);
      show(reverse, next, false, true);
      flap.rotation.x = fall * PI;
    },
  };
}
