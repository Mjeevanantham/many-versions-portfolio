import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import { printed } from '../bench/materials';

const LONG = 44;
const ROUND = 8;
const R = 0.105;

/** Woven cotton over wire: a flat colour with a lighter thread winding round it. */
const weave = (color: string, fleck: string) => {
  const t = printed(64, 64, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = fleck;
    ctx.lineWidth = 9;
    for (const shift of [-w, 0, w]) {
      ctx.beginPath();
      ctx.moveTo(shift, h);
      ctx.lineTo(shift + w, 0);
      ctx.stroke();
    }
  });
  t.wrapS = t.wrapT = 1000;
  return t;
};

const p = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const at = new Vector3();
const before = new Vector3();
const along = new Vector3();
const side = new Vector3();
const up = new Vector3();

/** A patch cord. Its shape is one curve, rebuilt whenever an end moves. */
export class Cord {
  readonly mesh: Mesh;
  private place = new BufferAttribute(new Float32Array((LONG + 1) * (ROUND + 1) * 3), 3);
  private facing = new BufferAttribute(new Float32Array((LONG + 1) * (ROUND + 1) * 3), 3);
  private uv = new BufferAttribute(new Float32Array((LONG + 1) * (ROUND + 1) * 2), 2);

  constructor(color: string, fleck: string) {
    const g = new BufferGeometry();
    const index: number[] = [];
    for (let i = 0; i < LONG; i++)
      for (let j = 0; j < ROUND; j++) {
        const a = i * (ROUND + 1) + j;
        const b = a + ROUND + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    g.setIndex(index);
    g.setAttribute('position', this.place.setUsage(DynamicDrawUsage));
    g.setAttribute('normal', this.facing.setUsage(DynamicDrawUsage));
    g.setAttribute('uv', this.uv.setUsage(DynamicDrawUsage));
    this.mesh = new Mesh(g, new MeshStandardMaterial({ map: weave(color, fleck), roughness: 0.9 }));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** From the hole in the shelf to the tail of the plug. `out` points away from the plug. */
  shape(hole: Vector3, tail: Vector3, out: Vector3, sway: number) {
    const reach = hole.distanceTo(tail);
    const slack = Math.min(1, reach / 4);
    p[0].copy(hole);
    p[1].copy(hole).add(at.set(sway * 0.5, 0.5 + reach * 0.12, 0.9 * slack));
    p[2].copy(tail).addScaledVector(out, 0.3 + 1.5 * slack);
    p[2].y -= 2.1 * slack;
    p[2].x += sway;
    p[3].copy(tail);
    side.set(1, 0, 0);
    let far = 0;
    before.copy(hole);
    for (let i = 0; i <= LONG; i++) {
      const t = i / LONG;
      const k = 1 - t;
      const b = [k * k * k, 3 * k * k * t, 3 * k * t * t, t * t * t];
      at.set(0, 0, 0);
      p.forEach((point, n) => at.addScaledVector(point, b[n]));
      along
        .set(0, 0, 0)
        .addScaledVector(p[0], -k * k)
        .addScaledVector(p[1], k * k - 2 * k * t)
        .addScaledVector(p[2], 2 * k * t - t * t)
        .addScaledVector(p[3], t * t)
        .normalize();
      far += at.distanceTo(before);
      before.copy(at);
      // Carrying the side direction along keeps the weave from twisting.
      side.addScaledVector(along, -side.dot(along)).normalize();
      up.crossVectors(along, side);
      for (let j = 0; j <= ROUND; j++) {
        const angle = (j / ROUND) * Math.PI * 2;
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        const n = i * (ROUND + 1) + j;
        const nx = side.x * x + up.x * y;
        const ny = side.y * x + up.y * y;
        const nz = side.z * x + up.z * y;
        this.place.setXYZ(n, at.x + nx * R, at.y + ny * R, at.z + nz * R);
        this.facing.setXYZ(n, nx, ny, nz);
        this.uv.setXY(n, (j / ROUND) * 2, far * 2.6);
      }
    }
    this.place.needsUpdate = this.facing.needsUpdate = this.uv.needsUpdate = true;
  }
}
