export interface SeriesSummary {
  count: number;
  mean: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
}

export interface FrameSummary {
  fps: number;
  frameMs: SeriesSummary;
  droppedRatio: number;
}

const EMPTY: SeriesSummary = { count: 0, mean: 0, p50: 0, p95: 0, p99: 0, max: 0 };

export class Series {
  private readonly values: Float64Array;
  private head = 0;
  private filled = 0;

  constructor(capacity: number) {
    if (!Number.isInteger(capacity) || capacity <= 0) throw new RangeError('capacity must be a positive integer');
    this.values = new Float64Array(capacity);
  }

  get count(): number {
    return this.filled;
  }

  push(value: number): void {
    if (!Number.isFinite(value)) return;
    this.values[this.head] = value;
    this.head = (this.head + 1) % this.values.length;
    if (this.filled < this.values.length) this.filled += 1;
  }

  clear(): void {
    this.head = 0;
    this.filled = 0;
  }

  toSorted(): Float64Array {
    return this.values.slice(0, this.filled).sort();
  }

  summary(): SeriesSummary {
    if (this.filled === 0) return EMPTY;
    const sorted = this.toSorted();
    let sum = 0;
    for (const v of sorted) sum += v;
    return {
      count: sorted.length,
      mean: sum / sorted.length,
      p50: percentile(sorted, 0.5),
      p95: percentile(sorted, 0.95),
      p99: percentile(sorted, 0.99),
      max: sorted[sorted.length - 1] ?? 0,
    };
  }
}

export function percentile(sorted: ArrayLike<number>, q: number): number {
  if (sorted.length === 0) return 0;
  const rank = Math.ceil(Math.min(Math.max(q, 0), 1) * sorted.length);
  return sorted[Math.max(rank, 1) - 1] ?? 0;
}

export function summarizeFrames(series: Series, budgetMs: number): FrameSummary {
  const frameMs = series.summary();
  if (frameMs.count === 0) return { fps: 0, frameMs, droppedRatio: 0 };
  const sorted = series.toSorted();
  const limit = budgetMs * 1.5;
  let dropped = 0;
  for (const v of sorted) if (v > limit) dropped += 1;
  return { fps: 1000 / frameMs.mean, frameMs, droppedRatio: dropped / sorted.length };
}
