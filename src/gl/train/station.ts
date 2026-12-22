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
import { printed } from '../bench/materials';
import { Paint } from '../paint';

/** What one station's name board says. The words come from the page itself. */
export interface Sign {
  name: string;
  line: string;
}

/** Indian station boards: black letters on yellow, on two posts, with a small line underneath. */
function board({ name, line }: Sign): Texture {
  return printed(1024, 420, (ctx, w, h) => {
    ctx.fillStyle = '#ffc917';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#17130a';
    ctx.lineWidth = 12;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.fillStyle = '#17130a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const write = (text: string, size: number, weight: number, y: number) => {
      let px = size;
      do ctx.font = `${weight} ${px}px "Overpass Variable", Arial, sans-serif`;
      while (ctx.measureText(text).width > w - 110 && (px -= 4) > 30);
      ctx.fillText(text, w / 2, y);
    };
    write(name, 190, 800, line ? h * 0.44 : h * 0.54);
    if (line) write(line, 74, 650, h * 0.79);
  });
}

function building(p: Paint) {
  const wall = '#f1e6c9';
  const trim = '#2f6b57';
  p.add(box(7.4, 2.5, 2.3, 0.04), wall, { p: [0, 1.55, 0] });
  p.add(box(7.6, 0.4, 2.5, 0.04), '#a4502f', { p: [0, 0.45, 0] });
  // Tiled roof: two slopes and a ridge.
  const gable = new Shape();
  gable.moveTo(-1.9, 0);
  gable.lineTo(0, 1.35);
  gable.lineTo(1.9, 0);
  gable.closePath();
  p.add(plate(gable, 8.2, 0), '#b4532f', { p: [0, 2.75, 0], r: [0, Math.PI / 2, 0] });
  for (let i = 0; i < 17; i++)
    for (const s of [-1, 1])
      p.add(box(0.1, 0.07, 2.36), '#964224', {
        p: [-4 + i * 0.5, 3.45, s * 0.98],
        r: [s * 0.617, 0, 0],
      });
  p.add(box(8.3, 0.16, 0.3), '#8c3b1f', { p: [0, 4.12, 0] });
  // Awning over the platform.
  p.add(box(8, 0.1, 1.7), trim, { p: [0, 2.62, 1.85], r: [0.16, 0, 0] });
  for (const x of [-3.6, -1.2, 1.2, 3.6])
    p.add(rod(0.07, 2.3, 0.01, 8), trim, { p: [x, 0.24, 2.5] });
  for (const x of [-2.6, 2.6]) {
    p.add(box(1.25, 1.2, 0.1), trim, { p: [x, 1.65, 1.16] });
    p.add(box(0.5, 1, 0.12), '#31434f', { p: [x - 0.28, 1.65, 1.18] });
    p.add(box(0.5, 1, 0.12), '#31434f', { p: [x + 0.28, 1.65, 1.18] });
  }
  p.add(box(1.2, 1.85, 0.12), trim, { p: [0, 1.2, 1.16] });
  p.add(box(0.98, 1.7, 0.14), '#3f2a1f', { p: [0, 1.15, 1.18] });
}

function platform(p: Paint) {
  p.add(box(17, 0.42, 3.6, 0.05), '#c7b698', { p: [0, 0.05, 0] });
  // The painted edge.
  for (let i = 0; i < 17; i++)
    p.add(box(1, 0.05, 0.3), i % 2 ? '#fbf6e6' : '#d8432f', { p: [-8 + i, 0.27, 1.64] });
  for (const x of [-6.6, 6.2]) {
    p.add(box(1.5, 0.08, 0.45), '#7a5233', { p: [x, 0.66, 0.1] });
    p.add(box(1.5, 0.34, 0.07), '#7a5233', { p: [x, 0.94, -0.13] });
    for (const s of [-0.6, 0.6]) p.add(box(0.08, 0.42, 0.42), '#38424a', { p: [x + s, 0.45, 0.1] });
  }
  for (const x of [-7.7, 7.7]) {
    p.add(rod(0.05, 2.9, 0.01, 8), '#38424a', { p: [x, 0.2, -0.8] });
    p.add(new CylinderGeometry(0.1, 0.26, 0.26, 10), '#38424a', { p: [x, 3.1, -0.8] });
    p.add(new CylinderGeometry(0.14, 0.14, 0.12, 10), '#ffe9ae', { p: [x, 2.94, -0.8] });
  }
}

/** A platform, its building, and the yellow board the camera stops for. */
export function createStation(sign: Sign, { house = true } = {}) {
  const root = new Group();
  const p = new Paint();
  platform(p);
  if (house) {
    const b = new Paint();
    building(b);
    const mesh = b.build(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
    mesh.position.set(-3.4, 0.06, -3.2);
    root.add(mesh);
  }
  const w = 6.4;
  const h = 2.62;
  const x = house ? 4.4 : 0;
  for (const s of [-1, 1])
    p.add(rod(0.13, 5.1, 0.02, 10), '#17130a', { p: [x + (s * w) / 2.6, 0.1, -1.02] });
  p.add(box(w + 0.16, h + 0.16, 0.14, 0.03), '#17130a', { p: [x, 4.3, -0.9] });
  root.add(p.build(new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })));
  const paint = board(sign);
  const face = new Mesh(
    new PlaneGeometry(w, h),
    new MeshStandardMaterial({
      map: paint,
      roughness: 0.6,
      emissive: '#ffffff',
      emissiveMap: paint,
      emissiveIntensity: 0.3,
    }),
  );
  face.position.set(x, 4.3, -0.82);
  face.receiveShadow = true;
  root.add(face);
  return root;
}
