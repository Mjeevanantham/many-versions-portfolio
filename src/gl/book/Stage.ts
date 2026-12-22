import {
  Box3,
  type CanvasTexture,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene as World3D,
  ShadowMaterial,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Moment, World } from '@/motion/ride';
import { box, rod } from '../bench/kit';
import { printed } from '../bench/materials';
import { Paint } from '../paint';
import { cornersOf, fit, type Framing, type Region } from '../rig';
import { createScenes } from './scenes';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

const W = 6.5;
const D = 9;
const COVER = 0.18;
const LEAF = 0.035;
/** Height of the open pages above the table. */
const TOP = COVER + LEAF * 4;

const CLOTH = '#b51f33';

/** One stiff page, or the front cover. Drawn lying closed on the right, hinged at x = 0. */
function leaf(material: MeshStandardMaterial, cover?: CanvasTexture) {
  const root = new Group();
  const p = new Paint();
  if (cover) {
    p.add(box(W + 0.35, COVER, D + 0.5, 0.05), CLOTH, { p: [(W + 0.35) / 2, COVER / 2 + LEAF, 0] });
    // Three rows of white thread hold a red account book together.
    for (let row = 0; row < 3; row++)
      for (let z = -D / 2; z < D / 2 + 0.1; z += 0.42)
        p.add(box(0.05, 0.03, 0.26), '#ffffff', { p: [0.32 + row * 0.24, COVER + LEAF + 0.01, z] });
  }
  p.add(box(W, LEAF, D), '#fbfcfb', { p: [W / 2 + 0.02, LEAF / 2, 0] });
  for (const y of [-0.004, LEAF + 0.004]) {
    if (cover && y > 0) continue;
    for (let z = -D / 2 + 0.6; z < D / 2 - 0.2; z += 0.46)
      p.add(box(W - 0.1, 0.004, 0.025), '#bcd9d2', { p: [W / 2, y, z] });
    p.add(box(0.03, 0.006, D - 0.1), '#e07682', { p: [W - 0.8, y, 0] });
  }
  root.add(p.build(material));
  if (cover) {
    const label = new Mesh(
      new PlaneGeometry(3.3, 2.2),
      new MeshStandardMaterial({ map: cover, roughness: 0.8 }),
    );
    label.rotation.x = -Math.PI / 2;
    label.position.set(3.7, COVER + LEAF + 0.012, -1.2);
    label.receiveShadow = true;
    root.add(label);
  }
  return root;
}

const label = (name: string) =>
  printed(768, 512, (ctx, w, h) => {
    ctx.fillStyle = '#fbfcfb';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1d2b57';
    ctx.lineWidth = 10;
    ctx.strokeRect(26, 26, w - 52, h - 52);
    ctx.lineWidth = 3;
    ctx.strokeRect(44, 44, w - 88, h - 88);
    ctx.fillStyle = '#1d2b57';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = "760 210px 'Besley Variable', Rockwell, serif";
    ctx.fillText(name, w / 2, h * 0.52);
  });

/** A red account book on a mint table. Each page turned folds one paper scene and opens the next. */
export class Stage implements World {
  private renderer: WebGLRenderer;
  private scene = new World3D();
  private camera = new PerspectiveCamera(24, 1, 1, 200);
  private paper = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  private leaves: Group[];
  private scenes = createScenes(this.paper);
  private poses: Framing[] = [];
  private size = [1, 1];

  constructor(canvas: HTMLCanvasElement, name: string, low: boolean) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    const { scene, paper } = this;

    const base = new Paint();
    base.add(box(W + 0.35, COVER, D + 0.5, 0.05), CLOTH, { p: [(W + 0.35) / 2, COVER / 2, 0] });
    base.add(box(0.5, 0.12, D + 0.5, 0.05), CLOTH, { p: [0, 0.07, 0] });
    base.add(box(W, LEAF, D), '#fbfcfb', { p: [W / 2, COVER + LEAF / 2, 0] });
    // A pencil within reach.
    base.add(rod(0.13, 4.6, 0.01, 6), '#f6ab2f', {
      p: [8.1, 0.13, 3.4],
      r: [-Math.PI / 2, 0, -0.18],
    });
    base.add(rod(0.14, 0.4, 0.02, 12), '#cf2b40', {
      p: [8.1, 0.13, 3.7],
      r: [-Math.PI / 2, 0, -0.18],
    });
    scene.add(base.build(paper));

    this.leaves = [label(name), undefined, undefined, undefined].map((cover) => leaf(paper, cover));
    scene.add(...this.leaves);
    for (const { sheets } of this.scenes) {
      for (const { root } of sheets) {
        root.position.y = TOP;
        scene.add(root);
      }
    }

    const table = new Mesh(
      new PlaneGeometry(120, 80),
      new ShadowMaterial({ color: '#0b3b45', opacity: 0.34 }),
    );
    table.rotation.x = -Math.PI / 2;
    table.receiveShadow = true;
    scene.add(table);

    scene.add(new HemisphereLight('#f4fbff', '#cfe0d6', 1.7));
    const sun = new DirectionalLight('#fff4e2', 2.5);
    sun.position.set(-9, 17, 11);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
    sun.shadow.radius = 5;
    sun.shadow.intensity = 0.75;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, {
      left: -11,
      right: 11,
      top: 10,
      bottom: -10,
      near: 4,
      far: 40,
    });
    scene.add(sun);
  }

  resize(width: number, height: number, ratio: number, narrow: boolean, free: number[]) {
    this.size = [width, height];
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    const closed = new Box3(v(0, 0, -D / 2), v(W + 0.4, 0.5, D / 2 + 0.3));
    const open = new Box3(v(-W - 0.2, 0, -3.6), v(W + 0.2, 5.4, D / 2));
    const from = [
      v(0.35, 1.5, 1),
      v(-0.16, 0.62, 1),
      v(0.18, 0.56, 1),
      v(-0.2, 0.66, 1),
      v(0.14, 0.8, 1),
    ];
    this.poses = from.map((direction, i) => {
      const wide: Region = i
        ? { x: 0.36, y: 0.12, w: 0.62, h: 0.8 }
        : { x: 0.55, y: 0.12, w: 0.4, h: 0.76 };
      const room = Math.max(0.16, Math.min(i ? 0.46 : 0.36, free[i] - 0.11));
      const tall: Region = { x: i ? 0.03 : 0.12, y: 0.085, w: i ? 0.94 : 0.72, h: room };
      return fit(this.camera, cornersOf(i ? open : closed), direction, narrow ? tall : wide);
    });
  }

  draw({ stop, hold, time, look }: Moment) {
    const { camera } = this;
    /** How far each leaf has turned, from 0 on the right to half a circle on the left. */
    const turned = this.leaves.map((_, i) => Math.min(1, Math.max(0, stop - i)) * Math.PI);
    this.leaves.forEach((page, i) => {
      page.rotation.z = turned[i];
      const right = COVER + LEAF * (4 - i);
      page.position.y = mix(right, TOP, turned[i] / Math.PI);
    });
    this.scenes.forEach(({ sheets, play }, i) => {
      const left = turned[i];
      const right = turned[i + 1] ?? 0;
      // A closed scene is a stack of flat paper inside the book, so there is nothing to see.
      const visible = left - right > 0.06;
      for (const sheet of sheets) {
        sheet.root.visible = visible;
        if (visible) sheet.fold(right, left);
      }
      if (visible) play(stop > i + 1 ? 1 : stop === i + 1 ? hold : 0, time);
    });

    const i = Math.min(this.poses.length - 2, Math.floor(stop));
    const t = Math.min(1, stop - i);
    const a = this.poses[i];
    const b = this.poses[i + 1];
    camera.position.lerpVectors(a.position, b.position, t);
    camera.quaternion.slerpQuaternions(a.turn, b.turn, t);
    camera.translateX(look[0] * 1.6);
    camera.translateY(-look[1] * 0.9);
    camera.rotateY(look[0] * 0.035);
    camera.rotateX(look[1] * 0.02);
    const [w, h] = this.size;
    camera.setViewOffset(
      w,
      h,
      mix(a.shift[0], b.shift[0], t) * w,
      mix(a.shift[1], b.shift[1], t) * h,
      w,
      h,
    );
    this.renderer.render(this.scene, camera);
  }

  warm() {
    this.renderer.compile(this.scene, this.camera);
  }
}
