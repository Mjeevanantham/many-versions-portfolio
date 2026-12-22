import {
  Box3,
  Color,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  type Quaternion,
  Scene,
  Vector3,
  type WebGLRenderer,
} from 'three';

/** Part of the canvas the subject should fill, as fractions from the top left. */
export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Large soft panels, as a photographer would hang them over a bench. */
export function lightRoom(renderer: WebGLRenderer) {
  const room = new Scene();
  room.background = new Color('#b4c0c9');
  const panel = (
    w: number,
    h: number,
    power: number,
    tint: string,
    at: [number, number, number],
  ) => {
    const mesh = new Mesh(
      new PlaneGeometry(w, h),
      new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(power) }),
    );
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel(9, 5, 5.5, '#fff6ea', [-5, 8, 3]);
  panel(3, 9, 3.4, '#eaf4ff', [9, 4, 2]);
  panel(10, 1.2, 4, '#ffffff', [0, 5, -9]);
  panel(6, 3, 1.4, '#ffffff', [0, 3, 10]);
  panel(30, 30, 0.85, '#8fa3b1', [0, -8, 0]);
  const pmrem = new PMREMGenerator(renderer);
  const texture = pmrem.fromScene(room, 0.03).texture;
  pmrem.dispose();
  return texture;
}

export const cornersOf = ({ min, max }: Box3) =>
  Array.from(
    { length: 8 },
    (_, i) => new Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z),
  );

/** Where the camera stands so a subject fills its part of the screen. */
export interface Framing {
  position: Vector3;
  turn: Quaternion;
  /** Slides the picture so the subject sits beside the text. Fractions of the canvas. */
  shift: [number, number];
  distance: number;
}

/** Backs the camera off until the subject fits its region, and notes where that was. */
export function fit(
  camera: PerspectiveCamera,
  corners: Vector3[],
  from: Vector3,
  region: Region,
): Framing {
  const centre = new Box3().setFromPoints(corners).getCenter(new Vector3());
  const direction = from.clone().normalize();
  camera.clearViewOffset();
  const spread = (distance: number) => {
    camera.position.copy(centre).addScaledVector(direction, distance);
    camera.lookAt(centre);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const p = corners.map((c) => c.clone().project(camera));
    const xs = p.map((c) => c.x);
    const ys = p.map((c) => c.y);
    return {
      w: (Math.max(...xs) - Math.min(...xs)) / 2,
      h: (Math.max(...ys) - Math.min(...ys)) / 2,
      x: (Math.max(...xs) + Math.min(...xs)) / 4,
      y: (Math.max(...ys) + Math.min(...ys)) / 4,
    };
  };
  let near = 14;
  let far = 200;
  for (let i = 0; i < 24; i++) {
    const mid = (near + far) / 2;
    const s = spread(mid);
    if (s.w > region.w || s.h > region.h) near = mid;
    else far = mid;
  }
  const s = spread(far);
  return {
    position: camera.position.clone(),
    turn: camera.quaternion.clone(),
    shift: [0.5 + s.x - (region.x + region.w / 2), 0.5 - s.y - (region.y + region.h / 2)],
    distance: far,
  };
}
