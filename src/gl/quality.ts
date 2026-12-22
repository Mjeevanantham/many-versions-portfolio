export type Tier = 'high' | 'medium' | 'low';

export const tiers: Record<Tier, { warp: number; weft: number; points: number; ratio: number }> = {
  high: { warp: 240, weft: 96, points: 64, ratio: 2 },
  medium: { warp: 140, weft: 68, points: 48, ratio: 1.5 },
  low: { warp: 72, weft: 48, points: 32, ratio: 1 },
};

export function pickTier(forced: string | null): Tier {
  if (forced && forced in tiers) return forced as Tier;
  const cores = navigator.hardwareConcurrency || 4;
  if (innerWidth < 800 || cores <= 4) return cores <= 4 ? 'low' : 'medium';
  return cores >= 8 ? 'high' : 'medium';
}

/** Never drawn softer than this, because a blurred picture looks worse than a dropped frame. */
const FLOOR = 1.25;

/**
 * Watches frame times. Lowers the pixel ratio when frames stay slow, and raises it again once they
 * are quick. It climbs back at most twice, so the picture never flickers between two sizes.
 */
export class Governor {
  private average = 16;
  private wait = 4;
  private climbs = 2;
  private readonly best: number;
  private readonly floor: number;
  constructor(
    private ratio: number,
    private apply: (ratio: number) => void,
  ) {
    this.best = ratio;
    this.floor = Math.min(ratio, FLOOR);
  }
  sample(dt: number) {
    if (dt > 0.25) return; // The tab was in the background.
    // One long hitch, such as a texture arriving, says little about the frames after it.
    this.average += (Math.min(dt, 0.05) * 1000 - this.average) * 0.05;
    this.wait -= dt;
    if (this.wait > 0) return;
    if (this.average > 26 && this.ratio > this.floor) this.change(this.ratio * 0.85);
    else if (this.average < 19 && this.ratio < this.best && this.climbs-- > 0)
      this.change(this.ratio / 0.85);
  }
  private change(to: number) {
    this.ratio = Math.min(this.best, Math.max(this.floor, to));
    this.wait = 4;
    this.apply(this.ratio);
  }
}
