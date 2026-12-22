import {
  CatmullRomCurve3,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { palette } from './materials';

const BEADS = 84;
/** Share of the route where each caption ends: in, plan, tools, check. */
const STAGES = [3 / 16, 8 / 16, 13.5 / 16, 1];

/** A dotted path that shows one request travelling through the opened box. */
export function createRoute() {
  const beads = new InstancedMesh(
    new SphereGeometry(1, 10, 8),
    new MeshStandardMaterial({
      color: palette.signal,
      emissive: palette.signal,
      emissiveIntensity: 0.55,
      roughness: 0.4,
    }),
    BEADS,
  );
  beads.frustumCulled = false;
  beads.visible = false;
  const curve = new CatmullRomCurve3([], false, 'catmullrom', 0.5);
  const places = Array.from({ length: BEADS }, () => new Vector3());
  const matrix = new Matrix4();

  return {
    beads,
    /** front, controls and main are the z positions of those layers. */
    lay(front: number, controls: number, main: number) {
      const loop = main + 0.95;
      curve.points = (
        [
          [-1.45, -1.65, front + 2.6],
          [-1.45, -1.65, controls + 1.5],
          [-1.45, -1.2, controls - 0.9],
          // Round the model while it plans.
          [-0.5, -0.75, loop],
          [0.75, 0.5, loop],
          [-0.5, 1.75, loop],
          [-1.75, 0.5, loop],
          [-0.5, 0.5, main + 0.9],
          // Out to three tools and back past the model's side of the board.
          [0.9, 1.4, main + 1.9],
          [2.1, 1.35, main + 0.6],
          [3.2, 1.2, main + 1.8],
          [3.75, 0.3, main + 1.4],
          [2.9, -0.1, main + 1.7],
          [2.1, -0.15, main + 0.6],
          // The check, then the lamp on the front.
          [2.25, -1.3, controls - 0.8],
          [2.25, -1.65, controls + 1.5],
          [2.25, -1.65, front + 2.6],
        ] as [number, number, number][]
      ).map((p) => new Vector3(...p));
      places.forEach((p, i) => curve.getPoint(i / (BEADS - 1), p));
    },
    /** Shows the path at a given strength. Without a time it rests, evenly dotted. */
    show(strength: number, time?: number) {
      beads.visible = strength > 0;
      if (!beads.visible) return -1;
      const head = time === undefined ? -1 : (time / 9) % 1;
      places.forEach((p, i) => {
        const behind = head - i / (BEADS - 1);
        const glow = head < 0 ? 0 : behind >= 0 ? Math.exp(-behind * 26) : 0;
        const size = (0.09 + 0.17 * glow) * strength;
        matrix.makeScale(size, size, size).setPosition(p);
        beads.setMatrixAt(i, matrix);
      });
      beads.instanceMatrix.needsUpdate = true;
      return head < 0 ? -1 : STAGES.findIndex((end) => head <= end);
    },
  };
}
