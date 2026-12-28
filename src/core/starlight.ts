// Fixed distance sampling keeps fast swipes connected even when pointer
// events arrive in batches. The pool bounds the cost of long gestures.
const SPACING = 0.036;
export const SPARKS = 192;
export const FADE_SECONDS = 2.15;

export class Starlight {
  readonly sparks = Array.from({ length: SPARKS }, (_, i) => ({
    x: 0, y: 0, born: -Infinity,
    vx: Math.sin(i * 83) * 0.076,
    vy: 0.06 + Math.cos(i * 71) * 0.095,
    size: i % 11 === 0 ? 0.086 : 0.021 + 0.016 * Math.sin(i * 14),
  }));
  private head = 0;
  private previous: { x: number; y: number; t: number } | null = null;

  trace(x: number, y: number, t: number) {
    const start = this.previous ?? { x, y, t };
    const distance = Math.hypot(x - start.x, y - start.y);
    if (this.previous && distance < SPACING && t - start.t < 0.06) return;
    const count = Math.min(SPARKS, Math.max(1, Math.ceil(distance / SPACING)));
    for (let i = 1; i <= count; i++) {
      const spark = this.sparks[this.head]!;
      const u = i / count;
      spark.x = start.x + (x - start.x) * u;
      spark.y = start.y + (y - start.y) * u;
      spark.born = start.t + (t - start.t) * u;
      this.head = (this.head + 1) % SPARKS;
    }
    this.previous = { x, y, t };
  }

  release() {
    this.previous = null;
  }

  clear() {
    this.release();
    this.head = 0;
    for (const spark of this.sparks) spark.born = -Infinity;
  }
}
