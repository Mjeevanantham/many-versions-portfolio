import {
  Box3,
  Color,
  DirectionalLight,
  Fog,
  Mesh,
  type Object3D,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { cornersOf, fit, type Framing, lightRoom, type Region } from '../rig';
import { createClock } from './clock';
import { createMat, LOAD, SPARES } from './mat';
import { createMaterials, palette } from './materials';
import { createMonitor } from './monitor';
import { createRouter } from './router';
import { createTorch } from './torch';

/** Corners of each group in its own space, so a turned object is measured tightly. */
function outline(groups: Object3D[]) {
  return groups.flatMap((group) => {
    const local = new Box3();
    group.children.forEach((child) => {
      // The clock's numerals sit inside its frame, so the frame already covers them.
      if (!(child instanceof Mesh)) return;
      const mesh = child;
      mesh.geometry.computeBoundingBox();
      local.union(mesh.geometry.boundingBox!);
    });
    group.updateWorldMatrix(true, false);
    return cornersOf(local).map((c) => c.applyMatrix4(group.matrixWorld));
  });
}

/** Everything the camera and lamp need for one stop along the bench. */
interface Pose extends Framing {
  lamp: Vector3;
  from: Vector3;
  reach: number;
}
export type Machine = 'router' | 'clock' | 'torch';
export type View =
  | 'hero'
  | 'driver'
  | 'parts'
  | 'board'
  | 'trays'
  | Machine
  | `${Machine}Open`
  | 'monitor'
  | 'spares';

/** Where each machine stands along the bench. */
const PLACE = { router: 48, clock: 72, torch: 96, monitor: 124 };
const MACHINES = ['router', 'clock', 'torch'] as const;
export const isMachine = (view: View): view is Machine => MACHINES.includes(view as Machine);

const box = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number) =>
  cornersOf(new Box3(new Vector3(x1, y1, z1), new Vector3(x2, y2, z2)));
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(24, 1, 1, 260);
  readonly machines;
  readonly monitor;
  readonly mat;
  /** Seconds until every part has landed in its tray. */
  readonly load = LOAD;
  private key = new DirectionalLight('#fff1de', 2);
  private fog = new Fog(palette.mat, 48, 120);
  private width = 1;
  private height = 1;
  private poses!: Record<View, Pose>;

  /** What the flip clock counts to. */
  private count: number;
  constructor(canvas: HTMLCanvasElement, { shadow = 2048, count = 50 } = {}) {
    this.count = count;
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.background = new Color(palette.mat);
    this.scene.fog = this.fog;
    this.scene.environment = lightRoom(this.renderer);
    this.scene.environmentIntensity = 0.6;
    const materials = createMaterials();

    this.mat = createMat(materials);
    this.machines = {
      router: createRouter(materials),
      clock: createClock(materials),
      torch: createTorch(materials),
    };
    this.monitor = createMonitor(materials);
    this.monitor.root.position.set(PLACE.monitor, 9.45, 0);
    this.monitor.head.rotation.set(-0.05, 0.12, 0);
    this.scene.add(this.mat.root, this.monitor.root);
    for (const name of MACHINES) {
      const { root } = this.machines[name];
      root.position.x = PLACE[name];
      this.scene.add(root);
    }

    this.key.castShadow = true;
    this.key.shadow.mapSize.set(shadow, shadow);
    this.key.shadow.radius = 7;
    this.key.shadow.intensity = 0.85;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.03;
    this.key.shadow.camera.near = 10;
    this.key.shadow.camera.far = 90;
    this.scene.add(this.key, this.key.target);
  }

  /** Works out every camera stop for this screen shape. Phones keep the subject in the top half. */
  resize(width: number, height: number, ratio: number, narrow: boolean) {
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;

    const pick = <T>(phone: T, desktop: T) => (narrow ? phone : desktop);
    const top: Region = { x: 0.04, y: 0.09, w: 0.92, h: 0.4 };
    const right: Region = { x: 0.45, y: 0.14, w: 0.52, h: 0.74 };
    const left: Region = { x: 0.03, y: 0.12, w: 0.6, h: 0.8 };
    const bench = { at: v(5, 0, -1), reach: 20, from: v(-0.55, 1.15, 0.5) };

    // Wide screens open a machine along a diagonal; phones open it upward.
    const turns: Record<Machine, [number, number, number]> = pick(
      { router: [-1.12, 0, 0.32], clock: [-1.05, 0, -0.3], torch: [-1.2, 0, 0.5] },
      { router: [-0.12, -0.98, 0], clock: [-0.1, 0.92, 0], torch: [-0.08, -1.12, 0] },
    );
    const machine = (
      name: Machine,
      from: Vector3,
      shut: Region,
      open: Region,
    ): Record<string, Pose> => {
      const { root, layers } = this.machines[name];
      root.rotation.set(...turns[name], 'YXZ');
      const lamp = { at: v(PLACE[name], 3, 0), reach: 17, from: v(-0.35, 1.2, 0.75) };
      this.open(name, 1);
      const apart = outline(layers);
      this.open(name, 0);
      return {
        [name]: this.frame(outline(layers), from, shut, lamp),
        [`${name}Open`]: this.frame(apart, from, open, lamp),
      };
    };
    const shut = pick({ x: 0.14, y: 0.12, w: 0.72, h: 0.36 }, { x: 0.12, y: 0.2, w: 0.42, h: 0.6 });
    const open = pick(
      { x: 0.04, y: 0.085, w: 0.92, h: 0.5 },
      { x: 0.02, y: 0.1, w: 0.63, h: 0.82 },
    );

    this.poses = {
      hero: this.frame(
        pick(box(0.4, -0.8, -10.4, 14, 0.6, 7.8), box(-15.2, -0.8, -10.4, 17, 0.6, 8)),
        pick(v(-0.06, 1, 0.42), v(-0.05, 1, 0.62)),
        pick({ x: -0.04, y: 0.08, w: 1.08, h: 0.54 }, { x: 0, y: 0, w: 1.02, h: 1.02 }),
        bench,
      ),
      driver: this.frame(
        box(0.6, 0, 0.9, 12.6, 1, 2.9),
        v(-0.25, 0.75, 1),
        pick(top, right),
        bench,
      ),
      parts: this.frame(
        box(0.8, 0, 3.9, 13.6, 1.6, 7.4),
        v(0.12, 0.62, 1),
        pick(top, right),
        bench,
      ),
      board: this.frame(
        box(0.9, 0, -6, 8.3, 1, -0.6),
        v(0.22, 1, 0.8),
        pick(top, { x: 0.47, y: 0.3, w: 0.4, h: 0.6 }),
        bench,
      ),
      trays: this.frame(
        pick(box(0.8, 0, -6, 13.6, 1, 7.4), box(0.8, 0, -10, 16.4, 1, 7.4)),
        v(0.4, 0.62, 0.9),
        pick(top, { x: 0.46, y: 0.22, w: 0.56, h: 0.7 }),
        bench,
      ),
      // The first machine has the longest text, so on phones it gets less height.
      ...machine(
        'router',
        pick(v(0.35, 0.42, 1), v(0.05, 0.42, 1)),
        pick({ ...shut, y: 0.1, h: 0.32 }, shut),
        pick({ ...open, h: 0.41 }, open),
      ),
      ...machine('clock', pick(v(-0.3, 0.42, 1), v(-0.05, 0.4, 1)), shut, open),
      ...machine('torch', pick(v(0.3, 0.5, 1), v(0.05, 0.5, 1)), shut, open),
      monitor: this.frame(
        box(116.6, pick(4, 0.4), -2, 131.4, 14.1, 1),
        pick(v(0.04, 0.2, 1), v(0.22, 0.24, 1)),
        pick({ x: 0.05, y: 0.085, w: 0.9, h: 0.36 }, { ...left, x: 0.035, w: 0.57 }),
        { at: v(PLACE.monitor, 4, 0), reach: 20, from: v(0.42, 1.25, 0.75) },
      ),
      spares: this.frame(
        box(SPARES - 7, 0, -5, SPARES + 8, 1.6, 5.5),
        v(-0.18, 0.8, 0.9),
        pick(top, { x: 0.5, y: 0.14, w: 0.47, h: 0.74 }),
        { at: v(SPARES, 0, 0), reach: 16, from: v(-0.55, 1.15, 0.5) },
      ),
    } as Record<View, Pose>;
  }

  private frame(
    corners: Vector3[],
    from: Vector3,
    region: Region,
    lamp: { at: Vector3; reach: number; from: Vector3 },
  ): Pose {
    return {
      ...fit(this.camera, corners, from, region),
      lamp: lamp.at,
      from: lamp.from.clone().normalize(),
      reach: lamp.reach,
    };
  }

  /** Opens a machine. It rises as it opens, so no part sinks into the mat. */
  open(name: Machine, amount: number) {
    const { root, setOpen } = this.machines[name];
    setOpen(amount);
    if (name === 'clock') this.machines.clock.count(this.count * amount);
    root.position.y = 0;
    root.updateMatrixWorld(true);
    root.position.y = 1.4 * amount - new Box3().setFromObject(root).min.y;
    root.updateMatrixWorld(true);
  }

  /** Places the camera and lamp part of the way from one stop to the next. */
  look(from: View, to: View, t: number) {
    const a = this.poses[from];
    const b = this.poses[to];
    const { camera, width, height, key, fog } = this;
    camera.position.lerpVectors(a.position, b.position, t);
    // Lift a little on long moves, as a hand would carry a lens over the bench.
    const travel = a.position.distanceTo(b.position);
    camera.position.y += Math.sin(t * Math.PI) * Math.min(6, travel * 0.09);
    camera.quaternion.slerpQuaternions(a.turn, b.turn, t);
    camera.setViewOffset(
      width,
      height,
      mix(a.shift[0], b.shift[0], t) * width,
      mix(a.shift[1], b.shift[1], t) * height,
      width,
      height,
    );
    // The monitor's stand would otherwise show at the edge of other views.
    const seen = (name: string) => (t < 1 && from.startsWith(name)) || to.startsWith(name);
    this.monitor.root.visible = seen('monitor');
    for (const name of MACHINES) this.machines[name].root.visible = seen(name);
    // Only the far edge of the mat fades out, never the subject.
    const distance = mix(a.distance, b.distance, t);
    fog.near = distance + 14;
    fog.far = distance + 75;

    const reach = mix(a.reach, b.reach, t);
    key.target.position.lerpVectors(a.lamp, b.lamp, t);
    key.position
      .lerpVectors(a.from, b.from, t)
      .normalize()
      .multiplyScalar(50)
      .add(key.target.position);
    const shadow = key.shadow.camera;
    shadow.left = shadow.bottom = -reach;
    shadow.right = shadow.top = reach;
    shadow.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
