import {
  Box3,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Moment, World } from '@/motion/ride';
import { cornersOf, fit, type Framing, type Region } from '../rig';
import { createLand } from './land';
import { height, STOPS } from './line';
import { createStation, type Sign } from './station';
import { createTrain } from './train';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** The ride starts at first light and reaches the last station in full day. */
const DAY = [
  { at: 0, top: '#8fb9d6', low: '#ffe3c2', sun: '#ffd9a8', power: 2.7, from: [-0.75, 0.62, 0.75] },
  { at: 2, top: '#79b4da', low: '#e9f1ea', sun: '#fff0d6', power: 3, from: [-0.45, 0.95, 0.75] },
  { at: 4, top: '#5aa6da', low: '#dff1f6', sun: '#fffaf0', power: 3.2, from: [0.25, 1.15, 0.75] },
].map((d) => ({
  ...d,
  top: new Color(d.top),
  low: new Color(d.low),
  sun: new Color(d.sun),
  from: v(...(d.from as [number, number, number])).normalize(),
}));

export class Stage implements World {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(26, 1, 1, 420);
  private sun = new DirectionalLight('#fff', 3);
  private fog = new Fog('#fff', 60, 190);
  private train = createTrain();
  private land;
  private sky: Mesh;
  private poses: Framing[] = [];
  private size = [1, 1];
  private narrow = false;
  private lastX = 0;
  private speed = 0;

  constructor(canvas: HTMLCanvasElement, signs: Sign[], low: boolean) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.fog = this.fog;
    this.land = createLand(low);
    this.scene.add(this.land.root, this.train.root, this.train.steam);
    signs.forEach((sign, i) => {
      const station = createStation(sign);
      station.position.set(STOPS[i], height(STOPS[i]) - 0.08, -3.05);
      this.scene.add(station);
    });

    const plane = new PlaneGeometry(1, 1);
    plane.setAttribute('color', new Float32BufferAttribute(new Float32Array(12), 3));
    this.sky = new Mesh(
      plane,
      new MeshBasicMaterial({
        vertexColors: true,
        fog: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    this.scene.add(new HemisphereLight('#dcefff', '#7d8a4c', 1.35));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
    this.sun.shadow.radius = 4;
    this.sun.shadow.intensity = 0.8;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.05;
    const shadow = this.sun.shadow.camera;
    shadow.left = shadow.bottom = -22;
    shadow.right = shadow.top = 22;
    shadow.near = 10;
    shadow.far = 130;
    this.scene.add(this.sun, this.sun.target);
  }

  resize(width: number, height_: number, ratio: number, narrow: boolean, free: number[]) {
    this.size = [width, height_];
    this.narrow = narrow;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height_, false);
    this.camera.aspect = width / height_;
    const wide: Region[] = [
      { x: 0.24, y: 0.42, w: 0.74, h: 0.48 },
      { x: 0.03, y: 0.22, w: 0.62, h: 0.62 },
      { x: 0.35, y: 0.22, w: 0.62, h: 0.62 },
      { x: 0.03, y: 0.22, w: 0.62, h: 0.62 },
      { x: 0.35, y: 0.22, w: 0.62, h: 0.62 },
    ];
    const from = [
      v(-0.3, 0.1, 1),
      v(0.3, 0.13, 1),
      v(-0.36, 0.12, 1),
      v(0.4, 0.1, 1),
      v(-0.3, 0.14, 1),
    ];
    this.poses = STOPS.map((x, i) => {
      const y = height(x);
      const subject = narrow
        ? new Box3(v(x + 0.6, y, -4), v(x + 8.2, y + 5.8, 1.2))
        : new Box3(v(x - 8, y - 0.4, -4), v(x + 8.4, y + 5.7, 1.2));
      return fit(
        this.camera,
        cornersOf(subject),
        from[i],
        narrow
          ? { x: 0.04, y: 0.12, w: 0.92, h: Math.max(0.16, Math.min(0.34, free[i] - 0.17)) }
          : wide[i],
      );
    });
  }

  draw({ stop, time, look }: Moment) {
    const { camera, sun, fog } = this;
    const last = STOPS.length - 1;
    const i = Math.min(last - 1, Math.floor(stop));
    const t = Math.min(1, stop - i);
    const x = mix(STOPS[i], STOPS[i + 1], t);
    this.speed = mix(this.speed, Math.min(1, Math.abs(x - this.lastX) * 3), 0.12);
    this.lastX = x;
    this.train.place(x, time, this.speed);

    const a = this.poses[i];
    const b = this.poses[i + 1];
    camera.position.lerpVectors(a.position, b.position, t);
    // The line climbs in a curve, so keep the camera level with the train and step back on the way.
    camera.position.y += height(x) - mix(height(STOPS[i]), height(STOPS[i + 1]), t);
    const away = Math.sin(t * Math.PI);
    camera.position.z += away * (this.narrow ? 16 : 9);
    camera.position.y += away * 2;
    // No text covers the scene between stations, so a phone can show the train in the middle.
    if (this.narrow) camera.position.x -= away * 4.6;
    camera.quaternion.slerpQuaternions(a.turn, b.turn, t);
    camera.rotateX(-away * 0.03);
    // A little parallax, as if leaning toward the model.
    camera.translateX(look[0] * 0.9);
    camera.translateY(-look[1] * 0.45);
    const [w, h] = this.size;
    camera.setViewOffset(
      w,
      h,
      mix(a.shift[0], b.shift[0], t) * w,
      (mix(a.shift[1], b.shift[1], t) - (this.narrow ? away * 0.17 : 0)) * h,
      w,
      h,
    );

    const n = stop < 2 ? 0 : 1;
    const d = DAY[n];
    const e = DAY[n + 1];
    const k = Math.min(1, (stop - d.at) / (e.at - d.at));
    const low = d.low.clone().lerp(e.low, k);
    const top = d.top.clone().lerp(e.top, k);
    fog.color.copy(low);
    const colors = this.sky.geometry.attributes.color;
    [top, top, low, low].forEach((c, corner) => colors.setXYZ(corner, c.r, c.g, c.b));
    colors.needsUpdate = true;
    const distance = 380;
    const tall = Math.tan((camera.fov * Math.PI) / 360) * distance * 2;
    this.sky.quaternion.copy(camera.quaternion);
    this.sky.position
      .set(0, tall * 0.18, -distance)
      .applyQuaternion(camera.quaternion)
      .add(camera.position);
    this.sky.scale.set(tall * camera.aspect * 2.4, tall * 1.1, 1);
    fog.near = mix(a.distance, b.distance, t) + 18;
    fog.far = fog.near + 105;
    for (const { mesh, follow, color } of this.land.ridges) {
      mesh.position.x = (camera.position.x - 60) * follow;
      mesh.position.y = (camera.position.y - 6) * follow;
      (mesh.material as MeshBasicMaterial).color.copy(color).lerp(low, 0.18);
    }

    sun.color.copy(d.sun).lerp(e.sun, k);
    sun.intensity = mix(d.power, e.power, k);
    sun.target.position.set(x, height(x) + 1, 0);
    sun.position
      .copy(d.from)
      .lerp(e.from, k)
      .normalize()
      .multiplyScalar(70)
      .add(sun.target.position);
    this.renderer.render(this.scene, camera);
  }

  /** Makes every material ready before the ride, so nothing stutters on the way. */
  warm() {
    this.renderer.compile(this.scene, this.camera);
  }
}
