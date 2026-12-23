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
  type Object3D,
  Scene,
  type Texture,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Moment, World } from '@/motion/ride';
import { cornersOf, fit, type Framing, lightRoom, type Region } from '../rig';
import { type Award, AWARD_TALL, createAward } from './award';
import { createLand } from './land';
import { height, smooth, STOPS } from './line';
import { createNotices, NOTICE } from './notices';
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

/** How far to the side and how high the camera looks from at each station. */
const VIEW = [
  [0.3, 0.1],
  [0.3, 0.13],
  [0.36, 0.12],
  [0.4, 0.1],
  [0.3, 0.14],
];

/** Where the award stands, measured from its station: on the terrace in front of the line. */
const PLINTH = [6.7, -1.7, 7.4] as const;
/** The certificates stand further along the same terrace. */
const NOTICES = [17.6, -1.7, 7.8] as const;
/** Almost toward the camera, which looks from the side. */
const FACING = -0.24;

/** One stop of the page: the station it is at, and what stands there for the camera to look at. */
export interface Stop {
  station: number;
  shows?: 'award' | 'certificates';
}

/** The pictures printed on the award and on the certificates. */
export interface Prints {
  award?: Texture;
  certificates: Texture[];
}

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
  private award?: Award;
  private notices?: ReturnType<typeof createNotices>;

  constructor(
    canvas: HTMLCanvasElement,
    signs: Sign[],
    private stops: Stop[],
    low: boolean,
    prints: Prints,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.fog = this.fog;
    const keep: Vector3[] = [];
    if (prints.award || prints.certificates.length) {
      const env = lightRoom(this.renderer);
      const stand = (root: Object3D, shows: Stop['shows']) => {
        root.position.copy(this.spot(stops.find((stop) => stop.shows === shows)!));
        keep.push(root.position);
        this.scene.add(root);
      };
      if (prints.award) {
        this.award = createAward(prints.award, env, low);
        stand(this.award.root, 'award');
      }
      if (prints.certificates.length) {
        this.notices = createNotices(prints.certificates, env, low);
        stand(this.notices.root, 'certificates');
      }
    }
    this.land = createLand(low, keep);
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

  /** Where the award or the certificates stand. */
  private spot({ station, shows }: Stop) {
    const [x, y, z] = shows === 'award' ? PLINTH : NOTICES;
    return v(STOPS[station] + x, height(STOPS[station] + x) + y, z);
  }

  resize(width: number, height_: number, ratio: number, narrow: boolean, free: number[]) {
    this.size = [width, height_];
    this.narrow = narrow;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height_, false);
    this.camera.aspect = width / height_;
    this.poses = this.stops.map((stop, i) => {
      const { station, shows } = stop;
      const x = STOPS[station];
      const y = height(x);
      // The text changes sides at every stop, and the camera looks in from the side it is on.
      const left = i % 2 === 1;
      if (shows && this[shows === 'award' ? 'award' : 'notices']) {
        const { x: px, y: py, z: pz } = this.spot(stop);
        // Only the certificate has to fit. The roof and the stone may run off a wide screen.
        const [half, bottom, top] =
          shows === 'award'
            ? [1.4, -0.5, AWARD_TALL]
            : [NOTICE.wide / 2, NOTICE.low - 0.25, NOTICE.top + 0.5];
        // From the left, so the hillside is behind them and not the station board.
        return fit(
          this.camera,
          cornersOf(
            new Box3(v(px - half, py + bottom, pz - 0.7), v(px + half, py + top, pz + 0.7)),
          ),
          v(-0.36, 0.09, 1),
          narrow
            ? { x: 0.06, y: 0.09, w: 0.88, h: Math.max(0.2, free[i] - 0.13) }
            : { x: left ? 0.05 : 0.38, y: 0.1, w: 0.57, h: 0.82 },
          8,
        );
      }
      const subject = narrow
        ? new Box3(v(x + 0.6, y, -4), v(x + 8.2, y + 5.8, 1.2))
        : new Box3(v(x - 8, y - 0.4, -4), v(x + 8.4, y + 5.7, 1.2));
      const wide: Region =
        i === 0
          ? { x: 0.24, y: 0.42, w: 0.74, h: 0.48 }
          : { x: left ? 0.03 : 0.35, y: 0.22, w: 0.62, h: 0.62 };
      const [aside, above] = VIEW[station];
      return fit(
        this.camera,
        cornersOf(subject),
        v(left ? aside : -aside, above, 1),
        narrow
          ? { x: 0.04, y: 0.12, w: 0.92, h: Math.max(0.16, Math.min(0.34, free[i] - 0.17)) }
          : wide,
      );
    });
  }

  draw({ stop, hold, time, look }: Moment) {
    const { camera, sun, fog } = this;
    const last = this.stops.length - 1;
    const i = Math.min(last - 1, Math.floor(stop));
    const t = Math.min(1, stop - i);
    const from = this.stops[i].station;
    const to = this.stops[i + 1].station;
    const x = mix(STOPS[from], STOPS[to], t);
    this.speed = mix(this.speed, Math.min(1, Math.abs(x - this.lastX) * 3), 0.12);
    this.lastX = x;
    this.train.place(x, time, this.speed);

    const a = this.poses[i];
    const b = this.poses[i + 1];
    camera.position.lerpVectors(a.position, b.position, t);
    // The line climbs in a curve, so keep the camera level with the train and step back on the way.
    camera.position.y += height(x) - mix(height(STOPS[from]), height(STOPS[to]), t);
    const away = from === to ? 0 : Math.sin(t * Math.PI);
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

    // The award turns once while its text holds still, so its twist is seen from every side.
    const sway = Math.sin(time * 0.5) * 0.06;
    const played = (shows: Stop['shows']) => {
      const at = this.stops.findIndex((s) => s.shows === shows);
      return stop < at ? 0 : stop > at ? 1 : hold;
    };
    if (this.award)
      this.award.table.rotation.y = FACING + smooth(0.1, 0.9, played('award')) * Math.PI * 2 + sway;
    // The certificates turn one side at a time, and wait to be read.
    if (this.notices) {
      const { table, turn, sides } = this.notices;
      const read = played('certificates');
      let side = 0;
      for (let n = 1; n < sides; n++) side += smooth((n - 0.16) / sides, (n + 0.16) / sides, read);
      table.rotation.y = FACING - side * turn + sway * 0.5;
    }

    const climb = mix(from, to, t);
    const n = climb < 2 ? 0 : 1;
    const d = DAY[n];
    const e = DAY[n + 1];
    const k = Math.min(1, (climb - d.at) / (e.at - d.at));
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
