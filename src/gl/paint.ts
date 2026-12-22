import {
  type BufferGeometry,
  Color,
  type ColorRepresentation,
  Euler,
  Float32BufferAttribute,
  type Material,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Place } from './bench/kit';

const matrix = new Matrix4();
const quat = new Quaternion();
const euler = new Euler();
const tint = new Color();

/** Collects shapes in any number of colours and merges them into one mesh, so it draws once. */
export class Paint {
  private list: BufferGeometry[] = [];

  add(geometry: BufferGeometry, color: ColorRepresentation, { p, r, s }: Place = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(g.attributes))
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.clearGroups();
    const scale = typeof s === 'number' ? [s, s, s] : (s ?? [1, 1, 1]);
    matrix.compose(
      new Vector3(...(p ?? [0, 0, 0])),
      quat.setFromEuler(euler.set(...(r ?? [0, 0, 0]))),
      new Vector3(...(scale as [number, number, number])),
    );
    g.applyMatrix4(matrix);
    tint.set(color);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) tint.toArray(colors, i * 3);
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    this.list.push(g);
    return this;
  }

  geometry() {
    return mergeGeometries(this.list);
  }

  build(material: Material, cast = true, receive = true) {
    const mesh = new Mesh(this.geometry(), material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  }
}
