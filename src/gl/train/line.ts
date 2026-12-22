/**
 * The railway line. Height and sideways position are functions of x, so the hills, the track and
 * the train always agree on where the line runs.
 */
export const STOPS = [0, 44, 88, 138, 184];
const HEIGHTS = [0, 5, 10.5, 17, 24];
/** Half the length of the level ground at each station. */
const LEVEL = 9;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
export const smooth = (a: number, b: number, n: number) => {
  const t = clamp((n - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function height(x: number) {
  for (let i = 0; i < STOPS.length - 1; i++) {
    if (x > STOPS[i + 1] - LEVEL) continue;
    return (
      HEIGHTS[i] + (HEIGHTS[i + 1] - HEIGHTS[i]) * smooth(STOPS[i] + LEVEL, STOPS[i + 1] - LEVEL, x)
    );
  }
  return HEIGHTS.at(-1)!;
}

/** The line swings in and out between stations, and is straight at them and over the viaduct. */
export function side(x: number) {
  const swing = (a: number, b: number, size: number) => {
    if (x <= a || x >= b) return 0;
    const t = (x - a) / (b - a);
    return size * Math.sin(t * Math.PI) ** 2;
  };
  return swing(9, 35, -4) + swing(97, 129, -3.5) + swing(147, 175, 4);
}

export const VIADUCT = { from: 54, to: 78 };
export const TUNNEL = { from: 108, to: 117 };

export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}
export function at(x: number): Pose {
  const e = 0.4;
  const dy = (height(x + e) - height(x - e)) / (2 * e);
  const dz = (side(x + e) - side(x - e)) / (2 * e);
  return {
    x,
    y: height(x),
    z: side(x),
    yaw: Math.atan2(-dz, 1),
    pitch: Math.atan2(dy, Math.hypot(1, dz)),
  };
}

/** The place `distance` further back along the line. Close enough for the length of a train. */
export function behind(x: number, distance: number) {
  let at = x;
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const e = 0.4;
    const dy = (height(at + e) - height(at - e)) / (2 * e);
    const dz = (side(at + e) - side(at - e)) / (2 * e);
    at -= distance / steps / Math.hypot(1, dy, dz);
  }
  return at;
}
