/** A row of plucked strings: one damped 1D wave per warp thread, ends fixed. */
export class Strings {
  /** Current sideways displacement, laid out as [thread * points + point]. */
  readonly now: Float32Array<ArrayBuffer>;
  private before: Float32Array;
  private next: Float32Array;
  private live: Uint8Array;

  constructor(
    readonly count: number,
    readonly points: number,
  ) {
    this.now = new Float32Array(count * points);
    this.before = new Float32Array(count * points);
    this.next = new Float32Array(points);
    this.live = new Uint8Array(count);
  }

  /** Push thread `i` sideways around height `at` (0 to 1). */
  pluck(i: number, at: number, amount: number) {
    if (i < 0 || i >= this.count) return;
    this.live[i] = 1;
    for (let p = 1; p < this.points - 1; p++) {
      const d = (p / (this.points - 1) - at) * 9;
      const push = amount * Math.exp(-d * d);
      this.now[i * this.points + p]! += push;
      this.before[i * this.points + p]! += push;
    }
  }

  /** Advance one fixed step. Returns true while any thread still moves. */
  step(): boolean {
    let moving = false;
    const { points, now, before, next } = this;
    for (let i = 0; i < this.count; i++) {
      if (!this.live[i]) continue;
      const o = i * points;
      let peak = 0;
      for (let p = 1; p < points - 1; p++) {
        const y = now[o + p]!;
        const bend = now[o + p - 1]! - 2 * y + now[o + p + 1]!;
        next[p] = y + (y - before[o + p]!) * 0.985 + bend * 0.45;
      }
      for (let p = 1; p < points - 1; p++) {
        before[o + p] = now[o + p]!;
        now[o + p] = next[p]!;
        peak = Math.max(peak, Math.abs(next[p]!), Math.abs(next[p]! - before[o + p]!));
      }
      if (peak < 0.0008) {
        now.fill(0, o, o + points);
        before.fill(0, o, o + points);
        this.live[i] = 0;
      } else moving = true;
    }
    return moving;
  }
}
