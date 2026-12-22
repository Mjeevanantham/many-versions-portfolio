import { Group } from 'three';
import type { Part } from './kit';

const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * A machine whose layers lift off along z, front first.
 * rest: closed position. open: how far it travels. from/to: its share of the opening.
 */
export function createDevice() {
  const root = new Group();
  const layers: { group: Group; rest: number; open: number; from: number; to: number }[] = [];
  /** Where a layer sits along z. The same opening always gives the same place. */
  const at = (i: number, open: number) => {
    const { rest, open: far, from, to } = layers[i];
    return rest + far * ease(Math.min(1, Math.max(0, (open - from) / (to - from))));
  };
  return {
    root,
    layers,
    at,
    layer(part: Part, rest: number, open: number, from: number, to: number) {
      const group = part.build();
      layers.push({ group, rest, open, from, to });
      root.add(group);
      return group;
    },
    move: (open: number) => layers.forEach(({ group }, i) => (group.position.z = at(i, open))),
  };
}

export interface Device {
  root: Group;
  layers: Group[];
  /** 0 is closed, 1 is fully apart. */
  setOpen(open: number): void;
}
