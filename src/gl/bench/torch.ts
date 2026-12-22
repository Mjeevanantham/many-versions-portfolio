import { Shape, TorusGeometry } from 'three';
import { createDevice, type Device } from './device';
import { box, circleHole, Part, plate, rod, turned } from './kit';
import type { Materials } from './materials';
import { spring } from './parts';

const PI = Math.PI;
/** Turned parts are modelled along y, then laid along the torch's length. */
const OUT: [number, number, number] = [PI / 2, 0, 0];

/** The third device: a hand torch. Every part shares one line. The lens faces +z. */
export function createTorch(m: Materials) {
  const { root, layers, layer, move } = createDevice();
  const lay = (points: [number, number][], segments = 56) => turned(points, segments);

  const cap: [number, number][] = [
    [0, 0],
    [1.1, 0],
    [1.32, 0.12],
    [1.36, 0.3],
    [1.36, 1.1],
    [1.3, 1.16],
    [1.12, 1.16],
    [1.12, 1.6],
    [0.98, 1.6],
    [0.98, 0.3],
    [0, 0.3],
  ];
  layer(new Part().add(lay(cap), m.steel, { r: OUT }), -5.9, -10.2, 0.42, 0.96);
  layer(new Part().merge(spring(m, 0.55, 1.5, 6, 0.07), { r: OUT }), -5.5, -7.9, 0.36, 0.88);

  const cell = () =>
    new Part()
      .add(rod(0.92, 1.9, 0.07, 40), m.petrol, { r: OUT })
      .add(rod(0.92, 0.62, 0.07, 40), m.copper, { r: OUT, p: [0, 0, 1.86] })
      .add(rod(0.3, 0.2, 0.05, 24), m.chrome, { r: OUT, p: [0, 0, 2.46] });
  layer(cell(), -4.05, -6, 0.3, 0.8);
  layer(cell(), -1.4, -5.2, 0.24, 0.72);

  // Barrel: a ribbed grip that flares into the head.
  const wall: [number, number][] = [[1.02, -4.6]];
  wall.push([1.26, -4.6], [1.3, -4.5]);
  for (let i = 0; i < 11; i++) {
    const y = -4.1 + i * 0.24;
    wall.push([1.3, y], [1.22, y + 0.04], [1.22, y + 0.12], [1.3, y + 0.16]);
  }
  wall.push([1.3, 1.4], [1.45, 1.8], [2.05, 2.7], [2.12, 2.9], [2.12, 3.7], [1.95, 3.75]);
  wall.push([1.92, 2.8], [1.02, 1.4], [1.02, -4.6]);
  const barrel = new Part().add(lay(wall), m.sleeve, { r: OUT });
  barrel.add(box(0.95, 0.3, 1.9, 0.12, 3), m.dark, { p: [0, 1.32, 0] });
  barrel.add(box(0.62, 0.34, 0.86, 0.14, 4), m.press, { p: [0, 1.5, 0.3] });
  layer(barrel, 0, 0, 0, 1);

  const bulb = new Part()
    .add(rod(0.3, 0.62, 0.05, 24), m.brass, { r: OUT })
    .add(rod(0.44, 0.12, 0.03, 24), m.brass, { r: OUT, p: [0, 0, 0.56] })
    .add(
      lay(
        [
          [0, 1.42],
          [0.2, 1.37],
          [0.34, 1.2],
          [0.36, 1.02],
          [0.24, 0.68],
          [0, 0.68],
        ].reverse() as [number, number][],
        24,
      ),
      m.lamp,
      { r: OUT },
    );
  layer(bulb, 1.75, 2.9, 0.2, 0.62);

  const bowl: [number, number][] = [
    [0.46, 0.05],
    [0.95, 0.35],
    [1.45, 0.85],
    [1.82, 1.55],
    [1.9, 1.55],
    [1.9, 1.64],
    [1.76, 1.64],
    [1.38, 0.92],
    [0.9, 0.43],
    [0.46, 0.14],
    [0.46, 0.05],
  ];
  layer(new Part().add(lay(bowl), m.chrome, { r: OUT }), 2.15, 5, 0.14, 0.52);

  const glass = new Part()
    .add(
      lay([
        [0, 0],
        [1.84, 0],
        [1.84, 0.12],
        [1.2, 0.26],
        [0, 0.34],
      ]),
      m.glass,
      { r: OUT },
    )
    .add(new TorusGeometry(1.84, 0.07, 10, 64), m.rubber, { p: [0, 0, 0.06] });
  layer(glass, 3.85, 6, 0.07, 0.42);

  // Knurled ring that holds the lens.
  const knurl = new Shape();
  for (let i = 0; i <= 288; i++) {
    const a = (i / 288) * PI * 2;
    const r = 2.3 + 0.045 * Math.tanh(3 * Math.cos(a * 48));
    if (i) knurl.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else knurl.moveTo(r, 0);
  }
  knurl.holes.push(circleHole(1.78, 0, 0));
  layer(new Part().add(plate(knurl, 0.95, 0.09, 24), m.steel), 3.95, 8, 0, 0.32);

  return { root, layers: layers.map((l) => l.group), setOpen: move } satisfies Device;
}
