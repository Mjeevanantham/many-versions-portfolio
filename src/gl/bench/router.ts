import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
} from 'three';
import { createDevice, type Device } from './device';
import { box, circleHole, Part, plate, rod, rrect, rrectHole, turned } from './kit';
import { boardArt, palette, printed, type Materials } from './materials';
import { capacitor, chip, knob, resistor, screw } from './parts';
import { createRoute } from './route';

const PI = Math.PI;
const W = 10;
const H = 6.4;
const KNOBS = [-3.45, -1.15, 1.15, 3.45];
const JACKS = [-3.75, -2.6, -1.45, -0.3, 0.85];
const KNOB_Y = 1.15;
const JACK_Y = -1.65;
/** Turns a part modelled on y = 0 so that it stands out of a z-facing board. */
const OUT: [number, number, number] = [PI / 2, 0, 0];

/**
 * The first device: a box that shows how an agent works. Requests enter at the front, a small
 * model plans on the main board, the chips beside it are its tools. The front faces +z.
 */
export function createRouter(m: Materials) {
  const { root, layers, layer, at, move } = createDevice();

  // Rear case.
  const shell = rrect(W, H, 0.55);
  shell.holes.push(rrectHole(W - 0.5, H - 0.5, 0.34));
  const back = rrect(W - 0.1, H - 0.1, 0.5);
  for (let i = 0; i < 9; i++) back.holes.push(rrectHole(0.2, 1.7, 0.1, -3.6 + i * 0.48, 1.2));
  const shellPart = new Part()
    .add(plate(shell, 3.7, 0.09, 8, 3), m.petrol, { p: [0, 0, 0.3] })
    .add(plate(back, 0.24, 0.05), m.petrol, { p: [0, 0, -1.44] });
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      shellPart.add(rod(0.24, 2.5, 0.04, 6), m.brass, {
        r: OUT,
        p: [x * (W / 2 - 0.62), y * (H / 2 - 0.62), -1.32],
      });
      shellPart.add(rod(0.42, 0.24, 0.07), m.rubber, {
        p: [x * 3.7, -H / 2 - 0.22, y * 0.9],
      });
    }
  layer(shellPart, 0, -7.6, 0.42, 0.9);

  // Power: laminated transformer, winding and two reservoir capacitors on a steel tray.
  const tray = rrect(W - 1.9, H - 1.5, 0.2);
  for (const x of [-1, 1])
    tray.holes.push(circleHole(0.13, x * 3.7, 2.1), circleHole(0.13, x * 3.7, -2.1));
  const power = new Part().add(plate(tray, 0.12, 0.025), m.steel);
  for (let i = 0; i < 9; i++)
    power.add(box(3.1, 2.7, 0.105, 0.015, 1), m.core, { p: [-1.9, 0, 0.2 + i * 0.125] });
  const wound: [number, number][] = [];
  for (let i = 0; i <= 44; i++) wound.push([0.93 + (i % 2) * 0.05, -0.95 + (i / 44) * 1.9]);
  power.add(turned(wound, 32), m.copper, { p: [-1.9, 0, 0.72], s: [1.2, 1, 0.85] });
  power.add(box(2.55, 0.62, 1.72, 0.05), m.tape, { p: [-1.9, 0, 0.74] });
  for (const y of [-1, 1])
    power.add(box(0.5, 0.22, 1.35, 0.04), m.steel, { p: [-1.9, y * 1.42, 0.7] });
  power.merge(capacitor(m, 0.78, 1.75), { r: OUT, p: [1.3, 0.95, 0.06] });
  power.merge(capacitor(m, 0.78, 1.75), { r: OUT, p: [1.3, -0.95, 0.06] });
  power.add(box(0.85, 3.2, 0.5, 0.05), m.ivory, { p: [3, 0, 0.3] });
  for (let i = 0; i < 5; i++)
    power.add(rod(0.17, 0.1, 0.02, 16), m.brass, { r: OUT, p: [3, -1.2 + i * 0.6, 0.54] });
  layer(power, -1.05, -4.3, 0.34, 0.82);

  // Perforated screen between power and signal.
  const screen = rrect(W - 1.3, H - 1.1, 0.2);
  for (let y = 0; y < 9; y++)
    for (let x = 0; x < 15; x++)
      screen.holes.push(circleHole(0.15, (x - 7) * 0.5 + (y % 2 ? 0.125 : -0.125), (y - 4) * 0.46));
  layer(new Part().add(plate(screen, 0.09, 0.015, 5, 1), m.steel), 0.5, -2.3, 0.28, 0.74);

  // Main board.
  const board = (w: number, h: number, seed: number) => {
    const outline = rrect(w, h, 0.18);
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        outline.holes.push(circleHole(0.15, x * (w / 2 - 0.35), y * (h / 2 - 0.35)));
    const part = new Part().add(plate(outline, 0.13, 0.015, 8, 1), m.board);
    const art = new MeshStandardMaterial({ map: boardArt(seed), roughness: 0.36, metalness: 0.12 });
    part.add(new PlaneGeometry(w - 0.9, h - 0.12), art, { p: [0, 0, 0.069] });
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        part.add(
          turned(
            [
              [0.15, 0],
              [0.27, 0],
              [0.27, 0.02],
              [0.15, 0.02],
            ],
            24,
          ),
          m.brass,
          { r: OUT, p: [x * (w / 2 - 0.35), y * (h / 2 - 0.35), 0.062] },
        );
    return part;
  };
  const on = 0.07;
  const main = board(W - 0.9, H - 0.8, 21);
  // The small model: one chip in a socket, under a copper plate, with its domain card beside it.
  const socket = rrect(2.5, 2.5, 0.22, -0.5, 0.5);
  socket.holes.push(rrectHole(2.02, 2.02, 0.1, -0.5, 0.5));
  main.add(plate(socket, 0.36, 0.05, 8), m.ivory, { p: [0, 0, 0.24] });
  main.merge(chip(m, 1.7, 1.7, 13, 4), { r: OUT, p: [-0.5, 0.5, on] });
  main.add(plate(rrect(1.15, 1.15, 0.1), 0.14, 0.04, 6), m.copper, { p: [-0.5, 0.5, 0.4] });
  main.add(rod(0.16, 0.08, 0.03, 20), m.lamp, { r: OUT, p: [-0.5, 0.5, 0.45] });
  main.merge(chip(m, 1.9, 0.75, 9), { r: OUT, p: [2.1, 1.35, on] });
  main.merge(chip(m, 1.9, 0.75, 9), { r: OUT, p: [2.1, -0.15, on] });
  main.add(box(2.1, 0.34, 0.36, 0.05), m.black, { p: [-0.5, -1.25, 0.24] });
  main.add(box(1.8, 0.15, 1.25, 0.05), m.petrol, { p: [-0.5, -1.25, 0.95] });
  for (let i = 0; i < 9; i++)
    main.add(box(0.1, 0.17, 0.22, 0.02), m.brass, { p: [-1.22 + i * 0.18, -1.25, 0.5] });
  for (let i = 0; i < 4; i++)
    main.merge(capacitor(m, 0.24, 0.72, i % 3 ? 'sleeve' : 'dark'), {
      r: OUT,
      p: [-3.55 + i * 0.58, -1.95, on],
    });
  main.merge(capacitor(m, 0.38, 1), { r: OUT, p: [3.75, 0.55, on] });
  main.merge(capacitor(m, 0.38, 1), { r: OUT, p: [3.75, -0.4, on] });
  for (let i = 0; i < 9; i++)
    main.add(box(0.07, 1.55, 0.8, 0.02, 1), m.steel, { p: [-3.55 + i * 0.17, 1.15, 0.52] });
  main.add(box(1.5, 1.55, 0.14, 0.03), m.steel, { p: [-2.87, 1.15, 0.14] });
  for (let i = 0; i < 5; i++)
    main.merge(resistor(m), { r: OUT, p: [0.6 + i * 0, -1.05 - i * 0.28, on] });
  main.add(box(0.72, 0.3, 0.3, 0.12, 3), m.chrome, { p: [-2.45, -0.4, 0.2] });
  header(main, m, 2.6, -1.95);
  layer(main, 0.95, 0, 0.2, 0.62);

  // Switch board: potentiometers, sockets and the toggle body.
  const controls = board(W - 1.1, H - 1, 8);
  for (const x of KNOBS) {
    controls.add(rod(0.62, 0.5, 0.06, 32), m.steel, { r: OUT, p: [x, KNOB_Y, on] });
    controls.add(box(0.9, 0.42, 0.34, 0.03), m.ceramic, { p: [x, KNOB_Y - 0.62, 0.22] });
    controls.add(rod(0.27, 0.42, 0.03, 20), m.brass, { r: OUT, p: [x, KNOB_Y, 0.5] });
    controls.add(rod(0.15, 1.25, 0.03, 18), m.chrome, { r: OUT, p: [x, KNOB_Y, 0.5] });
  }
  for (const x of JACKS) {
    controls.add(box(0.85, 0.95, 0.7, 0.05), m.black, { p: [x, JACK_Y, 0.42] });
    controls.add(
      turned(
        [
          [0.17, 0],
          [0.31, 0],
          [0.31, 0.5],
          [0.28, 0.54],
          [0.17, 0.54],
          [0.17, 0],
        ],
        28,
      ),
      m.brass,
      { r: OUT, p: [x, JACK_Y, 0.76] },
    );
  }
  controls.add(box(0.7, 1.05, 0.62, 0.05), m.petrol, { p: [3.6, JACK_Y, 0.38] });
  controls.add(rod(0.27, 0.45, 0.03, 20), m.chrome, { r: OUT, p: [3.6, JACK_Y, 0.66] });
  for (let i = 0; i < 3; i++)
    controls.merge(resistor(m), { r: OUT, p: [-2.3 + i * 2.3, -0.3, on] });
  controls.merge(chip(m, 1.2, 0.6, 7), { r: OUT, p: [2.3, -0.75, on] });
  controls.add(box(2.3, 0.5, 0.3, 0.04), m.black, { p: [2.6, -1.95, -0.2] });
  layer(controls, 1.55, 2.9, 0.12, 0.5);

  // Front plate with printed scales, a lamp and a trim ring round each hole.
  const face = rrect(W, H, 0.55);
  for (const x of KNOBS) face.holes.push(circleHole(0.3, x, KNOB_Y));
  for (const x of JACKS) face.holes.push(circleHole(0.36, x, JACK_Y));
  face.holes.push(circleHole(0.3, 3.6, JACK_Y));
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      face.holes.push(circleHole(0.17, x * (W / 2 - 0.62), y * (H / 2 - 0.62)));
  const front = new Part().add(plate(face, 0.34, 0.09, 14, 3), m.ivory);
  front.add(new PlaneGeometry(W, H), legend(), { p: [0, 0, 0.174] });
  front.add(rod(0.19, 0.16, 0.06, 24), m.lamp, { r: OUT, p: [2.25, JACK_Y, 0.15] });
  layer(front, 2.35, 5.4, 0.06, 0.4).children.forEach((c) => (c.receiveShadow = true));

  // Knobs and the toggle lever.
  const caps = new Part();
  KNOBS.forEach((x, i) =>
    caps.merge(knob(m, 0.74, 0.85, i === 3 ? 'petrol' : 'dark'), {
      r: [PI / 2, [-0.9, 0.5, 1.5, -0.2][i], 0],
      p: [x, KNOB_Y, 0],
    }),
  );
  caps.add(
    turned(
      [
        [0, 0],
        [0.12, 0],
        [0.1, 0.4],
        [0.17, 0.85],
        [0.17, 0.98],
        [0.1, 1.06],
        [0, 1.07],
      ],
      20,
    ),
    m.press,
    { r: [PI / 2 - 0.35, 0, 0], p: [3.6, JACK_Y, 0.05] },
  );
  layer(caps, 2.58, 7.6, 0, 0.34);

  // Four screws.
  const screws = new Part();
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      screws.merge(screw(m, 0.27, 1.5), {
        r: OUT,
        p: [x * (W / 2 - 0.62), y * (H / 2 - 0.62), 0],
      });
  layer(screws, 2.52, 9.4, 0, 0.26);

  const ribbon = createRibbon(m, [2.6, -1.95]);
  root.add(ribbon.mesh);

  const route = createRoute();
  root.add(route.beads);

  return {
    root,
    layers: layers.map((l) => l.group),
    setOpen(open: number) {
      move(open);
      ribbon.update(at(3, open) + 0.34, at(4, open) - 0.12);
      route.lay(at(5, open), at(4, open), at(3, open));
    },
    /** Sends a request along the path. Returns the caption it has reached, or -1 at rest. */
    run: route.show,
  } satisfies Device & { run: typeof route.show };
}

/** Pin header for the ribbon cable. */
function header(part: Part, m: Materials, x: number, y: number) {
  part.add(box(2.3, 0.5, 0.34, 0.04), m.black, { p: [x, y, 0.23] });
  part.add(box(2.1, 0.3, 0.1, 0.02), m.tape, { p: [x, y, 0.4] });
}

/** Flat ten-wire cable between two boards. It bows as they part. */
function createRibbon(m: Materials, [x, y]: [number, number]) {
  const wires = 12;
  const across = wires * 4;
  const along = 40;
  const count = (across + 1) * (along + 1);
  const position = new BufferAttribute(new Float32Array(count * 3), 3);
  const colour = new BufferAttribute(new Float32Array(count * 3), 3);
  const index: number[] = [];
  const base = new Color('#c9cfd4');
  const alt = new Color('#aab3ba');
  const mark = new Color(palette.board);
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= across; i++) {
      const w = Math.min(wires - 1, Math.floor(i / 4));
      const c = w === 0 ? mark : w % 2 ? base : alt;
      colour.setXYZ(j * (across + 1) + i, c.r, c.g, c.b);
      if (i < across && j < along) {
        const a = j * (across + 1) + i;
        const b = a + across + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', colour);
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, m.ribbon);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return {
    mesh,
    update(from: number, to: number) {
      const gap = Math.max(0.05, to - from);
      // Folded flat while the case is shut.
      const slack = Math.sqrt(Math.max(0, 5 ** 2 - gap ** 2)) * 0.36 * Math.min(1, gap / 1.6);
      for (let j = 0; j <= along; j++) {
        const t = j / along;
        const sag = Math.sin(t * PI) ** 1.4 * slack;
        for (let i = 0; i <= across; i++) {
          const u = i / across;
          const bump = Math.abs(Math.sin(u * wires * PI)) * 0.045;
          const twist = Math.sin(t * PI * 2) * 0.1 * (u - 0.5);
          position.setXYZ(
            j * (across + 1) + i,
            x + (u - 0.5) * 2,
            y - sag - bump + twist,
            from + gap * t,
          );
        }
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
    },
  };
}

/** Printed scales on the front plate. Marks only, no words. */
function legend() {
  const s = 128;
  const map = printed(W * s, H * s, (ctx) => {
    const X = (x: number) => (x + W / 2) * s;
    const Y = (y: number) => (H / 2 - y) * s;
    ctx.strokeStyle = ctx.fillStyle = palette.ink;
    ctx.lineCap = 'round';
    for (const x of KNOBS) {
      for (let i = 0; i <= 20; i++) {
        const a = PI * 0.75 + (i / 20) * PI * 1.5;
        const long = i % 5 === 0;
        ctx.lineWidth = long ? 7 : 4;
        ctx.beginPath();
        ctx.moveTo(X(x) + Math.cos(a) * 0.93 * s, Y(KNOB_Y) + Math.sin(a) * 0.93 * s);
        const r = long ? 1.09 : 1.02;
        ctx.lineTo(X(x) + Math.cos(a) * r * s, Y(KNOB_Y) + Math.sin(a) * r * s);
        ctx.stroke();
      }
    }
    ctx.lineWidth = 5;
    for (const x of JACKS) {
      ctx.beginPath();
      ctx.arc(X(x), Y(JACK_Y), 0.47 * s, 0, 7);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(X(-4.3), Y(-0.45));
    ctx.lineTo(X(4.3), Y(-0.45));
    ctx.stroke();
    KNOBS.forEach((x, i) => {
      ctx.beginPath();
      ctx.moveTo(X(x), Y(-0.45));
      ctx.lineTo(X(x), Y(-0.2));
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(X(JACKS[i]), Y(-0.45));
      ctx.lineTo(X(JACKS[i]), Y(-1.15));
      ctx.stroke();
    });
  });
  return new MeshStandardMaterial({
    map,
    transparent: true,
    roughness: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
}
