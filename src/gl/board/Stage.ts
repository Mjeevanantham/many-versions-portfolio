import {
  CustomBlending,
  OneFactor,
  ZeroFactor,
  Box3,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, rod, turned } from '../bench/kit';
import { printed } from '../bench/materials';
import { Paint } from '../paint';
import { cornersOf, fit, type Framing, lightRoom, type Region } from '../rig';
import { Cord } from './cord';

const COLS = 5;
const ROWS = 4;
const DX = 2.5;
const DY = 1.92;
const W = COLS * DX + 0.9;
const LOW = 1.25;
const H = LOW + ROWS * DY + 0.35;
const DEEP = 4.4;
/** The strip sits above its jack, so a hanging cord never hides the answer it belongs to. */
const STRIP = { w: 2.24, h: 0.74, y: 0.76 };
const LAMP = { x: 0.78, y: 0 };

const ENAMEL = '#14694e';
const FACE = '#0f5540';
const SHELF = '#0b3f30';
const PAPER = '#ffffff';
const CORDS = [
  ['#d6202f', '#f6a3a0'],
  ['#f4b11f', '#fff0c2'],
  ['#f4f6f2', '#c22f3a'],
  ['#d6202f', '#f6a3a0'],
  ['#f4f6f2', '#c22f3a'],
  ['#f4b11f', '#fff0c2'],
] as const;

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Centre of a jack on the face of the board. */
const spot = (i: number) =>
  v(((i % COLS) - (COLS - 1) / 2) * DX, LOW + (ROWS - 1 - Math.floor(i / COLS)) * DY + 0.62, 0);

interface Plug {
  root: Group;
  cord: Cord;
  home: Vector3;
  jack: Vector3;
  /** 0 is standing on the shelf, 1 is pushed home in a jack. */
  along: number;
  goal: number;
  /** Seconds left hovering before it gives up. */
  wait: number;
  sway: number;
  speed: number;
  lastX: number;
  line: number;
}

const UP = v(0, 1, 0);
const STANDING = new Quaternion();
const SEATED = new Quaternion().setFromUnitVectors(UP, v(0, 0, -1));
const TRAVEL = 1.15;
const m = new Matrix4();
const spare = v(0, 0, 0);
const turn = new Quaternion();
const tint = new Color();

/** A telephone exchange switchboard: one jack per question the site can answer. */
export class Stage {
  /** Called as a plug goes home. */
  onSeat?: () => void;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(26, 1, 1, 200);
  private plugs: Plug[];
  private glow: Float32Array;
  private aim: Float32Array;
  private shine: InstancedBufferAttribute;
  private halos: InstancedMesh;
  private clapper = new Group();
  private ring = 0;
  private wide!: Framing;
  private close!: Framing;
  private view = { position: v(0, 0, 0), turn: new Quaternion(), shift: [0, 0] };
  private narrow = false;
  private size = [1, 1];
  private welcome = -1;
  private fade = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private labels: string[],
    low: boolean,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    const { scene } = this;
    scene.environment = lightRoom(this.renderer);
    scene.environmentIntensity = 0.5;
    const count = COLS * ROWS;

    const enamel = new MeshStandardMaterial({ vertexColors: true, roughness: 0.34 });
    const metal = new MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 1 });
    const body = new Paint();
    const shiny = new Paint();
    body.add(box(W + 0.7, H + 1.5, 1.6, 0.32, 4), ENAMEL, { p: [0, H / 2 - 0.35, -0.95] });
    body.add(box(W, H - 0.72, 0.16, 0.1), FACE, { p: [0, H / 2 + 0.38, -0.12] });
    body.add(box(W + 1.1, 1.15, DEEP + 1.4, 0.24, 4), ENAMEL, { p: [0, -0.62, DEEP / 2 - 0.75] });
    const cloth = new Paint();
    cloth.add(box(W + 0.5, 0.12, DEEP - 0.35, 0.05), SHELF, { p: [0, -0.02, DEEP / 2 + 0.05] });
    shiny.add(box(W + 0.5, 0.1, 0.1), '#dfe5e2', { p: [0, 0.06, DEEP - 0.1] });
    for (let i = 0; i < count; i++) {
      const { x, y } = spot(i);
      const used = i < labels.length;
      shiny.add(new TorusGeometry(0.265, 0.075, 10, 28), '#e8b64c', { p: [x, y, 0] });
      body.add(rod(0.25, 0.05, 0.01, 24), used ? '#06140f' : '#e8ece8', {
        p: [x, y, -0.05],
        r: [Math.PI / 2, 0, 0],
      });
      if (used) {
        body.add(new TorusGeometry(0.2, 0.05, 8, 24), '#0a2f24', {
          p: [x + LAMP.x, y + LAMP.y, 0],
        });
        body.add(box(STRIP.w + 0.12, STRIP.h + 0.1, 0.06), SHELF, { p: [x, y + STRIP.y, -0.02] });
      }
    }
    // Two gongs on top. The clapper strikes them when a question comes in.
    for (const x of [-0.62, 0.62]) {
      shiny.add(
        turned(
          [
            [0.62, 0],
            [0.6, 0.12],
            [0.5, 0.32],
            [0.3, 0.44],
            [0, 0.48],
          ],
          32,
        ),
        '#dfe5e2',
        { p: [x, H + 0.72, -0.9] },
      );
      shiny.add(rod(0.07, 0.5, 0.02, 12), '#dfe5e2', { p: [x, H + 0.35, -0.9] });
    }
    const strike = new Paint();
    strike.add(rod(0.035, 0.75, 0.01, 8), '#dfe5e2');
    strike.add(new SphereGeometry(0.12, 16, 12), '#e8b64c', { p: [0, 0.78, 0] });
    this.clapper.add(strike.build(metal));
    this.clapper.position.set(0, H + 0.3, -0.55);
    const felt = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      envMapIntensity: 0.4,
    });
    scene.add(this.clapper, body.build(enamel), shiny.build(metal), cloth.build(felt));

    this.addLabels();

    this.glow = new Float32Array(labels.length);
    this.aim = new Float32Array(labels.length);
    this.shine = new InstancedBufferAttribute(this.glow, 1);
    const cap = new SphereGeometry(0.19, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    cap.rotateX(Math.PI / 2);
    cap.setAttribute('shine', this.shine);
    const opal = new MeshStandardMaterial({ color: '#b9cfc4', roughness: 0.3 });
    opal.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', 'attribute float shine; varying float vShine;\n$&')
        .replace('#include <begin_vertex>', 'vShine = shine;\n$&');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', 'varying float vShine;\n$&')
        .replace(
          '#include <emissivemap_fragment>',
          'totalEmissiveRadiance += vec3(2.6, 1.45, 0.32) * vShine;',
        );
    };
    const lamps = new InstancedMesh(cap, opal, labels.length);
    const halo = printed(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,170,70,1)');
      g.addColorStop(0.35, 'rgba(255,130,40,.4)');
      g.addColorStop(1, 'rgba(255,110,30,0)');
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });
    this.halos = new InstancedMesh(
      new PlaneGeometry(2.3, 2.3),
      new MeshBasicMaterial({
        map: halo,
        depthWrite: false,
        transparent: true,
        // Adds light to the board without darkening the clear background round it.
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        blendSrcAlpha: ZeroFactor,
        blendDstAlpha: OneFactor,
      }),
      labels.length,
    );
    labels.forEach((_, i) => {
      const { x, y } = spot(i);
      lamps.setMatrixAt(i, m.makeTranslation(x + LAMP.x, y + LAMP.y, 0));
      this.halos.setMatrixAt(i, m.makeTranslation(x + LAMP.x, y + LAMP.y, 0.06));
      this.halos.setColorAt(i, new Color(0, 0, 0));
    });
    scene.add(lamps, this.halos);

    this.plugs = CORDS.map(([color, fleck], i) => {
      const home = v((i - (CORDS.length - 1) / 2) * 1.9, 0.05, 2.5);
      const paint = new Paint();
      paint.add(rod(0.2, 0.98, 0.05, 20), color);
      paint.add(rod(0.215, 0.1, 0.02, 20), '#0a2f24', { p: [0, 0.86, 0] });
      const tip = new Paint();
      tip.add(rod(0.13, 0.32, 0.02, 16), '#e8b64c', { p: [0, 0.96, 0] });
      tip.add(rod(0.09, 0.2, 0.02, 16), '#e8b64c', { p: [0, 1.26, 0] });
      tip.add(new SphereGeometry(0.12, 16, 12), '#e8b64c', { p: [0, 1.5, 0] });
      const root = new Group();
      root.add(paint.build(enamel), tip.build(metal));
      root.position.copy(home);
      const cord = new Cord(color, fleck);
      cord.mesh.visible = false;
      scene.add(root, cord.mesh);
      const jack = v(0, 0, 0);
      const rest = { along: 0, goal: 0, wait: 0, sway: 0, speed: 0, lastX: home.x, line: -1 };
      return { root, cord, home, jack, ...rest };
    });
    const collars = new Paint();
    for (const { home } of this.plugs)
      collars.add(new TorusGeometry(0.27, 0.06, 8, 24), '#e8b64c', {
        p: [home.x, 0.06, home.z],
        r: [Math.PI / 2, 0, 0],
      });
    scene.add(collars.build(metal));

    const floor = new Mesh(
      new PlaneGeometry(120, 60),
      new ShadowMaterial({ color: '#7c1c3c', opacity: 0.3 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.2;
    floor.receiveShadow = true;
    scene.add(floor);
    scene.add(new HemisphereLight('#fff5f3', '#e9a9b0', 1.1));
    const sun = new DirectionalLight('#fff3e0', 2.7);
    sun.position.set(-8, 17, 15);
    sun.target.position.set(0, 3, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
    sun.shadow.radius = 4;
    sun.shadow.intensity = 0.8;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, {
      left: -12,
      right: 12,
      top: 10,
      bottom: -10,
      near: 4,
      far: 45,
    });
    scene.add(sun, sun.target);
  }

  /** All the paper strips share one picture, so they cost one draw call. */
  private addLabels() {
    const w = 408;
    const h = 134;
    const map = printed(COLS * w, ROWS * h, (ctx) => {
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, COLS * w, ROWS * h);
      ctx.fillStyle = '#0b2a21';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = "680 60px 'Bricolage Grotesque Variable', Arial, sans-serif";
      this.labels.forEach((label, i) => {
        const x = ((i % COLS) + 0.5) * w;
        const y = (Math.floor(i / COLS) + 0.5) * h + 4;
        if (ctx.measureText(label).width < w - 30) return ctx.fillText(label, x, y);
        const cut = label.lastIndexOf(' ');
        ctx.fillText(label.slice(0, cut), x, y - 30, w - 24);
        ctx.fillText(label.slice(cut + 1), x, y + 29, w - 24);
      });
    });
    const strips = this.labels.map((_, i) => {
      const { x, y } = spot(i);
      const g = new PlaneGeometry(STRIP.w, STRIP.h);
      const uv = g.attributes.uv;
      for (let n = 0; n < 4; n++)
        uv.setXY(
          n,
          ((i % COLS) + uv.getX(n)) / COLS,
          (ROWS - 1 - Math.floor(i / COLS) + uv.getY(n)) / ROWS,
        );
      return g.translate(x, y + STRIP.y, 0.02);
    });
    const mesh = new Mesh(
      mergeGeometries(strips),
      new MeshStandardMaterial({ map, roughness: 0.85 }),
    );
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  /** `narrow` means the board sits above the text instead of beside it. */
  resize(width: number, height: number, ratio: number, narrow: boolean) {
    this.size = [width, height];
    this.narrow = narrow;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.frame();
    this.follow(
      this.plugs.some(({ goal }) => goal === 1),
      1,
    );
  }

  private frame() {
    const region: Region = this.narrow
      ? { x: 0.03, y: 0.02, w: 0.94, h: 0.94 }
      : { x: 0.455, y: 0.1, w: 0.52, h: 0.84 };
    const all = new Box3(v(-W / 2 - 0.5, -1.1, -1.5), v(W / 2 + 0.5, H + 1.1, DEEP));
    const from = this.narrow ? v(-0.06, 0.2, 1) : v(-0.26, 0.24, 1);
    this.wide = fit(this.camera, cornersOf(all), from, region);
    const seen = new Box3();
    for (const { goal, jack } of this.plugs) if (goal === 1) seen.expandByPoint(jack);
    if (seen.isEmpty()) seen.copy(all);
    else {
      seen.expandByVector(v(2.9, 1.7, 0));
      seen.max.z = 2;
      seen.min.y = Math.min(seen.min.y, 1);
    }
    this.close = fit(this.camera, cornersOf(seen), from, region);
  }

  /** Lights the lamps while someone types. `scores` run from 0 to 1. */
  hint(scores: number[]) {
    this.fade = 0;
    scores.forEach((score, i) => (this.aim[i] = clamp((score - 0.12) / 0.5) ** 1.5));
  }

  /** Runs a cord to each line. With none, a plug looks for a jack and goes back. */
  connect(lines: number[], scores: number[], still = false) {
    this.hint(scores);
    lines.forEach((i) => (this.aim[i] = 1));
    this.fade = 1.4;
    this.ring = still ? 0 : 0.7;
    for (const plug of this.plugs) {
      if (lines.includes(plug.line) && plug.goal === 1) continue;
      plug.goal = 0;
      plug.wait = 0;
    }
    const free = this.plugs.filter(({ goal }) => goal === 0).sort((a, b) => a.along - b.along);
    for (const line of lines) {
      if (this.plugs.some((plug) => plug.line === line && plug.goal === 1)) continue;
      const jack = spot(line);
      // The nearest resting plug, so cords cross as little as possible.
      const rested = free.filter(({ along }) => along === 0);
      const plug = (rested.length ? rested : free).sort(
        (a, b) => Math.abs(a.home.x - jack.x) - Math.abs(b.home.x - jack.x),
      )[0];
      free.splice(free.indexOf(plug), 1);
      Object.assign(plug, { goal: 1, line });
      plug.jack.copy(jack);
    }
    if (!lines.length && !still) {
      const plug = free.find(({ along }) => along === 0);
      if (plug) {
        Object.assign(plug, { goal: 0.62, wait: 0.7, line: -1 });
        plug.jack.set(plug.home.x * 0.6, H * 0.55, 0);
      }
    }
    if (still)
      for (const plug of this.plugs) {
        plug.along = plug.goal;
        plug.sway = plug.speed = 0;
      }
    this.frame();
  }

  /** One wave of light across the board, when it first appears. */
  greet() {
    this.welcome = 0;
  }

  /** Which line sits under a point on the canvas. Fractions from the top left. */
  under(x: number, y: number) {
    const ray = spare.set(x * 2 - 1, 1 - y * 2, 0.5).unproject(this.camera);
    ray.sub(this.camera.position).normalize();
    const hit = ray.multiplyScalar(-this.camera.position.z / ray.z).add(this.camera.position);
    const found = this.labels.findIndex((_, i) => {
      const at = spot(i);
      return Math.abs(hit.x - at.x) < DX * 0.46 && Math.abs(hit.y - at.y - 0.36) < DY * 0.5;
    });
    return found;
  }

  /** Moves everything on by `dt` seconds. Returns false once nothing moves any more. */
  step(dt: number, still: boolean) {
    let moving = false;
    if (this.fade > 0 && (this.fade -= dt) <= 0)
      this.aim.forEach((_, i) => {
        if (!this.plugs.some(({ line, goal }) => goal === 1 && line === i)) this.aim[i] = 0;
      });
    if (this.fade > 0) moving = true;
    if (this.welcome >= 0) {
      this.welcome += dt;
      moving = true;
      if (this.welcome > 1.9) this.welcome = -1;
    }
    const follow = still ? 1 : 1 - Math.exp(-dt * 9);
    for (let i = 0; i < this.glow.length; i++) {
      const { x, y } = spot(i);
      const wave =
        this.welcome < 0 || still
          ? 0
          : Math.exp(-(((this.welcome * 13 - 6 - (x + (H - y) * 0.6)) / 1.6) ** 2));
      const aim = Math.max(this.aim[i], wave);
      if (Math.abs(aim - this.glow[i]) > 0.004) moving = true;
      this.glow[i] += (aim - this.glow[i]) * follow;
      this.halos.setColorAt(i, tint.setScalar(this.glow[i] * 0.85));
    }
    this.shine.needsUpdate = true;
    this.halos.instanceColor!.needsUpdate = true;

    this.ring = Math.max(0, this.ring - dt);
    this.clapper.rotation.z = Math.sin(this.ring * 75) * 0.34 * Math.min(1, this.ring * 4);
    if (this.ring) moving = true;

    let seated = false;
    for (const plug of this.plugs) {
      const was = plug.along;
      const step = still ? 1 : dt / TRAVEL;
      plug.along += Math.max(-step, Math.min(step, plug.goal - plug.along));
      if (was < 1 && plug.along === 1) this.onSeat?.();
      if (plug.wait && plug.along === plug.goal && (plug.wait -= dt) <= 0)
        Object.assign(plug, { goal: 0, wait: 0 });
      if (plug.goal === 1) seated = true;
      this.pose(plug, still ? 0 : Math.max(dt, 1e-3));
      if (plug.along !== plug.goal || plug.wait > 0 || Math.abs(plug.speed) > 0.01) moving = true;
    }
    if (this.follow(seated, still ? 1 : 1 - Math.exp(-dt * 2.6))) moving = true;
    return moving;
  }

  /** Eases the camera towards the connected jacks, or back to the whole board. */
  private follow(near: boolean, amount: number) {
    const { view, wide, close } = this;
    const t = near ? (this.narrow ? 0.72 : 0.16) : 0;
    spare.lerpVectors(wide.position, close.position, t);
    const left = view.position.distanceTo(spare);
    view.position.lerp(spare, amount);
    view.turn.slerp(turn.slerpQuaternions(wide.turn, close.turn, t), amount);
    for (const n of [0, 1])
      view.shift[n] += (mix(wide.shift[n], close.shift[n], t) - view.shift[n]) * amount;
    return left > 0.01;
  }

  private pose(plug: Plug, dt: number) {
    const { root, cord, home, jack, along } = plug;
    // Lift and swing across first, then push straight in.
    const carry = smooth(clamp(along / 0.72));
    const push = smooth(clamp((along - 0.72) / 0.28));
    const { position } = root;
    position.set(
      mix(home.x, jack.x, carry),
      mix(home.y, jack.y, carry) + Math.sin(carry * Math.PI) * 0.9,
      mix(home.z, 2.5, carry) + Math.sin(carry * Math.PI) * 1.1 - push * 1.36,
    );
    root.quaternion.slerpQuaternions(STANDING, SEATED, smooth(clamp(along / 0.6)));
    if (plug.wait > 0 && along === plug.goal) position.x += Math.sin(plug.wait * 26) * 0.16;
    if (dt) {
      // The cord lags behind the plug, then settles.
      const pull = (position.x - plug.lastX) / dt;
      plug.speed += (-plug.sway * 60 - plug.speed * 7 - pull * 5) * Math.min(dt, 0.03);
      plug.sway += plug.speed * Math.min(dt, 0.03);
    }
    plug.lastX = position.x;
    cord.mesh.visible = along > 0.02;
    if (cord.mesh.visible) {
      const out = spare.set(0, -1, 0).applyQuaternion(root.quaternion);
      cord.shape(home, position, out, plug.sway);
    }
  }

  draw(look: [number, number]) {
    const { camera, view } = this;
    camera.position.copy(view.position);
    camera.quaternion.copy(view.turn);
    camera.translateX(look[0] * 1.3);
    camera.translateY(-look[1] * 0.7);
    camera.rotateY(look[0] * 0.03);
    camera.rotateX(look[1] * 0.016);
    const [w, h] = this.size;
    camera.setViewOffset(w, h, view.shift[0] * w, view.shift[1] * h, w, h);
    this.renderer.render(this.scene, camera);
  }

  warm() {
    this.renderer.compile(this.scene, this.camera);
  }
}
