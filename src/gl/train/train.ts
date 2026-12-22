import {
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { box, plate, rod, turned } from '../bench/kit';
import { Paint } from '../paint';
import { at, behind } from './line';

const BLUE = '#1f58ab';
const DEEP = '#174584';
const CREAM = '#f6edcf';
const BLACK = '#23262b';
const RED = '#cf3226';
const BRASS = '#d8a23a';

const WHEEL = 0.36;
const lie: [number, number, number] = [0, 0, -Math.PI / 2];
const across: [number, number, number] = [Math.PI / 2, 0, 0];

function wheels(xs: number[], r: number, paint: MeshStandardMaterial) {
  return xs.map((x) => {
    const p = new Paint();
    for (const z of [-0.5, 0.5]) {
      p.add(new CylinderGeometry(r, r, 0.12, 20), BLACK, { p: [0, 0, z], r: across });
      p.add(new TorusGeometry(r * 0.86, 0.035, 6, 20), '#aeb7bf', {
        p: [0, 0, z + Math.sign(z) * 0.06],
      });
      for (let i = 0; i < 4; i++)
        p.add(box(r * 1.6, 0.05, 0.05), RED, {
          p: [0, 0, z + Math.sign(z) * 0.07],
          r: [0, 0, (i * Math.PI) / 4],
        });
    }
    const mesh = p.build(paint);
    mesh.position.set(x, r + 0.08, 0);
    return mesh;
  });
}

function buffers(p: Paint, x: number) {
  p.add(box(0.12, 0.3, 1.5), RED, { p: [x, 0.62, 0] });
  for (const z of [-0.52, 0.52])
    p.add(rod(0.11, 0.24, 0.02, 12), '#8b949c', {
      p: [x, 0.62, z],
      r: [0, 0, x > 0 ? -Math.PI / 2 : Math.PI / 2],
    });
}

function coach(paint: MeshStandardMaterial) {
  const root = new Group();
  const p = new Paint();
  const long = 5;
  p.add(box(long, 0.18, 1.5), BLACK, { p: [0, 0.6, 0] });
  p.add(box(long, 0.86, 1.62, 0.05), BLUE, { p: [0, 1.1, 0] });
  p.add(box(long + 0.01, 0.1, 1.66), CREAM, { p: [0, 1.56, 0] });
  p.add(box(long, 0.78, 1.6, 0.05), CREAM, { p: [0, 1.96, 0] });
  for (let i = 0; i < 6; i++)
    for (const z of [-0.8, 0.8]) {
      const x = -2 + i * 0.8;
      p.add(box(0.6, 0.54, 0.06), DEEP, { p: [x, 1.94, z] });
      p.add(box(0.48, 0.42, 0.08), '#2c3a44', { p: [x, 1.94, z] });
      // Every third compartment has someone at the window.
      if ((i + (z > 0 ? 1 : 0)) % 3 === 0) {
        p.add(new SphereGeometry(0.1, 8, 6), '#8a5a3c', { p: [x, 1.94, z * 1.03] });
        p.add(box(0.26, 0.14, 0.08), i % 2 ? '#e8a22b' : '#d14a5a', { p: [x, 1.8, z * 1.03] });
      }
    }
  for (const x of [-1.6, 0, 1.6])
    for (const z of [-0.82, 0.82]) p.add(box(0.03, 0.76, 0.03), DEEP, { p: [x + 0.4, 1.1, z] });
  const roof = new Shape();
  roof.absarc(0, 0, 1.06, Math.PI / 2 - 0.92, Math.PI / 2 + 0.92, false);
  roof.closePath();
  p.add(plate(roof, long + 0.3, 0, 14), '#dfe4e4', { p: [0, 1.7, 0], r: [0, Math.PI / 2, 0] });
  for (const x of [-1.6, 0, 1.6]) p.add(rod(0.1, 0.16, 0.02, 10), '#8b949c', { p: [x, 2.72, 0] });
  buffers(p, long / 2 + 0.04);
  buffers(p, -long / 2 - 0.04);
  root.add(p.build(paint));
  const turning = wheels([-1.75, -1.1, 1.1, 1.75], 0.28, paint);
  root.add(...turning);
  return { root, turning, r: 0.28 };
}

/** A small tank engine. On this kind of railway it pushes from the downhill end. */
function engine(paint: MeshStandardMaterial, metal: MeshStandardMaterial) {
  const root = new Group();
  const p = new Paint();
  const m = new Paint();
  p.add(box(5.4, 0.2, 1.6), BLACK, { p: [0, 0.72, 0] });
  p.add(rod(0.66, 3.1, 0.02, 28), BLUE, { p: [-0.75, 1.62, 0], r: lie });
  p.add(rod(0.7, 0.62, 0.03, 28), BLACK, { p: [2.1, 1.62, 0], r: lie });
  p.add(rod(0.56, 0.08, 0.03, 24), '#3a3f46', { p: [2.7, 1.62, 0], r: lie });
  for (const x of [-0.3, 0.65, 1.6])
    m.add(new TorusGeometry(0.67, 0.03, 8, 28), BRASS, { p: [x, 1.62, 0], r: [0, Math.PI / 2, 0] });
  // Funnel, dome and whistle.
  p.add(
    turned(
      [
        [0.3, 0],
        [0.2, 0.14],
        [0.2, 0.72],
        [0.3, 0.8],
        [0.3, 0.96],
        [0.2, 0.96],
        [0.18, 0.6],
      ],
      20,
    ),
    BLACK,
    { p: [2.36, 2.24, 0] },
  );
  m.add(new SphereGeometry(0.32, 18, 12, 0, 6.3, 0, 1.6), BRASS, { p: [0.9, 2.24, 0] });
  m.add(rod(0.32, 0.14, 0.01, 18), BRASS, { p: [0.9, 2.16, 0] });
  m.add(rod(0.05, 0.36, 0.01, 8), BRASS, { p: [0.1, 2.24, 0.12] });
  // Side tanks.
  for (const z of [-0.68, 0.68]) {
    p.add(box(2.7, 0.82, 0.34, 0.05), BLUE, { p: [0.05, 1.3, z] });
    m.add(box(2.4, 0.03, 0.02), BRASS, { p: [0.05, 1.62, z + Math.sign(z) * 0.18] });
    m.add(box(2.4, 0.03, 0.02), BRASS, { p: [0.05, 0.98, z + Math.sign(z) * 0.18] });
  }
  // Cab and coal.
  p.add(box(1.5, 0.95, 1.62, 0.04), BLUE, { p: [-1.5, 1.28, 0] });
  for (const x of [-2.18, -0.82])
    for (const z of [-0.74, 0.74]) p.add(box(0.12, 0.95, 0.12), BLUE, { p: [x, 2.2, z] });
  p.add(box(0.08, 0.95, 1.5), BLUE, { p: [-0.82, 2.2, 0] });
  p.add(box(1.86, 0.1, 1.9, 0.04), BLACK, { p: [-1.5, 2.7, 0] });
  p.add(box(0.6, 0.9, 1.5, 0.04), BLUE, { p: [-2.45, 1.26, 0] });
  for (let i = 0; i < 9; i++)
    p.add(new IcosahedronGeometry(0.17, 0), '#17181b', {
      p: [-2.45 + ((i % 3) - 1) * 0.16, 1.75, -0.5 + Math.floor(i / 3) * 0.5],
      r: [i, i * 2, 0],
    });
  p.add(new SphereGeometry(0.14, 10, 8), '#8a5a3c', { p: [-1.5, 2.24, 0.3] });
  p.add(box(0.3, 0.4, 0.36), '#e8a22b', { p: [-1.5, 1.92, 0.3] });
  m.add(rod(0.17, 0.2, 0.02, 14), BRASS, { p: [2.7, 2.38, 0], r: lie });
  p.add(rod(0.13, 0.03, 0.01, 14), '#fff4cc', { p: [2.9, 2.38, 0], r: lie });
  for (const z of [-0.78, 0.78]) p.add(box(0.9, 0.42, 0.24, 0.05), BLACK, { p: [2.05, 0.66, z] });
  buffers(p, 2.76);
  buffers(p, -2.8);
  root.add(p.build(paint), m.build(metal));
  const xs = [-1.3, -0.35, 0.6];
  const turning = wheels(xs, WHEEL, paint);
  root.add(...turning, ...wheels([-2.3], 0.24, paint));
  const rods = [-0.66, 0.66].map((z) => {
    const mesh = new Paint().add(box(2.2, 0.09, 0.05), '#c8d0d6').build(metal);
    mesh.position.z = z;
    root.add(mesh);
    return mesh;
  });
  return { root, turning, r: WHEEL, rods };
}

const PUFFS = 16;

export function createTrain() {
  const root = new Group();
  const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  const metal = new MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.85 });
  const loco = engine(paint, metal);
  const cars = [coach(paint), coach(paint)];
  // From the front of the train to the back, with the distance of each from the nose.
  const order = [
    { ...cars[0], back: 2.6 },
    { ...cars[1], back: 7.95 },
    { ...loco, back: 13.4 },
  ];
  order.forEach((car) => root.add(car.root));

  const steam = new InstancedMesh(
    new IcosahedronGeometry(0.5, 2),
    new MeshStandardMaterial({
      color: '#ffffff',
      roughness: 1,
      emissive: '#8f9ba6',
      emissiveIntensity: 0.35,
    }),
    PUFFS,
  );
  steam.frustumCulled = false;
  const m = new Matrix4();
  const q = new Quaternion();
  const spot = new Vector3();
  const size = new Vector3();

  return {
    root,
    steam,
    /** Puts the middle of the train at x, with steam trailing down the hill behind it. */
    place(x: number, time: number, speed: number) {
      const nose = x + 7.6;
      for (const { root: car, back, turning, r } of order) {
        const c = behind(nose, back);
        const pose = at(c);
        car.position.set(pose.x, pose.y + 0.02, pose.z);
        car.rotation.set(0, pose.yaw, pose.pitch, 'YZX');
        turning.forEach((wheel) => (wheel.rotation.z = -c / r));
      }
      const angle = -behind(nose, 13.4) / WHEEL;
      loco.rods.forEach((bar, i) => {
        const a = angle + i * (Math.PI / 2);
        bar.position.set(
          -0.35 + Math.cos(a) * 0.18,
          WHEEL + 0.08 + Math.sin(a) * 0.18,
          bar.position.z,
        );
      });
      loco.root.updateWorldMatrix(true, false);
      const push = Math.min(1, Math.abs(speed));
      for (let i = 0; i < PUFFS; i++) {
        const age = (time * 0.24 + x * 0.06 + i / PUFFS) % 1;
        const life = age < 0 ? age + 1 : age;
        spot.set(2.36, 3.25, 0).applyMatrix4(loco.root.matrixWorld);
        const wobble = Math.sin(i * 2.4) * 0.5;
        spot.x -= life * (1.2 + push * 5) + wobble * life;
        spot.y += life * (3.4 - push * 1.1);
        spot.z += Math.cos(i * 1.7) * life * 0.7;
        const s = (0.35 + life * 1.5) * (1 - Math.max(0, life - 0.55) / 0.45) * (0.7 + push * 0.35);
        m.compose(spot, q, size.setScalar(Math.max(0.0001, s)));
        steam.setMatrixAt(i, m);
      }
      steam.instanceMatrix.needsUpdate = true;
    },
  };
}
