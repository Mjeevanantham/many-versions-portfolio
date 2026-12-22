import {
  CanvasTexture,
  CatmullRomCurve3,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three';
import { box, circleHole, Part, plate, rod, rrect, rrectHole, seeded, turned } from './kit';
import { palette, type Materials } from './materials';
import { knob, screw } from './parts';

const PI = Math.PI;
const OUT: [number, number, number] = [PI / 2, 0, 0];
export const SCREEN = { w: 1024, h: 672 };

/** Small service display on a jointed arm. The screen faces +z. */
export function createMonitor(m: Materials) {
  const root = new Group();
  const head = new Group();
  const W = 14.4;
  const H = 8.9;
  const SX = -0.95;
  const SW = 9.6;
  const SH = 6.3;

  const shell = rrect(W, H, 0.9);
  shell.holes.push(rrectHole(SW + 0.7, SH + 0.7, 0.6, SX, 0.2));
  const body = new Part();
  body.add(plate(shell, 1.1, 0.26, 30, 12), m.ivory);
  body.add(plate(rrect(W - 0.5, H - 0.5, 0.8), 1.5, 0.35, 14, 4), m.petrol, { p: [0, 0, -1.15] });
  // Stepped surround leading down to the glass.
  const inner = rrect(SW + 0.86, SH + 0.86, 0.66);
  inner.holes.push(rrectHole(SW, SH, 0.42));
  body.add(plate(inner, 0.5, 0.12, 14, 3), m.dark, { p: [SX, 0.2, 0.1] });

  // Control column.
  const cx = W / 2 - 1.3;
  body.merge(knob(m, 0.62, 0.62), { r: [PI / 2, 0.7, 0], p: [cx, 2.35, 0.53] });
  body.merge(knob(m, 0.62, 0.62), { r: [PI / 2, -0.5, 0], p: [cx, 0.55, 0.53] });
  body.add(rod(0.17, 0.14, 0.05, 20), m.lamp, { r: OUT, p: [cx, -0.75, 0.52] });
  for (let i = 0; i < 6; i++)
    body.add(box(1.15, 0.1, 0.05, 0.02), m.dark, { p: [cx, -1.6 - i * 0.26, 0.54] });
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      body.merge(screw(m, 0.19, 0.4), {
        r: [PI / 2, x + y, 0],
        p: [x * (W / 2 - 0.52), y * (H / 2 - 0.5), 0.52],
      });
  head.add(body.build());

  const canvas = document.createElement('canvas');
  canvas.width = SCREEN.w;
  canvas.height = SCREEN.h;
  const ctx = canvas.getContext('2d')!;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  map.wrapT = RepeatWrapping;
  const geometry = new PlaneGeometry(SW, SH, 24, 16);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / (SW / 2);
    const v = p.getY(i) / (SH / 2);
    p.setZ(i, 0.16 * (1 - (u * u + v * v) / 2));
  }
  geometry.computeVertexNormals();
  const screen = new Mesh(
    geometry,
    new MeshStandardMaterial({
      color: '#000000',
      emissive: '#ffffff',
      emissiveMap: map,
      emissiveIntensity: 0.95,
      roughness: 0.16,
    }),
  );
  screen.position.set(SX, 0.2, 0);
  head.add(screen);
  root.add(head);

  // Arm: two links, clamp knobs and a cable.
  const arm = new Part();
  const link = (from: Vector3, to: Vector3) => {
    const d = to.clone().sub(from);
    const s = rrect(d.length() + 1.1, 1.1, 0.55);
    s.holes.push(rrectHole(d.length() - 1.6, 0.34, 0.17));
    s.holes.push(circleHole(0.2, -d.length() / 2, 0), circleHole(0.2, d.length() / 2, 0));
    for (const z of [-0.42, 0.42])
      arm.add(plate(s, 0.2, 0.05, 14), m.steel, {
        r: [0, 0, Math.atan2(d.y, d.x)],
        p: [(from.x + to.x) / 2, (from.y + to.y) / 2, from.z + z],
      });
  };
  const a = new Vector3(0, -2.6, -3.1);
  const b = new Vector3(4.4, -5.2, -3.1);
  const c = new Vector3(1.2, -8.1, -3.1);
  link(a, b);
  link(b, c);
  for (const v of [a, b, c]) {
    arm.add(rod(0.5, 1.3, 0.08, 32), m.dark, { r: OUT, p: [v.x, v.y, v.z - 0.65] });
    arm.merge(knob(m, 0.62, 0.5, 'dark'), { r: OUT, p: [v.x, v.y, v.z + 0.6] });
  }
  arm.add(rod(0.6, 1.2, 0.1, 32), m.steel, { r: OUT, p: [a.x, a.y, a.z + 0.4] });
  arm.add(box(3.8, 0.7, 3.4, 0.18, 4), m.petrol, { p: [c.x, -9.1, c.z] });
  arm.add(box(1.2, 0.9, 1.1, 0.12, 3), m.petrol, { p: [c.x, -8.5, c.z] });
  arm.add(
    turned(
      [
        [0, 0],
        [0.34, 0],
        [0.34, 0.12],
        [0, 0.12],
      ],
      24,
    ),
    m.chrome,
    { p: [c.x - 1.4, -8.76, c.z + 1.1] },
  );
  const lead = new CatmullRomCurve3(
    [
      [-3, -2.6, -2],
      [-3.8, -5.6, -3],
      [-3.1, -8.6, -2.6],
      [-5.6, -9.28, -0.6],
      [-10, -9.28, -1.8],
      [-17, -9.28, -3],
    ].map((q) => new Vector3(...q)),
  );
  arm.add(new TubeGeometry(lead, 90, 0.17, 10), m.rubber);
  root.add(arm.build());

  return {
    root,
    head,
    /** Draws one frame of a project's loop. Roll slides the picture, like an old set changing channel. */
    draw(project: number, time: number, roll = 0) {
      loops[project](ctx, time);
      map.offset.y = roll;
      map.needsUpdate = true;
    },
  };
}

const { w: CW, h: CH } = SCREEN;
const clear = (ctx: CanvasRenderingContext2D) => {
  ctx.fillStyle = '#dfe7ea';
  ctx.fillRect(0, 0, CW, CH);
};
const TAU = PI * 2;

/** Each loop shows the idea behind a project and never an interface. */
const loops: ((ctx: CanvasRenderingContext2D, t: number) => void)[] = [
  /** Separate knowledge graphs. Each agent walks its own group and never leaves it. */
  (ctx, t) => {
    clear(ctx);
    const random = seeded(4);
    const groups = [
      { x: 245, y: 215, r: 165, c: palette.board },
      { x: 640, y: 180, r: 130, c: palette.petrol },
      { x: 480, y: 480, r: 145, c: '#a3602f' },
      { x: 835, y: 430, r: 160, c: palette.board },
      { x: 160, y: 520, r: 105, c: palette.petrol },
    ];
    groups.forEach((g, k) => {
      const n = Math.round(g.r / 14);
      const nodes = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * TAU + random() * 0.5;
        const d = i === 0 ? 0 : g.r * (0.45 + random() * 0.33);
        return [
          g.x + Math.cos(a + Math.sin(t * 0.4 + i) * 0.06) * d,
          g.y + Math.sin(a + Math.cos(t * 0.5 + i) * 0.06) * d,
        ];
      });
      ctx.lineWidth = 7;
      ctx.strokeStyle = g.c;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r, 0, TAU);
      ctx.stroke();
      ctx.lineWidth = 3.5;
      const links: [number, number][] = [];
      for (let i = 1; i < n; i++) {
        links.push([0, i]);
        if (i % 2) links.push([i, (i % (n - 1)) + 1]);
      }
      for (const [i, j] of links) {
        ctx.beginPath();
        ctx.moveTo(nodes[i][0], nodes[i][1]);
        ctx.lineTo(nodes[j][0], nodes[j][1]);
        ctx.stroke();
      }
      ctx.fillStyle = g.c;
      nodes.forEach(([x, y], i) => {
        ctx.beginPath();
        ctx.arc(x, y, i ? 11 : 20, 0, TAU);
        ctx.fill();
      });
      // An agent looks up one fact at a time, linked to the last, then brings the answer home.
      const hops = [0, 1 + (k % 2), 2 + (k % 2), 3 + (k % 2), 0];
      const at = (t * 0.55 + k * 0.7) % (hops.length + 0.6);
      const hop = Math.min(hops.length - 2, Math.floor(at));
      const f = Math.min(1, at - hop);
      const e = f * f * (3 - 2 * f);
      ctx.strokeStyle = ctx.fillStyle = palette.signal;
      ctx.lineWidth = 7;
      hops.slice(1, hop + 1).forEach((n) => {
        ctx.beginPath();
        ctx.arc(nodes[n][0], nodes[n][1], 19, 0, TAU);
        ctx.stroke();
      });
      const [from, to] = [nodes[hops[hop]], nodes[hops[hop + 1]]];
      ctx.beginPath();
      ctx.arc(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e, 13, 0, TAU);
      ctx.fill();
    });
  },
  /** Scattered pieces are found and sorted into rows, then a trace runs along each row. */
  (ctx, t) => {
    clear(ctx);
    const random = seeded(9);
    const cols = 14;
    const rows = 5;
    const cycle = (t * 0.2) % 1.9;
    const left = 100;
    const right = left + (cols - 1) * 63;
    for (let row = 0; row < rows; row++) {
      const run = Math.min(1, Math.max(0, (cycle - 1 - row * 0.07) * 2.4));
      if (!run) continue;
      const y = 110 + row * 113;
      ctx.strokeStyle = palette.signal;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(left + (right - left) * run, y);
      ctx.stroke();
    }
    for (let i = 0; i < cols * rows; i++) {
      const row = i % rows;
      const size = 14 + row * 5;
      const sx = 60 + random() * (CW - 120);
      const sy = 60 + random() * (CH - 120);
      const ex = left + Math.floor(i / rows) * 63;
      const ey = 110 + row * 113;
      const f = Math.min(1, Math.max(0, cycle * 2 - (sx / CW) * 0.9));
      const e = f * f * (3 - 2 * f);
      ctx.fillStyle = e > 0.02 ? [palette.petrol, palette.board, '#a3602f'][row % 3] : '#93a4af';
      ctx.beginPath();
      ctx.arc(sx + (ex - sx) * e, sy + (ey - sy) * e, size, 0, TAU);
      ctx.fill();
    }
  },
  /** A call. One voice speaks, the other answers, and they take turns. */
  (ctx, t) => {
    clear(ctx);
    const bars = 30;
    const step = (CW - 120) / bars;
    [palette.petrol, palette.signal].forEach((color, voice) => {
      const y = voice ? 480 : 192;
      // Each voice holds the line for about two and a half seconds.
      const turn = Math.max(0, Math.sin((t * TAU) / 5 + (voice ? PI : 0)));
      const loud = Math.min(1, turn * 2.2);
      ctx.fillStyle = color;
      for (let i = 0; i < bars; i++) {
        const middle = Math.sin(((i + 0.5) / bars) * PI);
        const wave = Math.abs(
          Math.sin(i * 0.72 - t * 7) * 0.6 + Math.sin(i * 1.63 + t * 4.3) * 0.4,
        );
        const tall = 18 + 230 * wave * middle * loud;
        ctx.beginPath();
        ctx.roundRect(60 + i * step + 4, y - tall / 2, step - 9, tall, (step - 9) / 2);
        ctx.fill();
      }
    });
  },
];
