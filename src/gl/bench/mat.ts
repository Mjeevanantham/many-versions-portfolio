import { type BufferGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { box, Part, plate, rod, rrect, rrectHole, seeded, turned, type Place } from './kit';
import { boardArt, palette, printed, type Materials } from './materials';
import {
  capacitor,
  cell,
  chip,
  coil,
  driver,
  gear,
  knob,
  resistor,
  screw,
  spool,
  spring,
  tweezers,
} from './parts';

export interface Tray {
  x: number;
  z: number;
  w: number;
  d: number;
  r?: number;
}
const DEPTH = 0.7;
const FLOOR = -DEPTH;
/** Parts drop from above the picture, and all of them are down within LOAD seconds. */
const HEIGHT = 34;
const FALL = 0.62;
export const LOAD = 2.2;
/** Where the spares lie, well clear of the monitor. */
export const SPARES = 184;

/** Trays around the hero's empty work area. The text sits on the empty part. */
const trays = {
  screwsA: { x: -13.2, z: -8.4, w: 3, d: 3 },
  screwsB: { x: -9.8, z: -8.4, w: 3, d: 3 },
  screwsC: { x: -6.4, z: -8.4, w: 3, d: 3 },
  tweezers: { x: 0.2, z: -8.4, w: 9.4, d: 3, r: 1.2 },
  coil: { x: 7.1, z: -8.2, w: 3.6, d: 3.6, r: 1.8 },
  boards: { x: 4.6, z: -3.3, w: 7.8, d: 5.8 },
  spool: { x: 11.2, z: -3.4, w: 4.6, d: 4.6, r: 2.3 },
  cells: { x: 11.4, z: -8.3, w: 4.2, d: 3.4 },
  driver: { x: 6.6, z: 1.9, w: 12, d: 2.4, r: 1.2 },
  gears: { x: 2.7, z: 5.6, w: 4.2, d: 3.8 },
  caps: { x: 7.3, z: 5.6, w: 4.2, d: 3.8 },
  knobs: { x: 11.8, z: 5.6, w: 4, d: 3.8 },
  springs: { x: 15.2, z: 1, w: 2.4, d: 7.2, r: 1.2 },
  chips: { x: 15.4, z: -5.2, w: 2.8, d: 4.4 },
} satisfies Record<string, Tray>;

export function createMat(m: Materials) {
  const root = new Group();
  const list: Tray[] = Object.values(trays);

  const sheet = rrect(640, 160, 1);
  for (const t of list) sheet.holes.push(rrectHole(t.w, t.d, t.r ?? 0.6, t.x, -t.z));
  const slab = new Part();
  slab.add(plate(sheet, DEPTH + 0.4, 0.14, 14, 4), m.mat, {
    r: [-Math.PI / 2, 0, 0],
    p: [0, -(DEPTH + 0.4) / 2, 0],
  });
  // A moulded lip round every tray.
  for (const t of list) {
    const r = t.r ?? 0.6;
    const lip = rrect(t.w + 0.62, t.d + 0.62, r + 0.31);
    lip.holes.push(rrectHole(t.w + 0.1, t.d + 0.1, r + 0.05));
    slab.add(plate(lip, 0.24, 0.1, 14, 4), m.mat, {
      r: [-Math.PI / 2, 0, 0],
      p: [t.x, 0.02, t.z],
    });
  }
  root.add(slab.build());

  for (const t of list) {
    const floor = new Mesh(new PlaneGeometry(t.w + 0.3, t.d + 0.3), trayFloor(t));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(t.x, FLOOR + 0.001, t.z);
    floor.receiveShadow = true;
    root.add(floor);
  }

  const { groups, spares } = contents(m);
  root.add(...groups.map((g) => g.group), spares);
  return {
    root,
    /** Drops the parts into their trays. Returns how many have landed at this many seconds. */
    fall(seconds: number) {
      let landed = 0;
      for (const { group, floor, delay, lean } of groups) {
        const t = seconds - delay;
        if (t >= FALL) landed++;
        const bounce = Math.min(1, Math.max(0, (t - FALL) / 0.2));
        const height =
          t < FALL ? HEIGHT * (1 - (Math.max(0, t) / FALL) ** 2) : bounce * (1 - bounce) * 1.4;
        group.visible = t > 0;
        group.position.y = floor + height;
        group.rotation.set(height * lean, 0, height * lean * -0.6);
      }
      return landed;
    },
    count: groups.length,
  };
}

/** Floor of a recess, darker toward its walls where less light reaches. */
function trayFloor({ w, d, r = 0.6 }: Tray) {
  const s = 40;
  const map = printed(Math.round((w + 0.3) * s), Math.round((d + 0.3) * s), (ctx, cw, ch) => {
    ctx.fillStyle = '#5f7686';
    ctx.fillRect(0, 0, cw, ch);
    ctx.filter = 'blur(16px)';
    ctx.fillStyle = palette.tray;
    ctx.beginPath();
    ctx.roundRect(24, 28, cw - 48, ch - 48, r * s * 0.8);
    ctx.fill();
  });
  return new MeshStandardMaterial({ map, roughness: 0.85 });
}

function contents(m: Materials) {
  const random = seeded(12);
  const loose = { x: -0.5, z: 2.7, w: 0, d: 0 };
  /** Each tray falls as two handfuls. */
  const handfuls = new Map<Tray, Part[]>();
  let turnOf = 0;
  const put = (part: Part, t: Tray, dx = 0, dz = 0, { r, s, p }: Place = {}) => {
    const parts = handfuls.get(t) ?? [new Part(), new Part()];
    handfuls.set(t, parts);
    parts[turnOf++ % 2].merge(part, {
      r: r ?? [0, 0, 0],
      s: s ?? 1,
      p: [dx, p?.[1] ?? 0, dz],
    });
  };

  /** Screws lie on their sides, or stand on their heads now and then. */
  const scatter = (t: Tray, part: Part, n: number, lift: number, gap: number) => {
    const placed: [number, number][] = [];
    for (let tries = 0; placed.length < n && tries < 900; tries++) {
      const x = (random() - 0.5) * (t.w - 1.5);
      const z = (random() - 0.5) * (t.d - 1.5);
      if (placed.some(([a, b]) => Math.hypot(a - x, b - z) < gap)) continue;
      placed.push([x, z]);
      const turn = random() * Math.PI * 2;
      const side = Math.PI / 2 - 0.2;
      put(part, t, x, z, { r: [side, 0, turn], p: [0, lift, 0] });
    }
  };
  scatter(trays.screwsA, screw(m, 0.27, 0.95), 15, 0.27, 0.56);
  scatter(trays.screwsB, screw(m, 0.36, 0.8, 'brass'), 10, 0.36, 0.74);
  scatter(trays.screwsC, screw(m, 0.21, 1.25, 'lead'), 17, 0.21, 0.5);

  put(tweezers(m), trays.tweezers, 0, 0, { r: [0, 0.05, 0], s: 1.12, p: [0, 0.02, 0] });
  put(coil(m, 1.15, 'tape'), trays.coil, 0, 0, { r: [0, 0.7, 0] });
  put(spool(m, 1.95, 2.3), trays.spool);
  put(driver(m), trays.driver, 0.35, 0, { p: [0, 0.56, 0], s: 1.12 });

  put(cell(m), trays.cells, 0, -0.75);
  put(cell(m), trays.cells, 0.05, 0.62, { r: [0, Math.PI - 0.05, 0] });

  // A small working board with its parts already fitted.
  const t = trays.boards;
  const pcb = new Part();
  const art = new MeshStandardMaterial({ map: boardArt(33), roughness: 0.36, metalness: 0.12 });
  pcb.add(box(6.6, 0.16, 4.5, 0.05), m.board, { p: [0, 0.3, 0] });
  pcb.add(flat(6.5, 4.4), art, { p: [0, 0.384, 0], r: [-Math.PI / 2, 0, 0] });
  const y = 0.385;
  pcb.merge(chip(m, 1.5, 1.5, 12, 4), { p: [-0.7, y, -0.2] });
  pcb.merge(chip(m, 1.7, 0.7, 8), { p: [1.6, y, -1.3] });
  pcb.merge(chip(m, 1, 0.6, 5), { p: [1.35, y, 0] });
  pcb.merge(capacitor(m, 0.34, 0.95), { p: [2.65, y, 0.1] });
  pcb.merge(capacitor(m, 0.34, 0.95), { p: [2.65, y, 0.95] });
  pcb.merge(capacitor(m, 0.22, 0.62, 'dark'), { p: [1.9, y, 1.2] });
  pcb.add(box(0.8, 0.34, 0.32, 0.13, 3), m.chrome, { p: [-0.6, y + 0.18, 1.35] });
  for (let i = 0; i < 4; i++) pcb.merge(resistor(m), { p: [-2.4, y, -1.5 + i * 0.36] });
  pcb.add(box(0.6, 0.62, 2.1, 0.05), m.ivory, { p: [-2.75, y + 0.3, 0.95] });
  for (let i = 0; i < 4; i++)
    pcb.add(rod(0.15, 0.07, 0.02, 14), m.brass, { p: [-2.75, y + 0.6, 0.22 + i * 0.49] });
  put(pcb, t, 0, 0, { r: [0, 0.06, 0] });

  put(gear(m, 30, 1.25, 0.26), trays.gears, -0.55, -0.35);
  put(gear(m, 16, 0.68, 0.32, 'steel'), trays.gears, 1.1, 0.85, { r: [0, 0.4, 0] });
  put(gear(m, 14, 0.52, 0.3), trays.gears, -0.9, 1.25, { r: [0, 0.2, 0] });
  put(gear(m, 18, 0.62, 0.22, 'steel'), trays.gears, 1.2, -0.85);

  put(capacitor(m, 0.52, 1.5), trays.caps, -1.2, -0.9);
  put(capacitor(m, 0.52, 1.5), trays.caps, 0, -1);
  put(capacitor(m, 0.4, 1.1, 'dark'), trays.caps, 1.2, -0.95);
  put(capacitor(m, 0.4, 1.1, 'petrol'), trays.caps, 0.75, 1.1, {
    r: [Math.PI / 2, 0, 0.5],
    p: [0, 0.4, 0],
  });
  for (let i = 0; i < 6; i++)
    put(resistor(m), trays.caps, -1.05 + (i % 3) * 0.32, 0.55 + i * 0.17, {
      r: [0, 0.3 + i * 0.5, 0],
    });

  put(knob(m, 0.85, 1), trays.knobs, -0.85, -0.7, { r: [0, 0.6, 0] });
  put(knob(m, 0.85, 1, 'ivory'), trays.knobs, 0.95, -0.6, { r: [0, -0.4, 0] });
  put(knob(m, 0.6, 0.8, 'petrol'), trays.knobs, 0.35, 1.05, { r: [0, 2, 0] });
  put(knob(m, 0.42, 0.6), trays.knobs, -1, 1.1);

  for (const [i, r, h] of [
    [0, 0.42, 2.2],
    [1, 0.3, 1.6],
    [2, 0.36, 1.9],
  ])
    put(spring(m, r, h, 8 - i), trays.springs, h / 2 + (i - 1) * 0.1, -2.2 + i * 2.1, {
      r: [0, 0.2 - i * 0.25, Math.PI / 2],
      p: [0, r + 0.06, 0],
    });

  put(chip(m, 1.7, 1.7, 13, 4), trays.chips, 0, -0.95, { r: [0, 0.2, 0] });
  put(chip(m, 1.6, 0.7, 8), trays.chips, 0.05, 0.75, { r: [0, -0.15, 0] });
  put(chip(m, 1, 0.6, 5), trays.chips, -0.3, 1.6, { r: [0, 0.3, 0] });

  // Two parts left out on the mat, so the bench looks used.
  put(screw(m, 0.36, 0.8, 'brass'), loose, 0.6, 0.5, {
    r: [Math.PI / 2 - 0.2, 0, 2.2],
    p: [0, 0.36, 0],
  });
  const washer = new Part().add(
    turned(
      [
        [0.24, 0],
        [0.52, 0],
        [0.54, 0.03],
        [0.52, 0.07],
        [0.24, 0.07],
        [0.24, 0],
      ],
      36,
    ),
    m.steel,
  );
  put(washer, loose, 0.95, -2.1);

  // Spares at the far end of the bench, beside the contact switches.
  const far = new Part();
  const spare = (part: Part, x: number, z: number, place: Place = {}) =>
    far.merge(part, { ...place, p: [SPARES + x, place.p?.[1] ?? 0, z] });
  spare(spool(m, 1.95, 2.3), 4.6, -2.6);
  spare(coil(m, 1.3, 'tape'), -0.2, -2.8, { r: [0, 0.5, 0] });
  spare(gear(m, 30, 1.25, 0.26), 0.6, 1.4);
  spare(gear(m, 16, 0.68, 0.32, 'steel'), 2.55, 0.9, { r: [0, 0.1, 0] });
  spare(knob(m, 0.85, 1, 'petrol'), 5.6, 1.7, { r: [0, 0.6, 0] });
  spare(knob(m, 0.6, 0.8, 'ivory'), -3.4, -1, { r: [0, 2, 0] });
  spare(driver(m), 0.6, 4.4, { r: [0, 0.12, 0], p: [0, 0.56, 0] });
  for (const [x, z, turn] of [
    [-2.6, 1.2, 0.4],
    [-3.7, 2.1, 2.4],
    [3.4, 2.7, 1.3],
    [2.2, -1.2, 4],
  ])
    spare(screw(m, 0.36, 0.8, 'brass'), x, z, { r: [Math.PI / 2 - 0.2, 0, turn], p: [0, 0.36, 0] });

  const groups = [...handfuls].flatMap(([t, parts]) =>
    parts
      .filter((part) => !part.empty)
      .map((part, i) => {
        const group = part.build();
        const floor = t === loose ? 0 : FLOOR;
        group.position.set(t.x, floor, t.z);
        // They land from left to right, with a little chance in the timing.
        const delay = ((t.x + 14) / 31) * (LOAD - FALL - 0.55) + i * 0.13 + random() * 0.2;
        return { group, floor, delay, lean: (random() - 0.5) * 0.09 };
      }),
  );
  return { groups, spares: far.build() };
}

const flat = (w: number, d: number): BufferGeometry => new PlaneGeometry(w, d);
