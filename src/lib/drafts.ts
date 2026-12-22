/**
 * Weave drafts: does the warp thread at (warp, pick) sit on top?
 * These drive every woven pattern on the site, so the drawings are real weaves.
 */
export type Draft = 'plain' | 'twill' | 'satin' | 'herringbone' | 'diamond';

const mod = (n: number, m: number) => ((n % m) + m) % m;
const fold = (n: number, m: number) => {
  const r = mod(n, m * 2);
  return r < m ? r : m * 2 - 1 - r;
};

export const drafts: Record<Draft, (warp: number, pick: number) => boolean> = {
  plain: (w, p) => mod(w + p, 2) === 0,
  twill: (w, p) => mod(w - p, 4) < 2,
  satin: (w, p) => mod(w - p * 2, 5) === 0,
  herringbone: (w, p) => mod(fold(w, 8) - p, 4) < 2,
  diamond: (w, p) => mod(fold(w, 8) + fold(p, 8), 4) < 2,
};
