import { describe, expect, it } from 'vitest';
import { Series, percentile, summarizeFrames } from './frameStats';

describe('Series', () => {
  it('summarises an empty series as zeros', () => {
    expect(new Series(4).summary()).toEqual({ count: 0, mean: 0, p50: 0, p95: 0, p99: 0, max: 0 });
  });

  it('keeps only the most recent values', () => {
    const s = new Series(3);
    for (const v of [1, 2, 3, 4, 5]) s.push(v);
    expect(s.count).toBe(3);
    expect(Array.from(s.toSorted())).toEqual([3, 4, 5]);
  });

  it('ignores non-finite values and rejects a bad capacity', () => {
    const s = new Series(3);
    s.push(Number.NaN);
    s.push(Number.POSITIVE_INFINITY);
    expect(s.count).toBe(0);
    expect(() => new Series(0)).toThrow(RangeError);
  });

  it('computes mean, percentiles and max', () => {
    const s = new Series(100);
    for (let i = 1; i <= 100; i += 1) s.push(i);
    const sum = s.summary();
    expect(sum.mean).toBeCloseTo(50.5);
    expect(sum.p50).toBe(50);
    expect(sum.p95).toBe(95);
    expect(sum.p99).toBe(99);
    expect(sum.max).toBe(100);
  });

  it('clears', () => {
    const s = new Series(2);
    s.push(1);
    s.clear();
    expect(s.count).toBe(0);
  });
});

describe('percentile', () => {
  it('uses nearest rank and clamps q', () => {
    expect(percentile([10, 20, 30, 40], 0.5)).toBe(20);
    expect(percentile([10, 20, 30, 40], 0)).toBe(10);
    expect(percentile([10, 20, 30, 40], 2)).toBe(40);
    expect(percentile([], 0.5)).toBe(0);
  });
});

describe('summarizeFrames', () => {
  it('reports fps and the share of frames over 1.5x budget', () => {
    const s = new Series(10);
    for (let i = 0; i < 8; i += 1) s.push(16.7);
    s.push(33.4);
    s.push(33.4);
    const f = summarizeFrames(s, 16.7);
    expect(f.droppedRatio).toBeCloseTo(0.2);
    expect(f.fps).toBeCloseTo(1000 / 20.04, 1);
  });

  it('handles no frames', () => {
    expect(summarizeFrames(new Series(4), 16.7).fps).toBe(0);
  });
});
