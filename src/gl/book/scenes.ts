import { Group, type Material, SphereGeometry, TorusGeometry } from 'three';
import { box, rod } from '../bench/kit';
import { card, disc, piece, type Point, round, Sheet } from './fold';

const INK = '#1d2b57';
const RED = '#cf2b40';
const WHITE = '#fbfcfb';
const GOLD = '#f6ab2f';
const LEAF = '#3d9a63';
const MINT = '#8ccfbe';
const SKY = '#a9d8ea';
const PINK = '#f2a3a8';
const BLUE = '#3f78cf';
const GREY = '#c4ccd8';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** Progress of one step when several follow each other. */
const part = (t: number, from: number, to: number) => {
  const v = clamp((t - from) / (to - from));
  return v * v * (3 - 2 * v);
};
/** Springs past its size and settles, like a paper tab snapping open. */
const pop = (t: number) => (t <= 0 ? 0.001 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2);

export interface Scene {
  sheets: Sheet[];
  /** `t` runs from 0, the problem, to 1, the problem solved. */
  play(t: number, time: number): void;
}

const tick: Point[] = [
  [-0.42, 0.02],
  [-0.26, 0.18],
  [-0.1, 0.02],
  [0.28, 0.4],
  [0.44, 0.24],
  [-0.1, -0.32],
];
const grow = (points: Point[], s: number, x = 0, y = 0): Point[] =>
  points.map(([a, b]) => [a * s + x, b * s + y]);

function person(material: Material, shirt: string, skin = '#8f5c3d', legs = INK) {
  return piece(material, (p) => {
    p.add(card(round(0.2, 0.62, 0.08, -0.14, 0.31)), legs);
    p.add(card(round(0.2, 0.62, 0.08, 0.14, 0.31)), legs);
    p.add(card(round(0.72, 0.92, 0.26, 0, 0.98)), shirt, { p: [0, 0, 0.03] });
    p.add(card(disc(0.29, 0, 1.72)), skin, { p: [0, 0, 0.05] });
    p.add(card(disc(0.3, 0, 1.76).filter(([, y]) => y > 1.76)), '#221a1e', { p: [0, 0, 0.09] });
  });
}
const cloud = (x: number, y: number, s: number): Point[] =>
  Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    const r = 1 + 0.16 * Math.abs(Math.sin(a * 2.5));
    return [x + Math.cos(a) * r * s * 1.5, y + Math.max(-0.35, Math.sin(a) * r * 0.75) * s];
  });
const tree = (sheet: Sheet, x: number, s: number, tone = LEAF) =>
  sheet
    .cut(round(0.16 * s, 1.1 * s, 0.04, x, 0.55 * s), '#7a4a34')
    .cut(disc(0.72 * s, x, 1.55 * s), tone, 0.06);

/** 4. The shop opens: the shutter goes up and customers walk in. */
function shop(m: Material): Scene {
  const back = new Sheet('stand', -3.3);
  const tones = [MINT, SKY, '#c9e6df', PINK, SKY, MINT, '#c9e6df', SKY];
  [3.4, 4.6, 3.9, 5.1, 4.2, 5.3, 3.7, 4.4].forEach((h, i) => {
    const x = -5.25 + i * 1.5;
    back.cut(round(1.46, h, 0.04, x, h / 2), tones[i], (i % 2) * 0.09);
    for (let a = 0; a < 2; a++)
      for (let b = 0; b < Math.floor(h - 1); b++)
        back.cut(
          round(0.36, 0.46, 0.04, x - 0.32 + a * 0.64, h - 0.7 - b),
          WHITE,
          0.1 + (i % 2) * 0.09,
        );
  });
  const trees = new Sheet('stand', -1.7);
  tree(trees, -4.6, 1.25);
  tree(trees, -3.6, 0.9, '#5bb07c');
  tree(trees, 4.5, 1.2, '#5bb07c');
  tree(trees, 3.5, 0.95);

  const front = new Sheet('box');
  front.cut(round(12.4, 0.02, 0.004), WHITE);
  for (const s of [-1, 1]) {
    // Walls, the dark inside with stock on its shelves, and the awning.
    front.put(box(1.1, 3, 1.7, 0.02), WHITE, { p: [s * 2.05, 1.5, -0.2] });
    front.put(box(2.6, 0.7, 1.7, 0.02), WHITE, { p: [s * 1.3, 2.65, -0.2] });
    front.put(box(1.5, 2.3, 0.1), INK, { p: [s * 0.75, 1.15, -0.7] });
    for (let row = 0; row < 3; row++) {
      front.put(box(1.4, 0.06, 0.4), '#d89a5a', { p: [s * 0.78, 0.55 + row * 0.62, -0.5] });
      for (let k = 0; k < 4; k++)
        front.put(
          box(0.22, 0.26 + ((k + row) % 3) * 0.06, 0.2, 0.03),
          [GOLD, RED, MINT, BLUE][(k + row) % 4],
          {
            p: [s * (0.26 + k * 0.33), 0.74 + row * 0.62, -0.45],
          },
        );
    }
    for (let k = 0; k < 5; k++)
      front.put(box(0.56, 0.06, 1.15), k % 2 ? WHITE : RED, {
        p: [s * (0.28 + k * 0.56), 2.42, 1.12],
        r: [0.38, 0, 0],
      });
    front.put(box(2.8, 0.14, 1.9), RED, { p: [s * 1.4, 3.06, -0.2] });
    front.put(box(1.9, 0.72, 0.12, 0.04), INK, { p: [s * 0.95, 3.5, 0.5] });
    front.put(box(5.9, 0.03, 1.5), GREY, { p: [s * 3, 0.03, 2.1] });
    front.put(box(1.1, 1, 0.8), '#d89a5a', { p: [s * 3.4, 0.5, 0.2] });
    for (let k = 0; k < 5; k++)
      front.put(new SphereGeometry(0.19, 10, 8), s > 0 ? GOLD : RED, {
        p: [s * (3.05 + k * 0.18), 1.08, 0.2 + ((k % 2) - 0.5) * 0.3],
      });
  }
  const shutters = [-1, 1].map((s) => {
    const mesh = piece(m, (p) => {
      for (let k = 0; k < 10; k++)
        p.add(box(1.5, 0.2, 0.1, 0.03), k % 2 ? GREY : '#aab4c4', { p: [0, -0.11 - k * 0.225, 0] });
    });
    mesh.position.set(s * 0.75, 2.3, 0.66);
    (s < 0 ? front.left : front.right).add(mesh);
    return mesh;
  });
  const lamps = [-1, 1].map((s) => {
    const mesh = piece(m, (p) => {
      for (let k = 0; k < 4; k++) p.add(card(disc(0.12, 0.35 + k * 0.4)), GOLD);
    });
    mesh.scale.x = s;
    mesh.position.set(0, 3.5, 0.62);
    (s < 0 ? front.left : front.right).add(mesh);
    return mesh;
  });
  const people = (
    [
      [-5.4, RED, 0.75],
      [-4.2, GOLD, 0.5],
      [4.3, BLUE, 0.7],
      [5.5, LEAF, 0.35],
      [-3, PINK, 0.95],
    ] as const
  ).map(([x, shirt, z], i) => {
    const mesh = person(m, shirt, i % 2 ? '#a9714d' : '#7d4e34');
    (x < 0 ? front.left : front.right).add(mesh);
    return { mesh, x, z: z + 1.4 };
  });
  [back, trees, front].forEach((s) => s.build(m));
  return {
    sheets: [back, trees, front],
    play(t, time) {
      const up = part(t, 0.08, 0.5);
      shutters.forEach((s) => (s.scale.y = 1 - up * 0.9));
      const lit = 0.001 + part(t, 0.4, 0.55);
      lamps.forEach((l, i) => l.scale.set(i ? lit : -lit, lit, lit));
      people.forEach(({ mesh, x, z }, i) => {
        const go = part(t, 0.35 + i * 0.07, 0.75 + i * 0.05);
        const to = Math.sign(x) * (0.45 + (i % 3) * 0.62);
        mesh.position.set(x + (to - x) * go, Math.abs(Math.sin(go * 14)) * 0.12, z);
        mesh.rotation.z = Math.sin(time * 1.6 + i * 2) * 0.03;
      });
    },
  };
}

/** 1. Questions pile up around a phone, and each gets an answer. */
function support(m: Material): Scene {
  const back = new Sheet('stand', -3.2);
  back.cut(
    disc(4.6, 0, 1.1, 60).map(([x, y]) => [x * 1.18, Math.max(0, y)] as Point),
    PINK,
  );
  back.cut(
    disc(3.6, 0, 1.1, 60).map(([x, y]) => [x * 1.18, Math.max(0, y)] as Point),
    '#f8c6c8',
    0.08,
  );
  back.cut(cloud(-4.2, 4.3, 0.62), WHITE, 0.16).cut(cloud(4.1, 4.9, 0.7), WHITE, 0.16);
  const phone = new Sheet('stand', -1.3);
  phone
    .cut(round(3.7, 5.9, 0.5, 0, 2.9), INK, 0, 0.26)
    .cut(round(3.3, 5.1, 0.24, 0, 2.95), WHITE, 0.16)
    .cut(round(3.3, 0.7, 0.2, 0, 5.15), RED, 0.2)
    .cut(round(0.9, 0.1, 0.05, 0, 5.66), '#4a5a8c', 0.16)
    .cut(disc(0.2, -1.2, 5.15), WHITE, 0.24);
  const bubble = (side: 1 | -1, tone: string, w: number) =>
    piece(m, (p) => {
      p.add(card(round(w, 0.8, 0.28), 0.12), tone);
      const tail: Point[] = [
        [side * (w / 2 - 0.5), -0.36],
        [side * (w / 2 - 0.12), -0.36],
        [side * (w / 2 + 0.06), -0.68],
      ];
      p.add(card(side > 0 ? tail : tail.reverse(), 0.12), tone);
      if (side < 0) {
        // A question: a hook and a dot.
        p.add(new TorusGeometry(0.15, 0.055, 6, 14, 4.2), WHITE, {
          p: [0, 0.11, 0.08],
          r: [0, 0, -1.3],
        });
        p.add(box(0.1, 0.16, 0.08), WHITE, { p: [0.01, -0.09, 0.08] });
        p.add(card(disc(0.07, 0, -0.26)), WHITE, { p: [0, 0, 0.08] });
      } else {
        p.add(card(grow(tick, 0.62, -w / 2 + 0.52)), WHITE, { p: [0, 0, 0.08] });
        p.add(card(round(w - 1.3, 0.1, 0.05, 0.36, 0.13)), WHITE, { p: [0, 0, 0.06] });
        p.add(card(round(w - 1.6, 0.1, 0.05, 0.2, -0.13)), WHITE, { p: [0, 0, 0.06] });
      }
    });
  const rows = [4.25, 2.95, 1.65].map((y, i) => {
    const ask = bubble(-1, RED, 1.5);
    const reply = bubble(1, LEAF, 2.3);
    ask.position.set(-1.75, y, 0.5);
    reply.position.set(1.95, y - 0.5, 0.62);
    phone.left.add(ask);
    phone.right.add(reply);
    return { ask, reply, i };
  });
  const front = new Sheet('box');
  front.cut(round(12.4, 0.02, 0.004), WHITE);
  // Different kinds of business: a sofa, a suitcase and a stack of coins.
  front
    .put(box(2.2, 0.55, 1, 0.12), BLUE, { p: [4.4, 0.42, 1] })
    .put(box(2.2, 0.9, 0.35, 0.12), BLUE, { p: [4.4, 0.9, 0.62] })
    .put(box(0.35, 0.8, 1.05, 0.12), '#2f62b4', { p: [3.3, 0.6, 1] })
    .put(box(0.35, 0.8, 1.05, 0.12), '#2f62b4', { p: [5.5, 0.6, 1] })
    .put(box(0.6, 0.5, 0.2, 0.08), GOLD, { p: [3.9, 0.95, 0.95], r: [-0.2, 0, 0.1] })
    .put(box(1.5, 1.15, 0.6, 0.14), GOLD, { p: [-5, 0.66, 0.6] })
    .put(box(0.12, 1.2, 0.64), '#d07f13', { p: [-5.4, 0.66, 0.6] })
    .put(box(0.12, 1.2, 0.64), '#d07f13', { p: [-4.6, 0.66, 0.6] })
    .put(new TorusGeometry(0.22, 0.05, 6, 14, Math.PI), '#8a4d0a', { p: [-5, 1.24, 0.6] });
  for (let k = 0; k < 7; k++)
    front.put(rod(0.36, 0.13, 0.03, 20), k % 2 ? GOLD : '#ffc65c', {
      p: [2.35 + Math.sin(k * 2) * 0.04, 0.03 + k * 0.13, 2.2],
    });
  const people = [
    [-3.6, GOLD],
    [-2.6, MINT],
    [-1.7, BLUE],
  ].map(([x, shirt], i) => {
    const mesh = person(m, shirt as string, i % 2 ? '#a9714d' : '#7d4e34');
    mesh.position.set(x as number, 0.03, 2 - i * 0.3);
    front.left.add(mesh);
    return mesh;
  });
  [back, phone, front].forEach((s) => s.build(m));
  return {
    sheets: [back, phone, front],
    play(t, time) {
      rows.forEach(({ ask, reply, i }) => {
        ask.scale.setScalar(pop(part(t, 0.02 + i * 0.05, 0.14 + i * 0.05)));
        reply.scale.setScalar(pop(part(t, 0.32 + i * 0.17, 0.46 + i * 0.17)));
        ask.position.y = 4.25 - i * 1.3 + Math.sin(time * 1.4 + i) * 0.04;
        const happy = part(t, 0.4 + i * 0.17, 0.5 + i * 0.17);
        people[i].position.y = 0.03 + Math.abs(Math.sin(happy * Math.PI * 2)) * 0.5;
        people[i].rotation.z = Math.sin(time * 1.5 + i) * 0.03;
      });
    },
  };
}

/** 2. A magnifying glass finds the AI tools an office uses, then a thread traces how they connect. */
function office(m: Material): Scene {
  const back = new Sheet('stand', -3.4);
  back.cut(
    disc(5.4, 0, 0, 60).map(([x, y]) => [x, Math.max(0, y)] as Point),
    '#cfe6f4',
  );
  back.cut(cloud(-3.6, 4, 0.7), WHITE, 0.1).cut(cloud(3.5, 4.5, 0.55), WHITE, 0.1);
  const tower = new Sheet('stand', -1.6);
  tower
    .cut(round(8.6, 5, 0.12, 0, 2.5), BLUE, 0, 0.3)
    .cut(round(9, 0.34, 0.08, 0, 5.05), INK, 0.04, 0.4);
  tower.cut(round(8.8, 0.7, 0.02, 0, 0.35), INK, 0.04, 0.34);
  const rooms: { x: number; y: number; tool: boolean }[] = [];
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < 6; k++) {
      const x = -3.45 + k * 1.38;
      const y = 4.2 - row * 1.32;
      rooms.push({ x, y, tool: [0, 3, 5, 7, 10, 12, 14, 17].includes(row * 6 + k) });
      tower
        .cut(round(1.1, 1, 0.08, x, y), WHITE, 0.17)
        .cut(round(0.94, 0.84, 0.05, x, y), '#26407e', 0.19);
    }
  /** A small robot face stands for any AI tool. */
  const found = rooms
    .filter((r) => r.tool)
    .map(({ x, y }) => {
      const mesh = piece(m, (p) => {
        p.add(card(round(0.98, 0.88, 0.06), 0.06), GOLD);
        p.add(card(round(0.56, 0.42, 0.12, 0, -0.06)), WHITE, { p: [0, 0, 0.06] });
        p.add(card(disc(0.06, -0.13, -0.03)), INK, { p: [0, 0, 0.11] });
        p.add(card(disc(0.06, 0.13, -0.03)), INK, { p: [0, 0, 0.11] });
        p.add(card(round(0.05, 0.16, 0.02, 0, 0.22)), WHITE, { p: [0, 0, 0.06] });
        p.add(card(disc(0.06, 0, 0.33)), RED, { p: [0, 0, 0.06] });
      });
      mesh.position.set(x, y, 0.25);
      (x < 0 ? tower.left : tower.right).add(mesh);
      return { mesh, x };
    });
  // The trace. Each length stays on its own half, so the page can still fold.
  const at = (k: number, row: number): Point => [-3.45 + k * 1.38, 4.2 - row * 1.32];
  const trace = (
    [
      [at(0, 0), at(1, 1)],
      [at(0, 2), at(1, 1)],
      [at(2, 2), at(1, 1)],
      [at(1, 1), [0, at(0, 1)[1]]],
      [[0, at(0, 1)[1]], at(4, 1)],
      [at(3, 0), at(4, 1)],
      [at(4, 1), at(5, 0)],
      [at(4, 1), at(5, 2)],
    ] as [Point, Point][]
  ).map(([from, to]) => {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const mesh = piece(m, (p) => p.add(box(1, 0.1, 0.08, 0.02), RED, { p: [0.5, 0, 0] }));
    mesh.position.set(from[0], from[1], 0.24);
    mesh.rotation.z = Math.atan2(dy, dx);
    (from[0] + to[0] < 0 ? tower.left : tower.right).add(mesh);
    return { mesh, length: Math.hypot(dx, dy) };
  });
  const front = new Sheet('box');
  front.cut(round(12.4, 0.02, 0.004), WHITE);
  for (const s of [-1, 1]) {
    front.put(box(5.9, 0.03, 2.4), '#b9ddc4', { p: [s * 3, 0.03, 1.6] });
    front.put(box(1.1, 0.04, 3), GREY, { p: [s * 0.55, 0.04, 1.4] });
    for (let k = 0; k < 3; k++) {
      front.put(new SphereGeometry(0.46, 10, 8), k % 2 ? LEAF : '#5bb07c', {
        p: [s * (2 + k * 1.5), 0.3, 0.35 + (k % 2) * 0.3],
        s: [1.2, 0.9, 0.9],
      });
    }
  }
  const glass = piece(m, (p) => {
    p.add(new TorusGeometry(0.95, 0.13, 10, 36), RED);
    p.add(rod(0.13, 1.7, 0.04, 12), RED, { p: [0.72, -0.72, 0], r: [0, 0, Math.PI + 0.78] });
    p.add(rod(0.18, 1.1, 0.05, 12), INK, { p: [1.15, -1.15, 0], r: [0, 0, Math.PI + 0.78] });
  });
  front.right.add(glass);
  const people = [-4.6, 4.9].map((x, i) => {
    const mesh = person(m, i ? GOLD : RED);
    mesh.position.set(x, 0.03, 2);
    (x < 0 ? front.left : front.right).add(mesh);
    return mesh;
  });
  [back, tower, front].forEach((s) => s.build(m));
  return {
    sheets: [back, tower, front],
    play(t, time) {
      const sweep = part(t, 0.08, 0.68);
      const x = -4.1 + sweep * 8.6;
      glass.position.set(x, 2.9 + Math.sin(sweep * Math.PI * 3) * 1.1, 0.7);
      glass.rotation.z = Math.sin(time) * 0.03;
      glass.scale.setScalar(pop(part(t, 0, 0.12)));
      found.forEach(({ mesh, x: at }) => mesh.scale.setScalar(pop(clamp((x - at + 0.6) / 0.9))));
      trace.forEach(({ mesh, length }, i) => {
        mesh.scale.x = Math.max(0.001, part(t, 0.66 + i * 0.03, 0.74 + i * 0.03) * length);
      });
      people.forEach((p, i) => (p.rotation.z = Math.sin(time * 1.5 + i * 2) * 0.03));
    },
  };
}

/** 3. Customers have gone cold and blue. The voice agent calls each one, and they warm up. */
function voice(m: Material): Scene {
  const back = new Sheet('stand', -3.3);
  back.cut(
    disc(5.3, 0, 0, 60).map(([x, y]) => [x, Math.max(0, y)] as Point),
    '#ffd98a',
  );
  back.cut(
    disc(4.2, 0, 0, 60).map(([x, y]) => [x, Math.max(0, y)] as Point),
    '#ffe9b8',
    0.08,
  );
  back.cut(cloud(-4.5, 4.4, 0.55), WHITE, 0.16).cut(cloud(4.6, 4.7, 0.6), WHITE, 0.16);

  // The agent: a robot in a headset, with a voice that shows on its chest.
  const agent = new Sheet('stand', -1.7);
  agent
    .cut(round(3.5, 2.5, 0.5, 0, 1.25), BLUE, 0, 0.3)
    .cut(round(2.7, 1.3, 0.25, 0, 1.4), INK, 0.17)
    .cut(round(0.8, 0.6, 0.1, 0, 2.6), GREY, 0, 0.2)
    .cut(round(3, 2.1, 0.6, 0, 3.75), WHITE, 0.02, 0.34)
    .cut(round(2.3, 1.25, 0.4, 0, 3.75), INK, 0.2)
    .cut(disc(0.2, -0.55, 3.85), '#ffe9a6', 0.26)
    .cut(disc(0.2, 0.55, 3.85), '#ffe9a6', 0.26)
    .cut(
      Array.from({ length: 24 }, (_, i): Point => {
        const a = Math.PI + (i % 12) * (Math.PI / 11);
        return i < 12
          ? [Math.cos(a) * 0.36, 3.55 + Math.sin(a) * 0.2]
          : [-Math.cos(a) * 0.36, 3.55 + Math.sin(a) * 0.09];
      }),
      '#ffe9a6',
      0.26,
    )
    .cut(
      Array.from({ length: 48 }, (_, i): Point => {
        const a = (i % 24) * (Math.PI / 23);
        return i < 24
          ? [Math.cos(a) * 1.86, 3.9 + Math.sin(a) * 1.46]
          : [-Math.cos(a) * 1.64, 3.9 + Math.sin(a) * 1.24];
      }),
      RED,
      0.1,
      0.2,
    );
  for (const x of [-1.72, 1.72]) agent.cut(round(0.62, 1.15, 0.26, x, 3.75), RED, 0.1, 0.4);
  const bars = Array.from({ length: 12 }, (_, i) => {
    const x = (i - 5.5) * 0.2;
    const mesh = piece(m, (p) => p.add(card(round(0.11, 1, 0.05)), MINT));
    mesh.position.set(x, 1.4, 0.24);
    (x < 0 ? agent.left : agent.right).add(mesh);
    return mesh;
  });

  const front = new Sheet('box');
  front.cut(round(12.4, 0.02, 0.004), WHITE);
  for (const s of [-1, 1]) front.put(box(5.9, 0.03, 3.4), '#b9ddc4', { p: [s * 3, 0.03, 1.7] });
  const customers = (
    [
      [-2.5, 1.2, RED],
      [2.5, 1.2, LEAF],
      [-4.7, 1.9, GOLD],
      [4.7, 1.9, BLUE],
    ] as const
  ).map(([x, z, shirt], i) => {
    const spot = new Group();
    spot.position.set(x, 0.05, z);
    spot.scale.setScalar(1.22);
    const cold = person(m, '#a9bfd6', '#c3d3e2', '#8fa8c2');
    const warm = person(m, shirt, i % 2 ? '#a9714d' : '#7d4e34');
    // A desk telephone on a stool, with a handset that jumps when it rings.
    const side = x < 0 ? 0.95 : -0.95;
    const phone = piece(m, (p) => {
      p.add(rod(0.34, 0.7, 0.03, 20), '#d89a5a', { p: [side, 0, 0.35] });
      p.add(box(0.78, 0.26, 0.56, 0.08), INK, { p: [side, 0.83, 0.35] });
      p.add(rod(0.17, 0.05, 0.01, 20), WHITE, { p: [side, 0.85, 0.63], r: [Math.PI / 2, 0, 0] });
    });
    const handset = piece(m, (p) => {
      p.add(box(0.74, 0.13, 0.16, 0.05), RED);
      for (const e of [-1, 1]) p.add(box(0.2, 0.22, 0.24, 0.06), RED, { p: [e * 0.3, -0.07, 0] });
    });
    const waves = [0, 1, 2].map((k) => {
      const wave = piece(m, (p) =>
        p.add(new TorusGeometry(0.24 + k * 0.17, 0.04, 6, 16, 1.7), RED, {
          r: [0, 0, Math.PI / 2 - 0.85],
        }),
      );
      wave.position.set(side, 1.28, 0.35);
      return wave;
    });
    spot.add(cold, warm, phone, handset, ...waves);
    (x < 0 ? front.left : front.right).add(spot);
    return { cold, warm, handset, waves, side, i };
  });
  [back, agent, front].forEach((s) => s.build(m));
  return {
    sheets: [back, agent, front],
    play(t, time) {
      const talk = 0.25 + 0.75 * part(t, 0.05, 0.2);
      bars.forEach((bar, i) => {
        const wave = Math.abs(Math.sin(time * 5 + i * 0.9) * Math.sin(time * 2.3 + i * 0.4));
        bar.scale.y = 0.12 + wave * 0.85 * talk;
      });
      customers.forEach(({ cold, warm, handset, waves, side, i }) => {
        const at = 0.1 + i * 0.17;
        const ring = part(t, at, at + 0.05) * (1 - part(t, at + 0.12, at + 0.17));
        const up = part(t, at + 0.12, at + 0.22);
        const turn = Math.cos(part(t, at + 0.15, at + 0.27) * Math.PI);
        cold.visible = turn > 0;
        warm.visible = !cold.visible;
        cold.scale.x = warm.scale.x = Math.max(0.02, Math.abs(turn));
        // Shivers until the call comes.
        cold.position.x = Math.sin(time * 34 + i) * 0.012;
        warm.rotation.z = Math.sin(time * 1.6 + i * 2) * 0.03;
        warm.position.y = Math.abs(Math.sin(part(t, at + 0.24, at + 0.38) * Math.PI)) * 0.4;
        // From the telephone to the ear.
        const ear = side > 0 ? 0.25 : -0.25;
        handset.position.set(
          side + (ear - side) * up,
          1.08 + 0.7 * up + Math.abs(Math.sin(time * 22)) * 0.1 * ring + warm.position.y * up,
          0.35 - 0.12 * up,
        );
        handset.rotation.z = (side > 0 ? 1.35 : -1.35) * up + Math.sin(time * 40) * 0.1 * ring;
        handset.scale.setScalar(1 - 0.2 * up);
        waves.forEach((w, k) =>
          w.scale.setScalar(Math.max(0.001, ring * (0.8 + 0.25 * Math.sin(time * 12 - k)))),
        );
      });
    },
  };
}

/** One scene for each problem in `src/me/problems.ts`, in the same order. */
export const createScenes = (m: Material): Scene[] => [support(m), office(m), voice(m), shop(m)];
