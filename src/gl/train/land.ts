import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Shape,
  ShapeGeometry,
  Vector3,
} from 'three';
import { box, plate, seeded } from '../bench/kit';
import { Paint } from '../paint';
import { at, height, side, smooth, STOPS, TUNNEL, VIADUCT } from './line';

const START = -46;
const END = 236;
/** Height of one tea terrace. */
const TERRACE = 1.15;

const bumps = (x: number, z: number) =>
  Math.sin(x * 0.13 + 1.3) * Math.cos(z * 0.17) * 0.9 + Math.sin(x * 0.05 - z * 0.11) * 1.3;

/** How far the ground drops away under the viaduct. */
const valley = (x: number) =>
  smooth(VIADUCT.from - 1.5, VIADUCT.from + 5, x) *
  (1 - smooth(VIADUCT.to - 5, VIADUCT.to + 1.5, x));

/** How much of the tunnel's hill stands over the line here. */
const tunnel = (x: number) =>
  smooth(TUNNEL.from - 0.5, TUNNEL.from + 0.5, x) *
  (1 - smooth(TUNNEL.to - 0.5, TUNNEL.to + 0.5, x));

const station = (x: number) =>
  Math.max(...STOPS.map((s) => smooth(s - 10.5, s - 8.5, x) * (1 - smooth(s + 8.5, s + 10.5, x))));

/** Cuts a slope into flat steps with short banks between them. */
function terrace(h: number) {
  const n = Math.floor(h / TERRACE);
  const f = h / TERRACE - n;
  return (n + smooth(0.72, 1, f)) * TERRACE;
}

function ground(x: number, z: number) {
  const line = height(x);
  const d = z - side(x);
  // Level ground for the track, and a wider apron for each station.
  const back = 1.7 + station(x) * 3.6;
  const front = 1.9 + station(x) * 1.2;
  let h = line - 0.12;
  if (d < -back) {
    // Climbs, rounds off, then falls away so the blue hills show over the top.
    const far = -d - back;
    const top = 6.4 + Math.sin(x * 0.085 + 0.6) * 2.4 + Math.sin(x * 0.19) * 0.9;
    const rise = top * (1 - Math.exp(-far / 7)) - Math.max(0, far - 15) ** 1.35 * 0.4;
    h = line + (rise > 0 ? terrace(rise) : rise);
  } else if (d > front) {
    const far = d - front;
    h -= terrace(8.5 * (1 - Math.exp(-far / 10)) + bumps(x, z) * 0.35 * smooth(0, 6, far));
  }
  h -= valley(x) * (10 * smooth(-16, -1, d) + 1.5);
  const over = tunnel(x);
  if (over > 0) {
    const mound =
      line +
      4.7 +
      bumps(x * 2, z) * 0.35 -
      Math.max(0, d) ** 1.25 * 0.5 -
      Math.max(0, -d - 5) ** 1.3 * 0.35;
    h += Math.max(0, mound - h) * over;
  }
  return h;
}

const grass = [new Color('#8fa85c'), new Color('#7f9b52'), new Color('#a3b56a')];
const bank = new Color('#8d7a5c');
const bed = new Color('#c8b597');
const rock = new Color('#9a9484');

/** The world is cut into lengths, so only the part near the camera is ever drawn. */
const LENGTH = 24;
const lengths = Array.from(
  { length: Math.ceil((END - START) / LENGTH) },
  (_, i) => START + i * LENGTH,
);

/** Rows of the ground: close together near the line, further apart in the distance. */
function rows(low: boolean) {
  const list: number[] = [];
  const near = low ? 0.42 : 0.28;
  for (let z = -44; z < 36; z += z > -17 && z < 13 ? near : 1.1) list.push(z);
  return list;
}

function terrain(from: number, zs: number[], step: number) {
  const nx = Math.round(LENGTH / step);
  const wide = nx + 1;
  const position = new Float32Array(wide * zs.length * 3);
  const normal = new Float32Array(position.length);
  const color = new Float32Array(position.length);
  const index: number[] = [];
  const c = new Color();
  const n = new Vector3();
  zs.forEach((z, j) => {
    for (let i = 0; i <= nx; i++) {
      const k = (j * wide + i) * 3;
      const x = from + i * step;
      const h = ground(x, z);
      position.set([x, h, z], k);
      const dz = (ground(x, z + 0.2) - ground(x, z - 0.2)) / 0.4;
      const dx = (ground(x + 0.2, z) - ground(x - 0.2, z)) / 0.4;
      n.set(-dx, 1, -dz).normalize().toArray(normal, k);
      const slope = Math.hypot(dx, dz);
      const d = z - side(x);
      const patch = Math.sin(x * 0.21 + z * 0.13) + Math.sin(x * 0.07 - z * 0.3);
      c.copy(grass[0]).lerp(patch > 0 ? grass[2] : grass[1], Math.min(1, Math.abs(patch)));
      c.lerp(bank, smooth(0.75, 1.3, slope) * (tunnel(x) > 0 ? 0.2 : 0.8));
      if (d > -1.75 - station(x) * 3.5 && d < 1.9 + station(x) && !tunnel(x)) c.copy(bed);
      c.lerp(rock, valley(x) * smooth(0.5, 1.1, slope) * 0.8);
      c.toArray(color, k);
      if (i < nx && j < zs.length - 1) {
        const a = j * wide + i;
        index.push(a, a + wide, a + 1, a + wide, a + wide + 1, a + 1);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new Float32BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
}

function track(from: number) {
  const p = new Paint();
  const sleeper = box(0.24, 0.1, 1.7);
  const rail = box(0.62, 0.12, 0.09);
  for (let x = from; x < from + LENGTH; x += 0.6) {
    const { y, z, yaw, pitch } = at(x);
    const r: [number, number, number] = [0, yaw, pitch];
    p.add(sleeper, '#5b4636', { p: [x, y - 0.06, z], r });
    const c = Math.cos(yaw) * 0.5;
    const s = Math.sin(yaw) * 0.5;
    p.add(rail, '#4b5560', { p: [x + s, y + 0.04, z + c], r });
    p.add(rail, '#4b5560', { p: [x - s, y + 0.04, z - c], r });
    // The toothed rail in the middle that a mountain railway climbs by.
    p.add(box(0.3, 0.09, 0.1), '#7b8792', { p: [x, y + 0.03, z], r });
  }
  return p;
}

function viaduct() {
  const p = new Paint();
  const bays = 6;
  const w = (VIADUCT.to - VIADUCT.from) / bays;
  for (let i = 0; i < bays; i++) {
    const x = VIADUCT.from + (i + 0.5) * w;
    const deep = 14;
    const s = new Shape();
    const r = w * 0.36;
    s.moveTo(-w / 2, 0);
    s.lineTo(-w / 2, -deep);
    s.lineTo(-r, -deep);
    s.lineTo(-r, -r - 0.7);
    s.absarc(0, -r - 0.7, r, Math.PI, 0, true);
    s.lineTo(r, -deep);
    s.lineTo(w / 2, -deep);
    s.lineTo(w / 2, 0);
    s.closePath();
    const y = height(x) - 0.2;
    const tilt = Math.atan2(height(x + w / 2) - height(x - w / 2), w);
    // Bays lean with the climb by shearing, so the piers stay upright.
    const g = plate(s, 2.1, 0, 14);
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) pos.setY(k, pos.getY(k) + pos.getX(k) * Math.tan(tilt));
    p.add(g, i % 2 ? '#c4b8a0' : '#cbbfa8', { p: [x, y, 0] });
    for (const z of [-1.12, 1.12])
      p.add(box(w, 0.34, 0.2), '#a89a80', { p: [x, y + 0.22, z], r: [0, 0, tilt] });
    for (const z of [-1.12, 1.12])
      p.add(box(1.05, 0.3, 0.24), '#a89a80', { p: [x - w / 2, y - 2.3, z] });
  }
  return p;
}

function portals() {
  const p = new Paint();
  for (const [x, way] of [
    [TUNNEL.from - 0.35, -1],
    [TUNNEL.to + 0.35, 1],
  ]) {
    const { y, z, yaw } = at(x);
    const r: [number, number, number] = [0, Math.PI / 2 + yaw, 0];
    const wall = new Shape();
    wall.moveTo(-3, -0.4);
    wall.lineTo(-3, 4.1);
    wall.lineTo(3, 4.1);
    wall.lineTo(3, -0.4);
    wall.lineTo(1.25, -0.4);
    wall.lineTo(1.25, 1.75);
    wall.absarc(0, 1.75, 1.25, 0, Math.PI, false);
    wall.lineTo(-1.25, -0.4);
    wall.closePath();
    p.add(plate(wall, 0.7, 0.05, 12), '#c9bda6', { p: [x, y, z], r });
    p.add(box(6.6, 0.4, 1), '#a89a80', { p: [x, y + 4.2, z], r });
    p.add(new PlaneGeometry(2.6, 3.4), '#15120f', {
      p: [x - way * 0.3, y + 1.3, z],
      r: [0, (way * Math.PI) / 2 + yaw, 0],
    });
  }
  return p;
}

/** Keeps trees and bushes off the track, the stations and the sky. */
const free = (x: number, z: number) => {
  const d = z - side(x);
  const near = station(x);
  if (tunnel(x) > 0) return Math.abs(d) > 3.4 || (x > TUNNEL.from + 1.5 && x < TUNNEL.to - 1.5);
  if (valley(x) > 0.05 && Math.abs(d) < 4) return false;
  return d < -2.6 - near * 4.2 || d > 2.7 + near * 1.6;
};

interface Plant {
  at: Vector3;
  turn: number;
  size: [number, number, number];
  tone: string;
}

/** Plants are drawn many at a time, one batch for each length of the line. */
function planted(geometry: BufferGeometry, material: Material, plants: Plant[], cast: boolean) {
  const group = new Group();
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const c = new Color();
  for (const from of lengths) {
    const here = plants.filter(({ at }) => at.x >= from && at.x < from + LENGTH);
    if (!here.length) continue;
    const mesh = new InstancedMesh(geometry, material, here.length);
    here.forEach(({ at, turn, size, tone }, i) => {
      m.compose(at, q.setFromAxisAngle(up, turn), new Vector3(...size));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(tone));
    });
    mesh.receiveShadow = true;
    mesh.castShadow = cast;
    group.add(mesh);
  }
  return group;
}

/** One clipped length of tea hedge: rounded on top, slightly lumpy, flat underneath. */
function hedge(low: boolean) {
  const g = new CylinderGeometry(0.34, 0.34, 1, low ? 6 : 7, 3, false);
  g.rotateZ(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const lump = 1 + Math.sin(x * 17 + p.getZ(i) * 9) * 0.1;
    const end = Math.abs(x) > 0.45 ? 0.72 : 1;
    p.setXYZ(i, x, Math.max(-0.05, p.getY(i) * lump * end), p.getZ(i) * lump * end);
  }
  g.computeVertexNormals();
  return g;
}

/** Tea grows in rows that follow each terrace, so the rows draw the shape of the hill. */
function tea(material: Material, low: boolean, keep: Vector3[]) {
  const plants: Plant[] = [];
  const random = seeded(21);
  const tones = ['#6f9a3e', '#638f39', '#7ba648', '#587f35'];
  const long = 1.5;
  for (let x = START; x < END; x += long) {
    let last = -99;
    const yaw = at(x).yaw;
    // Every so often a path runs up between the fields.
    if (Math.sin(x * 0.42) > 0.93) continue;
    for (let d = -17; d < 13; d += 0.12) {
      if (d - last < (low ? 0.95 : 0.74)) continue;
      const z = side(x) + d;
      if (!free(x, z)) continue;
      // Not through the stone that the award and the certificates stand on.
      if (keep.some((spot) => Math.hypot(x - spot.x, z - spot.z) < 3.1)) continue;
      const slope = Math.abs(ground(x, z + 0.3) - ground(x, z - 0.3)) / 0.6;
      const lean = Math.abs(ground(x + 0.6, z) - ground(x - 0.6, z)) / 1.2;
      if (slope > (tunnel(x) > 0 ? 1.1 : 0.34) || lean > 0.75) continue;
      last = d;
      plants.push({
        at: new Vector3(x, ground(x, z) + 0.02, z),
        turn: yaw + (random() - 0.5) * 0.05,
        size: [long * 1.04, 0.95 + random() * 0.3, 0.9 + random() * 0.15],
        tone: tones[Math.floor(random() * tones.length)],
      });
    }
  }
  return planted(hedge(low), material, plants, false);
}

function trees(material: Material, count: number, keep: Vector3[]) {
  const random = seeded(77);
  const plants: Plant[] = [];
  const tones = ['#3d6b4a', '#4a7a50', '#345e46', '#5b8a52'];
  for (let i = 0; i < count * 6 && plants.length < count; i++) {
    const x = START + 4 + random() * (END - START - 8);
    const z = random() < 0.8 ? -7.5 - random() * 17 : 8 + random() * 8;
    const d = z - side(x);
    // Kept clear behind the title.
    if (x > -16 && x < 2 && d < 0) continue;
    if (!free(x, z) || Math.abs(d) < 7 || (d > 0 && station(x) > 0)) continue;
    const s = 0.55 + random() * 0.5;
    plants.push({
      at: new Vector3(x, ground(x, z) - 0.1, z),
      turn: random() * 6.3,
      size: [s, s * (0.95 + random() * 0.45), s],
      tone: tones[Math.floor(random() * tones.length)],
    });
  }
  // Nothing grows in front of the award and the certificates.
  const open = plants.filter(({ at }) =>
    keep.every((spot) => Math.abs(at.x - spot.x) > 5 || at.z < spot.z - 3),
  );
  const tall = new Paint();
  tall.add(new CylinderGeometry(0.09, 0.14, 1.4, 5), '#6b4a36', { p: [0, 0.6, 0] });
  // Silver oaks: slim, layered, and planted through tea gardens for shade.
  for (const [y, r, h] of [
    [1.5, 0.8, 1.5],
    [2.35, 0.72, 1.4],
    [3.2, 0.56, 1.35],
    [4.05, 0.36, 1.25],
  ])
    tall.add(new ConeGeometry(r, h, 8), '#ffffff', { p: [0, y, 0], r: [0.05, y * 2, 0.04] });
  return planted(tall.geometry(), material, open, true);
}

/** The blue hills behind. Each is a flat cut-out, and the further ones move less. */
function ridges() {
  const group = new Group();
  const layers = [
    { z: -46, tone: '#6f9db4', high: 3, rough: 0.35, follow: 0.35 },
    { z: -78, tone: '#8db7ca', high: 9, rough: 0.6, follow: 0.6 },
    { z: -120, tone: '#abcfdd', high: 10, rough: 0.8, follow: 0.8 },
  ].map(({ z, tone, high, rough, follow }, n) => {
    const s = new Shape();
    s.moveTo(-260, -90);
    for (let x = -260; x <= 420; x += 5) {
      const y =
        high +
        Math.sin(x * 0.021 + n * 2.1) * 9 * rough +
        Math.sin(x * 0.057 + n) * 4 * rough +
        Math.sin(x * 0.13 + n * 5) * 1.3;
      s.lineTo(x, y);
    }
    s.lineTo(420, -90);
    const mesh = new Mesh(new ShapeGeometry(s), new MeshBasicMaterial({ color: tone, fog: false }));
    mesh.position.z = z;
    group.add(mesh);
    return { mesh, follow, color: new Color(tone) };
  });
  return { group, layers };
}

/** `keep` lists spots in front of the line that trees stay clear of. */
export function createLand(low: boolean, keep: Vector3[] = []) {
  const root = new Group();
  const soil = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
  const leaf = new MeshStandardMaterial({ roughness: 0.9 });
  const wood = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  const zs = rows(low);
  for (const from of lengths) {
    const hill = new Mesh(terrain(from, zs, low ? 1.2 : 0.8), soil);
    hill.receiveShadow = hill.castShadow = true;
    root.add(hill, track(from).build(paint, false));
  }
  root.add(
    viaduct().build(paint),
    portals().build(paint),
    tea(leaf, low, keep),
    trees(wood, low ? 130 : 230, keep),
  );
  const far = ridges();
  root.add(far.group);
  return { root, ridges: far.layers };
}
