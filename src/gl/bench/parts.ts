import {
  CatmullRomCurve3,
  CylinderGeometry,
  Path,
  Shape,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { box, circleHole, Part, plate, rod, turned } from './kit';
import type { Materials } from './materials';

const PI = Math.PI;

/** Cross-head machine screw. Head on top, tip pointing down the y axis. */
export function screw(m: Materials, r = 0.3, length = 1.1, metal: keyof Materials = 'chrome') {
  const part = new Part();
  const h = r * 0.62;
  const face = new Shape();
  face.absarc(0, 0, r * 0.86, 0, PI * 2, false);
  const a = r * 0.13;
  const b = r * 0.56;
  const cross = new Path();
  cross.moveTo(-a, -b);
  for (const [x, y] of [
    [a, -b],
    [a, -a],
    [b, -a],
    [b, a],
    [a, a],
    [a, b],
    [-a, b],
    [-a, a],
    [-b, a],
    [-b, -a],
    [-a, -a],
    [-a, -b],
  ])
    cross.lineTo(x, y);
  face.holes.push(cross);
  part.add(plate(face, h * 0.55, h * 0.12, 14), m[metal], {
    r: [-PI / 2, 0, 0],
    p: [0, h * 0.75, 0],
  });
  part.add(
    turned(
      [
        [0, 0],
        [r, 0],
        [r, h * 0.35],
        [r * 0.97, h * 0.6],
        [r * 0.9, h * 0.85],
        [r * 0.78, h * 0.98],
        [r * 0.7, h * 0.72],
      ],
      28,
    ),
    m[metal],
  );
  part.add(rod(r * 0.7, h * 0.5, 0.01, 12), m.black);
  const sr = r * 0.48;
  const pitch = r * 0.24;
  const pts: [number, number][] = [[0, -length]];
  pts.push([sr * 0.6, -length]);
  for (let y = -length + pitch * 0.5; y < -pitch; y += pitch) {
    pts.push([sr * 0.8, y], [sr, y + pitch * 0.5]);
  }
  pts.push([sr * 0.8, 0]);
  part.add(turned(pts, 14), m[metal]);
  return part;
}

/** Fluted control knob, standing on y = 0. */
export function knob(m: Materials, r = 0.8, h = 0.9, body: keyof Materials = 'dark') {
  const part = new Part();
  const s = new Shape();
  const n = 20;
  for (let i = 0; i <= n * 6; i++) {
    const t = (i / (n * 6)) * PI * 2;
    const q = r * (0.965 + 0.035 * Math.tanh(3 * Math.cos(t * n)));
    if (i) s.lineTo(Math.cos(t) * q, Math.sin(t) * q);
    else s.moveTo(q, 0);
  }
  part.add(plate(s, h * 0.86, 0.05, 6), m[body], { r: [-PI / 2, 0, 0], p: [0, h * 0.53, 0] });
  part.add(rod(r * 1.12, h * 0.16, 0.03, 48), m[body]);
  part.add(
    turned(
      [
        [0, 0],
        [r * 0.8, 0],
        [r * 0.8, 0.05],
        [r * 0.74, 0.075],
        [r * 0.66, 0.05],
        [0, 0.035],
      ],
      48,
    ),
    m.steel,
    { p: [0, h * 0.95, 0] },
  );
  part.add(box(0.07, 0.05, r * 0.5, 0.02), m.ivory, { p: [0, h * 0.97 + 0.045, -r * 0.42] });
  return part;
}

/** Radial capacitor with a scored metal top. */
export function capacitor(m: Materials, r = 0.35, h = 1, sleeve: keyof Materials = 'sleeve') {
  return new Part()
    .add(
      turned(
        [
          [0, 0.02],
          [r * 0.9, 0.02],
          [r, 0.07],
          [r, h * 0.1],
          [r * 0.93, h * 0.14],
          [r * 0.93, h * 0.17],
          [r, h * 0.21],
          [r, h - 0.06],
          [r * 0.95, h - 0.01],
          [r * 0.84, h],
        ],
        28,
      ),
      m[sleeve],
    )
    .add(rod(r * 0.86, 0.04, 0.012, 28), m.lead, { p: [0, h - 0.035, 0] })
    .add(box(r * 1.3, 0.012, 0.03, 0.005, 1), m.dark, { p: [0, h + 0.004, 0] })
    .add(box(0.03, 0.012, r * 1.3, 0.005, 1), m.dark, { p: [0, h + 0.004, 0] });
}

/** Gull-wing chip lying on y = 0. */
export function chip(m: Materials, w = 1.6, d = 1, pins = 8, sides: 2 | 4 = 2) {
  const part = new Part();
  part.add(box(w, 0.2, d, 0.03), m.black, { p: [0, 0.16, 0] });
  part.add(rod(0.05, 0.012, 0.004, 12), m.rubber, {
    p: [-w / 2 + 0.16, 0.255, d / 2 - 0.16],
  });
  const row = (n: number, span: number, off: number, turn: number) => {
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1) - 0.5) * span;
      for (const side of [1, -1]) {
        const p: [number, number, number] = turn
          ? [side * (off + 0.07), 0.07, u]
          : [u, 0.07, side * (off + 0.07)];
        const size: [number, number, number] = turn ? [0.16, 0.13, 0.055] : [0.055, 0.13, 0.16];
        part.add(box(...size, 0.012, 1), m.lead, { p });
      }
    }
  };
  row(pins, w * 0.86, d / 2, 0);
  if (sides === 4) row(pins, d * 0.86, w / 2, 1);
  return part;
}

/** Axial resistor with colour bands, along x. */
export function resistor(m: Materials) {
  const part = new Part();
  part.add(rod(0.1, 0.5, 0.05, 14), m.ceramic, { r: [0, 0, PI / 2], p: [0.25, 0.14, 0] });
  (['copper', 'dark', 'tape'] as const).forEach((c, i) =>
    part.add(new CylinderGeometry(0.103, 0.103, 0.045, 14, 1, true), m[c], {
      r: [0, 0, PI / 2],
      p: [-0.12 + i * 0.11, 0.14, 0],
    }),
  );
  part.add(new CylinderGeometry(0.02, 0.02, 0.86, 6), m.lead, {
    r: [0, 0, PI / 2],
    p: [0, 0.14, 0],
  });
  return part;
}

/** Compression spring along y. */
export function spring(m: Materials, r = 0.4, h = 1.8, turns = 7, wire = 0.055) {
  const pts: Vector3[] = [];
  const n = turns * 14;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * turns * PI * 2;
    const y = h * (0.04 + 0.92 * (t * t * (3 - 2 * t) * 0.35 + t * 0.65));
    pts.push(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  return new Part().add(new TubeGeometry(new CatmullRomCurve3(pts), n * 2, wire, 7), m.chrome);
}

/** Spur gear lying on y = 0. */
export function gear(m: Materials, teeth = 24, r = 1, h = 0.24, metal: keyof Materials = 'brass') {
  const s = new Shape();
  const root = r * (1 - 2.1 / teeth);
  for (let i = 0; i < teeth; i++) {
    const at = (f: number) => ((i + f) / teeth) * PI * 2;
    for (const [f, q] of [
      [0, root],
      [0.22, root],
      [0.36, r],
      [0.62, r],
      [0.76, root],
    ]) {
      const x = Math.cos(at(f)) * q;
      const y = Math.sin(at(f)) * q;
      if (i || f) s.lineTo(x, y);
      else s.moveTo(x, y);
    }
  }
  s.holes.push(circleHole(r * 0.12, 0, 0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    s.holes.push(circleHole(r * 0.17, Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52));
  }
  return new Part()
    .add(plate(s, h, 0.025, 10, 1), m[metal], { r: [-PI / 2, 0, 0], p: [0, h / 2, 0] })
    .add(
      turned(
        [
          [r * 0.12, 0],
          [r * 0.24, 0],
          [r * 0.24, h * 1.7],
          [r * 0.22, h * 1.8],
          [r * 0.12, h * 1.8],
        ],
        24,
      ),
      m[metal],
    );
}

/** Spool of enamelled copper wire, standing on y = 0. */
export function spool(m: Materials, r = 1.7, h = 2) {
  const part = new Part();
  const flange: [number, number][] = [
    [0.42, 0],
    [r - 0.05, 0],
    [r, 0.05],
    [r, 0.17],
    [r - 0.05, 0.22],
    [0.62, 0.22],
    [0.58, 0.12],
    [0.42, 0.12],
  ];
  part.add(turned(flange, 56), m.ivory, { p: [0, 0, 0] });
  part.add(turned(flange, 56), m.ivory, { p: [0, h - 0.22, 0] });
  const wind: [number, number][] = [];
  const n = 17;
  for (let i = 0; i < n; i++)
    for (const f of [0, 0.25, 0.5, 0.75]) {
      const y = 0.22 + ((i + f) / n) * (h - 0.44);
      wind.push([r * 0.84 + Math.sin(f * PI) * 0.045, y]);
    }
  part.add(turned(wind, 56), m.copper);
  part.add(rod(0.42, h * 0.93, 0.02, 24), m.black);
  return part;
}

/** Precision screwdriver lying along x, handle at the left. */
export function driver(m: Materials, handle: keyof Materials = 'petrol') {
  const part = new Part();
  const lay = { r: [0, 0, -PI / 2] as [number, number, number] };
  const s = new Shape();
  for (let i = 0; i <= 72; i++) {
    const t = (i / 72) * PI * 2;
    const q = 0.5 + 0.045 * Math.cos(t * 6);
    if (i) s.lineTo(Math.cos(t) * q, Math.sin(t) * q);
    else s.moveTo(q, 0);
  }
  part.add(plate(s, 3.4, 0.12, 6, 3), m[handle], { r: [0, PI / 2, 0], p: [-2.6, 0, 0] });
  part.add(
    turned(
      [
        [0, 0],
        [0.3, 0],
        [0.4, 0.05],
        [0.42, 0.3],
        [0.34, 0.4],
        [0.34, 0.55],
        [0, 0.55],
      ],
      32,
    ),
    m.steel,
    { ...lay, p: [-4.85, 0, 0] },
  );
  part.add(
    turned(
      [
        [0.46, 0],
        [0.47, 0.12],
        [0.36, 0.3],
        [0.33, 0.7],
        [0.2, 0.86],
        [0.13, 0.95],
        [0, 0.95],
      ],
      32,
    ),
    m.dark,
    { ...lay, p: [-0.92, 0, 0] },
  );
  part.add(rod(0.12, 4, 0.02, 16), m.chrome, { ...lay, p: [0, 0, 0] });
  part.add(new CylinderGeometry(0.02, 0.13, 0.5, 4), m.chrome, { ...lay, p: [4.2, 0, 0] });
  return part;
}

/** Fine-point tweezers lying along x. */
export function tweezers(m: Materials) {
  const part = new Part();
  for (const side of [1, -1]) {
    const arm = new Shape();
    arm.moveTo(-3.6, 0);
    arm.bezierCurveTo(-2, side * 0.12, -1.4, side * 0.62, 0, side * 0.56);
    arm.bezierCurveTo(1.6, side * 0.5, 2.6, side * 0.16, 3.7, side * 0.05);
    arm.lineTo(3.7, side * 0.02);
    arm.bezierCurveTo(2.5, side * 0.07, 1.5, side * 0.34, 0, side * 0.44);
    arm.bezierCurveTo(-1.3, side * 0.5, -2, side * 0.02, -3.6, 0);
    part.add(plate(arm, 0.5, 0.012, 20, 1), m.steel, { r: [-PI / 2, 0, 0], p: [0, 0.25, 0] });
  }
  part.add(box(1, 0.52, 0.16, 0.05), m.steel, { p: [-3.4, 0.25, 0] });
  return part;
}

/** Dry cell lying along x. */
export function cell(m: Materials) {
  const lay = { r: [0, 0, -PI / 2] as [number, number, number] };
  return new Part()
    .add(rod(0.52, 2.3, 0.05, 32), m.petrol, { ...lay, p: [-1.55, 0.52, 0] })
    .add(rod(0.52, 0.72, 0.05, 32), m.copper, { ...lay, p: [0.77, 0.52, 0] })
    .add(rod(0.17, 0.16, 0.03, 20), m.chrome, { ...lay, p: [1.48, 0.52, 0] });
}

/** Coil of hook-up wire resting on y = 0. */
export function coil(m: Materials, r = 1.2, colour: keyof Materials = 'tape') {
  const part = new Part();
  for (let i = 0; i < 7; i++) {
    part.add(new TorusGeometry(r + Math.sin(i * 2.4) * 0.09, 0.075, 8, 60), m[colour], {
      r: [PI / 2 + Math.sin(i * 1.7) * 0.05, Math.cos(i * 2.1) * 0.05, 0],
      p: [Math.sin(i * 3.1) * 0.07, 0.09 + i * 0.075, Math.cos(i * 2.7) * 0.07],
    });
  }
  return part.add(box(0.26, 0.72, 0.62, 0.06), m.ivory, { p: [r, 0.33, 0] });
}
