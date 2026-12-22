import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DataTexture,
  DoubleSide,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  NearestFilter,
  PerspectiveCamera,
  PlaneGeometry,
  RedFormat,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';
import { gsap } from 'gsap';
import { Governor, pickTier, tiers, type Tier } from './quality';
import { Strings } from './strings';
import {
  shuttleFragment,
  shuttleVertex,
  tapestryFragment,
  tapestryVertex,
  warpFragment,
  warpVertex,
  weftFragment,
  weftVertex,
} from './shaders';

interface Options {
  tier: string | null;
  still: boolean;
  onLost: () => void;
  onRestored: () => void;
}

export interface LoomState {
  /** 0 is front-on hero, 1 is 35-degree rake in About. */
  rake: number;
  /** 1 shows the name in relief, 0 flattens threads into cloth. */
  relief: number;
  /** Overall opacity/visibility of the Hero+About loom backdrop. */
  alpha: number;
  /** Normalized canvas Y (0 top .. 1 bottom) above which previous passes are 100% woven. */
  wovenTopScreenY: number;
  /** Normalized canvas Y (0 top .. 1 bottom) of the current active shuttle pass (-1 if bare warp). */
  activeScreenY: number;
  /** Normalized canvas X (-0.05 left .. 1.05 right) of the shuttle on the current pass. */
  shuttleScreenX: number;
  /** Direction of the current pass: 1 for left-to-right, -1 for right-to-left. */
  shuttleDir: 1 | -1;
  /** Shed parting & shuttle visibility intensity (0..1). */
  shuttleActive: number;
}

interface TapestrySlot {
  el: HTMLElement;
  img: HTMLImageElement;
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  uniforms: {
    uMap: { value: Texture };
    uProgress: { value: number };
    uTime: { value: number };
    uMotion: { value: number };
    uSeed: { value: number };
    uPointer: { value: Vector3 };
    uZari: { value: Color };
    uArakku: { value: Color };
    uCotton: { value: Color };
    uVatDeep: { value: Color };
  };
  rect: { docLeft: number; docTop: number; width: number; height: number };
  weaveProgress: number;
  impulse: number;
  ready: boolean;
  inView: boolean;
}

const STEP = 1 / 120;
const HEIGHT = 4;
const FOV_DEG = 30;

/** A strip of quads. `across` runs -1 to 1 and `along` runs 0 to 1. */
function strip(segments: number, count: number, alongX: boolean) {
  const geometry = new InstancedBufferGeometry();
  const position = new Float32Array((segments + 1) * 6);
  const index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    for (let s = 0; s < 2; s++) {
      const o = (i * 2 + s) * 3;
      position[o + (alongX ? 0 : 1)] = i / segments;
      position[o + (alongX ? 1 : 0)] = s * 2 - 1;
    }
    if (i < segments) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.setAttribute(
    'aIndex',
    new InstancedBufferAttribute(
      Float32Array.from({ length: count }, (_, i) => i),
      1,
    ),
  );
  geometry.instanceCount = count;
  return geometry;
}

/** Procedural boat-shaped power-loom shuttle with zari tips and wound red pirn core. */
function shuttleGeometry(): BufferGeometry {
  const positions: number[] = [];
  const parts: number[] = [];
  const indices: number[] = [];

  const lengthSegs = 20;
  const radialSegs = 12;
  const halfLen = 0.42;

  for (let i = 0; i <= lengthSegs; i++) {
    const u = (i / lengthSegs) * 2 - 1; // -1 .. 1 along shuttle length
    const absU = Math.abs(u);
    const taper = Math.pow(Math.max(0.0001, 1 - absU * absU), 0.58);
    const x = u * halfLen;
    const ry = 0.052 * taper;
    const rz = 0.072 * taper;
    const part = absU > 0.78 ? 2 : 0; // zari metal nose tips at both ends

    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      let y = Math.sin(theta) * ry;
      let z = Math.cos(theta) * rz;
      // Hollowed central pirn slot facing the viewer (+Z).
      if (absU < 0.52 && z > rz * 0.35) {
        z *= 0.38;
        y *= 0.88;
      }
      positions.push(x, y, z);
      parts.push(part);
    }
  }

  const ring = radialSegs + 1;
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * ring + j;
      const b = a + ring;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  // Central wound --arakku pirn bobbin spindle inside the shuttle cavity.
  const base = positions.length / 3;
  const pirnSegs = 10;
  for (let i = 0; i <= pirnSegs; i++) {
    const u = (i / pirnSegs) * 2 - 1;
    const x = u * halfLen * 0.44;
    const r = 0.028 * (1 - 0.22 * u * u);
    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      positions.push(x, Math.sin(theta) * r, Math.cos(theta) * r + 0.015);
      parts.push(1);
    }
  }
  for (let i = 0; i < pirnSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = base + i * ring + j;
      const b = a + ring;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('aPart', new BufferAttribute(new Float32Array(parts), 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function nameTexture(name: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 1024, 320);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '800 300px "Anybody Variable", sans-serif';
  const box = ctx.measureText(name);
  const height = box.actualBoundingBoxAscent + box.actualBoundingBoxDescent;
  ctx.setTransform(1000 / box.width, 0, 0, 300 / height, 512, 310);
  ctx.fillText(name, 0, -box.actualBoundingBoxDescent);
  return new CanvasTexture(canvas);
}

export class Loom {
  readonly tier: Tier;
  readonly warpCount: number;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private loomGroup = new Group();
  private tapestryGroup = new Group();
  private shuttleMesh: Mesh<BufferGeometry, ShaderMaterial>;
  private camera = new PerspectiveCamera(FOV_DEG, 1, 0.1, 50);
  private baseDist = HEIGHT / 2 / Math.tan(((FOV_DEG / 2) * Math.PI) / 180);
  private strings: Strings;
  private bend: DataTexture;
  private uniforms;
  private governor: Governor;
  private view = new Vector2(1, HEIGHT);
  private viewport = { width: 1, height: 1, left: 0 };
  private heroFreeRatio = 0.68;
  private rolesDocTop = Infinity;
  private stateAlpha = 1;
  private wovenRatio = 0;
  private scrollY = 0;
  private tapestries: TapestrySlot[] = [];
  private tapestryGeo: PlaneGeometry;
  private last?: { x: number; y: number };
  private pointerClient?: { x: number; y: number; vx: number; vy: number };
  private debt = 0;
  private dirty = true;
  private moving = false;
  private visible = true;
  private paused = false;
  private still: boolean;
  private twitchValue = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    options: Options,
  ) {
    this.tier = pickTier(options.tier);
    this.still = options.still;
    const q = tiers[this.tier];
    this.warpCount = q.warp;

    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
    const ratio = Math.min(devicePixelRatio, q.ratio);
    this.renderer.setPixelRatio(ratio);
    this.governor = new Governor(ratio, (next) => {
      this.renderer.setPixelRatio(next);
      this.resize();
    });

    this.strings = new Strings(q.warp, q.points);
    this.bend = new DataTexture(this.strings.now, q.points, q.warp, RedFormat, FloatType);
    const smooth = this.renderer.extensions.has('OES_texture_float_linear');
    this.bend.magFilter = this.bend.minFilter = smooth ? LinearFilter : NearestFilter;
    this.bend.needsUpdate = true;

    this.uniforms = {
      uBend: { value: this.bend },
      uName: { value: nameTexture(canvas.dataset.name!.toUpperCase()) },
      uNameBox: { value: new Vector4() },
      uShuttle: { value: new Vector4(-4, 0, 0, 1) },
      uWeaveBand: { value: new Vector4(0, -1, 0, 0) },
      uView: { value: this.view },
      uCount: { value: q.warp },
      uRows: { value: q.weft },
      uWidth: { value: 0.01 },
      uStrung: { value: options.still ? 1 : 0 },
      uRelief: { value: 1 },
      uAlpha: { value: 1 },
      uLoomFloor: { value: 0 },
      uCotton: { value: new Color('#EDEFF2') },
      uDim: { value: new Color('#4A578F') },
      uWeft: { value: new Color('#B3123F') },
      uZari: { value: new Color('#E3AE2B') },
    };

    const material = (vertexShader: string, fragmentShader: string) =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: this.uniforms,
        side: DoubleSide,
        transparent: true,
      });

    const warp = new Mesh(strip(q.points * 2, q.warp, false), material(warpVertex, warpFragment));
    const weft = new Mesh(strip(q.warp * 2, q.weft, true), material(weftVertex, weftFragment));
    warp.frustumCulled = weft.frustumCulled = false;

    this.shuttleMesh = new Mesh(
      shuttleGeometry(),
      new ShaderMaterial({
        vertexShader: shuttleVertex,
        fragmentShader: shuttleFragment,
        uniforms: this.uniforms,
        side: DoubleSide,
        transparent: true,
      }),
    );
    this.shuttleMesh.position.set(-4, 1.5, 0.065);

    this.loomGroup.add(warp, weft, this.shuttleMesh);
    this.scene.add(this.loomGroup, this.tapestryGroup);

    const segX = this.tier === 'low' ? 28 : 48;
    const segY = this.tier === 'low' ? 36 : 60;
    this.tapestryGeo = new PlaneGeometry(1, 1, segX, segY);

    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    document.addEventListener('visibilitychange', () => {
      this.visible = !document.hidden;
      if (this.visible) this.dirty = true;
    });

    if (!options.still) {
      addEventListener('pointermove', this.onPointer, { passive: true });
    }
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.visible = false;
      options.onLost();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.visible = this.dirty = true;
      options.onRestored();
    });
    gsap.ticker.add(this.tick);
  }

  /** Settles warp stringing progress (0..1) during the 7.0 loader. */
  setStrung(value: number) {
    const clamped = Math.min(1, Math.max(0, value));
    if (this.uniforms.uStrung.value === clamped) return;
    this.uniforms.uStrung.value = clamped;
    if (this.wovenRatio < 0.01) this.restShuttleAtEdge();
    this.dirty = true;
  }

  /** Section 7.1 scroll hint: the shuttle twitches at the left selvedge once. */
  twitchShuttle() {
    if (this.still || this.paused || this.wovenRatio > 0.02) return;
    const state = { t: 0 };
    this.strings.pluck(2, 0.86, 0.055);
    this.strings.pluck(4, 0.86, 0.035);
    this.moving = true;
    gsap.to(state, {
      t: 1,
      duration: 0.62,
      ease: 'power2.out',
      onUpdate: () => {
        this.twitchValue = Math.sin(state.t * Math.PI) * Math.pow(1 - state.t, 0.7);
        if (this.wovenRatio < 0.01) this.restShuttleAtEdge();
        this.dirty = true;
      },
      onComplete: () => {
        this.twitchValue = 0;
        if (this.wovenRatio < 0.01) this.restShuttleAtEdge();
        this.dirty = true;
      },
    });
  }

  /** Legacy/debug entry point (`?progress=0.5`): maps 0..1 across top-to-bottom passes. */
  weave(progress: number) {
    const p = Math.min(1, Math.max(0, progress));
    if (p <= 0.001) {
      this.setLoomState({
        rake: 0,
        relief: 1,
        alpha: 1,
        wovenTopScreenY: 0,
        activeScreenY: -1,
        shuttleScreenX: 0,
        shuttleDir: 1,
        shuttleActive: 0,
      });
      return;
    }
    const passes = 10;
    const cursor = p * passes;
    const idx = Math.min(passes - 1, Math.floor(cursor));
    const within = p >= 1 ? 1 : cursor - idx;
    const dir: 1 | -1 = idx % 2 === 0 ? 1 : -1;
    this.setLoomState({
      rake: Math.min(1, p * 1.25),
      relief: Math.max(0, 1 - p * 1.15),
      alpha: 1,
      wovenTopScreenY: p >= 1 ? 1.05 : idx / passes,
      activeScreenY: (idx + 1) / passes,
      shuttleScreenX: dir === 1 ? within : 1 - within,
      shuttleDir: dir,
      shuttleActive: p < 1 ? 1 : 0,
    });
  }

  /**
   * Pure update for Hero (7.1) and About (7.2) loom state.
   * Projects viewport screenY/screenX directly onto the tilted 3D loom plane so the
   * 3D shuttle, warp shed, active red weft pick, and DOM text lines lock together exactly.
   */
  setLoomState(state: LoomState) {
    const rake = Math.min(1, Math.max(0, state.rake));
    const alpha = Math.min(1, Math.max(0, state.alpha));

    this.stateAlpha = alpha;
    this.uniforms.uRelief.value = Math.min(1, Math.max(0, state.relief));
    this.uniforms.uAlpha.value = alpha;
    this.updateLoomFloor();

    const angle = rake * ((35 * Math.PI) / 180);
    const groupY = -rake * 0.16;
    this.loomGroup.rotation.x = -angle;
    this.loomGroup.position.y = groupY;

    const rows = this.uniforms.uRows.value;

    // Bare warp at top of Hero.
    if (state.activeScreenY < 0) {
      this.wovenRatio = 0;
      this.uniforms.uWeaveBand.value.set(0, -1, 0, 0);
      this.restShuttleAtEdge();
      this.dirty = true;
      return;
    }

    // Completed cloth across entire viewport.
    if (state.wovenTopScreenY >= 1.02) {
      this.wovenRatio = 1;
      this.uniforms.uWeaveBand.value.set(rows + 2, rows + 2, 1, 0);
      this.shuttleMesh.visible = false;
      this.uniforms.uShuttle.value.set(-9, 0, 0, 1);
      this.dirty = true;
      return;
    }

    const topY = state.wovenTopScreenY <= 0.002 ? -0.18 : state.wovenTopScreenY;
    const prevLocalY = this.screenYToLocalY(topY, angle, groupY);
    const currLocalY = this.screenYToLocalY(state.activeScreenY, angle, groupY);

    const prevRow =
      state.wovenTopScreenY <= 0.002
        ? 0
        : Math.min(rows, Math.max(0, Math.floor(this.localYToRow(prevLocalY)) + 1));
    const currRow = Math.min(rows - 1, Math.max(prevRow, Math.round(this.localYToRow(currLocalY))));

    const shuttleLocalY = this.rowToLocalY(Math.max(prevRow, currRow - 0.35));
    const planeXFrac = this.screenXToPlaneXFrac(state.shuttleScreenX, shuttleLocalY, angle);
    const side = state.shuttleDir === 1 ? 0 : 1;
    const across = state.shuttleDir === 1 ? planeXFrac : 1 - planeXFrac;

    this.wovenRatio = Math.min(1, Math.max(0, state.activeScreenY));
    this.uniforms.uWeaveBand.value.set(prevRow, currRow, across, side);

    if (state.shuttleActive > 0.01 && alpha > 0.02) {
      const shuttleLocalX = (planeXFrac - 0.5) * this.view.x;
      this.shuttleMesh.visible = true;
      this.shuttleMesh.position.set(shuttleLocalX, shuttleLocalY, 0.065);
      this.shuttleMesh.rotation.y = state.shuttleDir === 1 ? 0 : Math.PI;
      this.uniforms.uShuttle.value.set(
        shuttleLocalX,
        shuttleLocalY,
        state.shuttleActive,
        state.shuttleDir,
      );
    } else {
      this.shuttleMesh.visible = false;
      this.uniforms.uShuttle.value.set(-9, shuttleLocalY, 0, state.shuttleDir);
    }

    this.dirty = true;
  }

  /** Attaches 3D hanging Jacquard cloth meshes to `[data-tapestry]` DOM slots. */
  attachTapestries(elements: HTMLElement[]) {
    for (const el of elements) {
      const img = el.querySelector<HTMLImageElement>('img.tapestry-still');
      if (!img) continue;
      const texture = new Texture(img);
      texture.magFilter = NearestFilter;
      texture.minFilter = NearestFilter;
      texture.generateMipmaps = false;
      texture.colorSpace = SRGBColorSpace;

      const uniforms = {
        uMap: { value: texture },
        uProgress: { value: this.still ? 1 : 0 },
        uTime: { value: 0 },
        uMotion: { value: this.still ? 0 : 1 },
        uSeed: { value: this.tapestries.length * 2.17 + 0.7 },
        uPointer: { value: new Vector3(0.5, 0.5, 0) },
        uZari: { value: new Color('#E3AE2B') },
        uArakku: { value: new Color('#B3123F') },
        uCotton: { value: new Color('#EDEFF2') },
        uVatDeep: { value: new Color('#0B0F26') },
      };

      const mat = new ShaderMaterial({
        vertexShader: tapestryVertex,
        fragmentShader: tapestryFragment,
        uniforms,
        side: DoubleSide,
        transparent: true,
      });

      const mesh = new Mesh(this.tapestryGeo, mat);
      mesh.visible = false;
      this.tapestryGroup.add(mesh);

      const slot: TapestrySlot = {
        el,
        img,
        mesh,
        uniforms,
        rect: { docLeft: 0, docTop: 0, width: 1, height: 1 },
        weaveProgress: this.still ? 1 : 0,
        impulse: 0,
        ready: false,
        inView: false,
      };
      this.tapestries.push(slot);

      const markReady = () => {
        texture.needsUpdate = true;
        slot.ready = true;
        el.classList.add('is-3d-ready');
        this.cacheTapestryRects();
        this.syncTapestries();
        this.dirty = true;
      };
      if (img.complete && img.naturalWidth > 0) {
        markReady();
      } else {
        img.addEventListener('load', markReady, { once: true });
      }
    }
    this.cacheTapestryRects();
    this.syncTapestries();
  }

  /** Updates bottom-to-top weaving progress (0..1) for a specific tapestry slot. */
  setTapestryProgress(index: number, progress: number) {
    const slot = this.tapestries[index];
    if (!slot) return;
    const clamped = Math.min(1, Math.max(0, progress));
    slot.weaveProgress = clamped;
    slot.uniforms.uProgress.value = clamped;
    this.dirty = true;
  }

  /** Updates current scroll offset without reading layout inside the frame loop. */
  setScroll(scrollY: number) {
    if (this.scrollY === scrollY) return;
    this.scrollY = scrollY;
    this.updateLoomFloor();
    this.syncTapestries();
    this.dirty = true;
  }

  /** Recalculates cached DOM rects on resize or font load (never inside `tick`). */
  refreshLayout() {
    this.scrollY = window.scrollY;
    const heroCopy = document.querySelector<HTMLElement>('.hero-copy');
    const heroStage = document.querySelector<HTMLElement>('.hero-stage');
    if (heroCopy && heroStage && heroStage.clientHeight > 0) {
      const freePx = Math.max(160, heroStage.clientHeight - heroCopy.clientHeight);
      this.heroFreeRatio = Math.min(0.85, Math.max(0.45, freePx / heroStage.clientHeight));
    }
    const rolesEl = document.querySelector<HTMLElement>('#roles');
    this.rolesDocTop = rolesEl ? rolesEl.getBoundingClientRect().top + this.scrollY : Infinity;
    this.updateNameBox();
    this.cacheTapestryRects();
    this.updateLoomFloor();
    this.syncTapestries();
    this.dirty = true;
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    for (const slot of this.tapestries) {
      slot.uniforms.uMotion.value = paused || this.still ? 0 : 1;
    }
    this.dirty = true;
  }

  /** Ray-plane intersection mapping normalized canvas Y (0 top .. 1 bottom) onto tilted loomGroup localY. */
  private screenYToLocalY(screenY: number, angle: number, groupY: number): number {
    const ndcY = 1 - 2 * screenY;
    const tanHalfFov = HEIGHT / (2 * this.baseDist);
    const ry = ndcY * tanHalfFov;
    const denom = Math.cos(angle) - ry * Math.sin(angle);
    return (ry * this.baseDist - groupY) / Math.max(0.15, denom);
  }

  /** Maps tilted loomGroup localY + normalized canvas X (0 left .. 1 right) to 0..1 across `this.view.x`. */
  private screenXToPlaneXFrac(screenX: number, localY: number, angle: number): number {
    const worldZ = -localY * Math.sin(angle);
    const dz = this.baseDist - worldZ;
    const visibleW = HEIGHT * this.camera.aspect * (dz / this.baseDist);
    const localX = (screenX - 0.5) * visibleW;
    return Math.min(1, Math.max(0, localX / this.view.x + 0.5));
  }

  private localYToRow(localY: number): number {
    const rows = this.uniforms.uRows.value;
    const rowT = localY / this.view.y + 0.5;
    return Math.min(rows + 1, Math.max(-1, (1 - rowT) * rows - 0.5));
  }

  private rowToLocalY(row: number): number {
    const rows = this.uniforms.uRows.value;
    const rowT = 1 - (row + 0.5) / rows;
    return (rowT - 0.5) * this.view.y;
  }

  private updateLoomFloor() {
    const vh = this.viewport.height;
    if (!vh) return;
    const rolesScreenY = this.rolesDocTop - this.scrollY;
    const floorRatio = Math.min(1, Math.max(0, 1 - rolesScreenY / vh));
    this.uniforms.uLoomFloor.value = floorRatio * this.canvas.height;
    this.loomGroup.visible = this.stateAlpha > 0.002 && floorRatio < 0.999;
  }

  private restShuttleAtEdge() {
    const visibleW = HEIGHT * this.camera.aspect;
    const edgeX = -visibleW * 0.46 + this.twitchValue * visibleW * 0.12;
    const edgeY = HEIGHT * 0.36;
    const showHint = this.uniforms.uStrung.value > 0.92 && this.wovenRatio < 0.02;
    this.shuttleMesh.visible = showHint && this.uniforms.uAlpha.value > 0.05;
    this.shuttleMesh.position.set(edgeX, edgeY, 0.065);
    this.shuttleMesh.rotation.y = 0;
    this.uniforms.uShuttle.value.set(
      edgeX,
      edgeY,
      this.twitchValue > 0.01 ? this.twitchValue : 0,
      1,
    );
  }

  private updateNameBox() {
    const visibleW = HEIGHT * this.camera.aspect;
    const nameWidth = visibleW * (this.camera.aspect < 1 ? 0.86 : 0.78);
    const nameHeight = Math.min(HEIGHT * 0.42, nameWidth * 0.4);
    // Center the name inside the unobstructed warp window above `.hero-copy`.
    const centerScreenY = this.heroFreeRatio * 0.5;
    const worldY = (0.5 - centerScreenY) * HEIGHT;
    this.uniforms.uNameBox.value.set(0, worldY, nameWidth, nameHeight);
  }

  private cacheTapestryRects() {
    const currentScroll = window.scrollY;
    for (const slot of this.tapestries) {
      const r = slot.el.getBoundingClientRect();
      slot.rect = {
        docLeft: r.left,
        docTop: r.top + currentScroll,
        width: r.width,
        height: r.height,
      };
    }
  }

  private syncTapestries() {
    const vw = this.viewport.width;
    const vh = this.viewport.height;
    if (!vw || !vh) return;
    const worldW = HEIGHT * this.camera.aspect;

    for (const slot of this.tapestries) {
      if (!slot.ready || slot.rect.width < 2 || slot.rect.height < 2) {
        slot.mesh.visible = false;
        slot.inView = false;
        continue;
      }
      const screenTop = slot.rect.docTop - this.scrollY;
      const screenLeft = slot.rect.docLeft - this.viewport.left;
      const inView = screenTop + slot.rect.height > -120 && screenTop < vh + 120;
      slot.inView = inView;
      slot.mesh.visible = inView;
      if (!inView) continue;

      const cx = (screenLeft + slot.rect.width * 0.5) / vw;
      const cy = (screenTop + slot.rect.height * 0.5) / vh;
      const meshW = (slot.rect.width / vw) * worldW;
      const meshH = (slot.rect.height / vh) * HEIGHT;

      slot.mesh.position.set((cx - 0.5) * worldW, (0.5 - cy) * HEIGHT, 0);
      slot.mesh.scale.set(meshW, meshH, 1);
    }
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.position.set(0, 0, this.baseDist);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();

    // Generous cloth extent so the 35-degree perspective rake fills the viewport edge-to-edge.
    this.view.set(HEIGHT * this.camera.aspect * 1.4, HEIGHT * 1.72);
    this.uniforms.uWidth.value = (this.view.x / this.uniforms.uCount.value) * 0.31;

    const bounds = this.canvas.getBoundingClientRect();
    this.viewport = { width, height, left: bounds.left };
    this.refreshLayout();
    if (this.wovenRatio < 0.01) this.restShuttleAtEdge();
  }

  private onPointer = (event: PointerEvent) => {
    if (this.paused || !this.visible) return;
    const prev = this.pointerClient;
    const vx = prev ? event.clientX - prev.x : 0;
    const vy = prev ? event.clientY - prev.y : 0;
    this.pointerClient = { x: event.clientX, y: event.clientY, vx, vy };

    // Pluck hero warp threads while bare warp remains visible.
    if (this.loomGroup.visible && this.wovenRatio < 0.92) {
      const x = (event.clientX - this.viewport.left) / this.viewport.width;
      const y = 1 - event.clientY / this.viewport.height;
      const from = this.last;
      this.last = { x, y };
      if (from && x >= 0 && x <= 1) {
        const { count } = this.strings;
        const thread = (v: number) => Math.round(((v - 0.5) / 1.4 + 0.5) * count);
        const a = thread(from.x);
        const b = thread(x);
        const speed = x - from.x;
        const push = Math.max(-0.16, Math.min(0.16, speed * 2.2));
        const at = (y - 0.5) / 1.72 + 0.5;
        for (let i = Math.min(a, b) - 1; i <= Math.max(a, b) + 1; i++) {
          const edge = i < Math.min(a, b) || i > Math.max(a, b);
          this.strings.pluck(i, at, edge ? push * 0.35 : push);
        }
        this.moving = true;
      }
    }

    // Ripple any visible 3D hanging tapestry beneath the pointer.
    for (const slot of this.tapestries) {
      if (!slot.inView) continue;
      const screenTop = slot.rect.docTop - this.scrollY;
      const u = (event.clientX - slot.rect.docLeft) / slot.rect.width;
      const v = 1 - (event.clientY - screenTop) / slot.rect.height;
      if (u >= -0.05 && u <= 1.05 && v >= -0.05 && v <= 1.05) {
        const speed = Math.min(1, Math.hypot(vx, vy) / 28);
        slot.impulse = Math.min(1, slot.impulse + 0.35 + speed * 0.65);
        slot.uniforms.uPointer.value.set(u, v, slot.impulse);
        this.dirty = true;
      }
    }
  };

  private tick = (time: number, delta: number) => {
    if (!this.visible) return;

    const anyTapestryActive =
      !this.paused && !this.still && this.tapestries.some((slot) => slot.inView);

    if (!this.dirty && !this.moving && !anyTapestryActive) return;

    if (this.moving && !this.paused) {
      this.debt = Math.min(this.debt + delta / 1000, STEP * 6);
      while (this.debt >= STEP) {
        this.moving = this.strings.step();
        this.debt -= STEP;
      }
      this.bend.needsUpdate = true;
    }

    if (anyTapestryActive) {
      for (const slot of this.tapestries) {
        if (!slot.inView) continue;
        slot.uniforms.uTime.value = time;
        if (slot.impulse > 0.002) {
          slot.impulse *= Math.pow(0.08, delta / 1000);
          if (slot.impulse <= 0.002) slot.impulse = 0;
          slot.uniforms.uPointer.value.z = slot.impulse;
        }
      }
    }

    if ((this.moving || anyTapestryActive) && !this.paused) {
      this.governor.sample(delta / 1000);
    }

    this.dirty = false;
    this.renderer.render(this.scene, this.camera);
  };
}
