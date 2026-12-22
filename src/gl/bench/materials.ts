import {
  CanvasTexture,
  Color,
  DoubleSide,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { seeded } from './kit';

/** Shared with the page styles. Change them in both places. */
export const palette = {
  mat: '#a3b6c4',
  tray: '#8ba1b1',
  ink: '#321538',
  board: '#54215c',
  copper: '#c9814f',
  /** Only for things a visitor can press. */
  press: '#f2541b',
  /** Moving points on the monitor. */
  signal: '#e39a12',
  petrol: '#1d5a68',
  plate: '#e9edee',
};

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

/** Fine grain for moulded and powder-coated surfaces. */
function grain(size: number, seed: number, blur: number, repeat: number) {
  const random = seeded(seed);
  const [c, ctx] = canvas(size, size);
  const image = ctx.createImageData(size, size);
  const raw = Float32Array.from({ length: size * size }, random);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let sum = 0;
      let n = 0;
      for (let j = -blur; j <= blur; j++)
        for (let i = -blur; i <= blur; i++) {
          sum += raw[((y + j + size) % size) * size + ((x + i + size) % size)];
          n++;
        }
      const v = 128 + (sum / n - 0.5) * 255 * (blur * 1.6 + 1);
      image.data.set([v, v, v, 255], (y * size + x) * 4);
    }
  ctx.putImageData(image, 0, 0);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(repeat, repeat);
  return t;
}

/** Straight brushing marks for rolled steel. */
function brushed() {
  const random = seeded(5);
  const [c, ctx] = canvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const v = Math.floor(90 + random() * 80);
    ctx.fillStyle = `rgba(${v},${v},${v},.35)`;
    ctx.fillRect(random() * 256 - 60, random() * 256, 60 + random() * 200, 1);
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(0.25, 0.25);
  return t;
}

export function createMaterials() {
  const fine = grain(256, 3, 1, 0.5);
  const soft = grain(256, 9, 2, 0.35);
  const brush = brushed();
  const std = (color: string, roughness: number, metalness = 0, extra = {}) =>
    new MeshStandardMaterial({ color: new Color(color), roughness, metalness, ...extra });

  return {
    mat: std(palette.mat, 0.78, 0, { bumpMap: soft, bumpScale: 0.16 }),
    ivory: std('#e6e4dc', 0.42, 0, { bumpMap: fine, bumpScale: 0.25 }),
    petrol: std(palette.petrol, 0.5, 0.1, { bumpMap: fine, bumpScale: 0.6 }),
    dark: std('#2a2230', 0.48, 0, { bumpMap: fine, bumpScale: 0.3 }),
    black: std('#1c1720', 0.32),
    rubber: std('#332a38', 0.9),
    board: std(palette.board, 0.38, 0.05),
    boardEdge: std('#b99a6b', 0.7),
    steel: std('#c9ced2', 0.3, 1, { roughnessMap: brush, bumpMap: brush, bumpScale: 0.15 }),
    chrome: std('#dfe4e8', 0.13, 1),
    lead: std('#aeb6bc', 0.34, 1),
    brass: std('#d3a24c', 0.27, 1),
    copper: std(palette.copper, 0.28, 1),
    ceramic: std('#c9925f', 0.45),
    sleeve: std('#3a4f8c', 0.35),
    press: std(palette.press, 0.36, 0, { bumpMap: fine, bumpScale: 0.2 }),
    tape: std('#e2c25a', 0.5),
    core: std('#6f757b', 0.45, 0.85),
    ribbon: new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.5,
      side: DoubleSide,
    }),
    lamp: std('#ffd9a0', 0.25, 0, { emissive: new Color('#ff9d42'), emissiveIntensity: 1.1 }),
    glass: new MeshPhysicalMaterial({
      color: '#dcebf2',
      roughness: 0.04,
      metalness: 0,
      transparent: true,
      opacity: 0.22,
      clearcoat: 1,
      depthWrite: false,
    }),
  };
}
export type Materials = ReturnType<typeof createMaterials>;

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

/** A printed layer: drawn once, then used as a colour map. */
export function printed(w: number, h: number, draw: Draw) {
  const [c, ctx] = canvas(w, h);
  draw(ctx, w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Circuit board artwork: routed copper, pads and a silkscreen grid. No words. */
export function boardArt(seed: number, w = 1024, h = 640) {
  return printed(w, h, (ctx) => {
    const random = seeded(seed);
    ctx.fillStyle = palette.board;
    ctx.fillRect(0, 0, w, h);
    const g = 16;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 95; i++) {
      const x = Math.round((random() * w) / g) * g;
      const y = Math.round((random() * h) / g) * g;
      const lanes = 1 + Math.floor(random() * 4);
      const dir = Math.floor(random() * 4);
      const a = 40 + random() * 220;
      const b = 30 + random() * 120;
      for (let k = 0; k < lanes; k++) {
        const ox = dir % 2 ? k * 9 : 0;
        const oy = dir % 2 ? 0 : k * 9;
        const sx = dir === 0 ? 1 : dir === 2 ? -1 : 0;
        const sy = dir === 1 ? 1 : dir === 3 ? -1 : 0;
        ctx.strokeStyle = 'rgba(142,78,150,.85)';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        const mx = x + ox + sx * a;
        const my = y + oy + sy * a;
        ctx.lineTo(mx, my);
        const t = 26;
        const ex = mx + (sx || 1) * t;
        const ey = my + (sy || 1) * t;
        ctx.lineTo(ex, ey);
        ctx.lineTo(ex + (sx ? 0 : b), ey + (sx ? b : 0));
        ctx.stroke();
        for (const [px, py] of [
          [x + ox, y + oy],
          [ex + (sx ? 0 : b), ey + (sx ? b : 0)],
        ]) {
          ctx.fillStyle = '#d9a05e';
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, 7);
          ctx.fill();
          ctx.fillStyle = '#2b1030';
          ctx.beginPath();
          ctx.arc(px, py, 2, 0, 7);
          ctx.fill();
        }
      }
    }
    ctx.strokeStyle = 'rgba(240,235,242,.75)';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, w - 28, h - 28);
  });
}
